import type { PendingSnooze } from "../schedule/snooze";
import type { Reminder } from "../types";
import { buildDescriptor } from "./actions";
import { planTriggers } from "./triggers";

/**
 * In-tab fallback: schedules `setTimeout` callbacks that show notifications
 * via the active ServiceWorkerRegistration. Replaces any prior timers for
 * the same reminder. Used when the Notification Triggers API is missing.
 */
const INTAB_HORIZON_MS = 24 * 60 * 60 * 1000; // arm the next 24 h
const MAX_TIMERS_PER_REMINDER = 8;
// Short intervals need more, or they fall silent until the next hourly re-arm.
const INTERVAL_COVER_MINUTES = 90;

const timersByReminder = new Map<string, number[]>();
/** The planned times (without snoozes) of each reminder, also those past the horizon. */
const plannedByReminder = new Map<string, number[]>();

/**
 * An `interval` counts from the moment it is planned. The periodic re-arm
 * (`extend`) must therefore keep the times still ahead and continue after the
 * last one; planning from `now` again would push them out of reach every hour.
 */
function planTimes(reminder: Reminder, now: number, extend: boolean): number[] {
  const { schedule } = reminder;
  if (schedule.type !== "interval") {
    return planTriggers(reminder, new Date(now), MAX_TIMERS_PER_REMINDER).map(({ scheduledFor }) =>
      scheduledFor.getTime(),
    );
  }
  const limit = Math.max(
    MAX_TIMERS_PER_REMINDER,
    Math.ceil(INTERVAL_COVER_MINUTES / Math.max(1, schedule.minutes)),
  );
  const ahead = extend
    ? (plannedByReminder.get(reminder.id) ?? []).filter((time) => time > now)
    : [];
  const more = limit - ahead.length;
  if (more <= 0) return ahead;
  const from = new Date(ahead.at(-1) ?? now);
  return [
    ...ahead,
    ...planTriggers(reminder, from, more).map(({ scheduledFor }) => scheduledFor.getTime()),
  ];
}

export function clearInTabTimers(reminderId: string): void {
  plannedByReminder.delete(reminderId);
  const timers = timersByReminder.get(reminderId);
  if (!timers) return;
  for (const id of timers) clearTimeout(id);
  timersByReminder.delete(reminderId);
}

export function clearAllInTabTimers(): void {
  for (const timers of timersByReminder.values()) {
    for (const id of timers) clearTimeout(id);
  }
  timersByReminder.clear();
  plannedByReminder.clear();
}

export function armInTabTimers(
  registration: ServiceWorkerRegistration | null,
  reminder: Reminder,
  now: number = Date.now(),
  snoozes: readonly PendingSnooze[] = [],
  { extend = false, settled = new Set() }: { extend?: boolean; settled?: ReadonlySet<number> } = {},
): number {
  const planned = reminder.active ? planTimes(reminder, now, extend) : [];
  clearInTabTimers(reminder.id);
  if (!reminder.active) return 0;
  plannedByReminder.set(reminder.id, planned);

  const horizon = now + INTAB_HORIZON_MS;
  const due: { at: Date; occurrence?: number }[] = planned
    .filter((time) => time > now && time <= horizon && !settled.has(time))
    .map((time) => ({ at: new Date(time) }));
  for (const snooze of snoozes) {
    if (snooze.until > now && snooze.until <= horizon) {
      due.push({ at: new Date(snooze.until), occurrence: snooze.slot });
    }
  }
  if (due.length === 0) return 0;

  const timers: number[] = [];
  for (const { at: scheduledFor, occurrence } of due) {
    const delay = scheduledFor.getTime() - now;
    const id = setTimeout(() => {
      void fireInTab(registration, reminder, scheduledFor, occurrence);
    }, delay) as unknown as number;
    timers.push(id);
  }
  timersByReminder.set(reminder.id, timers);
  return timers.length;
}

async function fireInTab(
  registration: ServiceWorkerRegistration | null,
  reminder: Reminder,
  scheduledFor: Date,
  occurrence?: number,
): Promise<void> {
  if (typeof Notification === "undefined") return;
  if (Notification.permission !== "granted") return;
  const descriptor = buildDescriptor(reminder, scheduledFor, occurrence);
  const options: NotificationOptions = {
    tag: descriptor.tag,
    body: descriptor.body,
    icon: descriptor.icon,
    data: descriptor.data,
  };
  try {
    if (registration) {
      const swOptions = options as NotificationOptions & {
        actions?: typeof descriptor.actions;
      };
      swOptions.actions = descriptor.actions;
      await registration.showNotification(descriptor.title, swOptions);
    } else {
      new Notification(descriptor.title, options);
    }
  } catch (err) {
    // E.g. permission revoked while the tab stayed open — log instead of
    // surfacing as an unhandled rejection.
    console.error("[notifications] In-Tab-Notification fehlgeschlagen:", err);
  }
}

export function _peekInTabTimers(reminderId: string): number {
  return timersByReminder.get(reminderId)?.length ?? 0;
}
