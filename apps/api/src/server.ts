import { serve } from "@hono/node-server";
import { getApiConfig, loadEnvFiles } from "./config.js";
import { createApiApp } from "./index.js";

loadEnvFiles();
const config = getApiConfig();
const port = Number(process.env.PORT ?? 8787);

serve({ fetch: createApiApp({ config }).fetch, port }, () => {
  console.log(`Notarity Lens API listening on http://localhost:${port}`);
  console.log(`  reader:   ${config.llm ? `${config.llm.model} with quote grounding` : "rule-based"}`);
  console.log(`  notarity: ${config.notarity ? `live prices and timeslots from ${config.notarity.baseUrl}` : "offline demo data"}`);
});
