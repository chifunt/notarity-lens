import { readDocuments } from "@notarity-lens/ai";
import {
  confirmedPriceFromLines,
  mockTimeslots,
  priceLinesForPayload,
  submissionProblems,
} from "@notarity-lens/notarity";
import type {
  DocumentFactExtraction,
  ExtractedDocument as SharedDocument,
} from "@notarity-lens/shared";
import type {
  AppointmentPayload,
  EngineInfo,
  PriceResponse,
  ReaderInfo,
  SubmitResponse,
  Timeslot,
} from "./types";

/**
 * Where the pipeline's outside calls go.
 *
 * Lens runs in two shapes with the same screens:
 *
 * - **browser**: everything happens on the device. The deterministic reader
 *   reads the PDFs, the bundled price list and calendar stand in for
 *   Notarity, and a booking is a demo booking. The documents never leave the
 *   browser. This is also what the app falls back to without an API.
 * - **api**: the Hono API does the reading (optionally with a language
 *   model), pricing, timeslots and submit, and can talk to Notarity staging.
 *   The hosted demo uses it for the model reader.
 */
export type Runtime = {
  engine: EngineInfo;
  infer(
    documents: SharedDocument[],
  ): Promise<{ inference: DocumentFactExtraction; reader: ReaderInfo }>;
  price(payload: AppointmentPayload): Promise<PriceResponse>;
  timeslots(timeslotLabel: string): Promise<Timeslot[]>;
  submit(payload: AppointmentPayload, filenames: string[]): Promise<SubmitResponse>;
};

export const browserRuntime: Runtime = {
  engine: { runtime: "browser", reader: { kind: "rules" }, notarity: "offline" },

  async infer(documents) {
    return { inference: readDocuments(documents), reader: { kind: "rules" } };
  },

  async price(payload) {
    const lines = priceLinesForPayload(payload);
    return { lines, confirmedPrice: confirmedPriceFromLines(lines), source: "offline" };
  },

  async timeslots(timeslotLabel) {
    return mockTimeslots({ timeslotLabel });
  },

  async submit(payload, filenames) {
    const problems = submissionProblems(payload, filenames);
    if (problems.length) throw new Error(problems.join(" "));
    return {
      ok: true,
      id: `demo_${Date.now().toString(36)}`,
      mode: "demo",
      payload,
    };
  },
};

async function errorMessage(response: Response) {
  try {
    const body = (await response.json()) as { error?: unknown };
    if (typeof body.error === "string" && body.error.trim()) return body.error;
  } catch {
    // Not JSON: fall through to the status text.
  }
  return `The server answered ${response.status}.`;
}

async function request<T>(base: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  if (!response.ok) throw new Error(await errorMessage(response));
  return response.json() as Promise<T>;
}

type Health = { ok: true; reader?: ReaderInfo; notarity?: "offline" | "live" };

function apiRuntime(base: string, health: Health): Runtime {
  const post = <T>(path: string, body: unknown) =>
    request<T>(base, path, { method: "POST", body: JSON.stringify(body) });

  return {
    engine: {
      runtime: "api",
      reader: health.reader ?? { kind: "rules" },
      notarity: health.notarity ?? "offline",
    },
    infer: (documents) => post("/api/infer", { documents }),
    price: (payload) => post("/api/price", payload),
    timeslots: (timeslotLabel) =>
      request(base, `/api/timeslots?label=${encodeURIComponent(timeslotLabel)}`),
    submit: (payload, filenames) => post("/api/submit", { payload, filenames }),
  };
}

let resolved: Promise<Runtime> | undefined;

/**
 * Picks the runtime once per page load. With no API configured, or an API
 * that does not answer quickly, the browser runtime is used, so the demo
 * works from static hosting.
 */
export function resolveRuntime(): Promise<Runtime> {
  resolved ??= (async () => {
    const base = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
    if (!base) return browserRuntime;
    try {
      const health = await request<Health>(base, "/health", {
        signal: AbortSignal.timeout(2500),
      });
      return health.ok ? apiRuntime(base, health) : browserRuntime;
    } catch {
      return browserRuntime;
    }
  })();
  return resolved;
}

/** For tests: run the pipeline against a given runtime. */
export function useRuntimeForTests(runtime: Runtime | undefined) {
  resolved = runtime ? Promise.resolve(runtime) : undefined;
}
