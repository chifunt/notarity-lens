import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, CircleAlert, Clock3, FileText, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatCountry, formatDocumentKind, formatDocumentSize, formatProductKey } from "@/features/lens/display";
import { allFields, fieldByKey, unresolvedFields } from "@/features/lens/edits";
import { useLensStore, type AnalysisStage } from "@/features/lens/store";
import { ContinueButton, ScreenFrame } from "./shared";

const stages: Array<{ stage: AnalysisStage; label: string; detail: (llm: boolean) => string }> = [
  {
    stage: "reading",
    label: "Read the text of each page",
    detail: () => "The PDF's text layer is extracted page by page.",
  },
  {
    stage: "inferring",
    label: "Find the facts and where they are written",
    detail: (llm) =>
      llm
        ? "A language model proposes the facts; every quote it cites is checked against the page."
        : "Countries are told apart by their role: where you live, your nationality, where the document goes.",
  },
  {
    stage: "drafting",
    label: "Work out the booking route",
    detail: () => "Notarity's booking form decides which products and options apply to this country.",
  },
  {
    stage: "pricing",
    label: "Price the booking",
    detail: () => "The route is priced as itemised lines.",
  },
];

const order: AnalysisStage[] = ["idle", "reading", "inferring", "drafting", "pricing", "ready"];

export function AnalyzeScreen() {
  const navigate = useNavigate();
  const fixture = useLensStore((state) => state.fixture);
  const documents = useLensStore((state) => state.documents);
  const stage = useLensStore((state) => state.analysisStage);
  const engine = useLensStore((state) => state.engine);
  const error = useLensStore((state) => state.error);
  const blockers = useLensStore((state) => state.blockers);
  const ready = stage === "ready" && Boolean(fixture);
  const current = order.indexOf(stage);
  const shown = fixture?.documents ?? documents;

  const rail = (
    <section className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Documents</h2>
        <span
          className={cn(
            "rounded-full px-2 py-1 text-xs font-medium",
            ready
              ? "bg-status-confirmed text-status-confirmed-foreground"
              : "bg-status-inferred text-status-inferred-foreground",
          )}
        >
          {ready ? "Read" : stage === "idle" ? "Waiting" : "Reading"}
        </span>
      </div>
      <ul className="mt-3 divide-y divide-border overflow-hidden rounded-lg border border-border">
        {shown.length ? (
          shown.map((document) => (
            <li key={document.id} className="flex items-start gap-3 bg-card px-3 py-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <FileText className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{document.filename}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {document.extractionStatus === "failed"
                    ? "No readable text"
                    : fixture
                      ? formatDocumentKind(fixture.inference.documentKinds?.[document.id])
                      : `${document.textByPage.length} page${document.textByPage.length === 1 ? "" : "s"}`}
                  {" · "}
                  {formatDocumentSize(document.size)}
                </p>
              </div>
            </li>
          ))
        ) : (
          <li className="bg-card px-3 py-3 text-sm text-muted-foreground">
            {stage === "idle" ? "No documents yet." : "Opening the documents…"}
          </li>
        )}
      </ul>
      <div className="mt-4 border-t border-border pt-4">
        <ContinueButton onClick={() => navigate("/lens/evidence")} disabled={!ready}>
          Review what we found
        </ContinueButton>
      </div>
    </section>
  );

  return (
    <ScreenFrame rail={rail}>
      <div className="grid gap-5">
        <div className="rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
          <h1 className="text-3xl font-semibold text-foreground">Reading your documents</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {engine.runtime === "browser"
              ? "This happens in your browser. The documents are not uploaded anywhere."
              : "The documents are read by the Lens API."}
          </p>
        </div>

        {stage === "idle" && !fixture ? (
          <div className="rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
            {error ? "The documents could not be read. " : "Nothing is being read right now. "}
            <Link to="/" className="font-semibold text-primary underline-offset-2 hover:underline">
              Choose documents on the start screen
            </Link>
            .
          </div>
        ) : (
          <ol className="lens-card-motion grid gap-3 rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
            {stages.map((item) => {
              const index = order.indexOf(item.stage);
              const status = current > index ? "done" : current === index ? "active" : "pending";
              return (
                <li
                  key={item.stage}
                  data-status={status}
                  className={cn(
                    "lens-progress-item flex items-start gap-3 rounded-lg border px-3 py-3 text-sm transition-colors",
                    status === "done" && "border-status-confirmed/60 bg-status-confirmed/50",
                    status === "active" && "lens-progress-item-active border-primary/35 bg-status-inferred",
                    status === "pending" && "border-border bg-muted/50",
                  )}
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center">
                    {status === "done" ? (
                      <CheckCircle2 className="h-4 w-4 text-status-confirmed-foreground" aria-hidden="true" />
                    ) : status === "active" ? (
                      <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                    ) : (
                      <Clock3 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    )}
                  </span>
                  <span>
                    <span className="block font-medium text-foreground">{item.label}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                      {item.detail(engine.reader.kind === "llm")}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        {ready && fixture ? (
          <section
            aria-label="What we found"
            className="lens-screen-enter rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)]"
          >
            <h2 className="text-base font-semibold text-foreground">What we found</h2>
            <dl className="mt-3 grid gap-3 sm:grid-cols-3">
              {[
                ["Country of use", formatCountry(fixture.inference.countryOfUse.value)],
                ["Notarisation", formatProductKey(fieldByKey(fixture.inference, "recommendedProduct")?.value)],
                ["Signer", String(fieldByKey(fixture.inference, "participant")?.value ?? "Not found")],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-lens-surface-muted p-3">
                  <dt className="text-xs font-medium uppercase text-muted-foreground">{label}</dt>
                  <dd className="mt-1 text-sm font-semibold text-foreground">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              {allFields(fixture.inference).reduce((sum, field) => sum + field.evidence.length, 0)} passages
              cited across {fixture.documents.length} document{fixture.documents.length === 1 ? "" : "s"}.{" "}
              {unresolvedFields(fixture.inference).length} detail
              {unresolvedFields(fixture.inference).length === 1 ? "" : "s"} need your confirmation
              {blockers.length ? `, and ${blockers.length} could not be read from the documents` : ""}.
            </p>
            {fixture.inference.uncertainties.length ? (
              <ul className="mt-3 grid gap-1.5">
                {fixture.inference.uncertainties.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm text-status-needs-review-foreground">
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            ) : null}
            {engine.reader.warning ? (
              <p className="mt-3 text-xs text-muted-foreground">{engine.reader.warning}</p>
            ) : null}
          </section>
        ) : null}
      </div>
    </ScreenFrame>
  );
}
