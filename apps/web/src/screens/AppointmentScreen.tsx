import { useEffect, useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { Facts } from "@/features/lens/components/Facts";
import { formatSlotDay, formatSlotTime, slotDayKey, localZone } from "@/features/lens/display";
import { fieldByKey } from "@/features/lens/edits";
import { useLensStore } from "@/features/lens/store";
import type { Timeslot } from "@/features/lens/types";
import { StepLayout } from "./StepLayout";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function SlotPicker() {
  const route = useLensStore((state) => state.route);
  const timeslots = useLensStore((state) => state.timeslots);
  const selected = useLensStore((state) => state.selectedSlot);
  const loadTimeslots = useLensStore((state) => state.loadTimeslots);
  const selectSlot = useLensStore((state) => state.selectSlot);
  const [dayKey, setDayKey] = useState<string>();

  useEffect(() => {
    void loadTimeslots();
  }, [loadTimeslots, route?.timeslotLabel]);

  const days = useMemo(() => {
    const byDay = new Map<string, Timeslot[]>();
    for (const slot of timeslots) {
      const key = slotDayKey(slot);
      byDay.set(key, [...(byDay.get(key) ?? []), slot]);
    }
    return [...byDay.entries()];
  }, [timeslots]);

  const activeKey = dayKey ?? (selected ? slotDayKey(selected) : days[0]?.[0]);
  const slots = days.find(([key]) => key === activeKey)?.[1] ?? [];

  return (
    <section aria-labelledby="time-title" className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <h2 id="time-title" className="text-sm font-semibold text-foreground">
        Time
      </h2>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Ten minutes by video call. Times in {localZone.replace(/_/g, " ")}.
      </p>

      {!route?.timeslotLabel ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Times appear once the country and the notarisation are set.
        </p>
      ) : !days.length ? (
        <p className="mt-3 text-sm text-muted-foreground">Loading times…</p>
      ) : (
        <>
          <div role="tablist" aria-label="Day" className="mt-3 flex flex-wrap gap-1.5">
            {days.map(([key, daySlots]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={key === activeKey}
                onClick={() => setDayKey(key)}
                className={cn(
                  "rounded-md border px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  key === activeKey
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border text-muted-foreground hover:border-primary/40",
                )}
              >
                {daySlots[0] ? formatSlotDay(daySlots[0]) : key}
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Time" className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-5">
            {slots.map((slot) => {
              const active = slot.id === selected?.id;
              return (
                <button
                  key={slot.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => void selectSlot(active ? null : slot)}
                  className={cn(
                    "rounded-md border py-2 text-sm font-medium tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border text-foreground hover:border-primary/40",
                  )}
                >
                  {formatSlotTime(slot)}
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

/** Everyone who signs joins the appointment, so each gets an invitation. */
function OtherSigners({ named }: { named?: string }) {
  const emails = useLensStore((state) => state.additionalParticipants);
  const setEmails = useLensStore((state) => state.setAdditionalParticipants);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const valid = EMAIL.test(draft.trim());

  if (!named && !emails.length && !open) {
    return (
      <Button type="button" variant="ghost" size="sm" className="justify-self-start" onClick={() => setOpen(true)}>
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        Add another signer
      </Button>
    );
  }

  return (
    <section aria-labelledby="signers-title" className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <h2 id="signers-title" className="text-sm font-semibold text-foreground">
        Other signers
      </h2>
      <p className="mt-0.5 text-sm text-muted-foreground">
        {named ? `${named} also signs. ` : ""}Everyone who signs joins the appointment.
      </p>
      {emails.length ? (
        <ul className="mt-3 grid gap-1.5">
          {emails.map((email) => (
            <li key={email} className="flex items-center justify-between gap-2 rounded-md bg-muted py-1 pl-3 pr-1 text-sm">
              <span className="truncate text-foreground">{email}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove ${email}`}
                onClick={() => void setEmails(emails.filter((item) => item !== email))}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="mt-3 flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          void setEmails([...new Set([...emails, draft.trim()])]);
          setDraft("");
        }}
      >
        <input
          type="email"
          aria-label="Email of another signer"
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          placeholder={named ? `Email of ${named}` : "Email"}
          className="min-h-10 min-w-0 flex-1 rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
        <Button type="submit" variant="outline" disabled={!valid}>
          Add signer
        </Button>
      </form>
    </section>
  );
}

export function AppointmentScreen() {
  const selected = useLensStore((state) => state.selectedSlot);
  return (
    <StepLayout
      step="/appointment"
      title="Who signs, and when"
      lead="The signer gets the invitation by email and joins a short video call with the notary."
      confirms={["participant", "participantEmail", "participantPhone", "participantAmbiguity", "billingAddress"]}
      continueLabel="Review booking"
      blocked={selected ? undefined : "Choose a time."}
    >
      {(fixture) => {
        const others = fieldByKey(fixture.inference, "participantAmbiguity");
        return (
          <>
            <SlotPicker />
            <Facts
              fixture={fixture}
              keys={["participant", "participantEmail", "participantPhone", "billingAddress"]}
              required={["participant", "participantEmail", "participantPhone", "billingAddress"]}
            />
            <OtherSigners
              named={others?.evidence.length && typeof others.value === "string" ? others.value : undefined}
            />
          </>
        );
      }}
    </StepLayout>
  );
}
