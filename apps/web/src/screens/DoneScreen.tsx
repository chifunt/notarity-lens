import { Navigate, useNavigate } from "react-router-dom";
import { Check, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/features/lens/components/AppShell";
import { RequestPreview } from "@/features/lens/components/RequestPreview";
import { formatCountry, formatProductName, formatSlot } from "@/features/lens/display";
import { formatEuro } from "@/features/lens/format";
import { useLensStore } from "@/features/lens/store";
import type { AppointmentPayload } from "@/features/lens/types";

function download(filename: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function nextSteps(payload: AppointmentPayload) {
  const pending = payload.products.some((product) => product.documentsNotReadyYet);
  const apostille = payload.products.some((product) => product.apostille === true);
  return [
    {
      when: "Before",
      text: pending ? "Hand in the missing document and have your passport ready." : "Have your passport or ID card ready.",
    },
    { when: "In the call", text: "The notary checks your identity and you sign electronically." },
    {
      when: "After",
      text: [
        "You get the notarised document digitally",
        apostille ? ", with its apostille" : "",
        payload.hardCopy.hardCopy ? `, and the hard copy is sent to ${payload.shippingDetails?.city ?? "your address"}` : "",
        ".",
      ].join(""),
    },
  ];
}

export function DoneScreen() {
  const navigate = useNavigate();
  const result = useLensStore((state) => state.submitResult);
  const slot = useLensStore((state) => state.selectedSlot);
  const reset = useLensStore((state) => state.reset);
  if (!result) return <Navigate to="/review" replace />;

  const { payload } = result;
  const summary = [
    ["Notarisation", payload.products.map((product) => formatProductName(product.id)).join(" + ")],
    ["Country of use", formatCountry(payload.destinationCountry)],
    ["Appointment", slot ? formatSlot(slot) : "Chosen"],
    ["Total", payload.confirmedPrice === undefined ? "Confirmed" : formatEuro(payload.confirmedPrice)],
  ];

  return (
    <AppShell>
      <div className="lens-enter mx-auto grid max-w-2xl gap-5">
        <div>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-status-confirmed text-status-confirmed-foreground">
            <Check className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-2xl font-semibold text-foreground sm:text-3xl">
            {result.mode === "live" ? "Booking request created" : "Booking request ready"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {result.mode === "live"
              ? "Notarity accepted the request."
              : "This demo built and validated the request, then stopped. Nothing was sent to Notarity."}
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border">
          {summary.map(([label, value]) => (
            <div key={label} className="bg-card px-5 py-3">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 break-words text-sm font-semibold text-foreground">{value}</dd>
            </div>
          ))}
        </dl>

        <section aria-labelledby="next-title" className="rounded-xl border border-border bg-card p-5">
          <h2 id="next-title" className="text-sm font-semibold text-foreground">
            What happens in a real booking
          </h2>
          <ol className="mt-3 grid gap-2">
            {nextSteps(payload).map((step) => (
              <li key={step.when} className="grid grid-cols-[5.5rem_1fr] gap-3 text-sm">
                <span className="font-medium text-foreground">{step.when}</span>
                <span className="text-muted-foreground">{step.text}</span>
              </li>
            ))}
          </ol>
        </section>

        <RequestPreview payload={payload} />

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            onClick={() => {
              reset();
              navigate("/");
            }}
          >
            Try another document
          </Button>
          <Button type="button" variant="outline" onClick={() => download(`notarity-request-${result.id}.json`, payload)}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Download the request
          </Button>
          <span className="text-xs text-muted-foreground">Reference {result.id}</span>
        </div>
      </div>
    </AppShell>
  );
}
