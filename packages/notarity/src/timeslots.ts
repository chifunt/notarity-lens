import type { Timeslot } from "@notarity-lens/shared";

function hash(value: string) {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

/**
 * Offline stand-in for `GET /appointment-requests/timeslots`.
 *
 * Returns the endpoint's shape for the working days after `from`, so the demo
 * always offers appointments in the near future instead of a fixed past date.
 * Ids are derived from label and start time, so the same slot keeps its id
 * between calls and a picked slot can be validated at submit.
 */
export function mockTimeslots({
  timeslotLabel,
  from = new Date(),
  workingDays = 5,
}: {
  timeslotLabel: string;
  from?: Date;
  workingDays?: number;
}): Timeslot[] {
  const slots: Timeslot[] = [];
  const day = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  let added = 0;

  while (added < workingDays) {
    day.setUTCDate(day.getUTCDate() + 1);
    const weekday = day.getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    added += 1;

    // 07:00–15:00 UTC is the notaries' working day in Vienna.
    for (let minutes = 7 * 60; minutes < 15 * 60; minutes += 30) {
      const start = new Date(day.getTime() + minutes * 60_000);
      const end = new Date(start.getTime() + 10 * 60_000);
      const seed = hash(`${timeslotLabel}:${start.toISOString()}`);
      // Roughly a third of the slots are already taken, as on a real calendar.
      if (seed % 3 === 0) continue;
      slots.push({
        id: `slot_${seed.toString(36)}`,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        available: 1 + (seed % 2),
        taken: 0,
        _timeslotLabel: timeslotLabel,
        deleted: false,
      });
    }
  }

  return slots;
}
