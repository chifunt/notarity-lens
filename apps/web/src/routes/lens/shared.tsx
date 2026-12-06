import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CircleAlert, FileText, FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/features/lens/components/AppShell";
import { FieldCard, type FieldInput } from "@/features/lens/components/FieldCard";
import { Receipt } from "@/features/lens/components/Receipt";
import { fieldByKey } from "@/features/lens/edits";
import { sampleCases } from "@/features/lens/samples";
import { useLensStore } from "@/features/lens/store";
import type { EvidenceRef, InferredField, LensFixture } from "@/features/lens/types";

type FieldSpec = {
  label: string;
  input: FieldInput;
  addLabel: string;
  placeholder?: string;
  /** What to say when the documents do not contain this fact. */
  whenAbsent: string;
};

export const fieldSpecs: Record<string, FieldSpec> = {
  countryOfUse: {
    label: "Country of use",
    input: "country",
    addLabel: "Choose country",
    whenAbsent: "Tell us where the notarised document will be used or accepted.",
  },
  recommendedProduct: {
    label: "Recommended product",
    input: "product",
    addLabel: "Choose",
    whenAbsent: "Choose the notarisation you need.",
  },
  requiredCompanionDocument: {
    label: "Required companion document",
    input: "text",
    addLabel: "Add",
    whenAbsent: "",
  },
  apostille: { label: "Apostille", input: "boolean", addLabel: "Decide", whenAbsent: "" },
  hardCopy: { label: "Hard copy", input: "boolean", addLabel: "Decide", whenAbsent: "" },
  participant: {
    label: "Participant",
    input: "text",
    addLabel: "Add name",
    placeholder: "Full name of the person who signs",
    whenAbsent: "No signer name was found in the documents.",
  },
  participantEmail: {
    label: "Participant email",
    input: "text",
    addLabel: "Add email",
    placeholder: "name@example.com",
    whenAbsent:
      "The documents contain no email address. Notarity sends the appointment invitation to it.",
  },
  participantPhone: {
    label: "Phone number",
    input: "text",
    addLabel: "Add phone",
    placeholder: "+43 660 1234567",
    whenAbsent: "The documents contain no phone number. Notarity needs one for the booking.",
  },
  participantAmbiguity: {
    label: "Other signers",
    input: "text",
    addLabel: "Add",
    whenAbsent: "",
  },
  billingAddress: {
    label: "Billing/home address",
    input: "text",
    addLabel: "Add address",
    placeholder: "Street and number, postcode and city, country",
    whenAbsent: "No home address was found in the documents.",
  },
  shippingAddress: {
    label: "Shipping address",
    input: "text",
    addLabel: "Add address",
    placeholder: "Street and number, postcode and city, country",
    whenAbsent: "Tell us where the paper original should be shipped.",
  },
};

/** The screen on which a field is decided. */
export function screenForField(key: string) {
  if (key === "countryOfUse" || key === "billingAddress") return "/lens/country";
  if (
    key === "recommendedProduct" ||
    key === "requiredCompanionDocument" ||
    key === "apostille" ||
    key === "hardCopy" ||
    key === "shippingAddress"
  ) {
    return "/lens/plan";
  }
  if (key.startsWith("participant")) return "/lens/appointment";
  return "/lens/evidence";
}

function placeholderField(key: string): InferredField {
  const spec = fieldSpecs[key];
  return {
    key,
    label: spec?.label ?? key,
    value: "",
    status: "missing",
    evidence: [],
    explanation: spec?.whenAbsent,
    requiresConfirmation: true,
  };
}

/**
 * Field cards for the given keys, wired to the store. A key the documents
 * said nothing about is shown as an empty card when it is `required`,
 * otherwise it is left out.
 */
