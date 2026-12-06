import OpenAI from "openai";
import { z } from "zod";
import {
  documentsAsPrompt,
  groundInference,
  NOTARITY_LENS_EXTRACTION_PROMPT,
  readDocuments,
  type GroundingReport,
} from "@notarity-lens/ai";
import {
  FieldStatusSchema,
  type DocumentFactExtraction,
  type ExtractedDocument,
  type InferredField,
} from "@notarity-lens/shared";
import type { ApiConfig } from "./config.js";

type ReaderInfo = {
  kind: "rules" | "llm";
  model?: string;
  warning?: string;
  grounding?: GroundingReport;
};

export type ReadResponse = { inference: DocumentFactExtraction; reader: ReaderInfo };

/** Asks the model for its answer; injectable so tests need no network. */
export type ModelCall = (input: {
  system: string;
  user: string;
  model: string;
}) => Promise<string>;

// What a model returns is loose: every part is optional and coerced here,
// then checked against the documents by `groundInference`.
const ModelEvidence = z.object({
  documentId: z.string().optional(),
  filename: z.string().optional(),
  page: z.number().int().positive().optional().catch(undefined),
  quote: z.string().catch(""),
  confidence: z.number().min(0).max(1).optional().catch(undefined),
});

const ModelField = z.object({
  key: z.string(),
  label: z.string().optional(),
  value: z.union([z.string(), z.boolean()]).catch(""),
  status: FieldStatusSchema.catch("needs_review"),
  confidence: z.number().min(0).max(1).optional().catch(undefined),
  evidence: z.array(ModelEvidence).catch([]),
  explanation: z.string().optional(),
  requiresConfirmation: z.boolean().optional(),
  options: z.array(z.string()).optional().catch(undefined),
});

const optionalField = z.preprocess((value) => value ?? undefined, ModelField.optional());

const ModelOutput = z.object({
  countryOfUse: ModelField,
  products: z.array(ModelField).catch([]),
  people: z.array(ModelField).catch([]),
  billingAddress: optionalField,
  shippingAddress: optionalField,
  apostille: optionalField,
  hardCopy: optionalField,
  uncertainties: z.array(z.string()).catch([]),
});

function parseJson(content: string) {
  const trimmed = content.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start === -1 || end <= start) throw new Error("The model did not return JSON.");
    return JSON.parse(trimmed.slice(start, end + 1)) as unknown;
  }
}

function toField(
  field: z.infer<typeof ModelField> | undefined,
  key: string,
  documents: ExtractedDocument[],
): InferredField | undefined {
  if (!field) return undefined;
  return {
    key: field.key || key,
    label: field.label ?? key,
    value: field.value,
    status: field.status,
    confidence: field.confidence,
    explanation: field.explanation,
    requiresConfirmation: field.requiresConfirmation ?? field.status !== "inferred",
    options: field.options,
    evidence: field.evidence.map((item, index) => ({
      id: `llm-${field.key || key}-${index + 1}`,
      documentId: item.documentId ?? documents[0]?.id ?? "",
      filename: item.filename ?? documents[0]?.filename ?? "",
      page: item.page,
      quote: item.quote,
      confidence: item.confidence,
      source: "llm" as const,
    })),
  };
}

function openAiCall(config: NonNullable<ApiConfig["llm"]>): ModelCall {
  const client = new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseUrl,
    timeout: 45_000,
    maxRetries: 1,
  });
  return async ({ system, user, model }) => {
    const completion = await client.chat.completions.create({
      model,
      temperature: 0,
      max_tokens: 4000,
      ...config.extras,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    });
    const content = completion.choices[0]?.message.content;
    if (!content) throw new Error("The model returned an empty answer.");
    return content;
  };
}

/**
 * Reads documents into booking facts.
 *
 * The deterministic reader always runs. When a model is configured its
 * answer is preferred, but only after grounding: quotes that are not in the
 * documents are dropped, and gaps are filled from the deterministic result.
 * If the model fails for any reason, the deterministic result is returned
 * with a note saying so, so a booking is never blocked by a model outage.
 */
export async function readWithConfig(
  documents: ExtractedDocument[],
  config: ApiConfig,
  call?: ModelCall,
): Promise<ReadResponse> {
  const rules = readDocuments(documents);
  const readable = documents.some((document) =>
    document.textByPage.some((page) => page.text.trim()),
  );
  if (!config.llm || !readable) return { inference: rules, reader: { kind: "rules" } };

  try {
    const content = await (call ?? openAiCall(config.llm))({
      system: NOTARITY_LENS_EXTRACTION_PROMPT,
      user: documentsAsPrompt(documents),
      model: config.llm.model,
    });
    const output = ModelOutput.parse(parseJson(content));
    const model: DocumentFactExtraction = {
      documents,
      countryOfUse: toField(output.countryOfUse, "countryOfUse", documents)!,
      products: output.products.flatMap(
        (field) => toField(field, field.key, documents) ?? [],
      ),
      people: output.people.flatMap(
        (field) => toField(field, field.key, documents) ?? [],
      ),
      billingAddress: toField(output.billingAddress, "billingAddress", documents),
      shippingAddress: toField(output.shippingAddress, "shippingAddress", documents),
      apostille: toField(output.apostille, "apostille", documents),
      hardCopy: toField(output.hardCopy, "hardCopy", documents),
      uncertainties: output.uncertainties,
    };
    const { inference, report } = groundInference(model, documents, rules);
    return {
      inference,
      reader: {
        kind: "llm",
        model: config.llm.model,
        grounding: report,
        warning: report.dropped
          ? `${report.dropped} quote${report.dropped === 1 ? "" : "s"} cited by the model could not be found in the documents and ${report.dropped === 1 ? "was" : "were"} removed.`
          : undefined,
      },
    };
  } catch (cause) {
    const reason =
      cause instanceof Error
        ? cause.message.replace(/\s+/g, " ").slice(0, 160)
        : "unknown error";
    return {
      inference: rules,
      reader: {
        kind: "rules",
        warning: `The language model could not be used (${reason}), so the rule-based reader was used instead.`,
      },
    };
  }
}
