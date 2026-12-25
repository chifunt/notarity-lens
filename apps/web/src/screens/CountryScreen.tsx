import { Home, Truck } from "lucide-react";
import { Facts, QuoteChip } from "@/features/lens/components/Facts";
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
      ? {
          key: "billingAddress",
          icon: Home,
          role: "You live in",
          country: home,
          note: "Billing only",
          field: fixture.inference.billingAddress,
        }
      : undefined,
    shipping
      ? {
          key: "shippingAddress",
          icon: Truck,
          role: "The hard copy is sent to",
          country: shipping,
          note: "Delivery only",
          field: fixture.inference.shippingAddress,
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
          <div key={row.role} data-fact={row.key} className="scroll-mt-24 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-3">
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
            {/* The passage that shows why this country is not the country of use. */}
            {row.field?.evidence.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5 pl-7">
                {row.field.evidence.map((evidence) => (
                  <QuoteChip key={evidence.id} evidence={evidence} value={row.field?.value} />
                ))}
              </div>
            ) : null}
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
