import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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
