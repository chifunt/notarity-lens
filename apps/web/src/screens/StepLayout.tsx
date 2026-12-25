import { useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/features/lens/components/AppShell";
import { EvidencePanel } from "@/features/lens/components/EvidencePanel";
import { EvidenceContext } from "@/features/lens/components/Facts";
import { fieldSpecs, type StepPath } from "@/features/lens/fields";
import { formatEuro } from "@/features/lens/format";
import { steps } from "@/features/lens/steps";
import { useLensStore } from "@/features/lens/store";
import type { EvidenceRef, LensFixture } from "@/features/lens/types";

export function ErrorBanner() {
  const error = useLensStore((state) => state.error);
  if (!error) return null;
  return (
    <p
      role="alert"
      className="mb-4 flex items-start gap-2 rounded-md bg-status-conflict px-4 py-3 text-sm text-status-conflict-foreground"
    >
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      {error}
    </p>
  );
}

/** Back on the left, the running total and the step's one main action on the right. */
export function StepBar({
  back,
  hint,
  children,
}: {
  back: string;
  /** Why the main action is unavailable, or a short note about it. */
  hint?: string;
  children: ReactNode;
}) {
  const price = useLensStore((state) => state.price);
  return (
    <>
      <Link
        to={back}
        aria-label="Back"
        className="inline-flex min-h-10 items-center gap-2 rounded-md px-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:px-3"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Back</span>
      </Link>
      <div className="flex flex-1 flex-wrap items-center justify-end gap-x-3 gap-y-1 sm:gap-x-5">
        {/* On a phone the note takes its own line, so the actions stay on one row. */}
        {hint ? (
          <p className="basis-full text-right text-xs text-muted-foreground sm:basis-auto sm:text-sm">{hint}</p>
        ) : null}
        <p className="shrink-0 text-sm text-muted-foreground">
          <span className="sr-only sm:not-sr-only">Total </span>
          <span className="ml-1 text-lg font-semibold tabular-nums text-foreground" data-testid="price-total">
            {price ? formatEuro(price.confirmedPrice) : "–"}
          </span>
        </p>
        {children}
      </div>
    </>
  );
}

/** Steps after the first need documents; without them they point back. */
export function RequireFixture({ children }: { children: (fixture: LensFixture) => ReactNode }) {
  const fixture = useLensStore((state) => state.fixture);
  if (fixture) return <>{children(fixture)}</>;
  return (
    <AppShell>
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-xl font-semibold text-foreground">No documents yet</h1>
        <p className="mt-2 text-sm text-muted-foreground">This step needs a document to work from.</p>
        <Link
          to="/"
          className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          Choose a document
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </AppShell>
  );
}

/**
 * A step that decides facts: the documents on the left, the step's facts on
 * the right, and one action at the bottom. Continuing confirms the facts
 * named in `confirms`; it is unavailable while one of this step's facts
 * blocks the booking, and the bar says which.
 */
export function StepLayout({
  step,
  title,
  lead,
  confirms,
  continueLabel = "Continue",
  blocked,
  children,
}: {
  step: StepPath;
  title: string;
  lead: string;
  confirms: string[];
  continueLabel?: string | ((fixture: LensFixture) => string);
  /** A reason to hold the step that is not a missing fact. */
  blocked?: string;
  children: (fixture: LensFixture) => ReactNode;
}) {
  const navigate = useNavigate();
  const blockers = useLensStore((state) => state.blockers);
  const confirmFields = useLensStore((state) => state.confirmFields);
  const [active, setActive] = useState<EvidenceRef>();
  const panel = useRef<HTMLDivElement>(null);

  const index = steps.findIndex((item) => item.path === step);
  const focusKeys = Object.keys(fieldSpecs).filter((key) => fieldSpecs[key]?.step === step);
  const previous = steps[index - 1]?.path ?? "/";
  const next = steps[index + 1]?.path ?? "/review";
  const reason = blockers.find((blocker) => fieldSpecs[blocker.field]?.step === step)?.message ?? blocked;

  const select = (evidence: EvidenceRef) => {
    setActive(evidence);
    // Below the two-column layout the documents sit under the facts.
    if (!window.matchMedia("(min-width: 1024px)").matches) {
      panel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // The way back from a passage to the fact it backs, when they are stacked.
  const showFact = (keys: string[]) => {
    const target = keys
      .map((key) => document.querySelector<HTMLElement>(`[data-fact="${key}"]`))
      .find(Boolean);
    (target ?? document.querySelector("h1"))?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <RequireFixture>
      {(fixture) => (
        <AppShell
          bar={
            <StepBar back={previous} hint={reason}>
              <Button
                type="button"
                disabled={Boolean(reason)}
                className="whitespace-nowrap"
                onClick={() => {
                  void confirmFields(confirms);
                  navigate(next);
                }}
              >
                {typeof continueLabel === "function" ? continueLabel(fixture) : continueLabel}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </StepBar>
          }
        >
          <ErrorBanner />
          <EvidenceContext.Provider value={{ activeId: active?.id, select }}>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
              <div className="lens-enter grid min-w-0 grid-cols-1 content-start gap-5 lg:order-2">
                <div>
                  <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">{title}</h1>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{lead}</p>
                </div>
                {children(fixture)}
              </div>
              <div
                ref={panel}
                className="h-[70vh] min-w-0 scroll-mt-4 lg:sticky lg:top-6 lg:order-1 lg:h-[calc(100vh-11.5rem)] lg:self-start"
              >
                <EvidencePanel
                  inference={fixture.inference}
                  documents={fixture.documents}
                  focusKeys={focusKeys}
                  activeDocumentId={active?.documentId}
                  activeEvidenceId={active?.id}
                  onDocumentChange={() => setActive(undefined)}
                  onEvidenceSelect={setActive}
                  onShowFact={showFact}
                />
              </div>
            </div>
          </EvidenceContext.Provider>
        </AppShell>
      )}
    </RequireFixture>
  );
}
