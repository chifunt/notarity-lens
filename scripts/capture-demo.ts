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

// 2. Reading.
await page.getByRole("region", { name: "What we found" }).waitFor();
await shot("02-reading");
await click(page.getByRole("button", { name: "Review what we found" }));

// 3. Evidence on the PDF.
await page.locator(".lens-pdf-highlight").first().waitFor();
await pause(900);
await click(page.getByRole("button", { name: /Show "Spanish tax authorities"/ }).first());
await shot("03-evidence");
await click(field("billingAddress").getByRole("button", { name: /350 5th Avenue/ }));
await pause(900);
await click(field("participantEmail").getByRole("button", { name: /joshua\.timms@example\.com/ }));
await pause(1200);
await shot("03b-evidence-second-document");
await click(page.getByRole("button", { name: "Continue" }));

// 4. Country roles.
await page.getByRole("heading", { name: "Where will this notarised document be used?" }).waitFor();
await shot("04-country");
await click(page.getByRole("button", { name: "Confirm Spain" }));

// 5. Route.
await page.getByRole("heading", { name: "Your route for Spain" }).waitFor();
await shot("05-route");
await click(page.getByRole("button", { name: "Confirm route" }));

// 6. Cost.
await page.getByRole("heading", { name: "Cost and next steps" }).waitFor();
await shot("06-cost");
await click(page.getByRole("button", { name: "Choose an appointment" }));

// 7. Appointment.
await page.getByRole("radiogroup", { name: "Time" }).waitFor();
await click(page.getByRole("radiogroup", { name: "Time" }).getByRole("radio").nth(3));
await shot("07-appointment", false);
await click(page.getByRole("button", { name: "Review booking" }));

// 8. Review.
await page.getByRole("heading", { name: "Check your answers" }).waitFor();
await shot("08-review");
await click(page.getByRole("button", { name: "Show payload" }));
await pause(600);
await page.locator("pre").scrollIntoViewIfNeeded();
await shot("08b-payload", false);
await click(page.getByRole("button", { name: "Create demo booking request" }));

// 9. Done.
await page.getByRole("heading", { name: "Demo booking request ready" }).waitFor();
await shot("09-success");
await pause(1200);

await context.close();
const video = readdirSync(videoDir).find((file) => file.endsWith(".webm"));
if (video) renameSync(resolve(videoDir, video), resolve(media, "walkthrough.webm"));

const stills = await browser.newContext({
  viewport: size,
  deviceScaleFactor: 1.5,
  timezoneId: "Europe/Vienna",
  locale: "en-GB",
});
const stillPage = await stills.newPage();

// Stills of the cases where Lens declines to guess.
const capture = async (sample: string, name: string, prepare: (p: Page) => Promise<void>) => {
  await stillPage.goto(baseUrl);
  await stillPage.evaluate(() => sessionStorage.clear());
  await stillPage.reload();
  await stillPage.getByRole("button", { name: `Try the ${sample} sample` }).click();
  await stillPage.getByRole("region", { name: "What we found" }).waitFor();
  await stillPage.getByRole("button", { name: "Review what we found" }).click();
  await stillPage.locator(".lens-pdf-highlight").first().waitFor();
  await prepare(stillPage);
  await stillPage.evaluate(() => window.scrollTo(0, 0));
  await stillPage.waitForTimeout(900);
  await stillPage.screenshot({ path: resolve(media, `${name}.png`) });
  console.log(`captured ${name}`);
};
await capture("Sofia Rossi", "10-conflict", async (p) => {
  await p.getByRole("button", { name: /Show "Italian tax authorities"/ }).first().click();
});
await capture("Noah Chen", "11-missing-country", async (p) => {
  await p.getByRole("button", { name: "Continue" }).click();
  await p.getByRole("heading", { name: "Where will this notarised document be used?" }).waitFor();
});
await capture("Elizabeth Midgley", "12-second-signer", async (p) => {
  await p.getByRole("button", { name: /Show "Sophie Gruber"/ }).first().click();
});

await browser.close();
console.log(`media written to ${media.replace(`${root}/`, "")}`);
