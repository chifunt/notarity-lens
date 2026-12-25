import { allFields } from "./edits";
import { fieldLabel } from "./fields";
import type { DocumentFactExtraction, EvidenceRef } from "./types";

/** A cited passage and the facts that cite it. One quote can back several facts. */
export type Citation = EvidenceRef & { fieldKeys: string[] };

/** The same words at the same place, whichever fact cited them. */
export function passageKey(evidence: EvidenceRef) {
  return `${evidence.documentId}|${evidence.page ?? 1}|${evidence.quote.trim().toLowerCase()}`;
}

/**
 * Every cited passage once, in the order the facts cite them. Facts may cite
 * the same words under different ids; each such citation names all of them.
 */
export function citations(inference: DocumentFactExtraction): Citation[] {
  const byId = new Map<string, Citation>();
  const keysByPassage = new Map<string, string[]>();
  for (const field of allFields(inference)) {
    for (const evidence of field.evidence) {
      if (!byId.has(evidence.id)) byId.set(evidence.id, { ...evidence, fieldKeys: [] });
      const passage = passageKey(evidence);
      const keys = keysByPassage.get(passage) ?? [];
      if (!keys.includes(field.key)) keys.push(field.key);
      keysByPassage.set(passage, keys);
    }
  }
  return [...byId.values()].map((citation) => ({
    ...citation,
    fieldKeys: keysByPassage.get(passageKey(citation)) ?? [],
  }));
}

/**
 * The passages behind the given facts, in reading order: by document as
 * uploaded, then page. These are the ones a step marks most strongly and
 * steps through.
 */
export function focusCitations(
  all: Citation[],
  keys: string[],
  documentOrder: string[] = [],
): Citation[] {
  const wanted = new Set(keys);
  const seen = new Set<string>();
  const rank = (citation: Citation) => {
    const index = documentOrder.indexOf(citation.documentId);
    return index === -1 ? documentOrder.length : index;
  };
  return all
    .filter((citation) => citation.fieldKeys.some((key) => wanted.has(key)))
    // Two facts quoting the same words are one place to look at.
    .filter((citation) => !seen.has(passageKey(citation)) && Boolean(seen.add(passageKey(citation))))
    .map((citation, order) => ({ citation, order }))
    .sort(
      (a, b) =>
        rank(a.citation) - rank(b.citation) ||
        (a.citation.page ?? 1) - (b.citation.page ?? 1) ||
        a.order - b.order,
    )
    .map(({ citation }) => citation);
}

/** "Country of use" or "Home address and Delivery address". */
export function citedFor(citation: Citation) {
  const labels = citation.fieldKeys.map(fieldLabel);
  return labels.length > 1
    ? `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`
    : (labels[0] ?? "");
}
