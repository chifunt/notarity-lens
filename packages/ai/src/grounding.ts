import {
  countryCodeFromText,
  productByKey,
  type DocumentFactExtraction,
  type EvidenceRef,
  type ExtractedDocument,
  type InferredField,
} from "@notarity-lens/shared";
import type { ReadResult } from "./reader/reader.js";

/**
 * Grounding for language-model output.
 *
 * A model's answer is only trusted as far as it can be checked. Every quote
 * it cites is looked up in the document text; a quote that is not there is
 * dropped, and a field left without any real quote is sent back to the person
 * for review. Facts the model did not return are filled from the
 * deterministic reader, and values are normalised to what the booking logic
 * understands (ISO country codes, known product keys).
 */

type Located = { documentId: string; filename: string; page: number; quote: string };

function normalise(value: string) {
  return value
    .replace(/[“”„«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Normalised copy of `text` plus, for each normalised character, the index of
 * the original character it came from. Lets a match in the normalised text be
 * cut out of the original, so the stored quote is exactly what is on the page.
 */
function normaliseWithMap(text: string) {
  let out = "";
  const map: number[] = [];
  let pendingSpace = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? "";
    if (/\s/.test(char)) {
      pendingSpace = out.length > 0;
      continue;
    }
    if (pendingSpace) {
      out += " ";
      map.push(index - 1);
      pendingSpace = false;
    }
    out += normalise(char) || char.toLowerCase();
    map.push(index);
  }
  return { text: out, map };
}

/** Finds a quote in the documents, preferring the document and page it cites. */
export function locateQuote(
  documents: ExtractedDocument[],
  quote: string,
  hint: { documentId?: string; page?: number } = {},
): Located | undefined {
  const needle = normalise(quote).replace(/^["'.,;:\s]+|["'.,;:\s]+$/g, "");
  if (needle.length < 3) return undefined;

  const ordered = [...documents].sort(
    (a, b) => Number(b.id === hint.documentId) - Number(a.id === hint.documentId),
  );
  for (const document of ordered) {
    const pages = [...document.textByPage].sort(
      (a, b) => Number(b.page === hint.page) - Number(a.page === hint.page),
    );
    for (const page of pages) {
      const haystack = normaliseWithMap(page.text);
      const at = haystack.text.indexOf(needle);
      if (at === -1) continue;
      const start = haystack.map[at] ?? 0;
      const end = (haystack.map[at + needle.length - 1] ?? start) + 1;
      return {
        documentId: document.id,
        filename: document.canonicalName || document.filename,
        page: page.page,
        quote: page.text.slice(start, end).replace(/\s+/g, " ").trim(),
      };
    }
  }
  return undefined;
}

export type GroundingReport = {
  /** Quotes the model cited that exist in the documents. */
  grounded: number;
  /** Quotes that could not be found and were removed. */
  dropped: number;
  /** Fields sent back for review because none of their quotes were real. */
  downgraded: string[];
  /** Fields the model left out that the deterministic reader supplied. */
  filled: string[];
};

function groundField<T extends InferredField>(
  field: T,
  documents: ExtractedDocument[],
  report: GroundingReport,
): T {
  const evidence: EvidenceRef[] = [];
  for (const item of field.evidence) {
    const located = locateQuote(documents, item.quote, item);
    if (!located) {
      report.dropped += 1;
      continue;
    }
    report.grounded += 1;
    evidence.push({ ...item, ...located, source: "llm" });
  }

  const hadEvidence = field.evidence.length > 0;
  if (hadEvidence && evidence.length === 0 && field.status === "inferred") {
    report.downgraded.push(field.key);
    return {
      ...field,
      evidence,
      status: "needs_review",
      requiresConfirmation: true,
      explanation:
        `${field.explanation ?? ""} The quoted text could not be found in your document, so please check this value yourself.`.trim(),
    };
  }
  return { ...field, evidence };
}

const PEOPLE_KEYS = new Set([
  "participant",
  "participantEmail",
  "participantPhone",
  "participantAmbiguity",
]);

/**
 * Checks a model's extraction against the documents and completes it with the
 * deterministic reader's findings.
 */
export function groundInference(
  model: DocumentFactExtraction,
  documents: ExtractedDocument[],
  reader: ReadResult,
): { inference: DocumentFactExtraction; report: GroundingReport } {
  const report: GroundingReport = { grounded: 0, dropped: 0, downgraded: [], filled: [] };
  const ground = <T extends InferredField>(field: T) =>
    groundField(field, documents, report);
  const fill = <T>(key: string, value: T | undefined, fallback: T | undefined) => {
    if (value !== undefined) return value;
    if (fallback !== undefined) report.filled.push(key);
    return fallback;
  };

  // Country: an ISO code or nothing. A value the booking logic cannot use is
  // not silently kept.
  let countryOfUse = ground(model.countryOfUse);
  const code =
    typeof countryOfUse.value === "string"
      ? countryCodeFromText(countryOfUse.value)
      : undefined;
  const options = [
    ...new Set(
      (countryOfUse.options ?? []).flatMap((option) => countryCodeFromText(option) ?? []),
    ),
  ];
  if (countryOfUse.status === "conflict" && options.length >= 2) {
    // Two candidates the person can choose between.
    countryOfUse = {
      ...countryOfUse,
      value: code && options.includes(code) ? code : options[0]!,
      options,
    };
  } else if (
    (!code || countryOfUse.status === "conflict") &&
    reader.countryOfUse.status === "conflict"
  ) {
    // The model saw no single country or named no candidates; the reader
    // found two receiving authorities, which is the more useful question.
    report.filled.push("countryOfUse");
    countryOfUse = reader.countryOfUse;
  } else if (code) {
    countryOfUse = { ...countryOfUse, value: code, options: undefined };
  } else if (countryOfUse.status !== "missing") {
    countryOfUse = {
      ...countryOfUse,
      value: "",
      status: "missing",
      requiresConfirmation: true,
    };
  } else {
    countryOfUse = { ...countryOfUse, value: "" };
  }
  countryOfUse = { ...countryOfUse, key: "countryOfUse", requiresConfirmation: true };

  // Products: only keys that exist in the catalogue; the companion-document
  // rule is the reader's, because it depends on which files were uploaded.
  const modelProduct = model.products.find(
    (field) =>
      field.key === "recommendedProduct" &&
      typeof field.value === "string" &&
      productByKey(field.value),
  );
  const readerProduct = reader.products.find(
    (field) => field.key === "recommendedProduct",
  );
  const product = fill(
    "recommendedProduct",
    modelProduct && ground(modelProduct),
    readerProduct,
  );
  const companion =
    product?.value === "nie_number_application"
      ? reader.products.find((field) => field.key === "requiredCompanionDocument")
      : undefined;

  const people: InferredField[] = [];
  for (const key of PEOPLE_KEYS) {
    const fromModel = model.people.find(
      (field) => field.key === key && field.value !== "",
    );
    const fromReader = reader.people.find((field) => field.key === key);
    const chosen = fill(key, fromModel && ground(fromModel), fromReader);
    if (!chosen) continue;
    // The booking takes a phone number as digits with a leading plus.
    people.push(
      key === "participantPhone" && typeof chosen.value === "string"
        ? { ...chosen, value: chosen.value.replace(/[^\d+]/g, "") }
        : chosen,
    );
  }

  const inference: DocumentFactExtraction = {
    persona: "upload",
    documents,
    countryOfUse: countryOfUse as InferredField<string>,
    products: [product, companion].filter((field): field is InferredField =>
      Boolean(field),
    ),
    people,
    billingAddress: fill(
      "billingAddress",
      model.billingAddress && ground(model.billingAddress),
      reader.billingAddress,
    ),
    shippingAddress: fill(
      "shippingAddress",
      model.shippingAddress && ground(model.shippingAddress),
      reader.shippingAddress,
    ),
    hardCopy: fill("hardCopy", model.hardCopy && ground(model.hardCopy), reader.hardCopy),
    apostille: fill(
      "apostille",
      model.apostille && ground(model.apostille),
      reader.apostille,
    ),
    uncertainties: [
      ...new Set([...(model.uncertainties ?? []), ...reader.uncertainties]),
    ],
    documentKinds: reader.documentKinds,
  };

  return { inference, report };
}
