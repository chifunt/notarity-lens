import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { Receipt } from "@/features/lens/components/Receipt";
import { formatCountry } from "@/features/lens/display";
import { useLensStore } from "@/features/lens/store";
import type { LensFixture } from "@/features/lens/types";
import { ContinueButton, RequireFixture, ScreenFrame, fieldSpecs, screenForField } from "./shared";

function Timeline({ fixture }: { fixture: LensFixture }) {
  const payload = fixture.payload;
  const apostille = payload?.products.some((product) => product.apostille === true);
  const steps = [
    {
      title: "Before the appointment",
      items: [
        `Confirm ${formatCountry(fixture.inference.countryOfUse.value)} as the country of use`,
        "Have your passport or ID card ready",
        payload?.products.some((product) => product.documentsNotReadyYet)
          ? "Hand in the document that is still missing"
          : "Your documents are attached to the booking",
      ],
    },
    {
      title: "During the appointment",
      items: [
        "Join the video call from any browser",
        "The notary verifies your identity",
        "You sign electronically in front of the notary",
      ],
    },
    {
      title: "After the appointment",
      items: [
        "You receive the notarised document digitally",
        apostille ? "The apostille is obtained for you" : "No apostille on this booking",
        payload?.hardCopy.hardCopy
          ? `The paper original is shipped to ${payload.shippingDetails?.city ?? "your address"}`
          : "No paper original is shipped",
      ],
    },
  ];

  return (
    <section className="lens-card-motion rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
      <h2 className="text-xl font-semibold text-foreground">What happens next</h2>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {steps.map((step, index) => (
          <article
            key={step.title}
            style={{ animationDelay: `${index * 70}ms` }}
            className="lens-receipt-line rounded-lg border border-border bg-lens-surface-muted p-4"
          >
            <h3 className="text-sm font-semibold text-foreground">{step.title}</h3>
            <ul className="mt-3 grid gap-2">
              {step.items.map((item) => (
                <li key={item} className="flex gap-2 text-sm text-muted-foreground">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-status-confirmed-foreground"
                    aria-hidden="true"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}

export function CostScreen() {
  const navigate = useNavigate();
  const price = useLensStore((state) => state.price);
  const blockers = useLensStore((state) => state.blockers);

  return (
    <RequireFixture>
      {(fixture) => (
        <ScreenFrame>
          <div className="mx-auto max-w-5xl">
            <h1 className="text-3xl font-semibold text-foreground">Cost and next steps</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              The full price, line by line, before you choose an appointment.
            </p>
            <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
              <div className="grid content-start gap-4">
                {blockers.length ? (
                  <section className="rounded-xl border border-status-needs-review bg-status-needs-review p-5 text-status-needs-review-foreground">
                    <h2 className="text-base font-semibold">A few details are still needed for the price</h2>
                    <ul className="mt-3 grid gap-2 text-sm">
                      {blockers.map((blocker) => (
                        <li key={blocker.field} className="flex flex-wrap items-baseline justify-between gap-2">
                          <span>{blocker.message}</span>
                          <Link
                            to={screenForField(blocker.field)}
                            className="font-semibold underline underline-offset-2"
                          >
                            Add {fieldSpecs[blocker.field]?.label.toLowerCase() ?? "it"}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
                <Timeline fixture={fixture} />
              </div>
              <div>
                <Receipt
                  detailed
                  price={price}
                  pendingReason="The price appears as soon as the details on the left are complete."
                  action={
                    <ContinueButton onClick={() => navigate("/lens/appointment")}>
                      Choose an appointment
                    </ContinueButton>
                  }
                />
              </div>
            </div>
          </div>
        </ScreenFrame>
      )}
    </RequireFixture>
  );
}
