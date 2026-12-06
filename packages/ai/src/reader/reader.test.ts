import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { ExtractedDocument, InferredField } from "@notarity-lens/shared";
import { extractPdfFiles } from "../testing/extract-pdf.js";
import { readDocuments, type ReadResult } from "./reader.js";

const repoRoot = resolve(import.meta.dirname, "../../../..");
const samples = resolve(repoRoot, "apps/web/public/samples");

async function readSample(sample: string, ...filenames: string[]) {
  return readDocuments(
    await extractPdfFiles(filenames.map((filename) => resolve(samples, sample, filename))),
  );
}

function person(result: ReadResult, key: string) {
  return result.people.find((field) => field.key === key);
}

function product(result: ReadResult, key: string) {
  return result.products.find((field) => field.key === key);
}

function quotes(field: InferredField | undefined) {
  return (field?.evidence ?? []).map((item) => item.quote);
}

function textDocument(text: string, id = "doc-1"): ExtractedDocument {
  return {
    id,
    filename: `${id}.pdf`,
    canonicalName: `${id}.pdf`,
    mimeType: "application/pdf",
    size: text.length,
    textByPage: [{ page: 1, text }],
    extractionStatus: "extracted",
  };
}

/** Every quote must be findable in the page it cites, or highlights break. */
function expectGrounded(result: ReadResult) {
  const fields = [
    result.countryOfUse,
    ...result.products,
    ...result.people,
    result.billingAddress,
    result.shippingAddress,
    result.apostille,
    result.hardCopy,
  ].filter((field): field is InferredField => Boolean(field));

  for (const field of fields) {
    for (const evidence of field.evidence) {
      const document = result.documents.find((item) => item.id === evidence.documentId);
      const page = document?.textByPage.find((item) => item.page === evidence.page);
      expect(page, `${field.key}: page for "${evidence.quote}"`).toBeDefined();
      expect(page?.text.replace(/\s+/g, " ")).toContain(evidence.quote);
    }
  }
}

describe("reader: Spanish NIE application from New York (Joshua)", async () => {
  const result = await readSample(
    "joshua",
    "nie-power-of-attorney-joshua-timms.pdf",
    "nie-personal-details-joshua-timms.pdf",
  );

  it("proposes Spain as country of use and asks for confirmation", () => {
    expect(result.countryOfUse.value).toBe("ES");
    expect(result.countryOfUse.status).toBe("needs_review");
    expect(quotes(result.countryOfUse)).toContain("Spanish tax authorities");
  });

  it("keeps the United States as the home country, not the country of use", () => {
    expect(result.billingAddress?.value).toBe("350 5th Avenue, New York, NY 10118, USA");
    expect(result.countryOfUse.explanation).toContain("United States is where you live");
  });

  it("recognises both documents and the companion form", () => {
    expect(result.documentKinds).toEqual({
      "doc-1": "nie_application",
      "doc-2": "nie_personal_data",
    });
    expect(product(result, "recommendedProduct")?.value).toBe("nie_number_application");
    expect(product(result, "requiredCompanionDocument")?.status).toBe("inferred");
  });

  it("reads the signer and contact details across both documents", () => {
    expect(person(result, "participant")?.value).toBe("Joshua Timms");
    expect(person(result, "participantEmail")?.value).toBe("joshua.timms@example.com");
    expect(person(result, "participantPhone")?.value).toBe("+12125550174");
    expect(person(result, "participantAmbiguity")).toBeUndefined();
  });

  it("suggests shipping the original to the representative in Barcelona", () => {
    expect(result.apostille?.value).toBe(true);
    expect(result.hardCopy?.value).toBe(true);
    expect(result.hardCopy?.status).toBe("needs_review");
    expect(result.shippingAddress?.value).toBe("Carrer de Mallorca 401, 08013 Barcelona, Spain");
    expect(result.shippingAddress?.status).toBe("needs_review");
  });

  it("cites only text that is really on the cited page", () => expectGrounded(result));
});

