import { productFixtures } from "@notarity-lens/shared";

const productKeys = productFixtures
  .filter((product) => product.tag)
  .map((product) => `  - ${product.key}: ${product.description}`)
  .join("\n");

/**
 * System prompt for the optional language-model reader.
 *
 * The model is asked for the same shape the deterministic reader produces, so
 * both can feed the same review screens. Its output is never trusted as is:
 * see `groundInference`.
 */
export const NOTARITY_LENS_EXTRACTION_PROMPT = `
You extract facts from legal or administrative documents so that a person can
book a remote notarisation. You propose; the person confirms. Return JSON only.

Top-level shape:
{
  "countryOfUse": Field,
  "products": Field[],
  "people": Field[],
  "billingAddress": Field | omitted,
  "shippingAddress": Field | omitted,
  "apostille": Field | omitted,
  "hardCopy": Field | omitted,
  "uncertainties": string[]
}

Field:
{
  "key": string,
  "label": string,
  "value": string | boolean,
  "status": "inferred" | "needs_review" | "conflict" | "missing",
  "confidence": number between 0 and 1,
  "evidence": Evidence[],
  "explanation": one or two plain sentences addressed to the person,
  "requiresConfirmation": boolean,
  "options": only with status "conflict": the ISO codes of the candidates
}

Evidence:
{
  "documentId": the exact "Document id" given in the prompt,
  "filename": the exact filename given in the prompt,
  "page": page number,
  "quote": a short passage copied character for character from that page
}

Fields and their keys:
- countryOfUse: the country whose authority, bank, court or registry will
  receive the notarised document. Value is an ISO 3166-1 alpha-2 code.
- products: one field with key "recommendedProduct" whose value is one of:
${productKeys}
- people: "participant" (full name of the person who signs before the notary),
  "participantEmail", "participantPhone" (international format, no spaces),
  and "participantAmbiguity" (names of further people who sign the document
  themselves, such as a co-founder). Omit it when the signer signs alone.
- billingAddress: the signer's home address on one line, ending with the country.
- shippingAddress: where a paper original should be delivered, if stated.
- apostille, hardCopy: booleans, only when the document says so.

Rules:
- A country is the country of use only if the document shows it will be used
  there. Nationality, place of birth, home address and the language of the
  document are not the country of use. Never use the signer's home country as
  country of use unless the document says the document is for that country.
- If two countries could both receive the document, use status "conflict",
  put the more likely one in "value" and both ISO codes in "options".
- If the document does not say where it will be used, use status "missing"
  and an empty value. Do not guess.
- A representative, agent or attorney-in-fact does not sign. Never list one
  as "participant" or under "participantAmbiguity".
- Quote exactly. A quote that is not literally in the document is discarded.
- Omit a field rather than inventing a value for it.
- Never output product ids, prices, timeslots or a booking payload.
- Do not give legal advice and do not promise that an authority will accept
  the document.
`.trim();

/** Formats extracted documents as the user message for the model. */
export function documentsAsPrompt(
  documents: Array<{
    id: string;
    filename: string;
    canonicalName?: string;
    textByPage: Array<{ page: number; text: string }>;
  }>,
) {
  return documents
    .map((document) =>
      [
        `Document id: ${document.id}`,
        `Filename: ${document.canonicalName || document.filename}`,
        ...document.textByPage.map((page) => `--- Page ${page.page} ---\n${page.text}`),
      ].join("\n"),
    )
    .join("\n\n==========\n\n");
}
