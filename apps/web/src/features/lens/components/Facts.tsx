import { createContext, useContext, useEffect, useState } from "react";
import { CircleAlert, Pencil, Plus, Quote } from "lucide-react";
import { COUNTRIES, countryName, productByKey, productFixtures } from "@notarity-lens/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatFieldValue } from "../display";
import { fieldByKey } from "../edits";
import { fieldSpecs } from "../fields";
import { useLensStore } from "../store";
import type { EvidenceRef, FieldStatus, InferredField, LensFixture } from "../types";

/** Which quote is shown in the document, and how a fact asks to show one. */
export const EvidenceContext = createContext<{
  activeId?: string;
  select?: (evidence: EvidenceRef) => void;
}>({});

const countryOptions = [...COUNTRIES].sort((a, b) => a.name.localeCompare(b.name));
const productOptions = productFixtures.filter((product) => product.tag);

const inputClass =
  "min-h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

// Only what needs the person's attention gets a marker; the rest stays quiet.
const attention: Partial<Record<FieldStatus, { text: string; className: string }>> = {
  needs_review: { text: "Check this", className: "bg-status-needs-review text-status-needs-review-foreground" },
  conflict: { text: "Choose one", className: "bg-status-conflict text-status-conflict-foreground" },
  missing: { text: "Missing", className: "bg-status-needs-review text-status-needs-review-foreground" },
  edited: { text: "Changed by you", className: "bg-muted text-muted-foreground" },
};

const bare = (text: unknown) => String(text).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** A cited passage as a button that shows it in the document. */
export function QuoteChip({ evidence, value }: { evidence: EvidenceRef; value: unknown }) {
  const { activeId, select } = useContext(EvidenceContext);
  const active = evidence.id === activeId;
  const where = `${evidence.filename}${evidence.page ? `, page ${evidence.page}` : ""}`;
  return (
    <button
      type="button"
      title={where}
      aria-label={`Show "${evidence.quote}" in ${where}`}
      aria-pressed={active}
      onClick={() => select?.(evidence)}
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        active
          ? "border-primary bg-primary/10 text-foreground"
          : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground",
      )}
    >
      <Quote className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
      {/* A quote that only repeats the value above it is not printed twice. */}
      <span className="truncate">{bare(evidence.quote) === bare(value) ? "Show in document" : evidence.quote}</span>
    </button>
  );
}

