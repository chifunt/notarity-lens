import { describe, expect, it } from "vitest";
import {
  AppointmentPayloadSchema,
  ELIZABETH_FLEXCO_PRODUCT_ID,
  JOSHUA_NIE_APPLICATION_PRODUCT_ID,
  JOSHUA_NIE_PERSONAL_DATA_PRODUCT_ID,
  NOTARITY_BOOKING_FORM_ID,
  ROBERT_POWER_OF_ATTORNEY_PRODUCT_ID,
  type DocumentFactExtraction,
  type ExtractedDocument,
  type InferredField,
} from "@notarity-lens/shared";
import { buildDraft, splitName, submissionProblems } from "./draft.js";
import { confirmedPriceFromLines, priceLinesForPayload } from "./price.js";
import { mockTimeslots } from "./timeslots.js";

function document(id: string, filename: string): ExtractedDocument {
  return {
    id,
    filename,
    canonicalName: filename,
    mimeType: "application/pdf",
    size: 1,
    textByPage: [],
    extractionStatus: "extracted",
  };
}

function field(key: string, value: unknown, status: InferredField["status"] = "confirmed") {
  return { key, label: key, value, status, evidence: [], requiresConfirmation: false } as InferredField;
}

const joshuaDocuments = [
  document("doc-1", "nie-power-of-attorney.pdf"),
  document("doc-2", "nie-personal-details.pdf"),
];

function joshua(overrides: Partial<DocumentFactExtraction> = {}): DocumentFactExtraction {
  return {
    documents: joshuaDocuments,
    documentKinds: { "doc-1": "nie_application", "doc-2": "nie_personal_data" },
    countryOfUse: field("countryOfUse", "ES"),
    products: [
      field("recommendedProduct", "nie_number_application"),
      field("requiredCompanionDocument", "nie_personal_data"),
    ],
    people: [
      field("participant", "Joshua Timms"),
      field("participantEmail", "joshua.timms@example.com"),
      field("participantPhone", "+12125550174"),
    ],
    billingAddress: field("billingAddress", "350 5th Avenue, New York, NY 10118, USA"),
    shippingAddress: field("shippingAddress", "Carrer de Mallorca 401, 08013 Barcelona, Spain"),
    hardCopy: field("hardCopy", true),
    apostille: field("apostille", true),
    uncertainties: [],
    ...overrides,
  };
}

describe("buildDraft: the reference NIE booking", () => {
  const draft = buildDraft(joshua(), { timeslotId: "slot_1" });
  const payload = draft.payload;

  it("builds a valid appointment request with no blockers", () => {
    expect(draft.blockers).toEqual([]);
    expect(AppointmentPayloadSchema.safeParse(payload).success).toBe(true);
  });

  it("matches Notarity's documented payload for this case", () => {
    expect(payload).toMatchObject({
      _bookingForm: NOTARITY_BOOKING_FORM_ID,
      language: "en",
      mode: "debug",
      destinationCountry: "ES",
      hardCopy: { hardCopy: true, expressShipping: false },
      products: [
        {
          id: JOSHUA_NIE_APPLICATION_PRODUCT_ID,
          apostille: true,
          documentsNotReadyYet: false,
          proofOfRepresentation: null,
          files: ["nie-power-of-attorney.pdf"],
        },
        {
          id: JOSHUA_NIE_PERSONAL_DATA_PRODUCT_ID,
          apostille: null,
          documentsNotReadyYet: false,
          proofOfRepresentation: null,
          files: ["nie-personal-details.pdf"],
        },
      ],
      participants: [{ email: "joshua.timms@example.com", client: true, supervisor: false }],
      timeslots: ["slot_1"],
      instant: false,
      timezone: "Europe/Vienna",
      billingDetails: {
        firstName: "Joshua",
        lastName: "Timms",
        business: false,
        phoneNumber: "+12125550174",
        address: "350 5th Avenue",
        zipCode: "10118",
        city: "New York",
        stateProvince: "NY",
        countryCode: "US",
      },
      contactDetails: { contactDetailsSameAsBillingDetails: true, firstName: "Joshua" },
      shippingDetails: {
        shippingDetailsSameAsBillingDetails: false,
        address: "Carrer de Mallorca 401",
        zipCode: "08013",
        city: "Barcelona",
        countryCode: "ES",
      },
    });
  });

  it("prices to the documented EUR 580", () => {
    const lines = priceLinesForPayload(payload!);
    expect(lines.map((line) => [line.name, line.net])).toEqual([
      ["NIE number application", 55000],
      ["NIE Personal Data", 0],
      ["Hard Copy (including shipping)", 3000],
    ]);
    expect(confirmedPriceFromLines(lines)).toBe(580);
  });

  it("names every attached file exactly once", () => {
    const filenames = joshuaDocuments.map((item) => item.filename);
    expect(submissionProblems({ ...payload!, confirmedPrice: 580 }, filenames)).toEqual([]);
    expect(submissionProblems({ ...payload!, confirmedPrice: 580 }, [filenames[0]!])).toEqual([
      "These files are named in the booking but not attached: nie-personal-details.pdf.",
    ]);
  });
});

