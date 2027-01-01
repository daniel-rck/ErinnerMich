import type { Schedule } from "../types";

/**
 * The schedule after an occurrence was done or skipped at `at`, or null when it
 * keeps no such state. Without it an `elapsed` round would stay overdue and a
 * `once` reminder would come back every day. `undefined` takes it back.
 */
export function settleSchedule(schedule: Schedule, at: number | undefined): Schedule | null {
  if (schedule.type === "elapsed") return { ...schedule, lastDone: at };
  if (schedule.type === "once") return { ...schedule, doneAt: at };
  return null;
}
