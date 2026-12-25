import { describe, expect, it } from "vitest";
import { citations, citedFor, focusCitations } from "./evidence";
import type { DocumentFactExtraction, EvidenceRef, InferredField } from "./types";

const quote = (id: string, documentId: string, page: number, text: string): EvidenceRef => ({
  id,
  documentId,
  filename: `${documentId}.pdf`,
  page,
  quote: text,
  source: "rule",
});

function field(key: string, value: unknown, evidence: EvidenceRef[]): InferredField {
  return { key, label: key, value, status: "inferred", evidence, requiresConfirmation: false };
}

const address = quote("e-address", "doc-1", 1, "350 5th Avenue, New York, NY 10118, USA");
const inference: DocumentFactExtraction = {
  documents: [],
  countryOfUse: field("countryOfUse", "ES", [
    quote("e-email-page", "doc-2", 1, "DATOS DEL EXTRANJERO"),
    quote("e-tax", "doc-1", 1, "Spanish tax authorities"),
  ]),
  products: [field("recommendedProduct", "nie_number_application", [quote("e-tax", "doc-1", 1, "Spanish tax authorities")])],
  people: [field("participantEmail", "joshua.timms@example.com", [quote("e-email", "doc-2", 1, "joshua.timms@example.com")])],
  billingAddress: field("billingAddress", address.quote, [address]),
  shippingAddress: field("shippingAddress", address.quote, [address]),
  uncertainties: [],
};

describe("citations", () => {
  it("lists each passage once, with every fact that cites it", () => {
    const all = citations(inference);
    expect(all.map((item) => item.id)).toEqual(["e-email-page", "e-tax", "e-email", "e-address"]);
    expect(all.find((item) => item.id === "e-tax")?.fieldKeys).toEqual(["countryOfUse", "recommendedProduct"]);
  });

  it("names the facts a passage backs", () => {
    const shared = citations(inference).find((item) => item.id === "e-address")!;
    expect(citedFor(shared)).toBe("Home address and Delivery address");
  });
});

describe("focusCitations", () => {
  it("keeps only the step's passages, in document then page order", () => {
    const focus = focusCitations(citations(inference), ["countryOfUse"], ["doc-1", "doc-2"]);
    expect(focus.map((item) => item.id)).toEqual(["e-tax", "e-email-page"]);
  });

  it("is empty for a step whose facts cite nothing", () => {
    expect(focusCitations(citations(inference), ["participantPhone"], ["doc-1"])).toEqual([]);
  });
});

describe("one passage, several facts", () => {
  it("names every fact quoting the same words, and steps through them once", () => {
    const twice: DocumentFactExtraction = {
      ...inference,
      products: [field("recommendedProduct", "nie_number_application", [quote("e-tax-2", "doc-1", 1, "Spanish tax authorities")])],
    };
    const all = citations(twice);
    expect(all.find((item) => item.id === "e-tax")?.fieldKeys).toEqual(["countryOfUse", "recommendedProduct"]);
    expect(all.find((item) => item.id === "e-tax-2")?.fieldKeys).toEqual(["countryOfUse", "recommendedProduct"]);
    const focus = focusCitations(all, ["countryOfUse", "recommendedProduct"], ["doc-1", "doc-2"]);
    expect(focus.filter((item) => item.quote === "Spanish tax authorities")).toHaveLength(1);
  });
});