describe("reader: other sample cases", () => {
  it("reads a Lithuanian shareholder power of attorney and reports the missing email", async () => {
    const result = await readSample("robert", "special-power-of-attorney-robert-stevens.pdf");
    expect(result.countryOfUse.value).toBe("LT");
    expect(product(result, "recommendedProduct")?.value).toBe("signature_notarisation");
    expect(person(result, "participant")?.value).toBe("Robert Stevens");
    // The agent is named in the same shape as the principal but does not sign.
    expect(person(result, "participantAmbiguity")).toBeUndefined();
    expect(person(result, "participantEmail")).toBeUndefined();
    expect(result.billingAddress?.value).toBe(
      "Savanorių pr. 120, Kaunas, 44148, Kauno apskr., Lithuania",
    );
    expect(result.hardCopy?.value).toBe(false);
    expect(result.uncertainties.join(" ")).toContain("email");
    expectGrounded(result);
  });

  it("reads bilingual FlexCo articles and finds the second signer", async () => {
    const result = await readSample("elizabeth", "gesellschaftsvertrag-midgley-tech-eu-flexco.pdf");
    expect(result.countryOfUse.value).toBe("AT");
    expect(product(result, "recommendedProduct")?.value).toBe("flexco_incorporation");
    expect(person(result, "participant")?.value).toBe("Elizabeth Anne Midgley");
    expect(person(result, "participantAmbiguity")?.value).toBe("Sophie Gruber");
    expect(person(result, "participantAmbiguity")?.status).toBe("needs_review");
    expect(person(result, "participantPhone")).toBeUndefined();
    expect(result.billingAddress?.value).toBe("14 Finsbury Square, London EC2A 1HP, United Kingdom");
    expectGrounded(result);
  });

  it("accepts an explicit country of use and explicit 'not needed' statements", async () => {
    const result = await readSample("amara", "signature-specimen-amara-okafor.pdf");
    expect(result.countryOfUse.value).toBe("DE");
    expect(result.countryOfUse.status).toBe("inferred");
    expect(result.apostille?.value).toBe(false);
    expect(result.hardCopy?.value).toBe(false);
    expect(result.billingAddress?.value).toBe("Prinsengracht 263, 1016 GV Amsterdam, Netherlands");
    expect(result.uncertainties).toEqual([]);
    expectGrounded(result);
  });

  it("does not guess a country of use from a home address", async () => {
    const result = await readSample("noah", "affidavit-of-single-status-noah-chen.pdf");
    expect(result.countryOfUse.status).toBe("missing");
    expect(result.countryOfUse.value).toBe("");
    expect(result.countryOfUse.explanation).toContain("Canada");
    expect(result.billingAddress?.value).toBe("88 Harbour Street, Toronto, ON M5J 2G2, Canada");
    expectGrounded(result);
  });

  it("flags two receiving authorities in different countries as a conflict", async () => {
    const result = await readSample("sofia", "authorisation-letter-sofia-rossi.pdf");
    expect(result.countryOfUse.status).toBe("conflict");
    expect(quotes(result.countryOfUse).join(" | ")).toContain("Italian tax authorities");
    expect(quotes(result.countryOfUse).join(" | ")).toContain("Madrid, Spain");
    expectGrounded(result);
  });

  it("notices that the NIE companion form was not uploaded", async () => {
    const result = await readSample("kenji", "nie-power-of-attorney-kenji-tanaka.pdf");
    expect(product(result, "recommendedProduct")?.value).toBe("nie_number_application");
    expect(product(result, "requiredCompanionDocument")?.status).toBe("missing");
    expect(result.shippingAddress?.value).toBe("Calle Colón 10, 46004 Valencia, Spain");
    expectGrounded(result);
  });
});

describe("reader: edge cases", () => {
  it("reports unreadable files instead of inventing facts", () => {
    const result = readDocuments([{ ...textDocument(""), extractionStatus: "failed" }]);
    expect(result.countryOfUse.status).toBe("missing");
    expect(result.products).toEqual([]);
    expect(result.people).toEqual([]);
    expect(result.uncertainties[0]).toContain("No text could be read");
  });

  it("does not treat nationality, birthplace or document language as place of use", () => {
    const result = readDocuments([
      textDocument(
        "DECLARATION\nI, Marta Kowalska, of Polish nationality, born in Warsaw, residing at " +
          "12 Rue de Rivoli, 75001 Paris, France, declare that the above is true. " +
          "The German version of this declaration shall prevail.",
      ),
    ]);
    expect(result.countryOfUse.status).toBe("missing");
    expect(result.billingAddress?.value).toBe("12 Rue de Rivoli, 75001 Paris, France");
  });

  it("does not read amounts as phone numbers", () => {
    const result = readDocuments([
      textDocument("I, Anna Berg, residing at Storgatan 1, 111 23 Stockholm, Sweden, owe EUR 7,000. 3.2.2 applies."),
    ]);
    expect(result.people.find((field) => field.key === "participantPhone")).toBeUndefined();
  });

  it("treats a document that says the country is not stated as missing", () => {
    const result = readDocuments([
      textDocument(
        "AFFIDAVIT\nName: Noah Chen\nCountry where this notarised document will be used: not stated\n",
      ),
    ]);
    expect(result.countryOfUse.status).toBe("missing");
    expect(result.countryOfUse.evidence).toHaveLength(1);
  });
});

const reference = resolve(repoRoot, "_context/notarity-reference-materials/personas");

// The challenge's own reference PDFs are not part of the public repository.
// Where a checkout has them, the reader must handle them too.
describe.skipIf(!existsSync(reference))("reader: private reference documents", () => {
  it("reads the reference NIE document set", async () => {
    const result = readDocuments(
      await extractPdfFiles([
        resolve(reference, "joshua/documents/nie-application-demo-joshua_timms.pdf"),
        resolve(reference, "joshua/documents/nie_personal_details-joshuatimms.pdf"),
      ]),
    );
    expect(result.countryOfUse.value).toBe("ES");
    expect(product(result, "recommendedProduct")?.value).toBe("nie_number_application");
    expect(product(result, "requiredCompanionDocument")?.status).toBe("inferred");
    expect(person(result, "participant")?.value).toBe("Joshua Timms");
    expect(person(result, "participantAmbiguity")).toBeUndefined();
    expect(result.billingAddress?.value).toBe("350 5th Avenue, New York, NY 10118, USA");
    expectGrounded(result);
  });

  it("reads the reference power of attorney and FlexCo deed", async () => {
    const robert = readDocuments(
      await extractPdfFiles([resolve(reference, "robert/documents/Robert_Stevens_sample_case.pdf")]),
    );
    expect(robert.countryOfUse.value).toBe("LT");
    expect(person(robert, "participant")?.value).toBe("Robert Stevens");

    const elizabeth = readDocuments(
      await extractPdfFiles([
        resolve(reference, "elizabeth/documents/Gesellschaftsvertrag_Midgley_Tech_EU_FlexCo.pdf"),
      ]),
    );
    expect(elizabeth.countryOfUse.value).toBe("AT");
    expect(product(elizabeth, "recommendedProduct")?.value).toBe("flexco_incorporation");
    expect(person(elizabeth, "participantAmbiguity")?.value).toBe("Sophie Gruber");
  });
});
