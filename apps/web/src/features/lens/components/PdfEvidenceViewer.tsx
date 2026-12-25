import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { quoteRects, type MeasureText, type PageTextItem, type QuoteRect } from "../highlight";
import type { EvidenceRef, ExtractedDocument } from "../types";

type PdfModule = typeof import("../pdf");
type LoadedPdf = Awaited<ReturnType<PdfModule["openPdf"]>>;
type LoadedPage = Awaited<ReturnType<LoadedPdf["getPage"]>>;

const MAX_PAGES = 20;

let measuringContext: CanvasRenderingContext2D | null | undefined;

/**
 * Measures a run's text in a font of the same family as the PDF's, so a
 * highlight that starts or ends inside a run is cut at the right character.
 */
function measureWith(families: Record<string, string>): MeasureText {
  measuringContext ??= document.createElement("canvas").getContext("2d");
  const context = measuringContext;
  if (!context) return (text) => text.length;
  return (text, item) => {
    context.font = `100px ${families[item.fontName ?? ""] ?? "serif"}`;
    return context.measureText(text).width;
  };
}

function PageView({
  page,
  width,
  evidence,
  focusIds,
  activeEvidenceId,
  onEvidenceClick,
}: {
  page: LoadedPage;
  width: number;
  evidence: EvidenceRef[];
  focusIds?: Set<string>;
  activeEvidenceId?: string;
  onEvidenceClick?: (evidence: EvidenceRef) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  const [items, setItems] = useState<PageTextItem[]>([]);
  const [families, setFamilies] = useState<Record<string, string>>({});

  const viewport = useMemo(() => {
    const base = page.getViewport({ scale: 1 });
    return page.getViewport({ scale: width / base.width });
  }, [page, width]);

  useEffect(() => {
    let cancelled = false;
    void page.getTextContent().then((content) => {
      if (cancelled) return;
      setItems(content.items as PageTextItem[]);
      setFamilies(
        Object.fromEntries(
          Object.entries(content.styles).map(([name, style]) => [name, style.fontFamily]),
        ),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [page]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Render sharper than CSS pixels on dense screens, without huge canvases.
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const scaled = page.getViewport({ scale: viewport.scale * density });
    canvas.width = Math.floor(scaled.width);
    canvas.height = Math.floor(scaled.height);
    const task = page.render({ canvas, viewport: scaled });
    task.promise.catch(() => {
      // A cancelled render (resize, tab switch) is expected.
    });
    return () => task.cancel();
  }, [page, viewport]);

  const measure = useMemo(() => measureWith(families), [families]);
  const highlights = useMemo(
    () =>
      evidence.flatMap((item) =>
        quoteRects(items, item.quote, viewport.transform, viewport.scale, measure).map((rect, index) => ({
          evidence: item,
          rect,
          first: index === 0,
        })),
      ),
    [evidence, items, viewport, measure],
  );

  useLayoutEffect(() => {
    if (!activeEvidenceId) return;
    activeRef.current?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
  }, [activeEvidenceId, highlights]);

  return (
    <div
      className="relative mx-auto overflow-hidden rounded-sm bg-white shadow-sm"
      style={{ width: viewport.width, height: viewport.height }}
      data-page-number={page.pageNumber}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      {highlights.map(({ evidence: item, rect, first }, index) => {
        const active = item.id === activeEvidenceId;
        // Without a focus set every passage counts as this step's.
        const focused = !focusIds || focusIds.has(item.id);
        return (
          <button
            key={`${item.id}-${index}`}
            ref={active && first ? activeRef : undefined}
            type="button"
            title={item.quote}
            aria-label={`Cited text: ${item.quote}`}
            data-evidence-id={item.id}
            data-active={active || undefined}
            data-focus={focused || undefined}
            onClick={() => onEvidenceClick?.(item)}
            className={cn(
              "lens-pdf-highlight absolute cursor-pointer rounded-[2px] mix-blend-multiply transition-colors",
              active
                ? "lens-pdf-highlight-active bg-primary/45"
                : focused
                  ? "bg-amber-300/55 hover:bg-amber-400/70"
                  : "bg-slate-400/20 hover:bg-slate-400/35",
            )}
            style={rectStyle(rect)}
          />
        );
      })}
    </div>
  );
}

function rectStyle(rect: QuoteRect) {
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

/**
 * Shows the original PDF with the cited passages marked on the page itself.
 * Selecting a field's quote elsewhere scrolls the page to that passage.
 */
export function PdfEvidenceViewer({
  document,
  evidence,
  focusIds,
  zoom = 1,
  activeEvidenceId,
  onEvidenceClick,
  onUnavailable,
  className,
}: {
  document: ExtractedDocument;
  evidence: EvidenceRef[];
  /** The passages the current step is about; the others are marked faintly. */
  focusIds?: Set<string>;
  /** 1 fits the page to the panel's width. */
  zoom?: number;
  activeEvidenceId?: string;
  onEvidenceClick?: (evidence: EvidenceRef) => void;
  /** Called when the PDF itself cannot be shown (for example after a reload). */
  onUnavailable?: () => void;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<LoadedPage[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [width, setWidth] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    let cancelled = false;
    let pdf: LoadedPdf | undefined;
    setState("loading");
    setPages([]);

    void (async () => {
      try {
        const module = await import("../pdf");
        const bytes = await module.documentBytes(document);
        if (!bytes) throw new Error("no bytes");
        pdf = await module.openPdf(bytes);
        const count = Math.min(pdf.numPages, MAX_PAGES);
        const loaded: LoadedPage[] = [];
        for (let number = 1; number <= count; number += 1) loaded.push(await pdf.getPage(number));
        if (cancelled) return;
        setPageCount(pdf.numPages);
        setPages(loaded);
        setState("ready");
      } catch {
        if (cancelled) return;
        setState("failed");
        onUnavailable?.();
      }
    })();

    return () => {
      cancelled = true;
      void pdf?.loadingTask.destroy();
    };
    // The viewer is keyed by document: a new document mounts a new viewer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document.id]);

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const measure = () => setWidth(Math.max(280, Math.floor(element.clientWidth) - 24));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative overflow-auto rounded-lg bg-muted",
        className,
      )}
    >
      {state === "loading" ? (
        <p className="p-6 text-center text-sm text-muted-foreground">Opening the document…</p>
      ) : null}
      {state === "ready" && width > 0 ? (
        <div className="grid w-max min-w-full gap-3 p-3">
          {pages.map((page) => (
            <PageView
              key={page.pageNumber}
              page={page}
              width={Math.round(width * zoom)}
              evidence={evidence.filter((item) => (item.page ?? 1) === page.pageNumber)}
              focusIds={focusIds}
              activeEvidenceId={activeEvidenceId}
              onEvidenceClick={onEvidenceClick}
            />
          ))}
          {pageCount > MAX_PAGES ? (
            <p className="pb-2 text-center text-xs text-muted-foreground">
              Showing the first {MAX_PAGES} of {pageCount} pages.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
