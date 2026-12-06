import { getApiConfig, type Env } from "./config.js";
import { createApiApp, type ApiApp } from "./index.js";

/**
 * The API as a Cloudflare Worker, for the public demo.
 *
 * The model key is a secret of the Worker and never reaches the browser. Two
 * limits keep a public endpoint from spending it freely: a few reads a minute
 * per visitor, and a number of reads a day for everyone together. Past either
 * one, a read falls back to the rule-based reader.
 */
type Bindings = {
  /** `ratelimits` binding: reads per visitor per minute. */
  VISITOR_READS?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** KV namespace holding one counter per UTC day. */
  USAGE?: {
    get(key: string): Promise<string | null>;
    put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  };
};

function allowModel(env: Env & Bindings) {
  const daily = Number(env.DAILY_MODEL_READS ?? 200);
  return async (request: Request) => {
    const visitor = request.headers.get("cf-connecting-ip") ?? "unknown";
    if (env.VISITOR_READS && !(await env.VISITOR_READS.limit({ key: visitor })).success)
      return false;
    if (!env.USAGE) return true;

    // Read-then-write is not atomic, so the cap can be passed by a few reads.
    const key = `reads:${new Date().toISOString().slice(0, 10)}`;
    const used = Number((await env.USAGE.get(key)) ?? 0);
    if (used >= daily) return false;
    await env.USAGE.put(key, String(used + 1), { expirationTtl: 2 * 86_400 });
    return true;
  };
}

let app: ApiApp | undefined;

export default {
  fetch(request: Request, env: Env & Bindings) {
    app ??= createApiApp({ config: getApiConfig(env), allowModel: allowModel(env) });
    return app.fetch(request);
  },
};
