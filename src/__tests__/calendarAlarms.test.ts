import { describe, expect, test } from "bun:test";
import {
  LATE_GRACE_MS,
  buildIcs,
  dueAt,
  dueReminders,
  focusLeft,
  focusPause,
  focusPreset,
  focusRunning,
  focusStart,
  freshDraft,
  icsText,
  pruneNotified,
  readFocus,
  type CalendarEvent,
} from "../utils/calendarAlarms";

const at = (h: number, m: number) => new Date(2026, 11, 10, h, m).getTime();
const ev = (id: string, time: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id,
  dateKey: "2026-12-10",
  time,
  title: id,
  done: false,
  ...extra,
});

describe("calendar reminders", () => {
  test("dueAt reads local date and time, and rejects junk", () => {
    expect(dueAt(ev("a", "16:05"))).toBe(at(16, 5));
    expect(dueAt(ev("a", ""))).toBeNull();
    expect(dueAt({ dateKey: "soon", time: "16:00" })).toBeNull();
  });

  test("a reminder pops up once it is due, not before, and not twice", () => {
    const list = [ev("a", "16:00")];
    expect(dueReminders(list, new Set(), at(15, 59))).toHaveLength(0);
    expect(dueReminders(list, new Set(), at(16, 0))).toHaveLength(1);
    expect(dueReminders(list, new Set(["a"]), at(16, 1))).toHaveLength(0);
  });

  test("a check that runs late still catches it (the old one-minute match missed it)", () => {
    expect(dueReminders([ev("a", "16:00")], new Set(), at(16, 3))).toHaveLength(1);
    expect(dueReminders([ev("a", "16:00")], new Set(), at(16, 0) + LATE_GRACE_MS + 1)).toHaveLength(0);
  });

  test("done, already-notified and added-after-its-time reminders stay quiet", () => {
    expect(dueReminders([ev("a", "16:00", { done: true })], new Set(), at(16, 0))).toHaveLength(0);
    expect(dueReminders([ev("a", "16:00", { notified: true })], new Set(), at(16, 0))).toHaveLength(0);
    expect(dueReminders([ev("a", "16:00", { createdAt: at(16, 2) })], new Set(), at(16, 2))).toHaveLength(0);
  });

  test("pruneNotified forgets deleted events", () => {
    expect(pruneNotified(new Set(["a", "gone"]), [ev("a", "16:00")])).toEqual(["a"]);
  });
});

describe("focus timer", () => {
  test("start, pause and resume keep the time left", () => {
    const t0 = focusPreset(25);
    expect(focusLeft(t0, 0)).toBe(1500);
    const running = focusStart(t0, 1_000);
    expect(focusRunning(running, 61_000)).toBe(true);
    expect(focusLeft(running, 61_000)).toBe(1440);
    const paused = focusPause(running, 61_000);
    expect(paused.endAt).toBeNull();
    expect(focusLeft(paused, 999_999)).toBe(1440);
    expect(focusLeft(focusStart(paused, 100_000), 100_000)).toBe(1440);
  });

  test("a finished timer shows its preset again", () => {
    const t = focusStart(focusPreset(15), 0);
    expect(focusRunning(t, 15 * 60_000 + 1)).toBe(false);
    expect(focusLeft(t, 15 * 60_000 + 1)).toBe(900);
  });

  test("readFocus survives missing or broken storage", () => {
    expect(readFocus(null).presetMin).toBe(25);
    expect(readFocus("{oops").presetMin).toBe(25);
    expect(readFocus(JSON.stringify({ presetMin: 45, endAt: null })).leftSec).toBe(2700);
  });
});

describe(".ics export", () => {
  test("escapes text and includes the required DTSTAMP", () => {
    expect(icsText("a, b; c\\d\ne")).toBe("a\\, b\\; c\\\\d\\ne");
    const ics = buildIcs([ev("ev-1", "09:30", { title: "Call Sam, re: plan" })], new Date(Date.UTC(2026, 11, 10, 1, 2, 3)));
    expect(ics).toContain("DTSTART:20261210T093000");
    expect(ics).toContain("DTSTAMP:20261210T010203Z");
    expect(ics).toContain("SUMMARY:Call Sam\\, re: plan");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  test("folds long lines at 75 characters", () => {
    const ics = buildIcs([ev("x", "10:00", { title: "y".repeat(200) })], new Date(0));
    for (const line of ics.split("\r\n")) expect(line.length).toBeLessThanOrEqual(75);
  });

  test("skips events with no usable time", () => {
    expect(buildIcs([ev("x", "")], new Date(0))).not.toContain("BEGIN:VEVENT");
  });
});

test("the reminder form never offers a time that is over", () => {
  const now = new Date(2026, 11, 10, 15, 20);
  // Left over from this morning: the next full hour.
  expect(freshDraft({ day: "2026-12-10", time: "10:00", shown: "2026-12-10" }, now)).toEqual({ day: "2026-12-10", time: "16:00" });
  // Left over from yesterday, when that day was today: today.
  expect(freshDraft({ day: "2026-12-09", time: "10:00", shown: "2026-12-09" }, now)).toEqual({ day: "2026-12-10", time: "16:00" });
  // A day the person picked stays, and so does a time still to come.
  expect(freshDraft({ day: "2026-12-24", time: "10:00", shown: "2026-12-10" }, now)).toEqual({ day: "2026-12-24", time: "10:00" });
  expect(freshDraft({ day: "2026-12-10", time: "18:30", shown: "2026-12-10" }, now)).toEqual({ day: "2026-12-10", time: "18:30" });
  // Just before midnight there is no next full hour today.
  expect(freshDraft({ day: "2026-12-10", time: "10:00", shown: "2026-12-10" }, new Date(2026, 11, 10, 23, 30)).time).toBe("23:59");
});
