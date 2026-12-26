/**
 * The Top Bar calendar's reminders and Focus timer, kept where every Lens window can read them
 * (localStorage, one origin). The calendar flyout only edits them: Quick settings is suspended
 * 20 s after it hides (src-tauri/src/app/suspend.rs), so the reminder and timer pop-ups are sent
 * from the notification window, which always runs (useCalendarAlarms). Pure helpers are
 * unit-tested in src/__tests__/calendarAlarms.test.ts.
 */
import { CALENDAR_KEY, readCalendar, type CalEvent } from "../deskwidgets/model";

export { CALENDAR_KEY, readCalendar };

/** One calendar event. `createdAt` (ms) is set by the flyout; older events may not have it. */
export type CalendarEvent = CalEvent & { notified?: boolean; createdAt?: number };

/** Ids of reminders whose pop-up has been shown (owned by the notification window). */
export const NOTIFIED_KEY = "lens_calendar_notified_v1";
/** The Focus timer: preset, and when it ends while running. */
export const FOCUS_KEY = "lens_focus_timer_v1";
/** A reminder missed while Lens was closed still pops up if it is at most this late. */
export const LATE_GRACE_MS = 15 * 60_000;

const pad = (n: number) => String(n).padStart(2, "0");

export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The calendar as it is saved now, for a window that only reads it. */
export function savedCalendar(): CalendarEvent[] {
  try {
    return readCalendar(localStorage.getItem(CALENDAR_KEY));
  } catch {
    return [];
  }
}

/** When an event is due, in local time, or null for an event with no usable time. */
export function dueAt(ev: Pick<CalEvent, "dateKey" | "time">): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ev.dateKey ?? "");
  const t = /^(\d{1,2}):(\d{2})$/.exec(ev.time ?? "");
  if (!d || !t) return null;
  return new Date(+d[1], +d[2] - 1, +d[3], +t[1], +t[2], 0, 0).getTime();
}

/**
 * The day and time the reminder form should offer when the calendar is shown again. The form keeps
 * what the person picked, but a day or time left over from earlier is over: today and the next full
 * hour take its place. `shown`: the day it was last shown.
 */
export function freshDraft(d: { day: string; time: string; shown: string }, now: Date): { day: string; time: string } {
  const today = toDateKey(now);
  const day = d.day === d.shown && d.shown !== today ? today : d.day;
  const due = dueAt({ dateKey: day, time: d.time });
  if (day !== today || (due !== null && due > now.getTime())) return { day, time: d.time };
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1);
  // The last hour of the day has no next one: the form then says that the time has passed.
  return { day, time: toDateKey(next) === day ? `${String(next.getHours()).padStart(2, "0")}:00` : "23:59" };
}

/**
 * Reminders that should pop up now: not done, not shown yet, due, at most LATE_GRACE_MS late,
 * and not added after their own time (a reminder typed in for 9:00 at 9:05 says nothing).
 */
export function dueReminders(events: CalendarEvent[], notified: ReadonlySet<string>, nowMs: number): CalendarEvent[] {
  return events.filter((ev) => {
    if (ev.done || ev.notified || notified.has(ev.id)) return false;
    const due = dueAt(ev);
    if (due === null || due > nowMs || nowMs - due > LATE_GRACE_MS) return false;
    return !(typeof ev.createdAt === "number" && ev.createdAt > due);
  });
}

export function readNotified(raw: string | null): Set<string> {
  try {
    const v = JSON.parse(raw ?? "[]");
    return new Set(Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

/** The ids worth remembering: only those of events that still exist. */
export function pruneNotified(notified: ReadonlySet<string>, events: CalendarEvent[]): string[] {
  const live = new Set(events.map((e) => e.id));
  return [...notified].filter((id) => live.has(id));
}

// ---- Focus timer -------------------------------------------------------------------------------

export interface FocusTimer {
  presetMin: number;
  /** When it ends (ms) while running; null while stopped or paused. */
  endAt: number | null;
  /** Seconds left while stopped or paused. */
  leftSec: number;
}

export const FOCUS_PRESETS = [15, 25, 45];
export const DEFAULT_FOCUS: FocusTimer = { presetMin: 25, endAt: null, leftSec: 25 * 60 };

export function readFocus(raw: string | null): FocusTimer {
  try {
    const v = JSON.parse(raw ?? "null");
    if (!v || typeof v.presetMin !== "number" || v.presetMin <= 0) return DEFAULT_FOCUS;
    const endAt = typeof v.endAt === "number" ? v.endAt : null;
    const leftSec = typeof v.leftSec === "number" && v.leftSec > 0 ? Math.round(v.leftSec) : v.presetMin * 60;
    return { presetMin: v.presetMin, endAt, leftSec };
  } catch {
    return DEFAULT_FOCUS;
  }
}

/** Seconds left on the timer at `nowMs`; a finished timer shows its preset again. */
export function focusLeft(t: FocusTimer, nowMs: number): number {
  if (t.endAt === null) return t.leftSec;
  const left = Math.ceil((t.endAt - nowMs) / 1000);
  return left > 0 ? left : t.presetMin * 60;
}

export const focusRunning = (t: FocusTimer, nowMs: number) => t.endAt !== null && t.endAt > nowMs;

export function focusStart(t: FocusTimer, nowMs: number): FocusTimer {
  return { ...t, endAt: nowMs + focusLeft(t, nowMs) * 1000 };
}

export function focusPause(t: FocusTimer, nowMs: number): FocusTimer {
  return { ...t, endAt: null, leftSec: focusLeft(t, nowMs) };
}

export function focusPreset(min: number): FocusTimer {
  return { presetMin: min, endAt: null, leftSec: min * 60 };
}

// ---- .ics export -------------------------------------------------------------------------------

/** RFC 5545 text: backslash, semicolon, comma and line breaks escaped. */
export function icsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** RFC 5545 line folding: lines over 75 characters continue on the next line after a space. */
function fold(line: string): string {
  const parts: string[] = [];
  let rest = line;
  while (rest.length > 75) {
    parts.push(rest.slice(0, 75));
    rest = " " + rest.slice(75);
  }
  parts.push(rest);
  return parts.join("\r\n");
}

function icsStamp(d: Date): string {
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

/** A calendar file for Outlook, Google Calendar or any calendar app. Times are local (floating). */
export function buildIcs(events: CalendarEvent[], stamp: Date): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lens UI//Calendar//EN", "CALSCALE:GREGORIAN"];
  for (const ev of events) {
    const due = dueAt(ev);
    if (due === null) continue;
    const d = new Date(due);
    const start = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${icsText(ev.id)}@lensui`,
      `DTSTAMP:${icsStamp(stamp)}`,
      `DTSTART:${start}`,
      fold(`SUMMARY:${icsText(ev.title)}`),
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
