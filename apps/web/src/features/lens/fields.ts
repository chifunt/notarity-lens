/**
 * How each fact is named, edited and where in the flow it is decided.
 * The one place the interface gets a fact's wording from.
 */
type FieldInput = "text" | "boolean" | "country" | "product" | "readonly";

export type StepPath = "/country" | "/notarisation" | "/appointment";

type FieldSpec = {
  label: string;
  input: FieldInput;
  step: StepPath;
  /** Button text while the fact is empty. */
  addLabel?: string;
  placeholder?: string;
  /** Shown when the documents say nothing about this fact. */
  whenAbsent?: string;
};

const address = "Street and number, postcode and city, country";

export const fieldSpecs: Record<string, FieldSpec> = {
  countryOfUse: {
    label: "Country of use",
    input: "country",
    step: "/country",
    addLabel: "Choose country",
  },
  recommendedProduct: {
    label: "Notarisation",
    input: "product",
    step: "/notarisation",
    addLabel: "Choose notarisation",
  },
  requiredCompanionDocument: {
    label: "Companion document",
    input: "readonly",
    step: "/notarisation",
  },
  apostille: { label: "Apostille", input: "boolean", step: "/notarisation" },
  hardCopy: { label: "Hard copy", input: "boolean", step: "/notarisation" },
  shippingAddress: {
    label: "Delivery address",
    input: "text",
    step: "/notarisation",
    addLabel: "Add address",
    placeholder: address,
  },
  participant: {
    label: "Signer",
    input: "text",
    step: "/appointment",
    addLabel: "Add name",
    placeholder: "Full name",
    whenAbsent: "No signer was found in the documents.",
  },
  participantEmail: {
    label: "Email",
    input: "text",
    step: "/appointment",
    addLabel: "Add email",
    placeholder: "name@example.com",
    whenAbsent: "Not in the documents. Notarity sends the invitation here.",
  },
  participantPhone: {
    label: "Phone",
    input: "text",
    step: "/appointment",
    addLabel: "Add phone",
    placeholder: "+43 660 1234567",
    whenAbsent: "Not in the documents.",
  },
  participantAmbiguity: { label: "Other signers", input: "readonly", step: "/appointment" },
  billingAddress: {
    label: "Home address",
    input: "text",
    step: "/appointment",
    addLabel: "Add address",
    placeholder: address,
    whenAbsent: "Not in the documents. Used for billing.",
  },
};

export function fieldLabel(key: string) {
  return fieldSpecs[key]?.label ?? key;
}