describe("buildDraft: what blocks a booking", () => {
  it("blocks on a missing or conflicting country of use", () => {
    const missing = buildDraft(joshua({ countryOfUse: field("countryOfUse", "", "missing") }));
    expect(missing.payload).toBeUndefined();
    expect(missing.blockers.map((blocker) => blocker.field)).toEqual(["countryOfUse"]);

    const conflict = buildDraft(joshua({ countryOfUse: field("countryOfUse", "ES", "conflict") }));
    expect(conflict.blockers[0]?.field).toBe("countryOfUse");
  });

  it("accepts a country the person typed by name", () => {
    expect(buildDraft(joshua({ countryOfUse: field("countryOfUse", "Spain", "edited") })).payload
      ?.destinationCountry).toBe("ES");
  });

  it("lists each missing contact detail separately", () => {
    const draft = buildDraft(joshua({ people: [field("participant", "Joshua Timms")] }));
    expect(draft.blockers.map((blocker) => blocker.field)).toEqual([
      "participantEmail",
      "participantPhone",
    ]);
  });

  it("tells a typed but unusable email or phone apart from a missing one", () => {
    const draft = buildDraft(
      joshua({
        people: [
          field("participant", "Joshua Timms"),
          field("participantEmail", "joshua.timms@example"),
          field("participantPhone", "12-34"),
        ],
      }),
    );
    expect(draft.payload).toBeUndefined();
    expect(draft.blockers).toEqual([
      { field: "participantEmail", message: expect.stringMatching(/looks incomplete/) },
      { field: "participantPhone", message: expect.stringMatching(/looks too short/) },
    ]);
  });

  it("asks for a full delivery address when a hard copy is wanted", () => {
    const draft = buildDraft(joshua({ shippingAddress: field("shippingAddress", "Barcelona, Spain") }));
    expect(draft.blockers.map((blocker) => blocker.field)).toEqual(["shippingAddress"]);
  });

  it("refuses a product the country does not offer and says what is offered", () => {
    const draft = buildDraft(joshua({ countryOfUse: field("countryOfUse", "DE") }));
    expect(draft.payload).toBeUndefined();
    expect(draft.blockers[0]?.field).toBe("recommendedProduct");
    expect(draft.blockers[0]?.message).toContain("Signature notarisation");
  });
});

describe("buildDraft: other routes", () => {
  const base = {
    documents: [document("doc-1", "poa.pdf")],
    people: [
      field("participant", "Robert Stevens"),
      field("participantEmail", "robert@example.com"),
      field("participantPhone", "+37060000000"),
    ],
    billingAddress: field("billingAddress", "Savanorių pr. 120, Kaunas, 44148, Kauno apskr., Lithuania"),
    uncertainties: [],
  };

  it("builds a signature notarisation without hard copy or shipping", () => {
    const draft = buildDraft({
      ...base,
      countryOfUse: field("countryOfUse", "LT"),
      products: [field("recommendedProduct", "signature_notarisation")],
      hardCopy: field("hardCopy", false),
      apostille: field("apostille", false),
    });
    expect(draft.blockers).toEqual([]);
    expect(draft.payload?.products).toEqual([
      {
        id: ROBERT_POWER_OF_ATTORNEY_PRODUCT_ID,
        apostille: false,
        userInput: "",
        documentsNotReadyYet: false,
        needHelpDrafting: false,
        proofOfRepresentation: false,
        files: ["poa.pdf"],
      },
    ]);
    expect(draft.payload?.shippingDetails).toBeUndefined();
    expect(draft.payload?.billingDetails).toMatchObject({
      address: "Savanorių pr. 120",
      zipCode: "44148",
      city: "Kaunas",
      stateProvince: "Kauno apskr.",
      countryCode: "LT",
    });
    expect(confirmedPriceFromLines(priceLinesForPayload(draft.payload!))).toBe(120);
  });

  it("adds co-signers as participants and drops a hard copy the product cannot ship", () => {
    const draft = buildDraft(
      {
        ...base,
        countryOfUse: field("countryOfUse", "AT"),
        products: [field("recommendedProduct", "flexco_incorporation")],
        hardCopy: field("hardCopy", true),
        shippingAddress: field("shippingAddress", "Mariahilfer Straße 88, 1070 Wien, Austria"),
      },
      { additionalParticipants: ["sophie@example.com", "not-an-email", "ROBERT@example.com"] },
    );
    expect(draft.payload?.products[0]?.id).toBe(ELIZABETH_FLEXCO_PRODUCT_ID);
    expect(draft.payload?.products[0]?.apostille).toBeNull();
    expect(draft.payload?.participants).toEqual([
      { email: "robert@example.com", client: true, supervisor: false },
      { email: "sophie@example.com", client: false, supervisor: false },
    ]);
    expect(draft.payload?.hardCopy.hardCopy).toBe(false);
    expect(draft.warnings.join(" ")).toContain("digital only");
  });

  it("marks the NIE companion as not ready when its form was not uploaded", () => {
    const draft = buildDraft(
      joshua({
        documents: [joshuaDocuments[0]!],
        documentKinds: { "doc-1": "nie_application" },
      }),
    );
    expect(draft.payload?.products[1]).toMatchObject({
      id: JOSHUA_NIE_PERSONAL_DATA_PRODUCT_ID,
      documentsNotReadyYet: true,
      files: [],
    });
    expect(draft.warnings.join(" ")).toContain("NIE Personal Data");
  });
});

describe("helpers", () => {
  it("splits names on the last word", () => {
    expect(splitName("Elizabeth Anne Midgley")).toEqual({ firstName: "Elizabeth Anne", lastName: "Midgley" });
    expect(splitName("Cher")).toEqual({ firstName: "Cher", lastName: "" });
  });

  it("offers timeslots only on working days after today, with stable ids", () => {
    const from = new Date("2026-12-04T10:00:00Z"); // a Friday
    const slots = mockTimeslots({ timeslotLabel: "label", from });
    const days = [...new Set(slots.map((slot) => slot.startTime.slice(0, 10)))];
    expect(days).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"]);
    expect(mockTimeslots({ timeslotLabel: "label", from }).map((slot) => slot.id)).toEqual(
      slots.map((slot) => slot.id),
    );
    expect(new Set(slots.map((slot) => slot.id)).size).toBe(slots.length);
  });
});
