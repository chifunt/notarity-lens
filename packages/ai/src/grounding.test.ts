import { describe, expect, it } from "vitest";
import type {
  DocumentFactExtraction,
  ExtractedDocument,
  InferredField,
} from "@notarity-lens/shared";
import { groundInference, locateQuote } from "./grounding.js";
import { readDocuments } from "./reader/reader.js";

const documents: ExtractedDocument[] = [
  {
    id: "doc-1",
    filename: "poa.pdf",
    canonicalName: "poa.pdf",
    mimeType: "application/pdf",
    size: 1,
    extractionStatus: "extracted",
    textByPage: [
      {
        page: 1,
        text:
          "POWER OF ATTORNEY\nAppears\nJoshua Timms, of legal age, with domicile at 350 5th\n" +
          "Avenue, New York, NY 10118, USA (hereinafter, the “Grantor”), to obtain a Foreign\n" +
          "Identity Number (“NIE”) before the Spanish tax\nauthorities.\nEmail: joshua@example.com",
      },
    ],
  },
];

function field(
  key: string,
  value: unknown,
  quote: string | undefined,
  extra: Partial<InferredField> = {},
) {
  return {
    key,
    label: key,
    value,
    status: "inferred",
    evidence: quote
      ? [
          {
            id: `${key}-1`,
            documentId: "doc-1",
            filename: "poa.pdf",
            page: 1,
            quote,
            source: "llm",
          },
        ]
      : [],
    requiresConfirmation: false,
    ...extra,
  } as InferredField;
}

function modelOutput(
  overrides: Partial<DocumentFactExtraction> = {},
): DocumentFactExtraction {
  return {
    documents,
    countryOfUse: field("countryOfUse", "Spain", "Spanish tax authorities"),
    products: [
      field("recommendedProduct", "nie_number_application", "Foreign Identity Number"),
    ],
    people: [field("participant", "Joshua Timms", "Joshua Timms")],
    uncertainties: [],
    ...overrides,
  };
}

describe("locateQuote", () => {
  it("finds a quote across a line break and returns the text as printed", () => {
    const located = locateQuote(documents, "the spanish tax authorities");
    expect(located?.page).toBe(1);
    expect(located?.quote).toBe("the Spanish tax authorities");
  });

  it("ignores differences in quotation marks", () => {
    expect(locateQuote(documents, 'the "Grantor"')?.quote).toBe("the “Grantor");
  });

  it("rejects text that is not in the document", () => {
    expect(locateQuote(documents, "German commercial register")).toBeUndefined();
  });
});

describe("groundInference", () => {
  const reader = readDocuments(documents);

  it("keeps real quotes and normalises the country to an ISO code", () => {
    const { inference, report } = groundInference(modelOutput(), documents, reader);
    expect(inference.countryOfUse.value).toBe("ES");
    expect(inference.countryOfUse.evidence[0]?.quote).toBe("Spanish tax authorities");
    expect(report.dropped).toBe(0);
  });

  it("drops an invented quote and sends the field back for review", () => {
    const { inference, report } = groundInference(
      modelOutput({
        people: [field("participant", "John Smith", "Applicant: John Smith")],
      }),
      documents,
      reader,
    );
    const participant = inference.people.find((item) => item.key === "participant");
    expect(report.dropped).toBe(1);
    expect(report.downgraded).toEqual(["participant"]);
    expect(participant?.status).toBe("needs_review");
    expect(participant?.evidence).toEqual([]);
  });

  it("fills facts the model left out from the deterministic reader", () => {
    const { inference, report } = groundInference(modelOutput(), documents, reader);
    expect(inference.people.find((item) => item.key === "participantEmail")?.value).toBe(
      "joshua@example.com",
    );
    expect(inference.billingAddress?.value).toBe(
      "350 5th Avenue, New York, NY 10118, USA",
    );
    expect(report.filled).toContain("participantEmail");
    expect(report.filled).toContain("billingAddress");
  });

  it("refuses a product the catalogue does not have", () => {
    const { inference } = groundInference(
      modelOutput({
        products: [field("recommendedProduct", "apostille_express_deluxe", "NIE")],
      }),
      documents,
      reader,
    );
    expect(inference.products[0]?.value).toBe("nie_number_application");
  });

  it("does not keep a country it cannot resolve", () => {
    const { inference } = groundInference(
      modelOutput({
        countryOfUse: field("countryOfUse", "the European Union", "Spanish"),
      }),
      documents,
      reader,
    );
    expect(inference.countryOfUse.status).toBe("missing");
    expect(inference.countryOfUse.value).toBe("");
  });

  it("keeps a conflict as a choice between the candidates the model named", () => {
    const { inference } = groundInference(
      modelOutput({
        countryOfUse: field("countryOfUse", "Italy", "Spanish tax authorities", {
          status: "conflict",
          options: ["Spain", "IT", "Atlantis"],
        }),
      }),
      documents,
      reader,
    );
    expect(inference.countryOfUse).toMatchObject({
      value: "IT",
      status: "conflict",
      options: ["ES", "IT"],
    });
  });

  it("asks the reader's two-country question when the model names no country", () => {
    const conflict = {
      ...reader.countryOfUse,
      value: "ES",
      status: "conflict" as const,
      options: ["ES", "IT"],
    };
    const { inference, report } = groundInference(
      modelOutput({
        countryOfUse: field("countryOfUse", "", undefined, { status: "missing" }),
      }),
      documents,
      { ...reader, countryOfUse: conflict },
    );
    expect(inference.countryOfUse).toMatchObject({
      status: "conflict",
      options: ["ES", "IT"],
    });
    expect(report.filled).toContain("countryOfUse");
  });

  it("writes a phone number the way the booking takes it", () => {
    const { inference } = groundInference(
      modelOutput({
        people: [field("participantPhone", "+1 (212) 555-0174", undefined)],
      }),
      documents,
      reader,
    );
    expect(inference.people.find((item) => item.key === "participantPhone")?.value).toBe(
      "+12125550174",
    );
  });
});
