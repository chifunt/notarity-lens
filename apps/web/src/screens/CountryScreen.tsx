import { Home, Truck } from "lucide-react";
import { Facts } from "@/features/lens/components/Facts";
import { ReaderNote } from "@/features/lens/components/ReaderNote";
import { formatCountry, homeCountry, shippingCountry } from "@/features/lens/display";
import type { LensFixture } from "@/features/lens/types";
import { StepLayout } from "./StepLayout";

/**
 * The other countries in the documents, named for what they are. This is the
 * distinction a single "destination country" field hides.
 */
function OtherCountries({ fixture }: { fixture: LensFixture }) {
  const home = homeCountry(fixture);
  const shipping = shippingCountry(fixture);
  const rows = [
    home
      ? { icon: Home, role: "You live in", country: home, note: "Billing only" }
      : undefined,
    shipping
      ? {
          icon: Truck,
          role: "The hard copy is sent to",
          country: shipping,
          note: "Delivery only",
        }
      : undefined,
  ].filter((row) => row !== undefined);
  if (!rows.length) return null;

  return (
    <section aria-label="Also in your documents">
      <h2 className="text-sm font-medium text-muted-foreground">
        Also in your documents, without effect on the booking
      </h2>
      <dl className="mt-2 divide-y divide-border rounded-xl border border-border bg-card">
        {rows.map((row) => (
          <div key={row.role} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <row.icon
              className="h-4 w-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <dt className="text-sm text-muted-foreground">{row.role}</dt>
            <dd className="flex flex-1 items-baseline justify-between gap-3">
              <span className="text-sm font-semibold text-foreground">
                {formatCountry(row.country)}
              </span>
              <span className="text-xs text-muted-foreground">{row.note}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function CountryScreen() {
  return (
    <StepLayout
      step="/country"
      title="Where will the document be used?"
      lead="The country whose authority, bank or registry receives it. It decides which notarisation you need."
      confirms={["countryOfUse"]}
      continueLabel={({ inference: { countryOfUse } }) =>
        countryOfUse.value && countryOfUse.status !== "conflict"
          ? `Confirm ${formatCountry(countryOfUse.value)}`
          : "Continue"
      }
    >
      {(fixture) => (
        <>
          <Facts fixture={fixture} keys={["countryOfUse"]} required={["countryOfUse"]} />
          <OtherCountries fixture={fixture} />
          <ReaderNote />
        </>
      )}
    </StepLayout>
  );
}
