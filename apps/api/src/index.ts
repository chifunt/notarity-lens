import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import {
  confirmedPriceFromLines,
  mockTimeslots,
  priceLinesForPayload,
  submissionProblems,
} from "@notarity-lens/notarity";
import {
  AppointmentPayloadSchema,
  bookingFormFixture,
  ExtractedDocumentSchema,
  PriceLineSchema,
  productFixtures,
  TimeslotSchema,
} from "@notarity-lens/shared";
import type { ApiConfig } from "./config.js";
import { readWithConfig, type ModelCall } from "./reader.js";

const InferBody = z.object({
  documents: z.array(ExtractedDocumentSchema).min(1).max(10),
});
const SubmitBody = z.object({
  payload: AppointmentPayloadSchema,
  filenames: z.array(z.string()).default([]),
});

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

function notarityHeaders(notarity: NonNullable<ApiConfig["notarity"]>, json = false) {
  const headers: Record<string, string> = { accept: "application/json" };
  if (json) headers["content-type"] = "application/json";
  if (notarity.bearerToken) headers.authorization = `Bearer ${notarity.bearerToken}`;
  else if (notarity.basicAuth) {
    const { username, password } = notarity.basicAuth;
    headers.authorization = `Basic ${btoa(`${username}:${password}`)}`;
  }
  return headers;
}

/** Longest document set, in characters of text, that is sent to a model. */
const MODEL_TEXT_LIMIT = 60_000;

export type AppOptions = {
  config: ApiConfig;
  /**
   * Asked before each model call on a public deployment. When it answers
   * false the rule-based reader is used, so a limit never blocks a booking.
   */
  allowModel?: (request: Request) => Promise<boolean>;
  /** Replaces the model call and the outgoing HTTP client in tests. */
  modelCall?: ModelCall;
  fetch?: typeof fetch;
};

export function createApiApp(options: AppOptions) {
  const { config } = options;
  const http = options.fetch ?? fetch;
  const app = new Hono();

  app.use(
    "*",
    cors({
      // Any local dev port, plus origins named in WEB_ORIGINS.
      origin: (origin) =>
        LOCAL_ORIGIN.test(origin) || config.webOrigins.includes(origin) ? origin : null,
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["Content-Type"],
    }),
  );

  app.onError((error, c) => {
    console.error(error instanceof Error ? error.message : error);
    return c.json({ error: "Something went wrong on the server." }, 500);
  });

  app.get("/health", (c) =>
    c.json({
      ok: true,
      reader: config.llm ? { kind: "llm", model: config.llm.model } : { kind: "rules" },
      notarity: config.notarity ? "live" : "offline",
    }),
  );

  app.get("/api/booking-form", (c) => c.json(bookingFormFixture));
  app.get("/api/products", (c) => c.json(productFixtures));

  app.post("/api/infer", async (c) => {
    const body = InferBody.safeParse(await c.req.json().catch(() => undefined));
    if (!body.success)
      return c.json({ error: "Send between 1 and 10 extracted documents." }, 400);
    const { documents } = body.data;

    let held: string | undefined;
    if (config.llm) {
      const length = documents.reduce(
        (sum, document) =>
          sum + document.textByPage.reduce((pages, page) => pages + page.text.length, 0),
        0,
      );
      if (length > MODEL_TEXT_LIMIT)
        held = "These documents are too long for the demo's model";
      else if (options.allowModel && !(await options.allowModel(c.req.raw)))
        held = "The demo's model has reached its limit for now";
    }
    if (!held) return c.json(await readWithConfig(documents, config, options.modelCall));

    const { inference } = await readWithConfig(documents, { ...config, llm: undefined });
    return c.json({
      inference,
      reader: {
        kind: "rules",
        warning: `${held}, so the rule-based reader was used instead.`,
      },
    });
  });

  app.post("/api/price", async (c) => {
    const payload = AppointmentPayloadSchema.safeParse(
      await c.req.json().catch(() => undefined),
    );
    if (!payload.success)
      return c.json({ error: "That is not a valid appointment request." }, 400);

    if (!config.notarity) {
      const lines = priceLinesForPayload(payload.data);
      return c.json({
        lines,
        confirmedPrice: confirmedPriceFromLines(lines),
        source: "offline",
      });
    }

    const response = await http(
      new URL("/appointment-requests/price", config.notarity.baseUrl),
      {
        method: "POST",
        headers: notarityHeaders(config.notarity, true),
        body: JSON.stringify(payload.data),
      },
    );
    if (!response.ok)
      return c.json({ error: `Notarity pricing answered ${response.status}.` }, 502);
    const lines = z.array(PriceLineSchema).safeParse(await response.json());
    if (!lines.success)
      return c.json({ error: "Notarity pricing sent an unexpected answer." }, 502);
    return c.json({
      lines: lines.data,
      confirmedPrice: confirmedPriceFromLines(lines.data),
      source: "live",
    });
  });

  app.get("/api/timeslots", async (c) => {
    const label = c.req.query("label");
    if (!label) return c.json({ error: "A timeslot label is required." }, 400);

    if (!config.notarity) return c.json(mockTimeslots({ timeslotLabel: label }));

    const url = new URL("/appointment-requests/timeslots", config.notarity.baseUrl);
    const start = new Date();
    url.searchParams.set("_timeslotLabel", label);
    url.searchParams.set("startDate", start.toISOString());
    url.searchParams.set(
      "endDate",
      new Date(start.getTime() + 7 * 86_400_000).toISOString(),
    );
    const response = await http(url, { headers: notarityHeaders(config.notarity) });
    if (!response.ok)
      return c.json({ error: `Notarity timeslots answered ${response.status}.` }, 502);
    const slots = z.array(TimeslotSchema).safeParse(await response.json());
    if (!slots.success)
      return c.json({ error: "Notarity timeslots sent an unexpected answer." }, 502);
    return c.json(
      slots.data.filter((slot) => !slot.deleted && slot.available > slot.taken),
    );
  });

  // Creating a real appointment request sends real emails and occupies a
  // notary's calendar, so this prototype stops one step short: it validates
  // the request exactly as it would be sent and returns it as a demo booking.
  app.post("/api/submit", async (c) => {
    const body = SubmitBody.safeParse(await c.req.json().catch(() => undefined));
    if (!body.success)
      return c.json({ error: "That is not a valid appointment request." }, 400);

    const problems = submissionProblems(body.data.payload, body.data.filenames);
    if (problems.length) return c.json({ error: problems.join(" ") }, 422);

    return c.json({
      ok: true,
      id: `demo_${Date.now().toString(36)}`,
      mode: "demo",
      payload: body.data.payload,
    });
  });

  return app;
}

export type ApiApp = ReturnType<typeof createApiApp>;
