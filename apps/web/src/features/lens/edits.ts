import { countryCodeFromText, productByKey } from "@notarity-lens/shared";
import type { DocumentFactExtraction, FieldStatus, InferredField } from "./types";

/**
 * What the person can change, and what a change implies.
 *
 * Edits never touch the booking payload directly. They change the facts, and
 * the payload is rebuilt from the facts through the booking form, so a
 * corrected country or product can never leave a stale id or price behind.
 */

export type FieldEdit = { key: string; value: string | boolean };

const LABELS: Record<string, string> = {
  apostille: "Apostille",
  billingAddress: "Billing/home address",
  countryOfUse: "Country of use",
  hardCopy: "Hard copy",
  participant: "Participant",
  participantAmbiguity: "Other signers",
  participantEmail: "Participant email",
  participantPhone: "Phone number",
  recommendedProduct: "Recommended product",
  requiredCompanionDocument: "Required companion document",
  shippingAddress: "Shipping address",
};

const PEOPLE_KEYS = new Set([
  "participant",
  "participantEmail",
  "participantPhone",
  "participantAmbiguity",
]);

export function allFields(inference: DocumentFactExtraction): InferredField[] {
  return [
    inference.countryOfUse,
    ...inference.products,
    ...inference.people,
    inference.billingAddress,
    inference.shippingAddress,
    inference.apostille,
    inference.hardCopy,
  ].filter((field): field is InferredField => Boolean(field));
}

export function fieldByKey(inference: DocumentFactExtraction, key: string) {
  return allFields(inference).find((field) => field.key === key);
}

function normalise(edit: FieldEdit) {
  if (typeof edit.value === "boolean") return edit.value;
  const value = edit.value.trim();
  if (edit.key === "countryOfUse") return countryCodeFromText(value) ?? value;
  if (edit.key === "participantPhone") return value.replace(/[ ()./-]/g, "");
  return value;
}

function editedField(edit: FieldEdit, existing: InferredField | undefined): InferredField {
  return {
    key: edit.key,
    label: existing?.label ?? LABELS[edit.key] ?? edit.key,
    value: normalise(edit),
    status: "edited",
    confidence: undefined,
    // The quotes stay visible: they are what the person overruled.
    evidence: existing?.evidence ?? [],
    explanation: existing?.evidence.length
      ? "You changed the value Lens read from the document."
      : "You added this because the documents do not state it.",
    requiresConfirmation: false,
  };
}

function upsert(fields: InferredField[], field: InferredField) {
  return fields.some((item) => item.key === field.key)
    ? fields.map((item) => (item.key === field.key ? field : item))
    : [...fields, field];
}

/** The companion-document rule follows the product, not the other way round. */
function withProductRules(inference: DocumentFactExtraction): DocumentFactExtraction {
  const product = fieldByKey(inference, "recommendedProduct")?.value;
  const withoutCompanion = inference.products.filter(
    (field) => field.key !== "requiredCompanionDocument",
  );

  if (product !== "nie_number_application") {
    return { ...inference, products: withoutCompanion };
  }

  const existing = inference.products.find((field) => field.key === "requiredCompanionDocument");
  const uploaded = Object.values(inference.documentKinds ?? {}).includes("nie_personal_data");
  const companion: InferredField =
    existing ??
    ({
      key: "requiredCompanionDocument",
      label: LABELS.requiredCompanionDocument,
      value: "nie_personal_data",
      status: uploaded ? "inferred" : "missing",
      evidence: [],
      explanation: uploaded
        ? "An NIE application always needs the NIE Personal Data form, which is among your documents."
        : "An NIE application always needs the NIE Personal Data form, and it is not among the uploaded documents. You can still book and hand it in later.",
      requiresConfirmation: !uploaded,
    } as InferredField);

  const required = productByKey("nie_number_application")?.apostilleRequired ?? false;
  return {
    ...inference,
    products: [...withoutCompanion, companion],
    apostille:
      required && inference.apostille?.value !== true
        ? ({
            key: "apostille",
            label: LABELS.apostille,
            value: true,
            status: "inferred",
            evidence: [],
            explanation: "The NIE number application always includes an apostille.",
            requiresConfirmation: false,
          } as InferredField)
        : inference.apostille,
  };
}

export function applyEdit(inference: DocumentFactExtraction, edit: FieldEdit): DocumentFactExtraction {
  const field = editedField(edit, fieldByKey(inference, edit.key));

  if (edit.key === "countryOfUse") return { ...inference, countryOfUse: field };
  if (edit.key === "recommendedProduct") {
    return withProductRules({ ...inference, products: upsert(inference.products, field) });
  }
  if (edit.key === "requiredCompanionDocument") {
    return { ...inference, products: upsert(inference.products, field) };
  }
  if (PEOPLE_KEYS.has(edit.key)) return { ...inference, people: upsert(inference.people, field) };
  if (edit.key === "billingAddress") return { ...inference, billingAddress: field };
  if (edit.key === "shippingAddress") return { ...inference, shippingAddress: field };
  if (edit.key === "apostille") return { ...inference, apostille: field };
  if (edit.key === "hardCopy") {
    // Turning the hard copy on makes the delivery address a required question.
    const needsAddress = edit.value === true && !inference.shippingAddress;
    return {
      ...inference,
      hardCopy: field,
      shippingAddress: needsAddress
        ? ({
            key: "shippingAddress",
            label: LABELS.shippingAddress,
            value: "",
            status: "missing",
            evidence: [],
            explanation: "Tell us where the paper original should be shipped.",
            requiresConfirmation: true,
          } as InferredField)
        : inference.shippingAddress,
    };
  }
  return inference;
}

/** Sets the status of the named fields, leaving empty ones untouched. */
export function setStatus(
  inference: DocumentFactExtraction,
  keys: string[],
  status: FieldStatus,
): DocumentFactExtraction {
  const wanted = new Set(keys);
  const update = <T extends InferredField | undefined>(field: T): T => {
    if (!field || !wanted.has(field.key)) return field;
    // An empty value cannot be confirmed: there is nothing to agree to.
    if (status === "confirmed" && (field.value === "" || field.value === undefined)) return field;
    return { ...field, status };
  };
  return {
    ...inference,
    countryOfUse: update(inference.countryOfUse),
    products: inference.products.map(update),
    people: inference.people.map(update),
    billingAddress: update(inference.billingAddress),
    shippingAddress: update(inference.shippingAddress),
    apostille: update(inference.apostille),
    hardCopy: update(inference.hardCopy),
  };
}

const RESOLVED = new Set<FieldStatus>(["confirmed", "edited", "not_applicable"]);
const ALWAYS_CONFIRMED = new Set(["countryOfUse", "recommendedProduct"]);

/**
 * Fields the person still has to look at before a booking can be created:
 * the two that decide the route, plus anything the reader was not sure of.
 */
export function unresolvedFields(inference: DocumentFactExtraction) {
  return allFields(inference).filter(
    (field) =>
      (ALWAYS_CONFIRMED.has(field.key) || field.requiresConfirmation) &&
      !RESOLVED.has(field.status),
  );
}
