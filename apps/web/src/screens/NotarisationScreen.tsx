import { FileText } from "lucide-react";
import { productByKey } from "@notarity-lens/shared";
import { Facts } from "@/features/lens/components/Facts";
import { formatCountry } from "@/features/lens/display";
import { fieldByKey } from "@/features/lens/edits";
import { formatEuroFromCents } from "@/features/lens/format";
import { useLensStore } from "@/features/lens/store";
import type { LensFixture } from "@/features/lens/types";
import { StepLayout } from "./StepLayout";

const tag = "rounded-full px-2 py-0.5 text-xs font-medium";

/**
 * What the booking form produces for this country and notarisation: the
 * chosen product, anything the form adds by itself, and each one's files.
 */
function Booking({ fixture }: { fixture: LensFixture }) {
  const route = useLensStore((state) => state.route);
  if (!route?.products.length) return null;

  return (
    <section aria-labelledby="booking-title" className="rounded-xl border border-border bg-card">
      <h2 id="booking-title" className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground sm:px-5">
        Your booking for {formatCountry(fixture.inference.countryOfUse.value)}
      </h2>
      <ul className="divide-y divide-border">
        {route.products.map((product) => {
          const selection = fixture.payload?.products.find((item) => item.id === product.id);
          return (
            <li key={product.id} className="px-4 py-3 sm:px-5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-semibold text-foreground">{product.title}</h3>
                <span className="text-sm font-medium tabular-nums text-foreground">
                  {product.baseFee ? formatEuroFromCents(product.baseFee) : "Included"}
                </span>
              </div>
              <p className="mt-0.5 text-sm leading-6 text-muted-foreground">{product.description}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {route.autoAddedProductIds.includes(product.id) ? (
                  <span className={`${tag} bg-status-inferred text-status-inferred-foreground`}>
                    Added by the booking form
                  </span>
                ) : null}
                {selection?.files.map((filename) => (
                  <span key={filename} className={`${tag} inline-flex max-w-full items-center gap-1 bg-muted text-muted-foreground`}>
                    <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{filename}</span>
                  </span>
                ))}
                {selection?.documentsNotReadyYet ? (
                  <span className={`${tag} bg-status-needs-review text-status-needs-review-foreground`}>
                    Document to hand in later
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function NotarisationScreen() {
  const warnings = useLensStore((state) => state.warnings);
  return (
    <StepLayout
      step="/notarisation"
      title="Your notarisation"
      lead="Worked out from your documents and Notarity's booking form. Change anything that is wrong."
      confirms={["recommendedProduct", "requiredCompanionDocument", "apostille", "hardCopy", "shippingAddress"]}
    >
      {(fixture) => {
        const product = productByKey(String(fieldByKey(fixture.inference, "recommendedProduct")?.value ?? ""));
        const wantsOriginal = fixture.inference.hardCopy?.value === true;
        const options = [
          "recommendedProduct",
          "requiredCompanionDocument",
          ...(product?.showApostille === false ? [] : ["apostille"]),
          ...(product?.hardCopySupported === false ? [] : ["hardCopy", ...(wantsOriginal ? ["shippingAddress"] : [])]),
        ];
        return (
          <>
            <Facts fixture={fixture} keys={options} required={["recommendedProduct"]} />
            <Booking fixture={fixture} />
            {warnings.map((warning) => (
              <p key={warning} className="text-sm text-muted-foreground">
                {warning}
              </p>
            ))}
          </>
        );
      }}
    </StepLayout>
  );
}
