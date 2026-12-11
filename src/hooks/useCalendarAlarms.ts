import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { logFail } from "../failsafe/calls";
import {
  CALENDAR_KEY,
  FOCUS_KEY,
  NOTIFIED_KEY,
  dueReminders,
  focusPreset,
  pruneNotified,
  readCalendar,
  readFocus,
  readNotified,
  type CalendarEvent,
} from "../utils/calendarAlarms";

const CHECK_MS = 10_000;

function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function set(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: the next check tries again */
  }
}

function clock(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/**
 * Sends the calendar's reminder pop-ups and the Focus timer's "done" pop-up. Mounted once, in the
 * notification window, which is never suspended; the calendar flyout only edits the data.
 */
export function useCalendarAlarms() {
  useEffect(() => {
    const check = () => {
      const now = Date.now();
      const events = readCalendar(get(CALENDAR_KEY)) as CalendarEvent[];
      const notified = readNotified(get(NOTIFIED_KEY));
      const due = dueReminders(events, notified, now);
      for (const ev of due) {
        notified.add(ev.id);
        invoke("push_notification_cmd", {
          title: ev.title,
          body: `Reminder for ${clock(ev.time)}`,
          appName: "Lens Calendar",
          category: "calendar",
        }).catch(logFail("Calendar", "send a reminder"));
      }
      if (due.length || notified.size > events.length) set(NOTIFIED_KEY, JSON.stringify(pruneNotified(notified, events)));

      const timer = readFocus(get(FOCUS_KEY));
      if (timer.endAt !== null && timer.endAt <= now) {
        // Reset first, so a second window or a second check can't send it twice.
        set(FOCUS_KEY, JSON.stringify(focusPreset(timer.presetMin)));
        // Only if it ended recently: a timer that ran out while Lens was closed just resets.
        if (now - timer.endAt < 5 * 60_000) {
          invoke("push_notification_cmd", {
            title: "Focus session done",
            body: `Your ${timer.presetMin}-minute focus timer finished. Time for a short break.`,
            appName: "Lens Timer",
            category: "timer",
          }).catch(logFail("Focus timer", "send the done pop-up"));
        }
      }
    };
    check();
    const id = window.setInterval(check, CHECK_MS);
    // A timer started in the flyout gets an exact wake-up instead of waiting for the next check.
    let exact: number | undefined;
    const arm = () => {
      window.clearTimeout(exact);
      const t = readFocus(get(FOCUS_KEY));
      if (t.endAt !== null && t.endAt > Date.now()) exact = window.setTimeout(check, t.endAt - Date.now() + 50);
    };
    arm();
    const onStorage = (e: StorageEvent) => {
      if (e.key === FOCUS_KEY) arm();
      if (e.key === CALENDAR_KEY) check();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(exact);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
}
