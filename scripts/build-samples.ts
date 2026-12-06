/**
 * Renders the demo documents to real, text-layer PDFs.
 *
 *   pnpm samples:build
 *
 * Uses the locally installed Chrome through playwright-core, so no browser is
 * downloaded. The PDFs are committed; run this only after changing
 * scripts/sample-documents.ts.
 */
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { sampleDocuments } from "./sample-documents.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputRoot = resolve(root, "apps/web/public/samples");

const css = `
  @page { size: A4; margin: 24mm 22mm; }
  body { font-family: "Times New Roman", Georgia, serif; font-size: 11.5pt; line-height: 1.5; color: #111; }
  h1 { font-size: 15pt; text-align: center; letter-spacing: 0.04em; margin: 0 0 18pt; }
  h1 .sub { font-size: 12pt; font-weight: normal; }
  h2 { font-size: 11.5pt; margin: 16pt 0 4pt; }
  h3 { font-size: 11pt; margin: 10pt 0 2pt; letter-spacing: 0.03em; }
  p { margin: 0 0 8pt; text-align: justify; }
  p.meta, p.note { color: #333; font-style: italic; }
  ol, ul { margin: 0 0 8pt; padding-left: 18pt; }
  li { margin-bottom: 4pt; text-align: justify; }
  ul.form { list-style: none; padding-left: 0; }
  ul.form li { border-bottom: 0.5pt solid #bbb; padding: 3pt 0; text-align: left; }
  .sign { margin-top: 26pt; }
  .sign p { margin: 0 0 2pt; text-align: left; }
  .break { break-after: page; }
`;

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();

for (const document of sampleDocuments) {
  const target = resolve(outputRoot, document.sample, document.filename);
  mkdirSync(dirname(target), { recursive: true });
  await page.setContent(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${document.title}</title><style>${css}</style></head><body>${document.html}</body></html>`,
  );
  await page.pdf({ path: target, format: "A4", printBackground: true });
  console.log(`wrote ${target.replace(`${root}/`, "")}`);
}

await browser.close();
