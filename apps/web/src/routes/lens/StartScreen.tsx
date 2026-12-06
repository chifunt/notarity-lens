import { useRef, useState, type DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, FileText, FileUp, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDocumentSize } from "@/features/lens/display";
import { useLensStore } from "@/features/lens/store";
import { SampleCases, ScreenFrame } from "./shared";

const keyOf = (file: File) => `${file.name}:${file.size}:${file.lastModified}`;
const isPdf = (file: File) =>
  file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

export function StartScreen() {
  const navigate = useNavigate();
  const loadSample = useLensStore((state) => state.loadSample);
  const uploadDocuments = useLensStore((state) => state.uploadDocuments);
  const loading = useLensStore((state) => state.loading);
  const [dragActive, setDragActive] = useState(false);
  const [staged, setStaged] = useState<File[]>([]);
  const [rejected, setRejected] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const stage = (files: FileList | File[] | null) => {
    const all = Array.from(files ?? []);
    const pdfs = all.filter(isPdf);
    setRejected(pdfs.length < all.length);
    if (!pdfs.length) return;
    setStaged((current) => {
      const seen = new Set(current.map(keyOf));
      return [...current, ...pdfs.filter((file) => !seen.has(keyOf(file)))];
    });
  };

  const stop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
  };

  // The reading starts on the next screen, where its progress is shown.
  const start = (begin: () => Promise<boolean>) => {
    void begin();
    navigate("/lens/analyze");
  };

  return (
    <ScreenFrame>
      <section className="mx-auto w-full max-w-4xl py-4">
        <div className="text-center">
          <div className="lens-status-badge mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-sm text-muted-foreground shadow-[var(--shadow-card)]">
            <ShieldCheck className="h-4 w-4 text-status-confirmed-foreground" aria-hidden="true" />
            Lens prepares a draft. Nothing is submitted until you confirm.
          </div>
          <h1 className="text-4xl font-semibold text-foreground sm:text-5xl">Upload your document</h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
            We read it, show you where each detail comes from, and turn it into the right notary
            booking. You confirm the details that matter.
          </p>
        </div>

        <div
          className={`lens-drop-zone lens-card-motion mx-auto mt-8 max-w-3xl rounded-2xl border border-dashed p-5 text-center shadow-[var(--shadow-card)] transition-colors sm:p-6 ${
            dragActive ? "lens-drop-zone-active border-primary bg-primary/5" : "border-primary/35 bg-card"
          }`}
          onDragEnter={(event) => {
            stop(event);
            setDragActive(true);
          }}
          onDragOver={(event) => {
            stop(event);
            setDragActive(true);
          }}
          onDragLeave={(event) => {
            stop(event);
            if (event.currentTarget === event.target) setDragActive(false);
          }}
          onDrop={(event) => {
            stop(event);
            setDragActive(false);
            stage(Array.from(event.dataTransfer.files));
          }}
        >
          <input
            ref={inputRef}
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
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={loading}
            className="group flex min-h-44 w-full flex-col items-center justify-center rounded-xl border border-border bg-secondary/60 px-6 py-8 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45 hover:bg-accent/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-60"
          >
            <span className="lens-step-dot-active flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
              <FileUp className="h-6 w-6" aria-hidden="true" />
            </span>
            <span className="mt-4 text-lg font-semibold text-foreground">
              {dragActive
                ? "Drop the PDFs"
                : staged.length
                  ? "Add another PDF"
                  : "Drop PDFs here or choose documents"}
            </span>
            <span className="mt-1 max-w-lg text-sm leading-6 text-muted-foreground">
              Add every document that belongs to this booking, then continue.
            </span>
          </button>

          {rejected ? (
            <p role="alert" className="mt-3 text-sm text-status-conflict-foreground">
              Only PDF files can be read. The other files were left out.
            </p>
          ) : null}

          {staged.length ? (
            <ul className="lens-screen-enter mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card text-left">
              {staged.map((file) => (
                <li key={keyOf(file)} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <FileText className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{file.name}</p>
                    <p className="text-xs text-muted-foreground">{formatDocumentSize(file.size)}</p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${file.name}`}
                    onClick={() => setStaged((current) => current.filter((item) => keyOf(item) !== keyOf(file)))}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}

          {staged.length ? (
            <Button
              type="button"
              className="mt-4"
              disabled={loading}
              onClick={() => start(() => uploadDocuments(staged))}
            >
              Read {staged.length} document{staged.length === 1 ? "" : "s"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>

        <div className="mt-10">
          <SampleCases loading={loading} onSelect={(sampleId) => start(() => loadSample(sampleId))} />
        </div>
      </section>
    </ScreenFrame>
  );
}
