import {
  AppointmentPayloadSchema,
  bookingFormFixture,
  countryCodeFromText,
  parseAddress,
  NOTARITY_DRAFT_ID,
  NOTARITY_ORIGIN,
  productByKey,
  productFixtures,
  type AppointmentPayload,
  type BookingForm,
  type DocumentFactExtraction,
  type ExtractedDocument,
  type InferredField,
  type NotarityProductSelection,
  type ProductFixture,
} from "@notarity-lens/shared";
import { resolveRoute, type BookingRoute } from "./form-resolver.js";

/**
 * Turns confirmed facts into a Notarity appointment request.
 *
 * This is the deterministic half of Lens. The reader (rules or a language
 * model) only proposes facts; everything Notarity-specific is decided here by
 * walking the booking form: which products a country offers, which product
 * the form adds by itself, which timeslot label applies, which per-product
 * toggles exist. No id, price or payload field ever comes from a model.
 */

export type DraftBlocker = {
  /** Key of the inferred field the person has to fix. */
  field: string;
  message: string;
};

export type BookingDraft = {
  payload?: AppointmentPayload;
  blockers: DraftBlocker[];
  warnings: string[];
  route?: BookingRoute;
};

export type DraftOptions = {
  timeslotId?: string;
  /** Emails of further signers who join the appointment. */
  additionalParticipants?: string[];
  expressShipping?: boolean;
  timezone?: string;
  form?: BookingForm;
  catalog?: ProductFixture[];
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function allFields(inference: DocumentFactExtraction): InferredField[] {
  return [
    inference.countryOfUse,
    ...inference.products,
    ...inference.people,
    inference.billingAddress,
    inference.shippingAddress,
    inference.hardCopy,
    inference.apostille,
  ].filter((item): item is InferredField => Boolean(item));
}

function fieldOf(inference: DocumentFactExtraction, key: string) {
  return allFields(inference).find((item) => item.key === key);
}

function textValue(inference: DocumentFactExtraction, key: string) {
  const value = fieldOf(inference, key)?.value;
  return typeof value === "string" ? value.trim() : "";
}

export function splitName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return { firstName: parts[0] ?? "", lastName: "" };
  return { firstName: parts.slice(0, -1).join(" "), lastName: parts.at(-1) ?? "" };
}

function filenameOf(document: ExtractedDocument) {
  return (document.canonicalName || document.filename).trim();
}

/**
 * Decides which uploaded file belongs to which product. `products[].files`
 * must name exactly the files sent in the multipart request, so every file is
 * listed once and under one product only.
 */
function filesForProducts(
  products: ProductFixture[],
  inference: DocumentFactExtraction,
): Map<string, string[]> {
  const files = new Map<string, string[]>(products.map((product) => [product.id, []]));
  const main = products[0];
  if (!main) return files;

  for (const document of inference.documents) {
    const kind = inference.documentKinds?.[document.id];
    const companion = products.find(
      (product) =>
        product.key === "nie_personal_data" &&
        (kind === "nie_personal_data" ||
          (kind === undefined && /personal|details|datos/i.test(document.filename))),
    );
    const target = companion ?? main;
    if (!target.showFileUpload) continue;
    files.get(target.id)?.push(filenameOf(document));
  }
  return files;
}

function productSelection(
  product: ProductFixture,
  files: string[],
  wantsApostille: boolean,
): NotarityProductSelection {
  return {
    id: product.id,
    // Honour the product's own toggles: forced, offered, or not applicable.
    apostille: product.apostilleRequired ? true : product.showApostille ? wantsApostille : null,
    userInput: "",
    documentsNotReadyYet: product.fileUploadRequired && files.length === 0,
    needHelpDrafting: false,
    proofOfRepresentation: product.showProofOfRepresentation ? false : null,
    files,
  };
}

