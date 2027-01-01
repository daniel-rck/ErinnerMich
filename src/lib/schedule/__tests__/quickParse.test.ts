import { describe, expect, it } from "vitest";
import { quickParse } from "../quickParse";

const once = (at: string) => ({ type: "once", at: new Date(at).getTime() });

describe("quickParse", () => {
  it("returns null on empty", () => {
    expect(quickParse("")).toBeNull();
    expect(quickParse("   ")).toBeNull();
  });

  it("parses weekday + HH:MM", () => {
    const r = quickParse("Mama anrufen Sonntag 18:00");
    expect(r).not.toBeNull();
    expect(r!.title).toBe("Mama anrufen");
    expect(r!.schedule).toEqual({
      type: "weekly",
      days: ["SUN"],
      time: "18:00",
    });
  });

  it('parses weekday + "X Uhr"', () => {
    const r = quickParse("Yoga Montag 7 Uhr");
    expect(r).not.toBeNull();
    expect(r!.schedule).toEqual({
      type: "weekly",
      days: ["MON"],
      time: "07:00",
    });
  });

  it("parses short weekday abbreviation", () => {
    const r = quickParse("Sport Mi 18:30");
    expect(r).not.toBeNull();
    expect(r!.schedule).toEqual({
      type: "weekly",
      days: ["WED"],
      time: "18:30",
    });
  });

  it('parses "heute HH:MM"', () => {
    const r = quickParse("Wäsche heute 20:00", new Date("2026-05-04T10:00:00"));
    expect(r!.title).toBe("Wäsche");
    expect(r!.schedule).toEqual(once("2026-05-04T20:00:00"));
  });

  it('parses "morgen 8 Uhr" relative to date', () => {
    const fixed = new Date("2026-05-04T10:00:00"); // Monday
    const r = quickParse("Müll morgen 8 Uhr", fixed);
    expect(r!.title).toBe("Müll");
    expect(r!.schedule).toEqual(once("2026-05-05T08:00:00"));
  });

  it('parses "in N Tagen" as elapsed', () => {
    const r = quickParse("Pflanzen gießen in 7 Tagen");
    expect(r!.title).toBe("Pflanzen gießen");
    expect(r!.schedule).toEqual({ type: "elapsed", days: 7 });
  });

  it("uses default 09:00 when only weekday given", () => {
    const r = quickParse("Treffen Freitag");
    expect(r!.schedule).toEqual({
      type: "weekly",
      days: ["FRI"],
      time: "09:00",
    });
  });

  it("returns null when nothing time-like is found", () => {
    expect(quickParse("einfach nur ein title")).toBeNull();
  });

  it('handles "Wasser trinken morgen 8 Uhr"', () => {
    const fixed = new Date("2026-05-05T10:00:00"); // Tuesday
    const r = quickParse("Wasser trinken morgen 8 Uhr", fixed);
    expect(r!.title).toBe("Wasser trinken");
    expect(r!.schedule).toEqual(once("2026-05-06T08:00:00"));
  });
});

describe("quickParse edge cases", () => {
  const monday = new Date("2026-05-04T10:00:00");

  it('reads "morgen um 9" as tomorrow at 09:00', () => {
    expect(quickParse("Arzt morgen um 9", monday)).toEqual({
      title: "Arzt",
      schedule: once("2026-05-05T09:00:00"),
    });
  });

  it('"heute" without a time is never in the past', () => {
    const at = (now: string) => quickParse("Müll rausbringen heute", new Date(now))?.schedule;
    expect(at("2026-05-04T07:00:00")).toEqual(once("2026-05-04T09:00:00"));
    expect(at("2026-05-04T14:20:00")).toEqual(once("2026-05-04T15:00:00"));
    expect(at("2026-05-04T23:20:00")).toEqual(once("2026-05-04T23:59:00"));
  });

  it('a weekday next to "morgen" does not make it weekly', () => {
    expect(quickParse("Arzt morgen Dienstag 8 Uhr", monday)).toEqual({
      title: "Arzt",
      schedule: once("2026-05-05T08:00:00"),
    });
  });

  it('"jeden Morgen" is daily, not tomorrow', () => {
    const daily = { title: "Tabletten", schedule: { type: "daily", times: ["08:00"] } };
    expect(quickParse("Tabletten jeden Morgen 8 Uhr", monday)).toEqual(daily);
    expect(quickParse("Tabletten täglich 8 Uhr", monday)).toEqual(daily);
  });

  it('keeps "morgens" out of the tomorrow keyword', () => {
    expect(quickParse("Tabletten morgens 8 Uhr", monday)?.schedule).toEqual({
      type: "daily",
      times: ["08:00"],
    });
  });

  it("does not read ordinary words as two-letter weekdays", () => {
    expect(quickParse("Mach das so bald wie möglich 8 Uhr", monday)?.schedule).toEqual({
      type: "daily",
      times: ["08:00"],
    });
  });

  it('reads "jeden Do" and strips the prefix from the title', () => {
    expect(quickParse("Gelbe Tonne jeden Do", monday)).toEqual({
      title: "Gelbe Tonne",
      schedule: { type: "weekly", days: ["THU"], time: "09:00" },
    });
  });
});
