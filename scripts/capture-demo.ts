/**
 * Records the demo walkthrough: one screenshot per step and a video.
 *
 *   pnpm --filter @notarity-lens/web build
 *   pnpm --filter @notarity-lens/web exec vite preview --port 5199 &
 *   pnpm demo:capture
 *
 * Output goes to docs/media. The video is a .webm; `pnpm demo:gif` turns it
 * into the GIF used in the README (needs ffmpeg).
 */
import { mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright-core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const media = resolve(root, "docs/media");
const videoDir = resolve(root, "test-results/demo-video");
const baseUrl = process.env.BASE_URL ?? "http://localhost:5199";
const size = { width: 1440, height: 900 };

mkdirSync(media, { recursive: true });
rmSync(videoDir, { recursive: true, force: true });

const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: size,
  deviceScaleFactor: 1.5,
  timezoneId: "Europe/Vienna",
  locale: "en-GB",
  recordVideo: { dir: videoDir, size },
});
const page = await context.newPage();

const pause = (ms: number) => page.waitForTimeout(ms);
const shot = async (name: string, top = true) => {
  if (top) await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await pause(900);
  await page.screenshot({ path: resolve(media, `${name}.png`) });
  console.log(`captured ${name}`);
};
const click = async (target: ReturnType<Page["getByRole"]>) => {
  await target.scrollIntoViewIfNeeded();
  await target.hover();
  await pause(350);
  await target.click();
};
const field = (key: string) => page.locator(`[data-field="${key}"]`);

// 1. Start.
await page.goto(baseUrl);
await shot("01-start");
await click(page.getByRole("button", { name: "Try the Joshua Timms sample" }));

// 2. Country: the evidence on the PDF.
await page.locator(".lens-pdf-highlight").first().waitFor();
await pause(900);
await click(page.getByRole("button", { name: /Show "Spanish tax authorities"/ }));
await shot("02-country");
await click(page.getByRole("button", { name: "Confirm Spain" }));

// 3. Notarisation.
await page.getByRole("region", { name: "Your booking for Spain" }).waitFor();
await shot("03-notarisation");
await click(page.getByRole("button", { name: "Continue" }));

// 4. Appointment: a quote from the second document.
await page.getByRole("radiogroup", { name: "Time" }).waitFor();
await click(page.getByRole("radiogroup", { name: "Time" }).getByRole("radio").nth(3));
await click(field("participantEmail").getByRole("button", { name: /joshua\.timms@example\.com/ }));
await pause(1200);
await shot("04-appointment", false);
await click(page.getByRole("button", { name: "Review booking" }));

// 5. Review.
await page.getByRole("heading", { name: "Review your booking" }).waitFor();
await shot("05-review");
await click(page.getByRole("button", { name: "Show the request sent to Notarity" }));
await pause(600);
await page.locator("pre").scrollIntoViewIfNeeded();
await shot("05b-request", false);
await click(page.getByRole("button", { name: "Create booking request" }));

// 6. Done.
await page.getByRole("heading", { name: "Booking request ready" }).waitFor();
await shot("06-done");
await pause(1200);

await context.close();
const video = readdirSync(videoDir).find((file) => file.endsWith(".webm"));
if (video) renameSync(resolve(videoDir, video), resolve(media, "walkthrough.webm"));

// Stills of the cases where Lens declines to guess.
const still = async (
  sample: string,
  name: string,
  prepare: (p: Page) => Promise<void> = async () => {},
  viewport = size,
) => {
  const stills = await browser.newContext({
    viewport,
    deviceScaleFactor: 1.5,
    timezoneId: "Europe/Vienna",
    locale: "en-GB",
  });
  const p = await stills.newPage();
  await p.goto(baseUrl);
  await p.getByRole("button", { name: `Try the ${sample} sample` }).click();
  await p.locator(".lens-pdf-highlight").first().waitFor();
  await prepare(p);
  await p.waitForTimeout(900);
  await p.screenshot({ path: resolve(media, `${name}.png`) });
  await stills.close();
  console.log(`captured ${name}`);
};
await still("Sofia Rossi", "07-conflict", async (p) => {
  await p.getByRole("button", { name: /Show "Italian tax authorities"/ }).click();
});
await still("Noah Chen", "08-missing-country");
await still("Elizabeth Midgley", "09-second-signer", async (p) => {
  await p.getByRole("button", { name: "Confirm Austria" }).click();
  await p.getByRole("button", { name: "Continue" }).click();
  await p.getByRole("radiogroup", { name: "Time" }).waitFor();
});
await still("Joshua Timms", "10-phone", undefined, { width: 390, height: 844 });

await browser.close();
console.log(`media written to ${media.replace(`${root}/`, "")}`);
