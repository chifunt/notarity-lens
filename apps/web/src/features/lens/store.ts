import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  buildDraft,
  type BookingRoute,
  type DraftBlocker,
} from "@notarity-lens/notarity";
import { applyEdit, setStatus, unresolvedFields, type FieldEdit } from "./edits";
import { browserRuntime, resolveRuntime } from "./runtime";
import { sampleCases, sampleFileUrl } from "./samples";
import type {
  EngineInfo,
  ExtractedDocument,
  LensFixture,
  PriceResponse,
  ReaderInfo,
  SubmitResponse,
  Timeslot,
} from "./types";

export type AnalysisStage =
  | "idle"
  | "reading"
  | "inferring"
  | "drafting"
  | "pricing"
  | "ready";

type Extractor = (
  files: File[],
  previewUrlFor?: (file: File) => string | undefined,
) => Promise<ExtractedDocument[]>;

type LensStore = {
  fixture: LensFixture | null;
  engine: EngineInfo;
  /** The model the API offers, once known. Without one there is nothing to choose. */
  model: string | null;
  /** With "rules" the documents are read in the browser even when a model is available. */
  readerChoice: "model" | "rules";
  blockers: DraftBlocker[];
  warnings: string[];
  route: BookingRoute | null;
  price: PriceResponse | null;
  timeslots: Timeslot[];
  selectedSlot: Timeslot | null;
  additionalParticipants: string[];
  submitResult: SubmitResponse | null;
  analysisStage: AnalysisStage;
  loading: boolean;
  error: string | null;

  /** Finds out whether a model is available, before anything is read. */
  connect: () => Promise<void>;
  setReaderChoice: (choice: "model" | "rules") => void;
  loadSample: (sampleId: string) => Promise<boolean>;
  uploadDocuments: (files: File[]) => Promise<boolean>;
  saveField: (edit: FieldEdit) => Promise<void>;
  confirmFields: (keys: string[]) => Promise<void>;
  loadTimeslots: () => Promise<void>;
  selectSlot: (slot: Timeslot | null) => Promise<void>;
  setAdditionalParticipants: (emails: string[]) => Promise<void>;
  submitBooking: () => Promise<boolean>;
  reset: () => void;
};

const empty = {
  fixture: null,
  blockers: [],
  warnings: [],
  route: null,
  price: null,
  timeslots: [],
  selectedSlot: null,
  additionalParticipants: [],
  submitResult: null,
  analysisStage: "idle" as AnalysisStage,
  loading: false,
  error: null,
};

// Reading is instant in the browser. Each stage is held briefly so the person
// sees what happens to their documents instead of a flicker.
let stageDelayMs = 260;
const pause = () => new Promise((resolve) => setTimeout(resolve, stageDelayMs));

let extractor: Extractor | undefined;
let activeRun = 0;
let activeRefresh = 0;
const objectUrls = new Set<string>();

function releaseObjectUrls() {
  if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    objectUrls.forEach((url) => URL.revokeObjectURL(url));
  }
  objectUrls.clear();
}

async function extract(
  files: File[],
  previewUrlFor?: (file: File) => string | undefined,
) {
  // pdf.js needs a browser, so it is loaded only when documents are read.
  extractor ??= (await import("./pdf")).extractFiles;
  return extractor(files, previewUrlFor);
}

/** For tests: replace PDF extraction and skip the stage pauses. */
export function configureStoreForTests(options: {
  extractor?: Extractor;
  stageDelayMs?: number;
}) {
  extractor = options.extractor;
  stageDelayMs = options.stageDelayMs ?? 0;
}

