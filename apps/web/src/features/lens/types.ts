import type {
  AppointmentPayload,
  DocumentFactExtraction,
  ExtractedDocument as SharedExtractedDocument,
  PriceLine,
} from "@notarity-lens/shared";
import type { GroundingReport } from "@notarity-lens/ai";

export type {
  AppointmentPayload,
  DocumentFactExtraction,
  EvidenceRef,
  FieldStatus,
  InferredField,
  PriceLine,
  ProductFixture,
  Timeslot,
} from "@notarity-lens/shared";

/** A document in the browser: the extracted text plus where its PDF can be shown from. */
export type ExtractedDocument = SharedExtractedDocument & {
  previewUrl?: string;
};

/** One booking being prepared: a sample case or the person's own upload. */
export type LensFixture = {
  id: string;
  name: string;
  scenario: string;
  documents: ExtractedDocument[];
  inference: DocumentFactExtraction;
  /** Present once every blocker is resolved. */
  payload?: AppointmentPayload;
};

export type PriceResponse = {
  lines: PriceLine[];
  confirmedPrice: number;
  /** "offline": the bundled price list; "live": Notarity's pricing endpoint. */
  source: "offline" | "live";
};

export type SubmitResponse = {
  ok: boolean;
  id: string;
  mode: "demo" | "live";
  payload: AppointmentPayload;
};

/** Who read the documents, shown in the header so the demo never overclaims. */
export type ReaderInfo = {
  kind: "rules" | "llm";
  model?: string;
  warning?: string;
  grounding?: GroundingReport;
};

export type EngineInfo = {
  /** Where the pipeline runs. */
  runtime: "browser" | "api";
  reader: ReaderInfo;
  notarity: "offline" | "live";
};
