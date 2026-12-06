import { useNavigate } from "react-router-dom";
import { FileText, Link2, PackageCheck } from "lucide-react";
import { formatCountry } from "@/features/lens/display";
import { formatEuroFromCents } from "@/features/lens/format";
import { useLensStore } from "@/features/lens/store";
import type { LensFixture } from "@/features/lens/types";
import { ContinueButton, FieldList, RequireFixture, ScreenFrame } from "./shared";

/**
 * The route the booking form produces for this country and product: the
 * picked product, anything the form adds by itself, and the files attached
 * to each.
 */
function RouteCard({ fixture }: { fixture: LensFixture }) {
  const route = useLensStore((state) => state.route);
  const country = formatCountry(fixture.inference.countryOfUse.value);

  if (!route?.products.length) {
    return (
      <section className="rounded-xl border border-dashed border-border bg-card p-5 text-sm leading-6 text-muted-foreground shadow-[var(--shadow-card)]">
        {route
          ? `For ${country}, this booking form offers: ${route.availableProducts.map((product) => product.title).join(", ") || "no products"}. Choose one below.`
          : "The route appears once the country of use is known."}
      </section>
    );
  }

  return (
    <section className="lens-card-motion rounded-xl border border-border bg-card shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-2 border-b border-border px-5 py-4">
        <PackageCheck className="h-5 w-5 text-primary" aria-hidden="true" />
        <h2 className="text-base font-semibold text-foreground">Your route for {country}</h2>
      </div>
      <ol className="divide-y divide-border">
        {route.products.map((product, index) => {
          const selection = fixture.payload?.products.find((item) => item.id === product.id);
          const added = route.autoAddedProductIds.includes(product.id);
          return (
            <li key={product.id} className="flex gap-4 px-5 py-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-base font-semibold text-foreground">{product.title}</h3>
                  <span className="text-sm font-medium text-foreground">
                    {product.baseFee ? formatEuroFromCents(product.baseFee) : "Included"}
                  </span>
                </div>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{product.description}</p>
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  {added ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-status-inferred px-2 py-1 font-medium text-status-inferred-foreground">
                      <Link2 className="h-3 w-3" aria-hidden="true" />
                      Added automatically: always required with {route.products[0]?.title}
                    </span>
                  ) : null}
                  {selection?.apostille ? (
                    <span className="rounded-full bg-lens-surface-muted px-2 py-1 font-medium text-foreground/80">
                      With apostille
                    </span>
                  ) : null}
                  {selection?.files.map((filename) => (
                    <span
                      key={filename}
                      className="inline-flex max-w-full items-center gap-1 rounded-full bg-lens-surface-muted px-2 py-1 text-muted-foreground"
                    >
                      <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{filename}</span>
                    </span>
                  ))}
                  {selection?.documentsNotReadyYet ? (
                    <span className="rounded-full bg-status-needs-review px-2 py-1 font-medium text-status-needs-review-foreground">
                      Document still to be handed in
                    </span>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="border-t border-border px-5 py-3 text-xs leading-5 text-muted-foreground">
        Products and options come from Notarity's booking form for {country}, not from the document
        reader.
      </p>
    </section>
  );
}

export function PlanScreen() {
  const navigate = useNavigate();
  const confirmFields = useLensStore((state) => state.confirmFields);
  const warnings = useLensStore((state) => state.warnings);

  return (
    <RequireFixture>
      {(fixture) => (
        <ScreenFrame
          receipt
          railAction={
            <ContinueButton
              onClick={() => {
                void confirmFields([
                  "recommendedProduct",
                  "requiredCompanionDocument",
                  "apostille",
                  "hardCopy",
                  "shippingAddress",
                ]);
                navigate("/lens/cost");
              }}
            >
              Confirm route
            </ContinueButton>
          }
        >
          <div className="mx-auto grid max-w-4xl gap-5">
            <div>
              <h1 className="text-3xl font-semibold text-foreground">Your booking route</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                You do not have to pick from a product list. This is what your documents need, and
                you can change it.
              </p>
            </div>
            <RouteCard fixture={fixture} />
            {warnings.map((warning) => (
              <p
                key={warning}
                className="rounded-md bg-status-needs-review px-4 py-3 text-sm text-status-needs-review-foreground"
              >
                {warning}
              </p>
            ))}
            <section className="grid gap-3">
              <FieldList
                fixture={fixture}
                keys={[
                  "recommendedProduct",
                  "requiredCompanionDocument",
                  "apostille",
                  "hardCopy",
                  "shippingAddress",
                ]}
                required={["recommendedProduct"]}
                onEvidenceSelect={() => navigate("/lens/evidence")}
              />
            </section>
          </div>
        </ScreenFrame>
      )}
    </RequireFixture>
  );
}
