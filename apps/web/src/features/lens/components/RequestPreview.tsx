import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import type { AppointmentPayload } from "../types";

/** The exact body of the appointment request, for anyone who wants to see it. */
export function RequestPreview({ payload }: { payload: AppointmentPayload }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-xl border border-border bg-card">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 rounded-xl px-5 py-4 text-left text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {open ? "Hide the request" : "Show the request sent to Notarity"}
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open ? (
        <pre className="mx-5 mb-5 max-h-[28rem] overflow-auto rounded-md bg-foreground p-4 text-xs leading-5 text-primary-foreground">
          {JSON.stringify(payload, null, 2)}
        </pre>
      ) : null}
    </section>
  );
}
