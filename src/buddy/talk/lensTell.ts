// Lens Buddy: small questions about right now, answered inside Lens (tell.ts has the questions and the
// words). Each one is read from Lens Core when it is asked, and nothing is kept. What is private, the
// notifications and the calendar, is only shown and said: the talk keeps a line that says so, so no
// brain is sent it later.
import { invoke } from "@tauri-apps/api/core";
import { logFail } from "../../failsafe/calls";
import type { BatteryStatus, CoreMonitorSample, DriveInfo, MediaNowPlaying, NotificationCenterState, TimerItem } from "../../types/generated";
import type { CatchUpAsk } from "../../utils/catchUp";
import { catchUpLine } from "../../utils/catchUpFacts";
import { dashboardWeather } from "../../widgets/weather";
import { WIDGETS_PLACE, skyLine, type SkyAsk } from "../outside";
import type { Told } from "./ports";
import {
  batteryLine, dateLine, diskLine, memoryLine, noticesLine, playingLine, slowLine, timeLine, timersLine, type Tell,
} from "./tell";

/** How busy an app is takes two looks, this far apart. */
const LOOK_AGAIN_MS = 1200;

/** How the PC is doing. Lens Monitor measures from one look to the next, so the first look only starts the clock. */
async function busy(): Promise<CoreMonitorSample> {
  await invoke<CoreMonitorSample>("coreapp_monitor_sample");
  await new Promise((r) => window.setTimeout(r, LOOK_AGAIN_MS));
  return invoke<CoreMonitorSample>("coreapp_monitor_sample");
}

/** From the Dashboard's Weather widget. With none there, or nothing fetched for it, it can show where that is. */
const sky = (ask: SkyAsk) => async (): Promise<Told> => {
  const now = await dashboardWeather();
  return { line: skyLine(ask, now), ...(typeof now === "string" ? { show: WIDGETS_PLACE } : {}) };
};

/** The same words as in Lens search and by voice. */
const day = (what: CatchUpAsk, noted: string) => async (): Promise<Told> => ({ line: await catchUpLine(what), noted });

const READ: Record<Tell, () => Promise<Told>> = {
  sky: sky("sky"),
  wet: sky("wet"),
  cold: sky("cold"),
  hot: sky("hot"),
  time: async () => ({ line: timeLine(new Date()) }),
  date: async () => ({ line: dateLine(new Date()) }),
  today: day("today", "I read out your day."),
  tomorrow: day("tomorrow", "I read out your day tomorrow."),
  missed: day("missed", "I told you what you missed."),
  playing: async () => ({ line: playingLine(await invoke<MediaNowPlaying | null>("get_media_now_playing_cmd")) }),
  timers: async () => ({ line: timersLine(await invoke<TimerItem[]>("coreapp_timers"), Date.now()) }),
  notices: async () => {
    const all = await invoke<NotificationCenterState>("get_notification_center_cmd");
    return { line: noticesLine([...all.items, ...(all.windows?.items ?? [])], Date.now()), noted: "I read out your notifications." };
  },
  battery: async () => ({ line: batteryLine(await invoke<BatteryStatus>("get_battery_cmd")) }),
  memory: async () => ({ line: memoryLine(await invoke<CoreMonitorSample>("coreapp_monitor_sample")) }),
  slow: async () => ({ line: slowLine(await busy()) }),
  disk: async () => {
    const { line, low } = diskLine(await invoke<DriveInfo[]>("sys_drives_cmd"));
    return { line, ...(low ? { offer: { say: "free up space", line: "Open Lens Cleaner" } } : {}) };
  },
};

export const lensTell = (what: Tell): Promise<Told> =>
  READ[what]().catch((e: unknown) => {
    logFail("Lens Buddy", "look that up")(e);
    return { line: "I couldn't look that up just now." };
  });
