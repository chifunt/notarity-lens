import { useEffect, useRef, useState, type DragEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, FileText, Loader2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { AppShell } from "@/features/lens/components/AppShell";
import { sampleCases } from "@/features/lens/samples";
import { useLensStore, type AnalysisStage } from "@/features/lens/store";
import { ErrorBanner } from "./StepLayout";

const keyOf = (file: File) => `${file.name}:${file.size}:${file.lastModified}`;
const isPdf = (file: File) =>
  file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

const stageText: Partial<Record<AnalysisStage, string>> = {
  reading: "Reading the pages",
  inferring: "Finding the facts and their passages",
  drafting: "Working out the booking",
  pricing: "Pricing it",
};

const [featured, ...others] = sampleCases;

function Reading() {
  const stage = useLensStore((state) => state.analysisStage);
  const model = useLensStore((state) =>
    state.readerChoice === "model" ? state.model : null,
  );
  const text =
    stage === "inferring" && model ? `Asking ${model} for the facts` : stageText[stage];
  return (
    <div
      role="status"
      className="mx-auto flex max-w-md flex-col items-center py-24 text-center"
    >
      <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
      <h1 className="mt-5 text-xl font-semibold text-foreground">
        Reading your documents
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">{text ?? "Opening the files"}</p>
    </div>
  );
}

/** Offered only when a model is available: who reads, and where the text goes. */
function ReaderChoice() {
  const model = useLensStore((state) => state.model);
  const choice = useLensStore((state) => state.readerChoice);
  const setChoice = useLensStore((state) => state.setReaderChoice);
  if (!model) return null;

  const options = [
    { value: "model", label: "AI model" },
    { value: "rules", label: "Rules, in your browser" },
  ] as const;

  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
      <div
        role="radiogroup"
        aria-label="Reader"
        className="inline-flex rounded-lg border border-border bg-card p-1"
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={choice === option.value}
            onClick={() => setChoice(option.value)}
            className={cn(
              "min-h-9 rounded-md px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              choice === option.value
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        {choice === "model"
          ? `${model} reads the text. Every quote it cites is checked against the document.`
          : "Fixed rules read the text. Nothing leaves your browser."}
      </p>
    </div>
  );
}

export function StartScreen() {
  const navigate = useNavigate();
  const loadSample = useLensStore((state) => state.loadSample);
  const uploadDocuments = useLensStore((state) => state.uploadDocuments);
  const loading = useLensStore((state) => state.loading);
  const inProgress = useLensStore((state) => state.fixture);
  const connect = useLensStore((state) => state.connect);
  const sent = useLensStore(
    (state) => state.readerChoice === "model" && state.model !== null,
  );
  const [dragging, setDragging] = useState(false);
  const [staged, setStaged] = useState<File[]>([]);
  const [rejected, setRejected] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const stage = (files: FileList | File[] | null) => {
    const all = Array.from(files ?? []);
    const pdfs = all.filter(isPdf);
    setRejected(pdfs.length < all.length);
    setStaged((current) => {
      const seen = new Set(current.map(keyOf));
      return [...current, ...pdfs.filter((file) => !seen.has(keyOf(file)))];
    });
  };

  useEffect(() => void connect(), [connect]);

  const read = async (begin: () => Promise<boolean>) => {
    if (await begin()) navigate("/country");
  };

  const drag = (active: boolean) => (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDragging(active);
  };

  if (loading) {
    return (
      <AppShell>
        <Reading />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="lens-enter mx-auto max-w-4xl">
        <ErrorBanner />
        <h1 className="text-3xl font-semibold text-foreground sm:text-4xl">
          Book a notary from your document
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-muted-foreground">
          Lens reads the document, shows where every detail comes from, and prepares the
          booking for you to confirm.
        </p>

        {inProgress ? (
          <Link
            to="/country"
            className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-3 text-sm hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>
              <span className="font-semibold text-foreground">{inProgress.name}</span>
              <span className="text-muted-foreground"> is in progress</span>
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-primary">
              Continue
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </Link>
        ) : null}

        <ReaderChoice />

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {featured ? (
            <section className="flex flex-col rounded-xl border border-primary/30 bg-card p-6">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                Sample
              </p>
              <h2 className="mt-2 text-xl font-semibold text-foreground">
                Joshua needs a Spanish NIE
              </h2>
              <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">
                He lives in New York, his document is for Spain, and the original goes to
                Barcelona. Only one of those decides the booking.
              </p>
              <Button
                type="button"
                size="lg"
                className="mt-5 self-start"
                aria-label={`Try the ${featured.name} sample`}
                onClick={() => void read(() => loadSample(featured.id))}
              >
                Start with this sample
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </section>
          ) : null}

          <section
            onDragEnter={drag(true)}
            onDragOver={drag(true)}
            onDragLeave={drag(false)}
            onDrop={(event) => {
              drag(false)(event);
              stage(event.dataTransfer.files);
            }}
            className={cn(
              "flex flex-col rounded-xl border border-dashed p-6 transition-colors",
              dragging ? "border-primary bg-primary/5" : "border-foreground/25 bg-card",
            )}
          >
            <input
              ref={input}
              type="file"
              accept="application/pdf"
              multiple
              hidden
              data-testid="pdf-input"
              onChange={(event) => {
                stage(event.currentTarget.files);
                event.currentTarget.value = "";
              }}
            />
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Your own
            </p>
            <h2 className="mt-2 text-xl font-semibold text-foreground">
              {dragging ? "Drop the PDFs" : "Use your own PDFs"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {sent
                ? "Drop them here. Their text is sent to the model; the files stay in your browser."
                : "Drop them here. They are read in your browser and never uploaded."}
            </p>

            {staged.length ? (
              <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
                {staged.map((file) => (
                  <li
                    key={keyOf(file)}
                    className="flex items-center gap-2 py-1 pl-3 pr-1"
                  >
                    <FileText
                      className="h-4 w-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                      {file.name}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${file.name}`}
                      onClick={() =>
                        setStaged((current) =>
                          current.filter((item) => keyOf(item) !== keyOf(file)),
                        )
                      }
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            {rejected ? (
              <p role="alert" className="mt-3 text-sm text-status-conflict-foreground">
                Only PDF files can be read. The others were left out.
              </p>
            ) : null}

            <div className="mt-5 flex flex-1 flex-wrap items-end gap-2">
              {staged.length ? (
                <Button
                  type="button"
                  size="lg"
                  onClick={() => void read(() => uploadDocuments(staged))}
                >
                  Read {staged.length} document{staged.length === 1 ? "" : "s"}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              ) : null}
              <Button
                type="button"
                size="lg"
                variant="outline"
                onClick={() => input.current?.click()}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {staged.length ? "Add another" : "Choose files"}
              </Button>
            </div>
          </section>
        </div>

        <section aria-labelledby="more-samples" className="mt-10">
          <h2 id="more-samples" className="text-sm font-medium text-muted-foreground">
            More samples, each a different problem
          </h2>
          <ul className="mt-2 divide-y divide-border rounded-xl border border-border bg-card">
            {others.map((sample) => (
              <li key={sample.id}>
                <button
                  type="button"
                  aria-label={`Try the ${sample.name} sample`}
                  onClick={() => void read(() => loadSample(sample.id))}
                  className="group flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-foreground">
                      {sample.shows}
                    </span>
                    <span className="line-clamp-2 text-sm text-muted-foreground sm:line-clamp-1">
                      {sample.name}. {sample.scenario}
                    </span>
                  </span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary"
                    aria-hidden="true"
                  />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
