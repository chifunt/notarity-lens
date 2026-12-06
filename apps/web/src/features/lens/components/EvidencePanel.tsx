import { useMemo, useState, type ReactNode } from "react";
import { FileText, Quote } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDocumentKind } from "../display";
import { allFields } from "../edits";
import type { DocumentFactExtraction, EvidenceRef, ExtractedDocument } from "../types";
import { PdfEvidenceViewer } from "./PdfEvidenceViewer";

/**
 * Extracted text with the cited passages marked: the fallback when the PDF
 * itself cannot be shown, for example after reloading with an uploaded file.
 */
function TextWithQuotes({
  text,
  evidence,
  activeEvidenceId,
}: {
  text: string;
  evidence: EvidenceRef[];
  activeEvidenceId?: string;
}) {
  const flat = text.replace(/\s/g, " ");
  const lower = flat.toLowerCase();
  const ranges = evidence
    .map((item) => {
      const start = lower.indexOf(item.quote.toLowerCase());
      return start === -1 ? undefined : { start, end: start + item.quote.length, item };
    })
    .filter((range): range is { start: number; end: number; item: EvidenceRef } => Boolean(range))
    .sort((a, b) => a.start - b.start);

  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start < cursor) continue;
    parts.push(text.slice(cursor, range.start));
    parts.push(
      <mark
        key={range.item.id}
        className={cn(
          "rounded-sm px-0.5",
          range.item.id === activeEvidenceId ? "bg-primary/30" : "bg-amber-200",
        )}
      >
        {text.slice(range.start, range.end)}
      </mark>,
    );
    cursor = range.end;
  }
  parts.push(text.slice(cursor));
  return <>{parts}</>;
}

/**
 * The documents next to the facts read from them. Tabs switch documents;
 * every cited passage is marked on the page, and the active one is scrolled
 * into view.
 */
export function EvidencePanel({
  inference,
  documents,
  activeDocumentId,
  activeEvidenceId,
  onDocumentChange,
  onEvidenceSelect,
  viewerClassName = "h-[72vh] min-h-[420px]",
}: {
  inference: DocumentFactExtraction;
  documents: ExtractedDocument[];
  activeDocumentId?: string;
  activeEvidenceId?: string;
  onDocumentChange?: (documentId: string) => void;
  onEvidenceSelect?: (evidence: EvidenceRef) => void;
  viewerClassName?: string;
}) {
  const evidence = useMemo(() => {
    const seen = new Set<string>();
    return allFields(inference)
      .flatMap((field) => field.evidence)
      .filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)));
  }, [inference]);

  const [internalId, setInternalId] = useState<string>();
  const [unavailable, setUnavailable] = useState<Record<string, boolean>>({});
  const selected =
    documents.find((document) => document.id === (activeDocumentId ?? internalId)) ?? documents[0];
  const selectedEvidence = evidence.filter((item) => item.documentId === selected?.id);

  if (!selected) {
    return (
      <section className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground shadow-[var(--shadow-card)]">
        No documents are loaded.
      </section>
    );
  }

  return (
    <section className="lens-card-motion flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-card)]">
      <div role="tablist" aria-label="Documents" className="flex flex-wrap items-center gap-1 border-b border-border bg-lens-surface-muted/60 px-2 py-2">
        {documents.map((document) => {
          const active = document.id === selected.id;
          const count = evidence.filter((item) => item.documentId === document.id).length;
          return (
            <button
              key={document.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setInternalId(document.id);
                onDocumentChange?.(document.id);
              }}
              className={cn(
                "flex min-w-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-card text-foreground shadow-sm ring-1 ring-border"
                  : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
              )}
            >
              <FileText className="h-3.5 w-3.5 shrink-0 text-primary/75" aria-hidden="true" />
              <span className="max-w-[14rem] truncate">{document.filename}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px]",
                  active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                )}
                aria-label={`${count} cited passages`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <p className="min-w-0 truncate text-sm font-medium text-foreground">
          {formatDocumentKind(inference.documentKinds?.[selected.id])}
        </p>
        <span className="inline-flex items-center gap-1 rounded-full bg-status-inferred px-2 py-1 text-xs font-medium text-status-inferred-foreground">
          <Quote className="h-3.5 w-3.5" aria-hidden="true" />
          {selectedEvidence.length} cited passage{selectedEvidence.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="px-3 pb-3">
        {selected.extractionStatus === "failed" ? (
          <p className="mb-3 rounded-md bg-status-conflict px-3 py-2 text-sm text-status-conflict-foreground">
            No text could be read from this file. It is probably a scan; this prototype reads PDFs
            that have a text layer.
          </p>
        ) : null}
        {unavailable[selected.id] ? (
          <div className={cn("overflow-auto rounded-lg border border-border bg-lens-surface-muted p-4", viewerClassName)}>
            <p className="mb-3 text-xs text-muted-foreground">
              The PDF is no longer held in this browser tab, so the extracted text is shown instead.
            </p>
            {selected.textByPage.map((page) => (
              <article key={page.page} className="mb-3 rounded-md border border-border bg-card p-4">
                <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">Page {page.page}</p>
                <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">
                  <TextWithQuotes
                    text={page.text}
                    evidence={selectedEvidence.filter((item) => item.page === page.page)}
                    activeEvidenceId={activeEvidenceId}
                  />
                </p>
              </article>
            ))}
          </div>
        ) : (
          <PdfEvidenceViewer
            key={selected.id}
            document={selected}
            evidence={selectedEvidence}
            activeEvidenceId={activeEvidenceId}
            onEvidenceClick={onEvidenceSelect}
            onUnavailable={() => setUnavailable((current) => ({ ...current, [selected.id]: true }))}
            className={viewerClassName}
          />
        )}
      </div>
    </section>
  );
}
