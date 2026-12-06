import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { textByPageFromPdf } from "@notarity-lens/ai";
import type { ExtractedDocument } from "./types";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type PdfDocument = pdfjs.PDFDocumentProxy;
export type PdfPage = pdfjs.PDFPageProxy;

/**
 * PDF bytes of the documents in this session, by document id. They stay in
 * memory only: nothing is uploaded when the pipeline runs in the browser.
 */
const bytesByDocumentId = new Map<string, Uint8Array>();

export function forgetDocumentBytes() {
  bytesByDocumentId.clear();
}

/** pdf.js takes ownership of the buffer it is given, so it always gets a copy. */
export function openPdf(bytes: Uint8Array) {
  return pdfjs.getDocument({ data: bytes.slice() }).promise;
}

/** Bytes for a document: from this session, or re-fetched for a sample. */
export async function documentBytes(document: ExtractedDocument) {
  const known = bytesByDocumentId.get(document.id);
  if (known) return known;
  if (!document.previewUrl) return undefined;
  const response = await fetch(document.previewUrl);
  if (!response.ok) return undefined;
  const bytes = new Uint8Array(await response.arrayBuffer());
  bytesByDocumentId.set(document.id, bytes);
  return bytes;
}

let sequence = 0;

/** Reads the text layer of the chosen PDFs, page by page, in the browser. */
export async function extractFiles(
  files: File[],
  previewUrlFor: (file: File) => string | undefined = () => undefined,
): Promise<ExtractedDocument[]> {
  return Promise.all(
    files.map(async (file) => {
      sequence += 1;
      const id = `doc-${Date.now().toString(36)}-${sequence}`;
      const bytes = new Uint8Array(await file.arrayBuffer());
      bytesByDocumentId.set(id, bytes);

      let textByPage: ExtractedDocument["textByPage"] = [];
      try {
        const pdf = await openPdf(bytes);
        textByPage = await textByPageFromPdf(pdf);
        await pdf.loadingTask.destroy();
      } catch {
        textByPage = [];
      }

      return {
        id,
        filename: file.name,
        canonicalName: file.name,
        mimeType: file.type || "application/pdf",
        size: file.size,
        textByPage,
        extractionStatus: textByPage.some((page) => page.text.length > 0) ? "extracted" : "failed",
        previewUrl: previewUrlFor(file),
      };
    }),
  );
}
