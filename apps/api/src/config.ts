export type ApiConfig = {
  /** OpenAI-compatible chat completions endpoint for the optional model reader. */
  llm?: {
    apiKey: string;
    baseUrl: string;
    model: string;
    /** Provider-specific request fields, such as switching a model's reasoning off. */
    extras?: Record<string, unknown>;
  };
  /** Present when the API should read prices and timeslots from Notarity staging. */
  notarity?: {
    baseUrl: string;
    basicAuth?: { username: string; password: string };
    bearerToken?: string;
  };
  /** Extra browser origins allowed to call the API, besides localhost. */
  webOrigins: string[];
};

/** Environment values, from `process.env` on Node or the bindings of a Worker. */
export type Env = Record<string, string | undefined>;

/** A JSON object from the environment; anything else counts as not set. */
function jsonObject(value: string | undefined) {
  try {
    const parsed: unknown = JSON.parse(value ?? "");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

const isTrue = (value: string | undefined) => value?.toLowerCase() === "true";

/**
 * Everything is off unless configured: with an empty environment the API
 * reads with the deterministic reader and answers prices and timeslots from
 * the bundled offline data, exactly like the browser-only demo.
 */
export function getApiConfig(env: Env): ApiConfig {
  // DEEPSEEK_* names are still accepted from the hackathon setup.
  const apiKey = env.LLM_API_KEY || env.DEEPSEEK_API_KEY;
  const llmOff = isTrue(env.MOCK_AI);
  const notarityLive = env.MOCK_NOTARITY !== undefined && !isTrue(env.MOCK_NOTARITY);

  return {
    llm:
      apiKey && !llmOff
        ? {
            apiKey,
            baseUrl:
              env.LLM_BASE_URL || env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
            model: env.LLM_MODEL || env.DEEPSEEK_MODEL_FAST || "deepseek-v4-flash",
            extras: jsonObject(env.LLM_REQUEST_EXTRAS),
          }
        : undefined,
    notarity: notarityLive
      ? {
          baseUrl: env.NOTARITY_API_BASE_URL || "https://staging-api.notarity.com",
          basicAuth:
            env.NOTARITY_BASIC_AUTH_USERNAME && env.NOTARITY_BASIC_AUTH_PASSWORD
              ? {
                  username: env.NOTARITY_BASIC_AUTH_USERNAME,
                  password: env.NOTARITY_BASIC_AUTH_PASSWORD,
                }
              : undefined,
          bearerToken: env.NOTARITY_BEARER_TOKEN || undefined,
        }
      : undefined,
    webOrigins: (env.WEB_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  };
}