export function FieldList({
  fixture,
  keys,
  required = [],
  activeEvidenceId,
  onEvidenceSelect,
}: {
  fixture: LensFixture;
  keys: string[];
  required?: string[];
  activeEvidenceId?: string;
  onEvidenceSelect?: (evidence: EvidenceRef) => void;
}) {
  const saveField = useLensStore((state) => state.saveField);
  const confirmFields = useLensStore((state) => state.confirmFields);
  const markUnsure = useLensStore((state) => state.markUnsure);
  const blockers = useLensStore((state) => state.blockers);

  return (
    <>
      {keys.map((key) => {
        const existing = fieldByKey(fixture.inference, key);
        if (!existing && !required.includes(key)) return null;
        const field = existing ?? placeholderField(key);
        const spec = fieldSpecs[key];
        return (
          <FieldCard
            key={key}
            field={field}
            input={spec?.input}
            addLabel={spec?.addLabel}
            placeholder={spec?.placeholder}
            problem={blockers.find((blocker) => blocker.field === key)?.message}
            activeEvidenceId={activeEvidenceId}
            onConfirm={() => void confirmFields([key])}
            onUnsure={() => void markUnsure(key)}
            onSave={(value) => void saveField({ key, value })}
            onEvidenceSelect={onEvidenceSelect}
          />
        );
      })}
    </>
  );
}

export function ErrorBanner() {
  const error = useLensStore((state) => state.error);
  if (!error) return null;
  return (
    <div
      role="alert"
      className="mb-4 flex items-start gap-2 rounded-md border border-status-conflict bg-status-conflict px-4 py-3 text-sm text-status-conflict-foreground"
    >
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      {error}
    </div>
  );
}

export function ScreenFrame({
  children,
  rail,
  receipt = false,
  railAction,
}: {
  children: ReactNode;
  /** Custom right rail. */
  rail?: ReactNode;
  /** Show the running receipt in the right rail. */
  receipt?: boolean;
  railAction?: ReactNode;
}) {
  const price = useLensStore((state) => state.price);
  const blockers = useLensStore((state) => state.blockers);
  const resolvedRail =
    rail ??
    (receipt ? (
      <Receipt
        price={price}
        pendingReason={blockers[0] ? `Not priced yet. ${blockers[0].message}` : undefined}
        action={railAction}
      />
    ) : undefined);

  return (
    <AppShell rightRail={resolvedRail}>
      <ErrorBanner />
      {children}
    </AppShell>
  );
}

export function ContinueButton({
  onClick,
  disabled,
  children = "Continue",
}: {
  onClick: () => void;
  disabled?: boolean;
  children?: ReactNode;
}) {
  return (
    <Button type="button" className="w-full" onClick={onClick} disabled={disabled}>
      {children}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Button>
  );
}

export function SampleCases({
  onSelect,
  loading,
}: {
  onSelect: (sampleId: string) => void;
  loading: boolean;
}) {
  return (
    <section aria-labelledby="sample-cases-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="sample-cases-title" className="text-base font-semibold text-foreground">
          No document at hand? Try a sample case
        </h2>
        <p className="text-xs text-muted-foreground">
          Fictional documents, read live by the same pipeline as an upload.
        </p>
      </div>
      <div className="lens-stagger mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {sampleCases.map((sample, index) => (
          <button
            key={sample.id}
            type="button"
            onClick={() => onSelect(sample.id)}
            disabled={loading}
            aria-label={`Try the ${sample.name} sample`}
            style={{ animationDelay: `${index * 45}ms` }}
            className="lens-card-motion flex h-full flex-col rounded-lg border border-border bg-card p-4 text-left shadow-[var(--shadow-card)] transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-60"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-foreground">{sample.name}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-lens-surface-muted px-2 py-0.5 text-xs text-muted-foreground">
                <FileText className="h-3 w-3" aria-hidden="true" />
                {sample.files.length} PDF{sample.files.length === 1 ? "" : "s"}
              </span>
            </span>
            <span className="mt-1 text-sm leading-6 text-foreground/80">{sample.scenario}</span>
            <span className="mt-2 flex-1 text-xs leading-5 text-muted-foreground">{sample.shows}</span>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">
              Read these documents
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Screens after the upload need a booking in progress; without one they point back. */
export function RequireFixture({ children }: { children: (fixture: LensFixture) => ReactNode }) {
  const fixture = useLensStore((state) => state.fixture);
  if (fixture) return <>{children(fixture)}</>;

  return (
    <ScreenFrame>
      <div className="mx-auto max-w-xl rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center shadow-[var(--shadow-card)]">
        <FileUp className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-semibold text-foreground">No documents loaded yet</h1>
        <p className="mx-auto mt-2 text-sm leading-6 text-muted-foreground">
          This step needs a set of documents. Start by uploading a PDF or choosing a sample case.
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm hover:bg-[#4216da] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          Go to the start
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </ScreenFrame>
  );
}
