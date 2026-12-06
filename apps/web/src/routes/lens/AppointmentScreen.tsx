import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, Plus, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatSlot, formatSlotDay, formatSlotTime, slotDayKey } from "@/features/lens/display";
import { fieldByKey } from "@/features/lens/edits";
import { useLensStore } from "@/features/lens/store";
import type { Timeslot } from "@/features/lens/types";
import { ContinueButton, FieldList, RequireFixture, ScreenFrame } from "./shared";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Vienna";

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
      const key = slotDayKey(slot, localZone);
      byDay.set(key, [...(byDay.get(key) ?? []), slot]);
    }
    return [...byDay.entries()];
  }, [timeslots]);

  const activeKey = dayKey ?? (selected ? slotDayKey(selected, localZone) : days[0]?.[0]);
  const slots = days.find(([key]) => key === activeKey)?.[1] ?? [];

  return (
    <section className="lens-card-motion rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-2">
        <CalendarDays className="h-5 w-5 text-primary" aria-hidden="true" />
        <h2 className="text-base font-semibold text-foreground">Appointment time</h2>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Ten minutes by video call. Times are shown in your time zone ({localZone.replace("_", " ")}).
      </p>

      {!route?.timeslotLabel ? (
        <p className="mt-4 text-sm text-muted-foreground">
          Times appear once the country of use and the notarisation are known.
        </p>
      ) : !days.length ? (
        <p className="mt-4 text-sm text-muted-foreground">Loading available times…</p>
      ) : (
        <>
          <div role="tablist" aria-label="Day" className="mt-4 flex flex-wrap gap-2">
            {days.map(([key, daySlots]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={key === activeKey}
                onClick={() => setDayKey(key)}
                className={cn(
                  "rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  key === activeKey
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-primary/40",
                )}
              >
                {daySlots[0] ? formatSlotDay(daySlots[0], localZone) : key}
              </button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Time">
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
                    "rounded-md border px-2 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-accent/20",
                  )}
                >
                  {formatSlotTime(slot, localZone)}
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

function OtherSigners({ suggestion }: { suggestion?: string }) {
  const emails = useLensStore((state) => state.additionalParticipants);
  const setEmails = useLensStore((state) => state.setAdditionalParticipants);
  const [draft, setDraft] = useState("");
  const valid = EMAIL.test(draft.trim());

  const add = () => {
    if (!valid) return;
    void setEmails([...new Set([...emails, draft.trim()])]);
    setDraft("");
  };

  return (
    <section className="lens-card-motion rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-2">
        <Users className="h-5 w-5 text-primary" aria-hidden="true" />
        <h2 className="text-base font-semibold text-foreground">Other people who sign</h2>
      </div>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">
        Everyone who signs the document joins the appointment and verifies their identity.
        {suggestion ? ` Your document also names ${suggestion}.` : " Add them here if there are any."}
      </p>
      {emails.length ? (
        <ul className="mt-3 grid gap-2">
          {emails.map((email) => (
            <li
              key={email}
              className="flex items-center justify-between gap-3 rounded-md border border-border bg-lens-surface-muted px-3 py-2 text-sm"
            >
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
          add();
        }}
      >
        <label className="sr-only" htmlFor="other-signer-email">
          Email of another signer
        </label>
        <input
          id="other-signer-email"
          type="email"
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          placeholder={suggestion ? `Email of ${suggestion}` : "Email of another signer"}
          className="min-h-10 min-w-0 flex-1 rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
        <Button type="submit" variant="outline" disabled={!valid}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add signer
        </Button>
      </form>
    </section>
  );
}

export function AppointmentScreen() {
  const navigate = useNavigate();
  const selected = useLensStore((state) => state.selectedSlot);
  const confirmFields = useLensStore((state) => state.confirmFields);

  return (
    <RequireFixture>
      {(fixture) => {
        const others = fieldByKey(fixture.inference, "participantAmbiguity");
        return (
          <ScreenFrame
            receipt
            railAction={
              <>
                <p className="mb-3 text-sm text-muted-foreground" data-testid="selected-slot">
                  {selected ? formatSlot(selected, localZone) : "No time chosen yet"}
                </p>
                <ContinueButton
                  disabled={!selected}
                  onClick={() => {
                    void confirmFields([
                      "participant",
                      "participantEmail",
                      "participantPhone",
                      "participantAmbiguity",
                    ]);
                    navigate("/lens/review");
                  }}
                >
                  Review booking
                </ContinueButton>
              </>
            }
          >
            <div className="mx-auto grid max-w-4xl gap-5">
              <div>
                <h1 className="text-3xl font-semibold text-foreground">Who joins, and when</h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                  The signer gets the invitation by email. Pick a time for the video appointment.
                </p>
              </div>
              <section className="grid gap-3 md:grid-cols-2">
                <FieldList
                  fixture={fixture}
                  keys={["participant", "participantEmail", "participantPhone"]}
                  required={["participant", "participantEmail", "participantPhone"]}
                  onEvidenceSelect={() => navigate("/lens/evidence")}
                />
              </section>
              <OtherSigners
                suggestion={
                  others && typeof others.value === "string" && others.evidence.length
                    ? others.value
                    : undefined
                }
              />
              <SlotPicker />
            </div>
          </ScreenFrame>
        );
      }}
    </RequireFixture>
  );
}
