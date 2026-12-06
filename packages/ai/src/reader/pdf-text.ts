import type { ExtractedDocument } from "@notarity-lens/shared";

/** The part of a pdf.js text item the reader needs. */
export type PdfTextItem = { str?: string; hasEOL?: boolean };

/**
 * Rebuilds a page's text from pdf.js text items.
 *
 * Items are concatenated exactly as the PDF lays them out (pdf.js emits its
 * own whitespace items between words) and each end-of-line becomes a newline,
 * so the same string can be rebuilt in the browser to place highlights.
 */
export function pageTextFromItems(items: PdfTextItem[]) {
  let text = "";
  for (const item of items) {
    text += item.str ?? "";
    if (item.hasEOL) text += "\n";
  }
  return text
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

type PdfPageLike = {
  getTextContent(): Promise<{ items: unknown[] }>;
};

type PdfDocumentLike = {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfPageLike>;
};

/** Reads every page of an opened pdf.js document into reader page text. */
export async function textByPageFromPdf(
  pdf: PdfDocumentLike,
): Promise<ExtractedDocument["textByPage"]> {
  const pages: ExtractedDocument["textByPage"] = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push({
      page: pageNumber,
      text: pageTextFromItems(content.items as PdfTextItem[]),
    });
  }
  return pages;
}
