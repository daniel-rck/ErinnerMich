import { at } from "../at.ts";
import type { Schedule, Weekday } from "../types";

export interface QuickParseResult {
  title: string;
  schedule: Schedule;
}

interface ParsedTime {
  hour: number;
  minute: number;
}

const WEEKDAY_MAP: Record<string, Weekday> = {
  montag: "MON",
  mo: "MON",
  dienstag: "TUE",
  di: "TUE",
  mittwoch: "WED",
  mi: "WED",
  donnerstag: "THU",
  do: "THU",
  freitag: "FRI",
  fr: "FRI",
  samstag: "SAT",
  sa: "SAT",
  sonntag: "SUN",
  so: "SUN",
};

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}
function timeStr(t: ParsedTime): string {
  return `${pad(t.hour)}:${pad(t.minute)}`;
}

function parseTime(input: string): ParsedTime | null {
  const hhmm = input.match(/(?:^|\s)([0-2]?\d):([0-5]\d)(?:$|\s)/);
  if (hhmm) {
    const h = parseInt(at(hhmm, 1), 10);
    const m = parseInt(at(hhmm, 2), 10);
    if (h <= 23) return { hour: h, minute: m };
  }
  const uhr = input.match(/(?:^|\s)(\d{1,2})\s*uhr(?:\s*(\d{1,2}))?/i);
  if (uhr) {
    const h = parseInt(at(uhr, 1), 10);
    const m = uhr[2] ? parseInt(uhr[2], 10) : 0;
    if (h <= 23 && m <= 59) return { hour: h, minute: m };
  }
  const um = input.match(/(?:^|\s)um\s+(\d{1,2})(?:\.(\d{2}))?(?=\s|$)/i);
  if (um) {
    const h = parseInt(at(um, 1), 10);
    const m = um[2] ? parseInt(um[2], 10) : 0;
    if (h <= 23 && m <= 59) return { hour: h, minute: m };
  }
  return null;
}

function findWeekday(input: string): { weekday: Weekday; match: string } | null {
  const lower = input.toLowerCase();
  // Longest key first, so "donnerstag" wins over "don". Iterating entries
  // rather than keys keeps the value typed — a keyed lookup would widen it.
  const byLength = Object.entries(WEEKDAY_MAP).sort(([a], [b]) => b.length - a.length);
  for (const [key, weekday] of byLength) {
    // Two-letter keys ("so", "do", "mi") are ordinary German words too — only
    // read them as a weekday after "am"/"jeden" or right before a time.
    const re =
      key.length <= 2
        ? new RegExp(
            `(?:^|\\s)(?:(?:am|jeden)\\s+${key}(?=\\s|$)|${key}(?=\\s+(?:um\\s+)?\\d))`,
            "i",
          )
        : new RegExp(`(?:^|\\s)${key}(?:\\s|$)`, "i");
    if (re.test(lower)) {
      return { weekday, match: key };
    }
  }
  return null;
}

// "jeden Morgen" is every day, not tomorrow.
const EVERY_DAY = /\bjeden\s+(?:tag|morgen)\b|\btäglich(?=\s|$)/i;

function relativeKeyword(input: string): "today" | "tomorrow" | "in-days" | null {
  const lower = input.toLowerCase();
  if (EVERY_DAY.test(lower)) return null;
  if (/\bheute\b/.test(lower)) return "today";
  // `\b` already keeps "morgens" out; "morgen um 9" is still tomorrow.
  if (/\bmorgen\b/.test(lower)) return "tomorrow";
  if (/\bin\s+\d+\s+tag(?:e|en)?\b/.test(lower)) return "in-days";
  return null;
}

function inDays(input: string): number | null {
  const match = input.toLowerCase().match(/\bin\s+(\d+)\s+tag(?:e|en)?\b/);
  if (!match) return null;
  return parseInt(at(match, 1), 10);
}

function stripWeekdayWord(input: string, match: string): string {
  return input
    .replace(new RegExp(`(?:^|\\s)(?:(?:am|jeden)\\s+)?${match}(?=\\s|$)`, "i"), " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTime(input: string): string {
  return input
    .replace(/(?:^|\s)[0-2]?\d:[0-5]\d(?=\s|$)/g, " ")
    .replace(/(?:^|\s)\d{1,2}\s*uhr(?:\s*\d{1,2})?/gi, " ")
    .replace(/(?:^|\s)um\s+\d{1,2}(?:\.\d{2})?(?=\s|$)/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripRelative(input: string): string {
  return input
    .replace(EVERY_DAY, "")
    .replace(/\b(?:heute|morgen)\b/gi, "")
    .replace(/\bin\s+\d+\s+tag(?:e|en)?\b/gi, "")
    .replace(/\bum\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * "heute" / "morgen" name one date, so they make a one-time reminder. A time
 * that was typed is taken as it is. Without one it is 09:00, or for a "heute"
 * later than that the next full hour — not a time that has already passed.
 */
function onceSchedule(daysAhead: number, time: ParsedTime | null, now: Date): Schedule {
  const at = new Date(now);
  at.setDate(at.getDate() + daysAhead);
  at.setHours(time?.hour ?? 9, time?.minute ?? 0, 0, 0);
  if (!time && at.getTime() <= now.getTime()) {
    at.setHours(now.getHours() + 1, 0, 0, 0);
    if (at.getDate() !== now.getDate()) at.setHours(0, -1, 0, 0);
  }
  return { type: "once", at: at.getTime() };
}

export function quickParse(raw: string, now: Date = new Date()): QuickParseResult | null {
  const input = raw.trim();
  if (input.length === 0) return null;

  const typedTime = parseTime(input);
  const time = typedTime ?? { hour: 9, minute: 0 };
  const timeFromInput = typedTime !== null;
  const wk = findWeekday(input);
  const rel = relativeKeyword(input);

  let cleaned = input;
  cleaned = stripTime(cleaned);
  if (wk) cleaned = stripWeekdayWord(cleaned, wk.match);
  cleaned = stripRelative(cleaned);
  cleaned = cleaned.replace(/\s{2,}/g, " ").trim();

  if (cleaned.length === 0) return null;

  const title = cleaned;

  // Before the weekday: "morgen, Dienstag" is still one date.
  if (rel === "today") return { title, schedule: onceSchedule(0, typedTime, now) };
  if (rel === "tomorrow") return { title, schedule: onceSchedule(1, typedTime, now) };
  if (wk) {
    return {
      title,
      schedule: { type: "weekly", days: [wk.weekday], time: timeStr(time) },
    };
  }
  if (rel === "in-days") {
    const n = inDays(input);
    if (n !== null) {
      return { title, schedule: { type: "elapsed", days: n } };
    }
  }
  if (timeFromInput || EVERY_DAY.test(input)) {
    return {
      title,
      schedule: { type: "daily", times: [timeStr(time)] },
    };
  }
  return null;
}