export const useLensStore = create<LensStore>()(
  persist(
    (set, get) => {
      /**
       * Rebuilds the booking from the current facts: route and payload from
       * the booking form, then the price for that payload. Called after every
       * change, so what is on screen is never older than the facts.
       */
      const refresh = async () => {
        const state = get();
        if (!state.fixture) return;
        const refreshId = (activeRefresh += 1);
        const runtime = await resolveRuntime();

        const draft = buildDraft(state.fixture.inference, {
          timeslotId: state.selectedSlot?.id,
          additionalParticipants: state.additionalParticipants,
        });

        let price: PriceResponse | null = null;
        let error: string | null = null;
        if (draft.payload) {
          try {
            price = await runtime.price(draft.payload);
            draft.payload.confirmedPrice = price.confirmedPrice;
          } catch (cause) {
            error =
              `The price could not be loaded. ${cause instanceof Error ? cause.message : ""}`.trim();
          }
        }
        if (refreshId !== activeRefresh) return;

        const current = get().fixture;
        if (!current) return;
        const labelChanged = draft.route?.timeslotLabel !== get().route?.timeslotLabel;
        set({
          fixture: { ...current, payload: price ? draft.payload : undefined },
          blockers: draft.blockers,
          warnings: draft.warnings,
          route: draft.route ?? null,
          price,
          error,
          // Slots belong to a timeslot label; a new route needs new slots.
          ...(labelChanged ? { timeslots: [], selectedSlot: null } : {}),
        });
        if (labelChanged && get().selectedSlot === null && state.selectedSlot)
          await refresh();
      };

      const run = async (
        input: { id: string; name: string; scenario: string },
        loadFiles: () => Promise<{
          files: File[];
          previewUrlFor?: (file: File) => string | undefined;
        }>,
      ) => {
        const runId = (activeRun += 1);
        const current = () => runId === activeRun;
        releaseObjectUrls();
        (await import("./pdf").catch(() => undefined))?.forgetDocumentBytes();
        set({ ...empty, engine: get().engine, analysisStage: "reading", loading: true });

        try {
          const runtime = await resolveRuntime();
          const { files, previewUrlFor } = await loadFiles();
          const [documents] = await Promise.all([extract(files, previewUrlFor), pause()]);
          if (!current()) return false;
          if (documents.every((document) => document.extractionStatus === "failed")) {
            throw new Error(
              "No text could be read from these files. Scanned PDFs need OCR, which this demo does not have.",
            );
          }
          set({ engine: runtime.engine, analysisStage: "inferring" });

          // The text leaves the browser only for a model the person chose.
          const viaModel = get().readerChoice === "model" && runtime.engine.reader.kind === "llm";
          const { infer } = viaModel ? runtime : browserRuntime;
          const [{ inference, reader }] = await Promise.all([
            infer(documents.map(({ previewUrl: _previewUrl, ...document }) => document)),
            pause(),
          ]);
          if (!current()) return false;
          const engine: EngineInfo = { ...runtime.engine, reader: reader as ReaderInfo };
          set({
            engine,
            fixture: { ...input, documents, inference: { ...inference, documents } },
            analysisStage: "drafting",
          });

          await pause();
          if (!current()) return false;
          set({ analysisStage: "pricing" });
          await Promise.all([refresh(), pause()]);
          if (!current()) return false;

          set({ analysisStage: "ready", loading: false });
          return true;
        } catch (cause) {
          if (current()) {
            set({
              ...empty,
              engine: get().engine,
              error:
                cause instanceof Error
                  ? cause.message
                  : "The documents could not be read.",
            });
          }
          return false;
        }
      };

      const change = async (update: (fixture: LensFixture) => LensFixture) => {
        const fixture = get().fixture;
        if (!fixture) return;
        set({ fixture: update(fixture), submitResult: null });
        await refresh();
      };

      return {
        ...empty,
        engine: browserRuntime.engine,
        model: null,
        readerChoice: "model",

        connect: async () => {
          const { reader } = (await resolveRuntime()).engine;
          set({
            model: reader.kind === "llm" ? (reader.model ?? "A language model") : null,
          });
        },

        setReaderChoice: (readerChoice) => set({ readerChoice }),

        loadSample: (sampleId) => {
          const sample = sampleCases.find((item) => item.id === sampleId);
          if (!sample) {
            set({ error: "That sample does not exist." });
            return Promise.resolve(false);
          }
          return run(
            { id: sample.id, name: sample.name, scenario: sample.scenario },
            async () => {
              const urls = new Map<string, string>();
              const files = await Promise.all(
                sample.files.map(async (filename) => {
                  const url = sampleFileUrl(sample.id, filename);
                  const response = await fetch(url);
                  if (!response.ok)
                    throw new Error(
                      `The sample document ${filename} could not be loaded.`,
                    );
                  urls.set(filename, url);
                  return new File([await response.blob()], filename, {
                    type: "application/pdf",
                  });
                }),
              );
              return { files, previewUrlFor: (file) => urls.get(file.name) };
            },
          );
        },

        uploadDocuments: (files) => {
          if (!files.length) return Promise.resolve(false);
          return run(
            {
              id: "upload",
              name: "Your documents",
              scenario: `${files.length} uploaded PDF${files.length === 1 ? "" : "s"}`,
            },
            async () => ({
              files,
              previewUrlFor: (file) => {
                if (
                  typeof URL === "undefined" ||
                  typeof URL.createObjectURL !== "function"
                ) {
                  return undefined;
                }
                const url = URL.createObjectURL(file);
                objectUrls.add(url);
                return url;
              },
            }),
          );
        },

        saveField: (edit) =>
          change((fixture) => ({
            ...fixture,
            inference: applyEdit(fixture.inference, edit),
          })),

        confirmFields: (keys) =>
          change((fixture) => ({
            ...fixture,
            inference: setStatus(fixture.inference, keys, "confirmed"),
          })),

        loadTimeslots: async () => {
          const label = get().route?.timeslotLabel;
          if (!label) return;
          if (get().timeslots.some((slot) => slot._timeslotLabel === label)) return;
          try {
            const runtime = await resolveRuntime();
            const timeslots = await runtime.timeslots(label);
            if (get().route?.timeslotLabel === label) set({ timeslots });
          } catch (cause) {
            set({
              error:
                `Appointment times could not be loaded. ${cause instanceof Error ? cause.message : ""}`.trim(),
            });
          }
        },

        selectSlot: async (slot) => {
          set({ selectedSlot: slot, submitResult: null });
          await refresh();
        },

        setAdditionalParticipants: async (emails) => {
          set({ additionalParticipants: emails, submitResult: null });
          await refresh();
        },

        submitBooking: async () => {
          const { fixture, blockers } = get();
          if (
            !fixture?.payload ||
            blockers.length ||
            unresolvedFields(fixture.inference).length
          ) {
            set({ error: "Some details still need your attention." });
            return false;
          }
          set({ submitResult: null, loading: true, error: null });
          try {
            const runtime = await resolveRuntime();
            const filenames = fixture.documents.map(
              (document) => document.canonicalName || document.filename,
            );
            const submitResult = await runtime.submit(fixture.payload, filenames);
            set({ submitResult, loading: false });
            return true;
          } catch (cause) {
            set({
              error:
                cause instanceof Error
                  ? cause.message
                  : "The booking could not be created.",
              loading: false,
            });
            return false;
          }
        },

        reset: () => {
          activeRun += 1;
          activeRefresh += 1;
          releaseObjectUrls();
          set({ ...empty });
        },
      };
    },
    {
      name: "notarity-lens-draft-v3",
      storage: createJSONStorage(() => sessionStorage),
      // Only a finished reading survives a reload; a run in progress restarts.
      partialize: (state) => ({
        readerChoice: state.readerChoice,
        ...(state.analysisStage === "ready" && state.fixture
          ? {
              fixture: state.fixture,
              engine: state.engine,
              blockers: state.blockers,
              warnings: state.warnings,
              route: state.route,
              price: state.price,
              timeslots: state.timeslots,
              selectedSlot: state.selectedSlot,
              additionalParticipants: state.additionalParticipants,
              submitResult: state.submitResult,
              analysisStage: state.analysisStage,
            }
          : {}),
      }),
    },
  ),
);
