/**
 * Reads every sample case with the configured language model and prints how
 * its answer compares to the deterministic reader.
 *
 *   pnpm read:live            all samples
 *   pnpm read:live joshua     one sample
 *   pnpm read:live --save     also write the readings to docs/model-readings
 *
 * Needs LLM_API_KEY (see .env.example). This calls the provider for real.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { readDocuments } from "@notarity-lens/ai";
import type { DocumentFactExtraction, InferredField } from "@notarity-lens/shared";
import { extractPdfFiles } from "../../../packages/ai/src/testing/extract-pdf.js";
import { sampleCases } from "../../web/src/features/lens/samples.js";
import { getApiConfig } from "../src/config.js";
import { loadEnvFiles } from "../src/env-files.js";
import { readWithConfig } from "../src/reader.js";

const samplesDir = resolve(import.meta.dirname, "../../web/public/samples");

function facts(result: DocumentFactExtraction) {
  const fields = [
    result.countryOfUse,
    ...result.products,
    ...result.people,
    result.billingAddress,
    result.shippingAddress,
    result.apostille,
    result.hardCopy,
  ].filter((field): field is InferredField => Boolean(field));
  return new Map(fields.map((field) => [field.key, field]));
}

const show = (field?: InferredField) =>
  field
    ? `${JSON.stringify(field.value)} [${field.status}, ${field.evidence.length} quote(s)]`
    : "(none)";

loadEnvFiles();
const config = getApiConfig(process.env);
if (!config.llm) {
  console.error("No model configured: set LLM_API_KEY.");
  process.exit(1);
}
console.log(`model: ${config.llm.model} at ${config.llm.baseUrl}`);

const args = process.argv.slice(2);
const save = args.includes("--save");
const only = args.filter((arg) => !arg.startsWith("--"));
const outDir = resolve(import.meta.dirname, "../../../docs/model-readings");
const cell = (text: unknown) =>
  String(text ?? "")
    .replace(/\s+/g, " ")
    .replace(/\|/g, "\\|");
const summary: string[] = [];
let failures = 0;
for (const sample of sampleCases.filter(
  (item) => !only.length || only.includes(item.id),
)) {
  const documents = await extractPdfFiles(
    sample.files.map((file) => resolve(samplesDir, sample.id, file)),
  );
  const rules = facts(readDocuments(documents));
  const started = Date.now();
  const { inference, reader } = await readWithConfig(documents, config);
  const model = facts(inference);

  console.log(`\n=== ${sample.id} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  if (reader.kind !== "llm") {
    failures += 1;
    console.log(`  FELL BACK: ${reader.warning}`);
    continue;
  }
  console.log(`  grounding: ${JSON.stringify(reader.grounding)}`);
  for (const key of new Set([...rules.keys(), ...model.keys()])) {
    const a = rules.get(key);
    const b = model.get(key);
    const same =
      JSON.stringify(a?.value) === JSON.stringify(b?.value) && a?.status === b?.status;
    console.log(
      `  ${same ? " " : "≠"} ${key}: ${show(b)}${same ? "" : `   rules: ${show(a)}`}`,
    );
    if (!same && b?.explanation) console.log(`      "${b.explanation}"`);
  }

  if (!save) continue;
  const fields = [...model.values()];
  mkdirSync(outDir, { recursive: true });
  writeFileSync(
    resolve(outDir, `${sample.id}.json`),
    `${JSON.stringify({ sample: sample.id, files: sample.files, model: reader.model, grounding: reader.grounding, facts: fields.map(({ key, value, status, explanation, evidence }) => ({ key, value, status, explanation, quotes: evidence.map(({ filename, page, quote, source }) => ({ filename, page, quote, source })) })) }, null, 2)}\n`,
  );
  const { grounded = 0, dropped = 0, filled = [] } = reader.grounding ?? {};
  summary.push(
    `## ${sample.name}`,
    "",
    `${sample.scenario} ${grounded} quotes found in the documents, ${dropped} removed${filled.length ? `; added by the rule-based reader: ${filled.join(", ")}` : ""}. Full reading: [${sample.id}.json](${sample.id}.json).`,
    "",
    "| Fact | Value | Status | Read by | First quote |",
    "|---|---|---|---|---|",
    ...fields.map((field) => {
      const quote = field.evidence[0];
      return `| ${field.key} | ${cell(JSON.stringify(field.value))} | ${field.status} | ${readBy(field, filled)} | ${quote ? `“${cell(quote.quote)}” (p. ${quote.page})` : ""} |`;
    }),
    "",
    countryNote(model.get("countryOfUse")),
    "",
  );
}

function readBy(field: InferredField, filled: string[]) {
  if (field.evidence.some((item) => item.source === "llm")) return "model";
  return field.evidence.length || filled.includes(field.key)
    ? "rules"
    : "model, no quote";
}

function countryNote(field?: InferredField) {
  return field?.explanation
    ? `The model on the country of use: “${field.explanation}”`
    : "";
}

if (save && summary.length) {
  writeFileSync(
    resolve(outDir, "README.md"),
    [
      "# Readings by a live model",
      "",
      `Every sample case read by \`${config.llm.model}\` through the API, after the quote check. Written by \`pnpm --filter @notarity-lens/api read:live --save\`; a model's wording changes from run to run, so a new run will not match this one word for word.`,
      "",
      "In each table, “model” means the value and its quotes came from the model and the quotes were found in the document. “rules” means the model left the fact out and the rule-based reader supplied it.",
      "",
      ...summary,
    ].join("\n"),
  );
  console.log(`\nsaved to ${outDir}`);
}
process.exit(failures ? 1 : 0);
