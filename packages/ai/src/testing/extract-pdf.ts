import { readFileSync, statSync } from "node:fs";
import { basename } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { ExtractedDocument } from "@notarity-lens/shared";
import { textByPageFromPdf } from "../reader/pdf-text.js";

/** Reads a PDF file from disk the same way the browser and the API do. */
export async function extractPdfFile(path: string, index = 0): Promise<ExtractedDocument> {
  const loadingTask = getDocument({
    data: new Uint8Array(readFileSync(path)),
    useWorkerFetch: false,
    disableFontFace: true,
    verbosity: 0,
  });
  const pdf = await loadingTask.promise;
  const textByPage = await textByPageFromPdf(pdf);
  await loadingTask.destroy();
  return {
    id: `doc-${index + 1}`,
    filename: basename(path),
    canonicalName: basename(path),
    mimeType: "application/pdf",
    size: statSync(path).size,
    textByPage,
    extractionStatus: textByPage.some((page) => page.text) ? "extracted" : "failed",
  };
}

export function extractPdfFiles(paths: string[]) {
  return Promise.all(paths.map((path, index) => extractPdfFile(path, index)));
}
