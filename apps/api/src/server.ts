import { serve } from "@hono/node-server";
import { getApiConfig } from "./config.js";
import { loadEnvFiles } from "./env-files.js";
import { createApiApp } from "./index.js";

loadEnvFiles();
const config = getApiConfig(process.env);
const port = Number(process.env.PORT ?? 8787);

serve({ fetch: createApiApp({ config }).fetch, port }, () => {
  console.log(`Notarity Lens API listening on http://localhost:${port}`);
  console.log(
    `  reader:   ${config.llm ? `${config.llm.model} with quote grounding` : "rule-based"}`,
  );
  console.log(
    `  notarity: ${config.notarity ? `live prices and timeslots from ${config.notarity.baseUrl}` : "offline demo data"}`,
  );
});
