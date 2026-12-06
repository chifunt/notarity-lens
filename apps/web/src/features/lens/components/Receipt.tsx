import { formatEuro, formatEuroFromCents } from "../format";
import type { PriceResponse } from "../types";

/** The itemised price, in the lines Notarity's pricing endpoint returns. */
export function Receipt({ price }: { price: PriceResponse | null }) {
  return (
    <section aria-label="Price" className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold text-foreground">Price</h2>
      {price ? (
        <>
          <dl className="mt-3 grid gap-2 text-sm">
            {price.lines.map((line, index) => (
              <div key={`${line.name}-${index}`} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{line.name}</dt>
                <dd className="font-medium tabular-nums text-foreground">{formatEuroFromCents(line.net)}</dd>
              </div>
            ))}
            <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-border pt-3">
              <dt className="font-semibold text-foreground">Total</dt>
              <dd className="text-2xl font-semibold tabular-nums text-foreground">
                {formatEuro(price.confirmedPrice)}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {price.source === "live"
              ? "Priced by Notarity's pricing endpoint."
              : "From the challenge's price list, bundled with this demo."}
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Priced once the details above are complete.</p>
      )}
    </section>
  );
}
