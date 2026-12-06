/**
 * Reads PDFs with the deterministic reader and prints what it found.
 *
 *   pnpm read:pdf path/to/a.pdf path/to/b.pdf
 *
 * All files given in one call are treated as one booking's document set.
 */
import { extractPdfFiles } from "../packages/ai/src/testing/extract-pdf.js";
import { readDocuments } from "../packages/ai/src/reader/index.js";

{
  const paths = process.argv.slice(2);
  const documents = await extractPdfFiles(paths);
  const result = readDocuments(documents);
  const show = (item?: { key: string; value: unknown; status: string; explanation?: string; evidence: Array<{ page?: number; quote: string }> }) => {
    if (!item) return;
    console.log(`\n${item.key} = ${JSON.stringify(item.value)}  [${item.status}]`);
    console.log(`  ${item.explanation}`);
    for (const evidence of item.evidence) console.log(`  · p${evidence.page}: "${evidence.quote}"`);
  };
  console.log("kinds:", result.documentKinds);
  show(result.countryOfUse);
  result.products.forEach(show);
  result.people.forEach(show);
  show(result.billingAddress);
  show(result.apostille);
  show(result.hardCopy);
  show(result.shippingAddress);
  console.log("\nopen:", result.uncertainties);
}
