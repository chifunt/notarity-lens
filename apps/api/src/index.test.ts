import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { extractPdfFiles } from "@notarity-lens/ai/testing";
import { buildDraft } from "@notarity-lens/notarity";
import { getApiConfig, type ApiConfig } from "./config.js";
import { createApiApp } from "./index.js";

const samples = resolve(import.meta.dirname, "../../web/public/samples");
const offline: ApiConfig = { webOrigins: [] };
const withModel: ApiConfig = {
  webOrigins: [],
  llm: { apiKey: "test", baseUrl: "http://model.invalid", model: "test-model" },
};

const joshua = await extractPdfFiles([
  resolve(samples, "joshua/nie-power-of-attorney-joshua-timms.pdf"),
  resolve(samples, "joshua/nie-personal-details-joshua-timms.pdf"),
]);

function post(app: ReturnType<typeof createApiApp>, path: string, body: unknown) {
  return app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function joshuaPayload(app: ReturnType<typeof createApiApp>) {
  const { inference } = await (
    await post(app, "/api/infer", { documents: joshua })
  ).json();
  const draft = buildDraft(inference, { timeslotId: "slot_1" });
  expect(draft.blockers).toEqual([]);
  return draft.payload!;
}

describe("configuration", () => {
  it("is fully offline with an empty environment", () => {
    expect(getApiConfig({})).toEqual({
      llm: undefined,
      notarity: undefined,
      webOrigins: [],
    });
  });

  it("enables the model reader from a key, unless MOCK_AI is set", () => {
    expect(
      getApiConfig({ LLM_API_KEY: "k", LLM_MODEL: "m", LLM_BASE_URL: "https://x" }).llm,
    ).toEqual({
      apiKey: "k",
      baseUrl: "https://x",
      model: "m",
    });
    expect(getApiConfig({ DEEPSEEK_API_KEY: "k" }).llm?.baseUrl).toBe(
      "https://api.deepseek.com",
    );
    expect(getApiConfig({ LLM_API_KEY: "k", MOCK_AI: "true" }).llm).toBeUndefined();
  });

  it("talks to Notarity only when MOCK_NOTARITY is explicitly false", () => {
    expect(getApiConfig({ MOCK_NOTARITY: "true" }).notarity).toBeUndefined();
    expect(getApiConfig({ MOCK_NOTARITY: "false" }).notarity?.baseUrl).toBe(
      "https://staging-api.notarity.com",
    );
  });
});

describe("offline API", () => {
  const app = createApiApp({ config: offline });

  it("reports what it runs on", async () => {
    expect(await (await app.request("/health")).json()).toEqual({
      ok: true,
      reader: { kind: "rules" },
      notarity: "offline",
    });
  });

  it("allows any local dev origin and refuses others", async () => {
    const local = await app.request("/health", {
      headers: { origin: "http://localhost:5176" },
    });
    expect(local.headers.get("access-control-allow-origin")).toBe(
      "http://localhost:5176",
    );
    const other = await app.request("/health", {
      headers: { origin: "https://example.org" },
    });
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("reads documents, prices the booking and validates the request", async () => {
    const read = await (await post(app, "/api/infer", { documents: joshua })).json();
    expect(read.reader).toEqual({ kind: "rules" });
    expect(read.inference.countryOfUse.value).toBe("ES");

    const payload = await joshuaPayload(app);
    const price = await (await post(app, "/api/price", payload)).json();
    expect(price).toMatchObject({ confirmedPrice: 580, source: "offline" });

    const filenames = joshua.map((document) => document.filename);
    const submit = await post(app, "/api/submit", {
      payload: { ...payload, confirmedPrice: price.confirmedPrice },
      filenames,
    });
    expect(submit.status).toBe(200);
    expect(await submit.json()).toMatchObject({ ok: true, mode: "demo" });
  });

  it("refuses a request whose files are not attached or that has no price", async () => {
    const payload = await joshuaPayload(app);
    const unpriced = await post(app, "/api/submit", { payload, filenames: [] });
    expect(unpriced.status).toBe(422);
    const body = await unpriced.json();
    expect(body.error).toContain("price has not been confirmed");
    expect(body.error).toContain("not attached");
  });

  it("answers bad input with a clear 400", async () => {
    expect((await post(app, "/api/infer", { documents: [] })).status).toBe(400);
    expect((await post(app, "/api/price", { nonsense: true })).status).toBe(400);
    expect((await post(app, "/api/submit", null)).status).toBe(400);
    expect((await app.request("/api/timeslots")).status).toBe(400);
  });

  it("offers timeslots for a label", async () => {
    const slots = await (await app.request("/api/timeslots?label=abc")).json();
    expect(slots.length).toBeGreaterThan(10);
    expect(slots[0]._timeslotLabel).toBe("abc");
  });
});

describe("model reader", () => {
  const answer = (overrides: Record<string, unknown> = {}) =>
    JSON.stringify({
      countryOfUse: {
        key: "countryOfUse",
        value: "Spain",
        status: "needs_review",
        evidence: [{ documentId: "doc-1", page: 1, quote: "Spanish tax authorities" }],
        explanation: "The power of attorney is for the Spanish tax authorities.",
      },
      products: [
        {
          key: "recommendedProduct",
          value: "nie_number_application",
          status: "inferred",
          evidence: [{ documentId: "doc-1", page: 1, quote: "Foreign Identity Number" }],
        },
      ],
      people: [
        {
          key: "participant",
          value: "Joshua Timms",
          status: "inferred",
          evidence: [{ documentId: "doc-1", page: 1, quote: "Joshua Timms" }],
        },
      ],
      billingAddress: null,
      uncertainties: [],
      ...overrides,
    });

  it("uses the model's answer, verifies its quotes and fills the gaps", async () => {
    const app = createApiApp({ config: withModel, modelCall: async () => answer() });
    const read = await (await post(app, "/api/infer", { documents: joshua })).json();
    expect(read.reader).toMatchObject({ kind: "llm", model: "test-model" });
    expect(read.reader.grounding.dropped).toBe(0);
    expect(read.inference.countryOfUse.value).toBe("ES");
    expect(read.inference.countryOfUse.evidence[0].source).toBe("llm");
    // Not in the model's answer: taken from the deterministic reader.
    expect(read.inference.billingAddress.value).toBe(
      "350 5th Avenue, New York, NY 10118, USA",
    );
    expect(read.reader.grounding.filled).toContain("participantEmail");
    expect(buildDraft(read.inference).blockers).toEqual([]);
  });

  it("removes quotes the model made up", async () => {
    const invented = answer({
      people: [
        {
          key: "participant",
          value: "Joshua Timms",
          status: "inferred",
          evidence: [
            {
              documentId: "doc-1",
              page: 1,
              quote: "Applicant name: Joshua Timms, signer",
            },
          ],
        },
      ],
    });
    const app = createApiApp({ config: withModel, modelCall: async () => invented });
    const read = await (await post(app, "/api/infer", { documents: joshua })).json();
    const participant = read.inference.people.find(
      (field: { key: string }) => field.key === "participant",
    );
    expect(participant.evidence).toEqual([]);
    expect(participant.status).toBe("needs_review");
    expect(read.reader.warning).toContain("could not be found");
  });

  it("falls back to the rule-based reader when the model fails or returns junk", async () => {
    for (const modelCall of [
      async () => "I cannot help with that.",
      async () => {
        throw new Error("401 invalid api key");
      },
    ]) {
      const app = createApiApp({ config: withModel, modelCall });
      const read = await (await post(app, "/api/infer", { documents: joshua })).json();
      expect(read.reader.kind).toBe("rules");
      expect(read.reader.warning).toContain("rule-based reader was used instead");
      expect(read.inference.countryOfUse.value).toBe("ES");
    }
  });

  it("uses the rule-based reader when the demo's limit is reached or the text is too long", async () => {
    const modelCall = async () => {
      throw new Error("the model must not be called");
    };
    const limited = createApiApp({
      config: withModel,
      modelCall,
      allowModel: async () => false,
    });
    const read = await (await post(limited, "/api/infer", { documents: joshua })).json();
    expect(read.reader).toEqual({
      kind: "rules",
      warning:
        "The demo's model has reached its limit for now, so the rule-based reader was used instead.",
    });
    expect(read.inference.countryOfUse.value).toBe("ES");

    const long = joshua.map((document) => ({
      ...document,
      textByPage: document.textByPage.map((page) => ({
        ...page,
        text: page.text.repeat(40),
      })),
    }));
    const app = createApiApp({ config: withModel, modelCall });
    const tooLong = await (await post(app, "/api/infer", { documents: long })).json();
    expect(tooLong.reader.warning).toContain("too long");
  });
});

describe("live Notarity prices", () => {
  const live: ApiConfig = {
    webOrigins: [],
    notarity: {
      baseUrl: "https://staging.invalid",
      basicAuth: { username: "u", password: "p" },
    },
  };

  it("passes the payload to the pricing endpoint and sums its lines", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const app = createApiApp({
      config: live,
      fetch: (async (url: URL | string, init?: RequestInit) => {
        calls.push({ url: String(url), init });
        return Response.json([
          { name: "Nie number application", amount: 1, pricePerUnit: 55000, net: 55000 },
          {
            name: "Hard Copy (including shipping)",
            amount: 1,
            pricePerUnit: 3000,
            net: 3000,
          },
        ]);
      }) as typeof fetch,
    });
    const payload = await joshuaPayload(createApiApp({ config: offline }));
    const price = await (await post(app, "/api/price", payload)).json();
    expect(price).toMatchObject({ confirmedPrice: 580, source: "live" });
    expect(calls[0]?.url).toBe("https://staging.invalid/appointment-requests/price");
    expect((calls[0]?.init?.headers as Record<string, string>).authorization).toMatch(
      /^Basic /,
    );
  });

  it("reports an upstream failure instead of inventing a price", async () => {
    const app = createApiApp({
      config: live,
      fetch: (async () => new Response("no", { status: 503 })) as typeof fetch,
    });
    const payload = await joshuaPayload(createApiApp({ config: offline }));
    const response = await post(app, "/api/price", payload);
    expect(response.status).toBe(502);
    expect((await response.json()).error).toContain("503");
  });
});
