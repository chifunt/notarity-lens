import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { extractPdfFiles } from "@notarity-lens/ai/testing";
import { unresolvedFields } from "./edits";
import { browserRuntime, useRuntimeForTests } from "./runtime";
import { sampleCases } from "./samples";
import { configureStoreForTests, useLensStore } from "./store";

const samples = resolve(import.meta.dirname, "../../../public/samples");

// The store reads PDFs through pdf.js in the browser; here the same reader
// package extracts the same sample files from disk.
const file = (name: string) => new File(["%PDF"], name, { type: "application/pdf" });
const fromSample = (sample: string) => async (files: File[]) =>
  extractPdfFiles(files.map((item) => resolve(samples, sample, item.name)));

const state = () => useLensStore.getState();

beforeEach(() => {
  useRuntimeForTests(browserRuntime);
  state().reset();
});

describe("lens store: reading to booking, in the browser runtime", () => {
  it("reads the Joshua documents into a priced draft with nothing blocking", async () => {
    configureStoreForTests({ extractor: fromSample("joshua") });
    const ok = await state().uploadDocuments([
      file("nie-power-of-attorney-joshua-timms.pdf"),
      file("nie-personal-details-joshua-timms.pdf"),
    ]);

    expect(ok).toBe(true);
    expect(state().analysisStage).toBe("ready");
    expect(state().engine).toMatchObject({
      runtime: "browser",
      reader: { kind: "rules" },
    });
    expect(state().blockers).toEqual([]);
    expect(state().price).toMatchObject({ confirmedPrice: 580, source: "offline" });
    expect(state().fixture?.payload?.destinationCountry).toBe("ES");
    expect(state().route?.autoAddedProductIds).toHaveLength(1);
  });

  it("reads in the browser when the person chooses the rules, even with a model on offer", async () => {
    const sent: unknown[] = [];
    useRuntimeForTests({
      ...browserRuntime,
      engine: {
        runtime: "api",
        reader: { kind: "llm", model: "test-model" },
        notarity: "offline",
      },
      infer: async (documents) => {
        sent.push(documents);
        return {
          ...(await browserRuntime.infer(documents)),
          reader: { kind: "llm", model: "test-model" },
        };
      },
    });
    configureStoreForTests({ extractor: fromSample("amara") });
    const files = sampleCases.find((sample) => sample.id === "amara")!.files.map(file);

    await state().connect();
    expect(state().model).toBe("test-model");

    state().setReaderChoice("rules");
    await state().uploadDocuments(files);
    expect(sent).toHaveLength(0);
    expect(state().engine.reader.kind).toBe("rules");

    state().setReaderChoice("model");
    await state().uploadDocuments(files);
    expect(sent).toHaveLength(1);
    expect(state().engine.reader).toMatchObject({ kind: "llm", model: "test-model" });
  });

  it("will not create a booking until the person has confirmed and picked a time", async () => {
    configureStoreForTests({ extractor: fromSample("joshua") });
    await state().uploadDocuments([
      file("nie-power-of-attorney-joshua-timms.pdf"),
      file("nie-personal-details-joshua-timms.pdf"),
    ]);

    expect(await state().submitBooking()).toBe(false);

    await state().confirmFields(
      unresolvedFields(state().fixture!.inference).map((item) => item.key),
    );
    expect(await state().submitBooking()).toBe(false);
    expect(state().error).toContain("Choose an appointment time");

    await state().loadTimeslots();
    await state().selectSlot(state().timeslots[0]!);
    expect(state().fixture?.payload?.timeslots).toEqual([state().timeslots[0]!.id]);

    expect(await state().submitBooking()).toBe(true);
    expect(state().submitResult).toMatchObject({ ok: true, mode: "demo" });
    expect(state().submitResult?.payload.confirmedPrice).toBe(580);
  });

  it("keeps the payload away until missing facts are supplied, then rebuilds and reprices", async () => {
    configureStoreForTests({ extractor: fromSample("robert") });
    await state().uploadDocuments([file("special-power-of-attorney-robert-stevens.pdf")]);

    expect(state().fixture?.payload).toBeUndefined();
    expect(state().price).toBeNull();
    expect(state().blockers.map((blocker) => blocker.field)).toEqual([
      "participantEmail",
      "participantPhone",
    ]);

    await state().saveField({ key: "participantEmail", value: "robert@example.com" });
    await state().saveField({ key: "participantPhone", value: "+370 600 12345" });
    expect(state().blockers).toEqual([]);
    expect(state().price?.confirmedPrice).toBe(120);

    await state().saveField({ key: "apostille", value: true });
    expect(state().price?.confirmedPrice).toBe(210);
  });

  it("drops the chosen time when a new country changes the calendar", async () => {
    configureStoreForTests({ extractor: fromSample("amara") });
    await state().uploadDocuments([file("signature-specimen-amara-okafor.pdf")]);
    await state().loadTimeslots();
    await state().selectSlot(state().timeslots[0]!);
    expect(state().selectedSlot).not.toBeNull();

    // Austria uses its own timeslot label and offers different products.
    await state().saveField({ key: "countryOfUse", value: "Austria" });
    expect(state().selectedSlot).toBeNull();
    expect(state().timeslots).toEqual([]);
    expect(state().blockers[0]?.message).toContain("not offered for this country");
  });

  it("reports a file without readable text instead of producing a draft", async () => {
    configureStoreForTests({
      extractor: async (files) =>
        files.map((item, index) => ({
          id: `doc-${index}`,
          filename: item.name,
          canonicalName: item.name,
          mimeType: "application/pdf",
          size: 4,
          textByPage: [],
          extractionStatus: "failed",
        })),
    });
    expect(await state().uploadDocuments([file("scan.pdf")])).toBe(false);
    expect(state().fixture).toBeNull();
    expect(state().loading).toBe(false);
    expect(state().error).toContain("No text could be read");
  });

  it("clears everything on reset", async () => {
    configureStoreForTests({ extractor: fromSample("amara") });
    await state().uploadDocuments([file("signature-specimen-amara-okafor.pdf")]);
    state().reset();
    expect(state()).toMatchObject({
      fixture: null,
      price: null,
      analysisStage: "idle",
      blockers: [],
    });
  });
});
