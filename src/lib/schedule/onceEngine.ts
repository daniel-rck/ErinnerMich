import type { Schedule } from "../types";

type OnceSchedule = Extract<Schedule, { type: "once" }>;

/** The single date of a `once` schedule, or null when it has passed or is settled. */
export function nextOnceOccurrence(schedule: OnceSchedule, from: Date): Date | null {
  if (schedule.doneAt !== undefined || schedule.at <= from.getTime()) return null;
  return new Date(schedule.at);
}

/**
 * The slot of a `once` schedule shown on a day: from its date until it is done
 * or skipped, plus the rest of the day that happened on.
 */
export function onceSlot(schedule: OnceSchedule, dayStart: number, dayEnd: number): number | null {
  if (schedule.at > dayEnd) return null;
  return schedule.doneAt === undefined || schedule.doneAt >= dayStart ? schedule.at : null;
}
