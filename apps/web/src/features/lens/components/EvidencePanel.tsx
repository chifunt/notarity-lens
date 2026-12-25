import { useMemo, useState, type ReactNode } from "react";
import { ArrowUp, ChevronLeft, ChevronRight, FileText, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { citations, citedFor, focusCitations, passageKey, type Citation } from "../evidence";
import type { DocumentFactExtraction, EvidenceRef, ExtractedDocument } from "../types";
import { PdfEvidenceViewer } from "./PdfEvidenceViewer";

const ZOOMS = [1, 1.5, 2, 3];

/**
 * Extracted text with the cited passages marked: the fallback when the PDF
 * itself cannot be shown, for example after reloading with an uploaded file.
 */
function TextWithQuotes({
  text,
  evidence,
  focusIds,
  activeEvidenceId,
}: {
  text: string;
  evidence: EvidenceRef[];
  focusIds: Set<string>;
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
          range.item.id === activeEvidenceId
            ? "bg-primary/30"
            : focusIds.has(range.item.id)
              ? "bg-amber-200"
              : "bg-slate-200/70",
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

const toolButton =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-40";

/**
 * Says what the marked passages are, and for a selected one which fact it
 * backs, so a highlight on the page is never a mystery. Steps through this
 * step's passages and holds the zoom.
 */
function EvidenceBar({
  active,
  focus,
  zoom,
  onZoom,
  onSelect,
  onShowFact,
}: {
  active?: Citation;
  focus: Citation[];
  zoom: number;
  onZoom: (zoom: number) => void;
  onSelect?: (evidence: EvidenceRef) => void;
  onShowFact?: (keys: string[]) => void;
}) {
  const index = active ? focus.findIndex((item) => item.id === active.id) : -1;
  const step = (offset: number) => {
    if (!focus.length) return;
    const next = index === -1 ? (offset > 0 ? 0 : focus.length - 1) : (index + offset + focus.length) % focus.length;
    const target = focus[next];
    if (target) onSelect?.(target);
  };
  const zoomIndex = ZOOMS.indexOf(zoom);

  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 border-b border-border px-2 py-1.5">
      <div className="min-w-[12rem] flex-1 px-1" aria-live="polite" data-testid="evidence-caption">
        {active ? (
          <p className="text-xs leading-5 text-muted-foreground">
            <span className="font-semibold text-foreground">{citedFor(active)}</span>
            {active.page ? <span>, page {active.page}</span> : null}
            <span className="block truncate text-foreground/80">“{active.quote}”</span>
          </p>
        ) : (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs leading-5 text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2.5 w-4 rounded-[2px] bg-amber-300/80" />
              Read for this step
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2.5 w-4 rounded-[2px] bg-slate-300/70" />
              Other details
            </span>
            <span className="hidden sm:inline">Select a passage to see what it backs.</span>
          </p>
        )}
      </div>
      <div className="ml-auto flex items-center gap-1">
      {active && onShowFact ? (
        <button
          type="button"
          onClick={() => onShowFact(active.fieldKeys)}
          aria-label={`Back to the detail: ${citedFor(active)}`}
          className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
        >
          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          Detail
        </button>
      ) : null}
      {focus.length > 1 ? (
        <div className="flex items-center" role="group" aria-label="Passages for this step">
          <button type="button" className={toolButton} aria-label="Previous passage" onClick={() => step(-1)}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="min-w-8 text-center text-xs tabular-nums text-muted-foreground" aria-hidden="true">
            {index === -1 ? `–/${focus.length}` : `${index + 1}/${focus.length}`}
          </span>
          <button type="button" className={toolButton} aria-label="Next passage" onClick={() => step(1)}>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}
      <div className="flex items-center border-l border-border pl-1" role="group" aria-label="Zoom">
        <button
          type="button"
          className={toolButton}
          aria-label="Zoom out"
          disabled={zoomIndex <= 0}
          onClick={() => onZoom(ZOOMS[zoomIndex - 1] ?? 1)}
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="w-9 text-center text-xs tabular-nums text-muted-foreground" data-testid="zoom-level">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          className={toolButton}
          aria-label="Zoom in"
          disabled={zoomIndex >= ZOOMS.length - 1}
          onClick={() => onZoom(ZOOMS[zoomIndex + 1] ?? zoom)}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      </div>
    </div>
  );
}

/**
 * The documents next to the facts read from them. Tabs switch documents;
 * every cited passage is marked on the page. The passages behind the
 * current step's facts (`focusKeys`) are marked strongly, the others faintly,
 * and the active one is scrolled into view. Fills the height of its container.
 */
export function EvidencePanel({
  inference,
  documents,
  focusKeys = [],
  activeDocumentId,
  activeEvidenceId,
  onDocumentChange,
  onEvidenceSelect,
  onShowFact,
}: {
  inference: DocumentFactExtraction;
  documents: ExtractedDocument[];
  /** The facts this step decides. */
  focusKeys?: string[];
  activeDocumentId?: string;
  activeEvidenceId?: string;
  onDocumentChange?: (documentId: string) => void;
  onEvidenceSelect?: (evidence: EvidenceRef) => void;
  /** Brings the fact a passage backs into view, where it is not beside the document. */
  onShowFact?: (keys: string[]) => void;
}) {
  const evidence = useMemo(() => citations(inference), [inference]);
  const documentOrder = useMemo(() => documents.map((document) => document.id), [documents]);
  const focus = useMemo(
    () => focusCitations(evidence, focusKeys, documentOrder),
    // focusKeys is a fresh array on every render; its content is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [evidence, focusKeys.join(), documentOrder],
  );
  const focusIds = useMemo(() => new Set(focus.map((item) => item.id)), [focus]);

  const [internalId, setInternalId] = useState<string>();
  const [unavailable, setUnavailable] = useState<Record<string, boolean>>({});
  const [zoom, setZoom] = useState(1);
  // Open where this step's evidence is, not always on the first document.
  const preferredId = focus[0]?.documentId;
  const selected =
    documents.find((document) => document.id === (activeDocumentId ?? internalId ?? preferredId)) ??
    documents[0];
  // One mark per passage: the step's own citation wins over a duplicate from another fact.
  const selectedEvidence = useMemo(() => {
    const drawn = new Set<string>();
    return [...evidence]
      .filter((item) => item.documentId === selected?.id)
      .sort((a, b) => Number(focusIds.has(b.id)) - Number(focusIds.has(a.id)))
      .filter((item) => (item.id === activeEvidenceId || !drawn.has(passageKey(item))) && drawn.add(passageKey(item)));
  }, [evidence, selected?.id, focusIds, activeEvidenceId]);
  const active = evidence.find((item) => item.id === activeEvidenceId);

  if (!selected) {
    return (
      <section className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
        No documents are loaded.
      </section>
    );
  }

  return (
    <section aria-label="Your documents" className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div role="tablist" aria-label="Documents" className="flex flex-wrap items-center gap-1 border-b border-border bg-muted/60 px-2 py-2">
        {documents.map((document) => {
          const isActive = document.id === selected.id;
          const count = focus.filter((item) => item.documentId === document.id).length;
          return (
            <button
              key={document.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              title={document.filename}
              onClick={() => {
                setInternalId(document.id);
                onDocumentChange?.(document.id);
              }}
              className={cn(
                "flex min-w-0 max-w-full items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                isActive
                  ? "bg-card text-foreground shadow-sm ring-1 ring-border"
                  : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
              )}
            >
              <FileText className="h-3.5 w-3.5 shrink-0 text-primary/75" aria-hidden="true" />
              <span className="min-w-0 max-w-[14rem] truncate">{document.filename}</span>
              {count ? (
                <span
                  className="shrink-0 rounded-full bg-amber-200/80 px-1.5 py-0.5 text-[10px] text-amber-900"
                  aria-label={`${count} ${count === 1 ? "passage" : "passages"} for this step`}
                >
                  {count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <EvidenceBar
        active={active}
        focus={focus}
        zoom={zoom}
        onZoom={setZoom}
        onSelect={onEvidenceSelect}
        onShowFact={onShowFact}
      />

      <div className="min-h-0 flex-1 p-3">
        {selected.extractionStatus === "failed" ? (
          <p className="mb-3 rounded-md bg-status-conflict px-3 py-2 text-sm text-status-conflict-foreground">
            No text could be read from this file. It is probably a scan, which needs OCR.
          </p>
        ) : null}
        {unavailable[selected.id] ? (
          <div className="h-full overflow-auto rounded-lg border border-border bg-muted p-4">
            <p className="mb-3 text-xs text-muted-foreground">
              The PDF is no longer open in this tab, so its text is shown instead.
            </p>
            {selected.textByPage.map((page) => (
              <article key={page.page} className="mb-3 rounded-md border border-border bg-card p-4">
                <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">Page {page.page}</p>
                <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">
                  <TextWithQuotes
                    text={page.text}
                    evidence={selectedEvidence.filter((item) => (item.page ?? 1) === page.page)}
                    focusIds={focusIds}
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
            focusIds={focusIds}
            zoom={zoom}
            activeEvidenceId={activeEvidenceId}
            onEvidenceClick={onEvidenceSelect}
            onUnavailable={() => setUnavailable((current) => ({ ...current, [selected.id]: true }))}
            className="h-full"
          />
        )}
      </div>
    </section>
  );
}
