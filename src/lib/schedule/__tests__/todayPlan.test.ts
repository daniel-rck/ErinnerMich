import { describe, expect, it } from "vitest";
import type { Reminder, ReminderEvent } from "../../types";
import { planToday } from "../todayPlan";

const base: Reminder = {
  id: "r",
  kind: "reminder",
  title: "Tabletten",
  icon: "💊",
  category: "health",
  color: "emerald",
  schedule: { type: "daily", times: ["08:00", "20:00"] },
  streakSensitive: false,
  active: true,
  createdAt: 0,
  updatedAt: 0,
};

const at = (h: number, m = 0) => new Date(2026, 8, 22, h, m);

function ev(partial: Partial<ReminderEvent>): ReminderEvent {
  return { id: String(Math.random()), reminderId: "r", action: "completed", ...partial };
}

describe("planToday", () => {
  it("lists every slot of a multi-time daily reminder", () => {
    const items = planToday([base], [], at(12));
    expect(items.map((i) => [i.scheduledFor.getHours(), i.bucket])).toEqual([
      [8, "overdue"],
      [20, "later"],
    ]);
  });

  it("completing the 08:00 slot leaves the 20:00 slot open", () => {
    const events = [ev({ triggeredAt: at(8, 5).getTime(), scheduledFor: at(8).getTime() })];
    const items = planToday([base], events, at(12));
    expect(items.map((i) => [i.scheduledFor.getHours(), i.bucket])).toEqual([
      [8, "done"],
      [20, "later"],
    ]);
  });

  it("assigns a legacy completion without scheduledFor to the earliest open slot", () => {
    const events = [ev({ triggeredAt: at(9).getTime() })];
    expect(planToday([base], events, at(12)).map((i) => i.bucket)).toEqual(["done", "later"]);
  });

  it("moves a due, snoozed slot to the snooze end", () => {
    const events = [
      ev({
        action: "snoozed",
        triggeredAt: at(11, 50).getTime(),
        scheduledFor: at(8).getTime(),
        snoozeUntil: at(13).getTime(),
      }),
    ];
    const items = planToday([base], events, at(12));
    expect(
      items.map((i) => [i.scheduledFor.getHours(), i.displayAt.getHours(), i.bucket, i.snoozed]),
    ).toEqual([
      [8, 13, "later", true],
      [20, 20, "later", false],
    ]);
  });

  it("moves only the snoozed slot, even when the snooze runs past another one", () => {
    const events = [
      ev({
        action: "snoozed",
        triggeredAt: at(19, 50).getTime(),
        scheduledFor: at(8).getTime(),
        snoozeUntil: at(21).getTime(),
      }),
    ];
    const items = planToday([base], events, at(20, 10));
    expect(
      items.map((i) => [i.scheduledFor.getHours(), i.displayAt.getHours(), i.snoozed]),
    ).toEqual([
      [20, 20, false],
      [8, 21, true],
    ]);
  });

  it("picks the latest due slot of a short interval, not one of the first twelve", () => {
    const every30: Reminder = { ...base, schedule: { type: "interval", minutes: 30 } };
    const [item] = planToday([every30], [], at(12, 10));
    expect([item?.scheduledFor.getHours(), item?.scheduledFor.getMinutes()]).toEqual([12, 0]);
  });

  it("shows an interval reminder as a single card", () => {
    const water: Reminder = {
      ...base,
      schedule: { type: "interval", minutes: 90, activeWindow: { start: "08:00", end: "21:00" } },
    };
    const items = planToday([water], [], at(12));
    expect(items).toHaveLength(1);
    expect(items[0]?.scheduledFor.getHours()).toBe(11);
  });

  it("skips inactive and archived reminders", () => {
    expect(planToday([{ ...base, active: false }], [], at(12))).toEqual([]);
    expect(planToday([{ ...base, archivedAt: 1 }], [], at(12))).toEqual([]);
  });
});

describe("planToday with „alle X Tage“", () => {
  const created = new Date(2026, 8, 19, 10).getTime();
  const plants: Reminder = {
    ...base,
    schedule: { type: "elapsed", days: 3 },
    createdAt: created,
  };

  it("comes due N days after creation when it was never done", () => {
    expect(planToday([plants], [], new Date(2026, 8, 21, 9))).toEqual([]);
    expect(planToday([plants], [], at(9)).map((i) => i.scheduledFor)).toEqual([at(10)]);
  });

  it("stays overdue on the following days until it is done", () => {
    const days = { ...plants, schedule: { type: "elapsed" as const, days: 3, lastDone: created } };
    const items = planToday([days], [], new Date(2026, 8, 25, 9));
    expect(items.map((i) => [i.scheduledFor, i.bucket])).toEqual([[at(10), "overdue"]]);
  });
});

describe("planToday with a one-time reminder", () => {
  const once = (over: { doneAt?: number } = {}): Reminder => ({
    ...base,
    schedule: { type: "once", at: at(10).getTime(), ...over },
  });
  const day = (d: number, h: number) => new Date(2026, 8, d, h);

  it("shows it on its day only, and not the day before", () => {
    expect(planToday([once()], [], day(21, 9))).toEqual([]);
    expect(planToday([once()], [], at(8)).map((i) => i.bucket)).toEqual(["later"]);
  });

  it("stays overdue until it is done, then is gone for good", () => {
    expect(planToday([once()], [], day(24, 9)).map((i) => i.bucket)).toEqual(["overdue"]);

    const doneAt = day(24, 9).getTime();
    const events = [ev({ triggeredAt: doneAt, scheduledFor: at(10).getTime() })];
    const done = once({ doneAt });
    expect(planToday([done], events, day(24, 12)).map((i) => i.bucket)).toEqual(["done"]);
    expect(planToday([done], events, day(25, 9))).toEqual([]);
    expect(planToday([done], events, day(29, 9))).toEqual([]);
  });
});