function YesNo({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="mt-1.5 inline-flex rounded-md border border-border p-0.5">
      {[true, false].map((option) => (
        <button
          key={String(option)}
          type="button"
          role="radio"
          aria-checked={value === option}
          onClick={() => value !== option && onChange(option)}
          className={cn(
            "min-w-14 rounded px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            value === option ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option ? "Yes" : "No"}
        </button>
      ))}
    </div>
  );
}

/**
 * One fact: what Lens read, the passages it read it from, and a way to
 * correct it. Agreeing needs no click; continuing the step confirms it.
 */
function Fact({
  field,
  problem,
  locked = false,
}: {
  field: InferredField;
  /** Why the value blocks the booking, if it does. */
  problem?: string;
  /** The booking form fixes this value, so it cannot be changed. */
  locked?: boolean;
}) {
  const spec = fieldSpecs[field.key];
  const input = locked ? "readonly" : (spec?.input ?? "text");
  const label = spec?.label ?? field.label;
  const saveField = useLensStore((state) => state.saveField);
  const empty = field.value === "" || field.value === undefined || field.value === null;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const marker = empty ? undefined : attention[field.status];
  // Two candidates are offered as two buttons, not as a list of every country.
  const choices = field.status === "conflict" && input === "country" ? (field.options ?? []) : [];
  const id = `field-${field.key}`;
  const { activeId } = useContext(EvidenceContext);
  const shown = field.evidence.some((evidence) => evidence.id === activeId);

  useEffect(() => setEditing(false), [field.value]);

  const save = (value: string | boolean) => {
    void saveField({ key: field.key, value });
    setEditing(false);
  };
  const edit = () => {
    setDraft(empty || choices.length ? "" : String(field.value));
    setEditing(true);
  };

  return (
    <div
      data-field={field.key}
      data-fact={field.key}
      className={cn("scroll-mt-24 px-4 py-3.5 transition-colors sm:px-5", shown && "bg-primary/[0.04]")}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <label htmlFor={editing ? id : undefined} className="text-xs font-medium text-muted-foreground">
            {label}
          </label>
          {input === "boolean" ? (
            <div>
              <YesNo label={label} value={field.value === true} onChange={save} />
            </div>
          ) : editing ? (
            <form
              className="mt-1.5 flex flex-wrap gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (draft.trim()) save(draft);
              }}
              onKeyDown={(event) => event.key === "Escape" && setEditing(false)}
            >
              {input === "country" || input === "product" ? (
                // A choice is saved as soon as it is made.
                <select
                  id={id}
                  autoFocus
                  value={draft}
                  onChange={(event) => event.currentTarget.value && save(event.currentTarget.value)}
                  className={cn(inputClass, "flex-1")}
                >
                  <option value="">{input === "country" ? "Choose a country" : "Choose a notarisation"}</option>
                  {input === "country"
                    ? countryOptions.map((country) => (
                        <option key={country.code} value={country.code}>
                          {country.name}
                        </option>
                      ))
                    : productOptions.map((product) => (
                        <option key={product.id} value={product.key}>
                          {product.title}
                        </option>
                      ))}
                </select>
              ) : (
                <>
                  <input
                    id={id}
                    autoFocus
                    value={draft}
                    onChange={(event) => setDraft(event.currentTarget.value)}
                    placeholder={spec?.placeholder}
                    className={cn(inputClass, "flex-1 basis-64")}
                  />
                  <Button type="submit" disabled={!draft.trim()}>
                    Save
                  </Button>
                </>
              )}
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </form>
          ) : choices.length ? (
            <div className="mt-1.5 flex flex-wrap gap-2">
              {choices.map((code) => (
                <Button key={code} type="button" variant="outline" onClick={() => save(code)}>
                  {countryName(code)}
                </Button>
              ))}
            </div>
          ) : (
            <p className={cn("mt-0.5 break-words text-base font-semibold", empty ? "text-muted-foreground" : "text-foreground")}>
              {empty ? "Missing" : formatFieldValue(field)}
            </p>
          )}
        </div>
        {marker ? (
          <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", marker.className)}>
            {marker.text}
          </span>
        ) : null}
        {input !== "boolean" && input !== "readonly" && !editing ? (
          <Button
            type="button"
            size="sm"
            variant={empty ? "primary" : "ghost"}
            onClick={edit}
            aria-label={empty ? `${spec?.addLabel ?? "Add"}: ${label}` : `Edit ${label}`}
            title={choices.length ? "Choose another country" : undefined}
            className="shrink-0"
          >
            {empty ? <Plus className="h-3.5 w-3.5" aria-hidden="true" /> : <Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
            {empty ? (spec?.addLabel ?? "Add") : choices.length ? "Another" : "Edit"}
          </Button>
        ) : null}
      </div>

      {field.explanation ? (
        <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{field.explanation}</p>
      ) : null}

      {problem && !empty && !choices.length ? (
        <p className="mt-2 flex items-start gap-2 text-sm text-status-conflict-foreground">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {problem}
        </p>
      ) : null}

      {field.evidence.length ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {field.evidence.map((evidence) => (
            <QuoteChip key={evidence.id} evidence={evidence} value={field.value} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function absentField(key: string): InferredField {
  return {
    key,
    label: fieldSpecs[key]?.label ?? key,
    value: "",
    status: "missing",
    evidence: [],
    explanation: fieldSpecs[key]?.whenAbsent,
    requiresConfirmation: true,
  };
}

/**
 * The facts for the given keys as one group. A key the documents said
 * nothing about is shown empty when it is `required`, otherwise left out.
 */
export function Facts({
  fixture,
  keys,
  required = [],
}: {
  fixture: LensFixture;
  keys: string[];
  required?: string[];
}) {
  const blockers = useLensStore((state) => state.blockers);
  const product = productByKey(String(fieldByKey(fixture.inference, "recommendedProduct")?.value ?? ""));
  const fields = keys.flatMap((key) => {
    const field = fieldByKey(fixture.inference, key) ?? (required.includes(key) ? absentField(key) : undefined);
    return field ? [field] : [];
  });
  if (!fields.length) return null;

  return (
    <div className="divide-y divide-border rounded-xl border border-border bg-card">
      {fields.map((field) => (
        <Fact
          key={field.key}
          field={field}
          problem={blockers.find((blocker) => blocker.field === field.key)?.message}
          locked={field.key === "apostille" && product?.apostilleRequired}
        />
      ))}
    </div>
  );
}
