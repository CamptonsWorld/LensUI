// The facts for "what did I miss" and "what's my day like" (catchUp.ts has the words). Read when it is
// asked, and not kept. The weather is looked up only where the person put a Weather widget on their
// Dashboard, and the answer doesn't wait long for it.
import { invoke } from "@tauri-apps/api/core";
import { logFail } from "../failsafe/calls";
import type { Away, NotificationCenterState, TimerItem, Waiting } from "../types/generated";
import { skyToday } from "../widgets/skyWords";
import { dashboardWeather } from "../widgets/weather";
import { savedCalendar } from "./calendarAlarms";
import { dayLine, missedLine, type CatchUpAsk } from "./catchUp";

const WEATHER_MS = 2500;

/** One sentence, or "": no widget, not reached, or not in time. */
async function weather(): Promise<string> {
  const late = new Promise<null>((done) => window.setTimeout(done, WEATHER_MS, null));
  const now = await Promise.race([dashboardWeather(), late]).catch(logFail("Catch up", "read the weather"));
  return now && typeof now === "object" ? skyToday(now) : "";
}

export async function catchUpLine(what: CatchUpAsk): Promise<string> {
  if (what === "missed") {
    const [away, all] = await Promise.all([invoke<Away | null>("catch_up_away"), invoke<NotificationCenterState>("get_notification_center_cmd")]);
    return missedLine({ now: Date.now(), away, notices: [...all.items, ...(all.windows?.items ?? [])], others: all.windows?.status === "ok" });
  }
  const [alarms, waits, sky] = await Promise.all([
    invoke<TimerItem[]>("coreapp_timers"),
    invoke<Waiting[]>("tellme_list"),
    what === "today" ? weather() : "",
  ]);
  return dayLine({ now: new Date(), day: what, events: savedCalendar(), alarms, waits, weather: sky });
}
