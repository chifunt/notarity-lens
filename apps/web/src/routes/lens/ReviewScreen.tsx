import { useNavigate } from "react-router-dom";
import { ArrowLeft, CircleAlert, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PayloadPreview } from "@/features/lens/components/PayloadPreview";
import { ReviewSection } from "@/features/lens/components/ReviewSection";
import {
  formatAddress,
  formatBooleanChoice,
  formatCountry,
  formatFieldValue,
  formatParticipants,
  formatProductName,
  formatSlot,
} from "@/features/lens/display";
import { fieldByKey, unresolvedFields } from "@/features/lens/edits";
import { formatEuro } from "@/features/lens/format";
import { useLensStore } from "@/features/lens/store";
import type { FieldStatus, LensFixture } from "@/features/lens/types";
import { RequireFixture, ScreenFrame, fieldSpecs, screenForField } from "./shared";

const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Vienna";

function statusOf(fixture: LensFixture, key: string, fallback: FieldStatus = "missing"): FieldStatus {
  return fieldByKey(fixture.inference, key)?.status ?? fallback;
}

export function ReviewScreen() {
  const navigate = useNavigate();
  const price = useLensStore((state) => state.price);
  const blockers = useLensStore((state) => state.blockers);
  const selectedSlot = useLensStore((state) => state.selectedSlot);
  const engine = useLensStore((state) => state.engine);
  const loading = useLensStore((state) => state.loading);
  const submitBooking = useLensStore((state) => state.submitBooking);
  const confirmFields = useLensStore((state) => state.confirmFields);

  return (
    <RequireFixture>
      {(fixture) => {
        const payload = fixture.payload;
        const unresolved = unresolvedFields(fixture.inference);
        const open = [
          ...blockers.map((blocker) => ({
            key: blocker.field,
            text: blocker.message,
            action: `Add ${fieldSpecs[blocker.field]?.label.toLowerCase() ?? "it"}`,
          })),
          ...unresolved
            .filter((field) => !blockers.some((blocker) => blocker.field === field.key))
            .map((field) => ({
              key: field.key,
              text: `${field.label}: ${formatFieldValue(field)} has not been confirmed.`,
              action: "Review",
            })),
          ...(selectedSlot ? [] : [{ key: "participantSlot", text: "Choose an appointment time.", action: "Choose time" }]),
        ];
        const ready = Boolean(payload && price) && open.length === 0;
        const live = engine.notarity === "live";
        const go = (key: string) => () => navigate(screenForField(key));

        return (
          <ScreenFrame>
            <div className="mx-auto grid max-w-4xl gap-5">
              <div>
                <h1 className="text-3xl font-semibold text-foreground">Check your answers</h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                  Lens prepared this from your documents. Nothing is sent until you create the
                  booking request.
                </p>
              </div>

              {open.length ? (
                <section
                  aria-label="Still needed"
                  className="rounded-xl border border-status-needs-review bg-status-needs-review p-5 text-status-needs-review-foreground"
                >
                  <div className="flex items-center gap-2">
                    <CircleAlert className="h-5 w-5" aria-hidden="true" />
                    <h2 className="text-base font-semibold">
                      {open.length} thing{open.length === 1 ? "" : "s"} still needed before you can book
                    </h2>
                  </div>
                  <ul className="mt-3 grid gap-2">
                    {open.map((item) => (
                      <li key={item.key} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span>{item.text}</span>
                        <span className="flex gap-2">
                          {item.action === "Review" ? (
                            <Button type="button" size="sm" onClick={() => void confirmFields([item.key])}>
                              Confirm
                            </Button>
                          ) : null}
                          <Button type="button" size="sm" variant="outline" onClick={go(item.key)}>
                            {item.action}
                          </Button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <ReviewSection
                title="Where and what"
                disabled={loading}
                rows={[
                  {
                    label: "Country of use",
                    value: formatCountry(fixture.inference.countryOfUse.value),
                    status: fixture.inference.countryOfUse.status,
                    onChange: go("countryOfUse"),
                  },
                  {
                    label: "Notarisation",
                    value: payload
                      ? payload.products.map((product) => formatProductName(product.id)).join(" + ")
                      : formatFieldValue(fieldByKey(fixture.inference, "recommendedProduct") ?? ({ value: "" } as never)),
                    status: statusOf(fixture, "recommendedProduct"),
                    onChange: go("recommendedProduct"),
                  },
                  {
                    label: "Apostille",
                    value: payload
                      ? payload.products.some((product) => product.apostille === true)
                        ? "Yes"
                        : "No"
                      : formatBooleanChoice(fixture.inference.apostille?.value),
                    status: statusOf(fixture, "apostille", "not_applicable"),
                    onChange: go("apostille"),
                  },
                  {
                    label: "Documents",
                    value: fixture.documents.map((document) => document.filename).join(", "),
                    status: "confirmed",
                  },
                ]}
              />

              <ReviewSection
                title="People and appointment"
                disabled={loading}
                rows={[
                  {
                    label: "Signer",
                    value: String(fieldByKey(fixture.inference, "participant")?.value ?? "Not provided"),
                    status: statusOf(fixture, "participant"),
                    onChange: go("participant"),
                  },
                  {
                    label: "Invited by email",
                    value: payload
                      ? formatParticipants(payload)
                      : String(fieldByKey(fixture.inference, "participantEmail")?.value ?? "Not provided"),
                    status: statusOf(fixture, "participantEmail"),
                    onChange: go("participantEmail"),
                  },
                  {
                    label: "Appointment",
                    value: selectedSlot ? formatSlot(selectedSlot, localZone) : "Not chosen",
                    status: selectedSlot ? "confirmed" : "missing",
                    onChange: go("participant"),
                  },
                ]}
              />

              <ReviewSection
                title="Billing, delivery and price"
                disabled={loading}
                rows={[
                  {
                    label: "Billing address",
                    value: payload
                      ? formatAddress(payload.billingDetails)
                      : String(fixture.inference.billingAddress?.value ?? "Not provided"),
                    status: statusOf(fixture, "billingAddress"),
                    onChange: go("billingAddress"),
                  },
                  {
                    label: "Paper original",
                    value: payload?.hardCopy.hardCopy
                      ? `Shipped to ${formatAddress(payload.shippingDetails)}`
                      : fixture.inference.hardCopy?.value === true
                        ? "Wanted; delivery address needed"
                        : "Not needed, delivered digitally",
                    status: payload?.hardCopy.hardCopy
                      ? statusOf(fixture, "shippingAddress")
                      : statusOf(fixture, "hardCopy", "not_applicable"),
                    onChange: go("hardCopy"),
                  },
                  {
                    label: "Total",
                    value: price ? formatEuro(price.confirmedPrice) : "Not priced yet",
                    status: price ? "confirmed" : "missing",
                    onChange: () => navigate("/lens/cost"),
                  },
                ]}
              />

              {payload ? <PayloadPreview payload={payload} /> : null}

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate("/lens/appointment")}
                  disabled={loading}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back
                </Button>
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-xs text-muted-foreground">
                    {live
                      ? "Prices and times come from Notarity staging. The request is validated, not sent."
                      : "Demo mode: the request is built and validated, not sent to Notarity."}
                  </p>
                  <Button
                    type="button"
                    size="lg"
                    disabled={!ready || loading}
                    onClick={async () => {
                      if (await submitBooking()) navigate("/lens/success");
                    }}
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {loading ? "Creating…" : "Create demo booking request"}
                  </Button>
                </div>
              </div>
            </div>
          </ScreenFrame>
        );
      }}
    </RequireFixture>
  );
}
