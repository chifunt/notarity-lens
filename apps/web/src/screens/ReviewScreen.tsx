import { Link, useNavigate } from "react-router-dom";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/features/lens/components/AppShell";
import { Receipt } from "@/features/lens/components/Receipt";
import { RequestPreview } from "@/features/lens/components/RequestPreview";
import {
  formatAddress,
  formatBooleanChoice,
  formatCountry,
  formatFieldValue,
  formatProductName,
  formatSlot,
} from "@/features/lens/display";
import { fieldByKey, unresolvedFields } from "@/features/lens/edits";
import { fieldLabel, fieldSpecs } from "@/features/lens/fields";
import { useLensStore } from "@/features/lens/store";
import { ErrorBanner, RequireFixture, StepBar } from "./StepLayout";

const link = "font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

export function ReviewScreen() {
  const navigate = useNavigate();
  const price = useLensStore((state) => state.price);
  const blockers = useLensStore((state) => state.blockers);
  const selectedSlot = useLensStore((state) => state.selectedSlot);
  const loading = useLensStore((state) => state.loading);
  const submitBooking = useLensStore((state) => state.submitBooking);
  const confirmFields = useLensStore((state) => state.confirmFields);

  return (
    <RequireFixture>
      {(fixture) => {
        const { inference, payload } = fixture;
        const value = (key: string) => {
          const field = fieldByKey(inference, key);
          return field ? formatFieldValue(field) : "Missing";
        };
        const blocked = new Set(blockers.map((blocker) => blocker.field));
        const unconfirmed = unresolvedFields(inference).filter((field) => !blocked.has(field.key));
        const open = [
          ...blockers.map((blocker) => ({ key: blocker.field, text: blocker.message, to: fieldSpecs[blocker.field]?.step })),
          ...unconfirmed.map((field) => ({
            key: field.key,
            text: `${fieldLabel(field.key)}: ${formatFieldValue(field)}`,
            to: fieldSpecs[field.key]?.step,
          })),
          ...(selectedSlot ? [] : [{ key: "slot", text: "Choose a time.", to: "/appointment" as const }]),
        ];
        const ready = Boolean(payload && price) && open.length === 0;

        const rows: Array<{ label: string; value: string; to: string }> = [
          { label: "Country of use", value: formatCountry(inference.countryOfUse.value), to: "/country" },
          {
            label: "Notarisation",
            value: payload
              ? payload.products.map((product) => formatProductName(product.id)).join(" + ")
              : value("recommendedProduct"),
            to: "/notarisation",
          },
          {
            label: "Apostille",
            value: formatBooleanChoice(
              payload ? payload.products.some((product) => product.apostille === true) : inference.apostille?.value,
            ),
            to: "/notarisation",
          },
          {
            label: "Hard copy",
            value: payload?.hardCopy.hardCopy ? `Sent to ${formatAddress(payload.shippingDetails)}` : "No, delivered digitally",
            to: "/notarisation",
          },
          { label: "Appointment", value: selectedSlot ? formatSlot(selectedSlot) : "Not chosen", to: "/appointment" },
          { label: "Signer", value: value("participant"), to: "/appointment" },
          {
            label: "Invitation to",
            value: payload ? payload.participants.map((item) => item.email).join(", ") : value("participantEmail"),
            to: "/appointment",
          },
          {
            label: "Home address",
            value: payload ? formatAddress(payload.billingDetails) : value("billingAddress"),
            to: "/appointment",
          },
        ];

        return (
          <AppShell
            bar={
              <StepBar back="/appointment" hint="Demo: the request is validated, not sent.">
                <Button
                  type="button"
                  disabled={!ready || loading}
                  className="whitespace-nowrap"
                  onClick={async () => {
                    if (await submitBooking()) navigate("/done");
                  }}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {loading ? "Creating…" : "Create booking request"}
                </Button>
              </StepBar>
            }
          >
            <div className="lens-enter mx-auto max-w-5xl">
              <ErrorBanner />
              <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">Review your booking</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                From {fixture.documents.map((document) => document.filename).join(" and ")}.
              </p>

              {open.length ? (
                <section
                  aria-label="Still needed"
                  className="mt-5 rounded-xl bg-status-needs-review p-4 text-sm text-status-needs-review-foreground sm:p-5"
                >
                  <h2 className="font-semibold">Still needed</h2>
                  <ul className="mt-2 grid gap-2">
                    {open.map((item) => (
                      <li key={item.key} className="flex flex-wrap items-center justify-between gap-2">
                        {item.text}
                        <span className="flex items-center gap-3">
                          {item.to ? (
                            <Link to={item.to} className="font-medium underline underline-offset-2">
                              Change
                            </Link>
                          ) : null}
                          {unconfirmed.some((field) => field.key === item.key) ? (
                            <Button type="button" size="sm" onClick={() => void confirmFields([item.key])}>
                              Confirm
                            </Button>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <div className="grid content-start gap-5">
                  <dl className="divide-y divide-border rounded-xl border border-border bg-card">
                    {rows.map((row) => (
                      <div
                        key={row.label}
                        className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 px-4 py-3 sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:items-baseline sm:px-5"
                      >
                        <dt className="text-sm text-muted-foreground">{row.label}</dt>
                        <dd className="col-start-1 row-start-2 break-words text-sm font-medium text-foreground sm:col-start-2 sm:row-start-1">
                          {row.value}
                        </dd>
                        <Link
                          to={row.to}
                          aria-label={`Change ${row.label}`}
                          className={`${link} col-start-2 row-span-2 row-start-1 self-center text-sm sm:col-start-3 sm:row-span-1`}
                        >
                          Change
                        </Link>
                      </div>
                    ))}
                  </dl>
                  {payload ? <RequestPreview payload={payload} /> : null}
                </div>
                <div>
                  <Receipt price={price} />
                </div>
              </div>
            </div>
          </AppShell>
        );
      }}
    </RequireFixture>
  );
}