export function buildDraft(
  inference: DocumentFactExtraction,
  options: DraftOptions = {},
): BookingDraft {
  const blockers: DraftBlocker[] = [];
  const warnings: string[] = [];
  const form = options.form ?? bookingFormFixture;
  const catalog = options.catalog ?? productFixtures;

  // --- country of use ------------------------------------------------------
  const countryField = inference.countryOfUse;
  const country =
    typeof countryField.value === "string" ? countryCodeFromText(countryField.value) : undefined;
  if (!country || countryField.status === "missing") {
    blockers.push({
      field: "countryOfUse",
      message: "Choose the country of use.",
    });
  } else if (countryField.status === "conflict") {
    blockers.push({
      field: "countryOfUse",
      message: "Choose one country of use.",
    });
  }

  // --- product route -------------------------------------------------------
  const routeKey = textValue(inference, "recommendedProduct");
  const wanted = routeKey ? (productByKey(routeKey) ?? catalog.find((p) => p.key === routeKey)) : undefined;
  let route: BookingRoute | undefined;
  if (!wanted) {
    blockers.push({
      field: "recommendedProduct",
      message: "Choose a notarisation.",
    });
  }
  if (country) {
    route = resolveRoute(country, wanted?.id, form, catalog);
    if (wanted && !route.offered) {
      const offered = route.availableProducts.map((product) => product.title).join(", ");
      blockers.push({
        field: "recommendedProduct",
        message: `${wanted.title} is not offered for this country. Available: ${offered || "nothing"}.`,
      });
    }
  }

  // --- people --------------------------------------------------------------
  const name = textValue(inference, "participant");
  const email = textValue(inference, "participantEmail");
  const phone = textValue(inference, "participantPhone");
  if (!name || !splitName(name).lastName) {
    blockers.push({ field: "participant", message: "Add the signer's name." });
  }
  if (!EMAIL.test(email)) {
    blockers.push({
      field: "participantEmail",
      // A typed but unusable address is named as such, not as missing.
      message: email
        ? "This email address looks incomplete. Use the form name@example.com."
        : "Add the signer's email.",
    });
  }
  if (!phone) {
    blockers.push({ field: "participantPhone", message: "Add a phone number." });
  } else if (phone.replace(/\D/g, "").length < 6) {
    blockers.push({
      field: "participantPhone",
      message: "This phone number looks too short. Include the country code.",
    });
  }

  // --- billing -------------------------------------------------------------
  const billing = parseAddress(inference.billingAddress?.value);
  if (!billing.address || !billing.city || !billing.countryCode) {
    blockers.push({
      field: "billingAddress",
      message: "Add a home address: street, city and country.",
    });
  }

  // --- hard copy and shipping ---------------------------------------------
  const wantsHardCopy = inference.hardCopy?.value === true;
  const hardCopyPossible = route?.products.some((product) => product.hardCopySupported) ?? false;
  if (wantsHardCopy && route?.offered && !hardCopyPossible) {
    warnings.push("This notarisation is digital only, so no hard copy is shipped.");
  }
  const hardCopy = wantsHardCopy && hardCopyPossible;
  const shipping = parseAddress(inference.shippingAddress?.value);
  if (hardCopy && (!shipping.address || !shipping.city || !shipping.countryCode)) {
    blockers.push({
      field: "shippingAddress",
      message: "Add a delivery address: street, city and country.",
    });
  }

  if (blockers.length || !country || !route?.offered) {
    return { blockers, warnings, route };
  }

  // --- assemble ------------------------------------------------------------
  const files = filesForProducts(route.products, inference);
  const wantsApostille = inference.apostille?.value === true;
  const products = route.products.map((product) =>
    productSelection(product, files.get(product.id) ?? [], wantsApostille),
  );
  for (const selection of products) {
    if (!selection.documentsNotReadyYet) continue;
    const title = route.products.find((product) => product.id === selection.id)?.title;
    warnings.push(`${title} still needs its document. You can hand it in after booking.`);
  }

  const { firstName, lastName } = splitName(name);
  const person = { firstName, lastName, business: false, email, phoneNumber: phone };
  const participants = [
    { email, client: true, supervisor: false },
    ...(options.additionalParticipants ?? [])
      .map((value) => value.trim())
      .filter((value) => EMAIL.test(value) && value.toLowerCase() !== email.toLowerCase())
      .map((value) => ({ email: value, client: false, supervisor: false })),
  ];

  const payload: AppointmentPayload = {
    _bookingForm: form.id,
    language: "en",
    origin: NOTARITY_ORIGIN,
    hardCopy: { expressShipping: hardCopy && options.expressShipping === true, hardCopy },
    newsletter: false,
    mode: "debug",
    _appointmentRequestDraft: NOTARITY_DRAFT_ID,
    destinationCountry: country,
    products,
    participants,
    timeslots: options.timeslotId ? [options.timeslotId] : [],
    instantNotarisationSupported: route.products.every(
      (product) => product.instantNotarisationSupported,
    ),
    instant: false,
    timezone: options.timezone ?? "Europe/Vienna",
    billingDetails: {
      ...person,
      address: billing.address,
      zipCode: billing.zipCode,
      city: billing.city,
      stateProvince: billing.stateProvince,
      countryCode: billing.countryCode ?? country,
    },
    contactDetails: { contactDetailsSameAsBillingDetails: true, ...person },
    shippingDetails: hardCopy
      ? {
          shippingDetailsSameAsBillingDetails: false,
          ...person,
          address: shipping.address,
          zipCode: shipping.zipCode,
          city: shipping.city,
          stateProvince: shipping.stateProvince,
          countryCode: shipping.countryCode ?? country,
        }
      : undefined,
    preferredNotary: "",
  };

  const parsed = AppointmentPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      blockers: [
        {
          field: parsed.error.issues[0]?.path[0]?.toString() ?? "payload",
          message: `The booking is not valid yet: ${parsed.error.issues[0]?.message ?? "unknown problem"}.`,
        },
      ],
      warnings,
      route,
    };
  }

  return { payload: parsed.data, blockers, warnings, route };
}

/**
 * Last check before a submit: the things a priced draft can still lack.
 * `multipartFilenames` are the names of the files that will be sent.
 */
export function submissionProblems(payload: AppointmentPayload, multipartFilenames: string[]) {
  const problems: string[] = [];
  if (!payload.timeslots.length) problems.push("Choose an appointment time.");
  if (payload.confirmedPrice === undefined) problems.push("The price has not been confirmed.");
  const sent = new Set(multipartFilenames);
  const listed = payload.products.flatMap((product) => product.files);
  const missing = listed.filter((filename) => !sent.has(filename));
  if (missing.length) {
    problems.push(`These files are named in the booking but not attached: ${missing.join(", ")}.`);
  }
  if (new Set(listed).size !== listed.length) {
    problems.push("A file is attached to more than one product.");
  }
  return problems;
}
