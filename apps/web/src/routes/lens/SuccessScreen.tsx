import { useNavigate } from "react-router-dom";
import { CheckCircle2, Download, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PayloadPreview } from "@/features/lens/components/PayloadPreview";
import { formatCountry, formatProductName, formatSlot } from "@/features/lens/display";
import { formatEuro } from "@/features/lens/format";
import { useLensStore } from "@/features/lens/store";
import { RequireFixture, ScreenFrame } from "./shared";

const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Vienna";

function downloadJson(filename: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function SuccessScreen() {
  const navigate = useNavigate();
  const result = useLensStore((state) => state.submitResult);
  const selectedSlot = useLensStore((state) => state.selectedSlot);
  const reset = useLensStore((state) => state.reset);

  return (
    <RequireFixture>
      {() =>
        result ? (
          <ScreenFrame>
            <div className="mx-auto grid max-w-3xl gap-5">
              <section className="lens-card-motion rounded-xl border border-border bg-card p-6 text-center shadow-[var(--shadow-card)]">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-status-confirmed text-status-confirmed-foreground">
                  <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
                </span>
                <h1 className="mt-4 text-3xl font-semibold text-foreground">
                  {result.mode === "live" ? "Booking request created" : "Demo booking request ready"}
                </h1>
                <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
                  {result.mode === "live"
                    ? "Notarity's staging system accepted the request."
                    : "The request was built and validated exactly as it would be sent, but this demo did not send it to Notarity."}
                </p>
                <dl className="mx-auto mt-5 grid max-w-xl gap-3 text-left sm:grid-cols-2">
                  {[
                    ["Reference", result.id],
                    ["Country of use", formatCountry(result.payload.destinationCountry)],
                    [
                      "Notarisation",
                      result.payload.products.map((product) => formatProductName(product.id)).join(" + "),
                    ],
                    ["Appointment", selectedSlot ? formatSlot(selectedSlot, localZone) : "Chosen"],
                    [
                      "Total",
                      result.payload.confirmedPrice === undefined
                        ? "Confirmed"
                        : formatEuro(result.payload.confirmedPrice),
                    ],
                    ["Invitation to", result.payload.participants.map((item) => item.email).join(", ")],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg bg-lens-surface-muted p-3">
                      <dt className="text-xs font-medium uppercase text-muted-foreground">{label}</dt>
                      <dd className="mt-1 break-words text-sm font-semibold text-foreground">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => downloadJson(`notarity-request-${result.id}.json`, result.payload)}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Download the request
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      reset();
                      navigate("/");
                    }}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Start another booking
                  </Button>
                </div>
              </section>
              <PayloadPreview payload={result.payload} />
            </div>
          </ScreenFrame>
        ) : (
          <ScreenFrame>
            <div className="mx-auto max-w-xl rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center shadow-[var(--shadow-card)]">
              <h1 className="text-xl font-semibold text-foreground">No booking request created yet</h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                The booking is created from the review step, once every detail is confirmed.
              </p>
              <Button type="button" className="mt-5" onClick={() => navigate("/lens/review")}>
                Go to the review
              </Button>
            </div>
          </ScreenFrame>
        )
      }
    </RequireFixture>
  );
}
