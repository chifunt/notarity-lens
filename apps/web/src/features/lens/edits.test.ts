import { describe, expect, it } from "vitest";
import type { DocumentFactExtraction, InferredField } from "./types";
import { applyEdit, fieldByKey, setStatus, unresolvedFields } from "./edits";

function field(key: string, value: unknown, extra: Partial<InferredField> = {}): InferredField {
  return { key, label: key, value, status: "inferred", evidence: [], requiresConfirmation: false, ...extra };
}

const base: DocumentFactExtraction = {
  documents: [],
  documentKinds: { "doc-1": "power_of_attorney" },
  countryOfUse: field("countryOfUse", "LT", { status: "needs_review", requiresConfirmation: true }),
  products: [field("recommendedProduct", "signature_notarisation")],
  people: [field("participant", "Robert Stevens")],
  hardCopy: field("hardCopy", false),
  apostille: field("apostille", false),
  uncertainties: [],
};

describe("applyEdit", () => {
  it("stores a typed country as its ISO code and marks it edited", () => {
    const next = applyEdit(base, { key: "countryOfUse", value: "germany" });
    expect(next.countryOfUse.value).toBe("DE");
    expect(next.countryOfUse.status).toBe("edited");
  });

  it("adds facts the documents did not contain", () => {
    const next = applyEdit(base, { key: "participantPhone", value: "+370 (600) 123-45" });
    expect(fieldByKey(next, "participantPhone")).toMatchObject({
      value: "+37060012345",
      status: "edited",
      label: "Phone",
    });
  });

  it("brings the companion document and the apostille along with the NIE product", () => {
    const next = applyEdit(base, { key: "recommendedProduct", value: "nie_number_application" });
    expect(fieldByKey(next, "requiredCompanionDocument")).toMatchObject({
      value: "nie_personal_data",
      status: "missing",
      requiresConfirmation: true,
    });
    expect(next.apostille?.value).toBe(true);

    const back = applyEdit(next, { key: "recommendedProduct", value: "signature_notarisation" });
    expect(fieldByKey(back, "requiredCompanionDocument")).toBeUndefined();
  });

  it("calls picking one of two named countries a choice, and anything else a change", () => {
    const evidence = [{ id: "e1", documentId: "doc-1", filename: "a.pdf", quote: "Italian tax authorities", source: "rule" as const }];
    const conflict = {
      ...base,
      countryOfUse: field("countryOfUse", "", { status: "conflict", options: ["ES", "IT"], evidence }),
    };
    expect(applyEdit(conflict, { key: "countryOfUse", value: "IT" }).countryOfUse.explanation).toMatch(/chose/);
    expect(applyEdit(conflict, { key: "countryOfUse", value: "France" }).countryOfUse.explanation).toBe(
      "You changed what Lens read.",
    );
  });

  it("asks for a delivery address when a hard copy is switched on", () => {
    const next = applyEdit(base, { key: "hardCopy", value: true });
    expect(next.shippingAddress).toMatchObject({ value: "", status: "missing" });
  });
});

describe("confirmation", () => {
  it("always requires the country and the product to be confirmed", () => {
    expect(unresolvedFields(base).map((item) => item.key)).toEqual(["countryOfUse", "recommendedProduct"]);
    const confirmed = setStatus(base, ["countryOfUse", "recommendedProduct"], "confirmed");
    expect(unresolvedFields(confirmed)).toEqual([]);
  });

  it("treats an edit as the person's own answer", () => {
    const edited = applyEdit(base, { key: "countryOfUse", value: "LT" });
    expect(unresolvedFields(edited).map((item) => item.key)).toEqual(["recommendedProduct"]);
  });

  it("does not confirm an empty value", () => {
    const missing = { ...base, countryOfUse: field("countryOfUse", "", { status: "missing" }) };
    expect(setStatus(missing, ["countryOfUse"], "confirmed").countryOfUse.status).toBe("missing");
  });
});
