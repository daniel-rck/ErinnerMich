import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Reminder } from "../../types";
import { _peekInTabTimers, armInTabTimers, clearAllInTabTimers, clearInTabTimers } from "../inTab";

const baseReminder: Reminder = {
  id: "r-1",
  kind: "reminder",
  title: "Test",
  icon: "⏰",
  category: "other",
  color: "emerald",
  schedule: { type: "interval", minutes: 60 },
  streakSensitive: false,
  active: true,
  createdAt: 0,
  updatedAt: 0,
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-05-05T10:00:00"));
});

afterEach(() => {
  clearAllInTabTimers();
  vi.useRealTimers();
});

describe("armInTabTimers", () => {
  it("legt für ein 60-min-Interval mehrere Timer in 24h Horizont an", () => {
    const count = armInTabTimers(null, baseReminder, Date.now());
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(8);
    expect(_peekInTabTimers(baseReminder.id)).toBe(count);
  });

  it("ersetzt vorhandene Timer beim erneuten Arm", () => {
    armInTabTimers(null, baseReminder, Date.now());
    const before = _peekInTabTimers(baseReminder.id);
    armInTabTimers(null, baseReminder, Date.now());
    const after = _peekInTabTimers(baseReminder.id);
    expect(after).toBe(before);
  });

  it.each([90, 36 * 60])("ein %i-min-Interval feuert trotz stündlichem Auffüllen", (minutes) => {
    const shown = vi.fn<(time: number) => void>();
    vi.stubGlobal(
      "Notification",
      Object.assign(
        function Notification() {
          shown(Date.now());
        },
        { permission: "granted" },
      ),
    );
    const start = Date.now();
    const reminder: Reminder = { ...baseReminder, schedule: { type: "interval", minutes } };
    armInTabTimers(null, reminder, start);
    const hours = (minutes / 60) * 3 + 1;
    for (let hour = 0; hour < hours; hour++) {
      vi.advanceTimersByTime(60 * 60 * 1000);
      armInTabTimers(null, reminder, Date.now(), [], { extend: true });
    }
    expect(shown.mock.calls.slice(0, 3).map(([time]) => (time - start) / 60_000)).toEqual([
      minutes,
      2 * minutes,
      3 * minutes,
    ]);
    vi.unstubAllGlobals();
  });

  it("liefert 0 für inventory_based", () => {
    const inv: Reminder = {
      ...baseReminder,
      schedule: { type: "inventory_based" },
    };
    const count = armInTabTimers(null, inv, Date.now());
    expect(count).toBe(0);
  });

  it("liefert 0 wenn Reminder inactive", () => {
    const inactive = { ...baseReminder, active: false };
    const count = armInTabTimers(null, inactive, Date.now());
    expect(count).toBe(0);
  });

  it("clearInTabTimers entfernt Timer für reminderId", () => {
    armInTabTimers(null, baseReminder, Date.now());
    clearInTabTimers(baseReminder.id);
    expect(_peekInTabTimers(baseReminder.id)).toBe(0);
  });
});
