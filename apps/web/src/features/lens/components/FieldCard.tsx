import { useEffect, useState } from "react";
import { Check, CircleAlert, HelpCircle, Pencil, Plus, Save } from "lucide-react";
import { COUNTRIES, productFixtures } from "@notarity-lens/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatFieldValue } from "../display";
import type { EvidenceRef, InferredField } from "../types";
import { EvidenceChip } from "./EvidenceChip";
import { StatusBadge } from "./StatusBadge";

export type FieldInput = "text" | "boolean" | "country" | "product";

const countryOptions = [...COUNTRIES].sort((a, b) => a.name.localeCompare(b.name));
const productOptions = productFixtures.filter((product) => product.tag);

const inputClass =
  "min-h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function isEmpty(field: InferredField) {
  return field.value === "" || field.value === undefined || field.value === null;
}

function draftOf(field: InferredField) {
  if (typeof field.value === "boolean") return field.value ? "true" : "false";
  return isEmpty(field) ? "" : String(field.value);
}

/**
 * One fact: what Lens read, where it read it, and the three things a person
 * can do with it: agree, correct it, or say they are not sure.
 */
export function FieldCard({
  field,
  input = "text",
  placeholder,
  addLabel = "Add",
  problem,
  activeEvidenceId,
  onConfirm,
  onUnsure,
  onSave,
  onEvidenceSelect,
}: {
  field: InferredField;
  input?: FieldInput;
  placeholder?: string;
  addLabel?: string;
  /** Why this field currently blocks the booking, if it does. */
  problem?: string;
  activeEvidenceId?: string;
  onConfirm?: () => void;
  onUnsure?: () => void;
  onSave: (value: string | boolean) => void;
  onEvidenceSelect?: (evidence: EvidenceRef) => void;
}) {
  const empty = isEmpty(field);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(draftOf(field));

  useEffect(() => {
    setDraft(draftOf(field));
    setEditing(false);
  }, [field]);

  const save = () => {
    onSave(input === "boolean" ? draft === "true" : draft);
    setEditing(false);
  };
  const canSave = input === "boolean" || draft.trim().length > 0;
  const inputId = `field-${field.key}`;

  return (
    <article
      data-field={field.key}
      className={cn(
        "lens-card-motion rounded-xl border bg-card p-4 shadow-[var(--shadow-card)]",
        problem ? "border-status-conflict-foreground/40" : "border-border",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <label htmlFor={inputId} className="text-xs font-medium uppercase text-muted-foreground">
            {field.label}
          </label>
          {editing ? (
            <form
              className="mt-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (canSave) save();
              }}
            >
              {input === "boolean" ? (
                <select id={inputId} value={draft} onChange={(event) => setDraft(event.currentTarget.value)} className={inputClass}>
                  <option value="true">Yes, needed</option>
                  <option value="false">Not needed</option>
                </select>
              ) : input === "country" ? (
                <select id={inputId} value={draft} onChange={(event) => setDraft(event.currentTarget.value)} className={inputClass}>
                  <option value="">Choose a country</option>
                  {countryOptions.map((country) => (
                    <option key={country.code} value={country.code}>
                      {country.name}
                    </option>
                  ))}
                </select>
              ) : input === "product" ? (
                <select id={inputId} value={draft} onChange={(event) => setDraft(event.currentTarget.value)} className={inputClass}>
                  <option value="">Choose a notarisation</option>
                  {productOptions.map((product) => (
                    <option key={product.id} value={product.key}>
                      {product.title}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={inputId}
                  autoFocus
                  value={draft}
                  onChange={(event) => setDraft(event.currentTarget.value)}
                  placeholder={placeholder}
                  className={inputClass}
                />
              )}
            </form>
          ) : (
            <h3 id={inputId} className="mt-1 break-words text-lg font-semibold text-foreground">
              {formatFieldValue(field)}
            </h3>
          )}
        </div>
        <StatusBadge status={field.status} />
      </div>

      {field.explanation ? (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">{field.explanation}</p>
      ) : null}

      {problem ? (
        <p className="mt-3 flex items-start gap-2 rounded-md bg-status-conflict px-3 py-2 text-sm text-status-conflict-foreground">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {problem}
        </p>
      ) : null}

      {field.evidence.length ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {field.evidence.map((evidence) => (
            <EvidenceChip
              key={evidence.id}
              evidence={evidence}
              compact
              active={evidence.id === activeEvidenceId}
              onSelect={onEvidenceSelect}
            />
          ))}
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {editing ? (
          <>
            <Button type="button" size="sm" onClick={save} disabled={!canSave}>
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setDraft(draftOf(field));
                setEditing(false);
              }}
            >
              Cancel
            </Button>
          </>
        ) : (
          <>
            {onConfirm && !empty && field.status !== "confirmed" ? (
              <Button type="button" size="sm" onClick={onConfirm} aria-label={`Confirm ${field.label}`}>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Confirm
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant={empty ? "primary" : "outline"}
              onClick={() => setEditing(true)}
              aria-label={`${empty ? addLabel : "Edit"} ${field.label}`}
            >
              {empty ? (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {empty ? addLabel : "Edit"}
            </Button>
            {onUnsure && !empty && field.status !== "needs_review" ? (
              <Button type="button" size="sm" variant="ghost" onClick={onUnsure}>
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                I am not sure
              </Button>
            ) : null}
          </>
        )}
      </div>
    </article>
  );
}
