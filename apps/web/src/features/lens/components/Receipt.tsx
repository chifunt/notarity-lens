import { useState, type ReactNode } from "react";
import { Euro, HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatEuro, formatEuroFromCents } from "../format";
import type { PriceResponse } from "../types";

/**
 * The itemised price, in the shape Notarity's pricing endpoint returns it.
 * `detailed` is the full card on the cost step; otherwise it is the rail.
 */
export function Receipt({
  price,
  pendingReason,
  action,
  detailed = false,
}: {
  price: PriceResponse | null;
  /** Shown instead of a price while the booking cannot be priced yet. */
  pendingReason?: string;
  action?: ReactNode;
  detailed?: boolean;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const live = price?.source === "live";

  return (
    <section
      aria-label="Price"
      className="lens-card-motion rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Euro className="h-5 w-5 text-primary" aria-hidden="true" />
          <h2 className={detailed ? "text-xl font-semibold text-foreground" : "text-base font-semibold text-foreground"}>
            {detailed ? "Itemised price" : "Receipt"}
          </h2>
        </div>
        {price ? (
          <span className="rounded-full bg-status-inferred px-2 py-0.5 text-xs font-medium text-status-inferred-foreground">
            {live ? "Notarity pricing" : "Demo price list"}
          </span>
        ) : null}
      </div>

      {price ? (
        <>
          <div className="mt-4 grid gap-2">
            {price.lines.map((line, index) => (
              <div
                key={`${line.name}-${index}`}
                style={{ animationDelay: `${index * 55}ms` }}
                className="lens-receipt-line flex justify-between gap-3 text-sm"
              >
                <span className="text-muted-foreground">{line.name}</span>
                <span className="font-medium text-foreground">{formatEuroFromCents(line.net)}</span>
              </div>
            ))}
          </div>
          <div className="lens-receipt-total mt-4 flex items-baseline justify-between gap-3 border-t border-border pt-4">
            <span className="text-sm font-semibold text-foreground">Total</span>
            <span className={detailed ? "text-3xl font-semibold text-foreground" : "text-xl font-semibold text-foreground"} data-testid="price-total">
              {formatEuro(price.confirmedPrice)}
            </span>
          </div>
        </>
      ) : (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {pendingReason ?? "The price appears once the country and the notarisation are known."}
        </p>
      )}

      {detailed && price ? (
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-3 -ml-2"
            aria-expanded={helpOpen}
            onClick={() => setHelpOpen((open) => !open)}
          >
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
            Where does this price come from?
          </Button>
          {helpOpen ? (
            <p className="lens-screen-enter mt-2 rounded-md bg-lens-surface-muted p-3 text-sm leading-6 text-muted-foreground">
              {live
                ? "These lines are the answer of Notarity's pricing endpoint for exactly this booking. Lens does not calculate prices itself."
                : "This demo has no connection to Notarity, so the lines come from a bundled copy of the challenge's price list. With a connection, Notarity's pricing endpoint answers instead and its total is the one that is submitted."}{" "}
              The country of use, the notarisation, an apostille and a hard copy are what change it.
            </p>
          ) : null}
        </>
      ) : null}

      {action ? <div className="mt-4 border-t border-border pt-4">{action}</div> : null}
    </section>
  );
}
