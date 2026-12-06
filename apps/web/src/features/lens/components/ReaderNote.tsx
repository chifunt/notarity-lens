import { useLensStore } from "../store";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * What the model did and how its answer was checked. Shown only when a model
 * read the documents, or was meant to and could not.
 */
export function ReaderNote() {
  const reader = useLensStore((state) => state.engine.reader);
  if (reader.kind !== "llm") {
    return reader.warning ? (
      <p className="text-sm text-muted-foreground">{reader.warning}</p>
    ) : null;
  }

  const { grounded = 0, dropped = 0, filled = [] } = reader.grounding ?? {};
  const checks = [
    `${count(grounded, "quote", "quotes")} found in the document`,
    dropped ? `${count(dropped, "quote", "quotes")} not found and removed` : undefined,
    filled.length
      ? `${count(filled.length, "detail", "details")} added by the rule-based reader`
      : undefined,
  ].filter(Boolean);

  return (
    <p className="text-sm leading-6 text-muted-foreground" data-testid="reader-note">
      Read by{" "}
      <span className="font-medium text-foreground">
        {reader.model ?? "a language model"}
      </span>
      . {checks.join(", ")}.
    </p>
  );
}
