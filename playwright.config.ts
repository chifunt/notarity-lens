import { defineConfig } from "@playwright/test";

const port = 5199;

/**
 * Browser tests run against the production build served as static files, in
 * the same serverless shape as the hosted demo. They use the locally
 * installed Chrome, so no browser download is needed.
 */
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [["list"]],
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${port}`,
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
    viewport: { width: 1440, height: 900 },
    timezoneId: "Europe/Vienna",
    locale: "en-GB",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `pnpm build:packages && pnpm --filter @notarity-lens/web build && pnpm --filter @notarity-lens/web exec vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
