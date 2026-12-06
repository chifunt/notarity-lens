/**
 * Reads every sample case with the configured language model and prints how
 * its answer compares to the deterministic reader.
 *
 *   pnpm read:live            all samples
 *   pnpm read:live joshua     one sample
 *
 * Needs LLM_API_KEY (see .env.example). This calls the provider for real.
 */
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

const only = process.argv.slice(2);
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
}
process.exit(failures ? 1 : 0);
