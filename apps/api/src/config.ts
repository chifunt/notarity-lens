import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type ApiConfig = {
  /** OpenAI-compatible chat completions endpoint for the optional model reader. */
  llm?: { apiKey: string; baseUrl: string; model: string };
  /** Present when the API should read prices and timeslots from Notarity staging. */
  notarity?: {
    baseUrl: string;
    basicAuth?: { username: string; password: string };
    bearerToken?: string;
  };
  /** Extra browser origins allowed to call the API, besides localhost. */
  webOrigins: string[];
};

function parseEnvFile(contents: string) {
  const values: Record<string, string> = {};
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^export\s+/, "");
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator === -1) continue;
    const key = line.slice(0, separator).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    values[key] = line
      .slice(separator + 1)
      .trim()
      .replace(/^(["'])(.*)\1$/, "$2");
  }
  return values;
}

/** Values from .env files, lowest priority first; real environment wins. */
export function loadEnvFiles(env: NodeJS.ProcessEnv = process.env) {
  const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const repoRoot = resolve(apiRoot, "../..");
  const alreadySet = new Set(Object.keys(env));
  for (const path of [
    resolve(repoRoot, ".env"),
    resolve(repoRoot, ".env.local"),
    resolve(apiRoot, ".env"),
    resolve(apiRoot, ".env.local"),
  ]) {
    if (!existsSync(path)) continue;
    for (const [key, value] of Object.entries(parseEnvFile(readFileSync(path, "utf8")))) {
      if (!alreadySet.has(key)) env[key] = value;
    }
  }
}

const isTrue = (value: string | undefined) => value?.toLowerCase() === "true";

/**
 * Everything is off unless configured: with an empty environment the API
 * reads with the deterministic reader and answers prices and timeslots from
 * the bundled offline data, exactly like the browser-only demo.
 */
export function getApiConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  // DEEPSEEK_* names are still accepted from the hackathon setup.
  const apiKey = env.LLM_API_KEY || env.DEEPSEEK_API_KEY;
  const llmOff = isTrue(env.MOCK_AI);
  const notarityLive = env.MOCK_NOTARITY !== undefined && !isTrue(env.MOCK_NOTARITY);

  return {
    llm:
      apiKey && !llmOff
        ? {
            apiKey,
            baseUrl: env.LLM_BASE_URL || env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
            model: env.LLM_MODEL || env.DEEPSEEK_MODEL_FAST || "deepseek-chat",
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
