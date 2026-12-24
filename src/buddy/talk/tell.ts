// Lens Buddy: small questions about right now, answered with no AI: the time, the weather, what is
// playing, the timers, the notifications, the battery, and what is using the memory. Only a whole sentence that is
// one of these counts; anything longer goes to the brain. Pure: what was said in, what to ask Lens
// for out, and the answer in words.
import { slowHints } from "../../coreapps/models/monitor";
import { remainingOf } from "../../coreapps/models/timer";
import { todayOpen, type CalEvent } from "../../deskwidgets/model";
import type { SkyAsk } from "../outside";
import type { BatteryStatus, CoreMonitorSample, DriveInfo, MediaNowPlaying, NotificationItem, TimerItem } from "../../types/generated";

export type Tell = "time" | "date" | "today" | "playing" | "timers" | "notices" | "battery" | "memory" | "slow" | "disk" | SkyAsk;

const OUT = "(?: (?:outside|out(?: there)?|here|today))?(?: today)?";
const COAT = "(?:coat|jacket|jumper|sweater|scarf|hat|gloves)";
const ASKS: readonly [Tell, RegExp][] = [
  ["sky", new RegExp(`^(?:(?:what(?:'s| is)|how(?:'s| is)|tell me|check) the (?:weather|temperature)(?: like)?${OUT}|(?:the )?(?:weather|temperature)${OUT}|what(?:'s| is) it like (?:outside|out)(?: there)?(?: today)?|how (?:hot|cold|warm) is it${OUT})$`)],
  ["wet", new RegExp(`^(?:is it (?:raining|snowing|wet)${OUT}|(?:do|will) i need (?:an|my) umbrella${OUT}|(?:should i|do i need to) (?:take|bring) (?:an|my) umbrella${OUT}|will it (?:rain|snow)${OUT}|is it going to (?:rain|snow)${OUT})$`)],
  ["cold", new RegExp(`^(?:is it (?:cold|chilly|freezing)${OUT}|(?:do|will) i need (?:a |my |some )?${COAT}${OUT}|(?:should i|do i need to) (?:wear|take|bring) (?:a |my |some )?${COAT}${OUT})$`)],
  ["hot", new RegExp(`^(?:is it (?:hot|warm|sunny|nice)${OUT}|do i need (?:(?:my|some) )?(?:sunscreen|sun cream|sunglasses|shades)${OUT})$`)],
  ["time", /^(?:what time is it|what(?:'s| is) the time|the time|time)$/],
  ["date", /^(?:what day is (?:it|today)|what(?:'s| is) (?:the date|today'?s date|the date today|today)|the date|what date is it)$/],
  ["today", /^(?:what(?:'s| is) (?:on|next)(?: (?:today|on my calendar|on my calendar today|for today))?|what do i have (?:on )?today|(?:show |read )?my (?:calendar|day|reminders)(?: today)?|what(?:'s| is) (?:on )?my (?:calendar|day|schedule)(?: today)?|do i have anything (?:on )?today)$/],
  ["playing", /^(?:what(?:'s| is) (?:playing|this song|this track|the song|the name of this song|this song called)|what (?:song|track|music) is (?:this|playing|on)|who(?:'s| is) (?:this|singing|playing|this by)|who sings this(?: song)?|name (?:this|that) (?:song|tune))$/],
  ["timers", /^(?:how (?:long|much time) (?:is |do i have |have i got )?(?:left|to go)(?: on (?:my|the) .+)?|how long (?:until|till) (?:my|the) .+|(?:show |list )?(?:my|the) timers|what timers (?:are (?:on|running|set)|do i have)|how(?:'s| is) my timer)$/],
  ["notices", /^(?:(?:do i have )?any (?:new )?notifications|do i have (?:new )?notifications|what did i miss|(?:read|show|check|tell me)(?: me)? my notifications|my notifications|what(?:'s| is) new|anything new)$/],
  ["battery", /^(?:(?:how(?:'s| is)|what(?:'s| is)) (?:the|my) battery(?: at| level)?|how much battery (?:is left|do i have(?: left)?|have i got(?: left)?)|(?:the )?battery(?: level)?|am i (?:charging|plugged in))$/],
  ["memory", /^(?:what(?:'s| is) (?:using|eating|taking)(?: up)?(?: all)?(?: of)? (?:my|the) (?:memory|ram)|how much (?:memory|ram) (?:is (?:free|left|used)|do i have(?: left| free)?|am i using)|(?:who|which app) is using (?:my|the) (?:memory|ram)|memory|ram)$/],
  ["slow", /^(?:why is (?:my|the) (?:pc|computer|laptop) (?:so )?slow|what(?:'s| is) slowing (?:my|the) (?:pc|computer|laptop)(?: down)?|what(?:'s| is) using (?:my|the) (?:cpu|processor)|(?:my|the) (?:pc|computer|laptop) is (?:so )?slow|how(?:'s| is) my (?:pc|computer|laptop)(?: doing)?)$/],
  ["disk", /^(?:how much (?:disk |drive |storage )?space (?:is left|is free|do i have(?: left)?|have i got(?: left)?)|how full is (?:my|the) (?:disk|drive|pc|computer)|is my (?:disk|drive) full)$/],
];

/** A small question Lens can answer by itself, or null. */
export function tellAsked(say: string): Tell | null {
  const s = say
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?]+$/, "")
    .replace(/^(?:(?:hey|ok|okay|so|and|please)[, ]+|(?:can|could) you |do you know |tell me )+/, "")
    .replace(/,? (?:please|now|right now|at the moment)$/, "");
  return ASKS.find(([, form]) => form.test(s))?.[0] ?? null;
}

export const timeLine = (now: Date): string => `It's ${now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`;
export const dateLine = (now: Date): string => `It's ${now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}.`;

const clean = (s: string, max = 80): string => {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one;
};
const list = (all: readonly string[]): string => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}`);

export function playingLine(m: Pick<MediaNowPlaying, "hasSession" | "isPlaying" | "title" | "artist"> | null): string {
  const title = m?.hasSession ? clean(m.title) : "";
  if (!m || !title) return "Nothing is playing.";
  const what = m.artist.trim() ? `"${title}" by ${clean(m.artist, 60)}` : `"${title}"`;
  return m.isPlaying ? `This is ${what}.` : `${what} is paused.`;
}

/** "3 minutes", "1 hour 5 minutes", "40 seconds". */
export function lengthOf(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const n = (v: number, unit: string) => `${v} ${unit}${v === 1 ? "" : "s"}`;
  if (s < 60) return n(s, "second");
  const m = Math.round(s / 60);
  if (m < 60) return n(m, "minute");
  return m % 60 ? `${n(Math.floor(m / 60), "hour")} ${n(m % 60, "minute")}` : n(m / 60, "hour");
}

export function timersLine(all: readonly TimerItem[], now: number): string {
  const going = all.filter((t) => t.kind !== "alarm" && !t.done).sort((a, b) => remainingOf(a, now) - remainingOf(b, now));
  if (!going.length) return "No timer is running. Say \"timer 10 minutes\" and I'll start one.";
  const each = going.slice(0, 3).map((t) => {
    const name = clean(t.label, 30);
    const left = lengthOf(remainingOf(t, now));
    return `${name && !/^timer$/i.test(name) ? name : "your timer"} has ${left} left${t.paused ? ", paused" : ""}`;
  });
  const line = `${list(each)}.`;
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** The newest notifications of the last day, read out. Their words are other people's, so they are only ever said. */
export function noticesLine(items: readonly Pick<NotificationItem, "id" | "title" | "body" | "appName" | "tsMs">[], now: number): string {
  const seen = new Set<string>();
  const fresh = items
    .filter((n) => now - n.tsMs < 24 * 3600_000 && n.title.trim() && !seen.has(n.id) && seen.add(n.id))
    .sort((a, b) => b.tsMs - a.tsMs);
  if (!fresh.length) return "Nothing new.";
  const some = fresh.slice(0, 3).map((n) => {
    const from = clean(n.appName, 30);
    const body = clean(n.body, 90);
    const title = clean(n.title, 70);
    return `${from && from.toLowerCase() !== title.toLowerCase() ? `${from}: ` : ""}${title}${body ? `, ${body}` : ""}`.replace(/[.!?,;:]+$/, "");
  });
  const more = fresh.length - some.length;
  return `${fresh.length === 1 ? "One notification" : `${fresh.length} notifications`}. ${some.join(". ")}.${more ? ` And ${more} more behind the bell.` : ""}`;
}

export function batteryLine(b: Pick<BatteryStatus, "hasBattery" | "percent" | "charging" | "pluggedIn" | "secondsLeft">): string {
  if (!b.hasBattery) return "This PC has no battery. It runs from the wall.";
  const at = b.percent === null ? "The battery is in" : `The battery is at ${Math.round(b.percent)}%`;
  if (b.charging) return `${at} and charging.`;
  if (b.pluggedIn) return `${at}, and it's plugged in.`;
  return b.secondsLeft ? `${at}, with about ${lengthOf(b.secondsLeft * 1000)} left.` : `${at}.`;
}

const gb = (mb: number): string => (mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`);
/** "chrome" as people say it. Lens knows a program only by its file. */
const APPS: Record<string, string> = {
  msedge: "Edge", code: "VS Code", winword: "Word", powerpnt: "PowerPoint", devenv: "Visual Studio", explorer: "File Explorer", unrealeditor: "Unreal Editor",
  "lens-ui": "Lens", msedgewebview2: "Edge WebView, which Lens and other apps draw with", vmmem: "Windows Subsystem for Linux", vmmemwsl: "Windows Subsystem for Linux",
};
export const appSaid = (name: string): string => {
  const plain = name.replace(/\.exe$/i, "").trim();
  return APPS[plain.toLowerCase()] ?? (/[A-Z]/.test(plain) ? plain : plain.charAt(0).toUpperCase() + plain.slice(1));
};

export function memoryLine(s: Pick<CoreMonitorSample, "telemetry" | "apps">): string {
  const { memUsedGb: used, memTotalGb: total } = s.telemetry;
  const free = Math.max(0, total - used);
  const top = [...s.apps].sort((a, b) => b.memoryMb - a.memoryMb).filter((a) => a.memoryMb >= 100).slice(0, 3);
  const room = `${free.toFixed(1)} of ${Math.round(total)} GB is free.`;
  if (!top.length) return room;
  const [first, ...rest] = top;
  return `${appSaid(first.name)} uses the most, ${gb(first.memoryMb)}.${rest.length ? ` Then ${list(rest.map((a) => `${appSaid(a.name)} with ${gb(a.memoryMb)}`))}.` : ""} ${room}`;
}

/** The first two reasons the PC may feel slow, in Lens Monitor's own words. */
export function slowLine(s: CoreMonitorSample): string {
  return slowHints(s, [s.telemetry.cpuUsage])
    .slice(0, 2)
    .map((h) => {
      const line = `${h.title}. ${h.body}`;
      return h.app ? line.replaceAll(h.app, appSaid(h.app)) : line;
    })
    .join(" ");
}

/** What each drive has left. `low`: one of them is nearly full. */
export function diskLine(drives: readonly DriveInfo[]): { line: string; low: boolean } {
  const size = (b: number) => (b >= 1e12 ? `${(b / 1024 ** 4).toFixed(1)} TB` : `${Math.round(b / 1024 ** 3)} GB`);
  const own = drives.filter((d) => d.kind === "fixed" && d.totalBytes > 0);
  if (!own.length) return { line: "I couldn't see a drive to measure.", low: false };
  const each = own.slice(0, 4).map((d) => `${d.root.replace(/\\$/, "")} has ${size(d.freeBytes)} free of ${size(d.totalBytes)}`);
  const low = own.some((d) => d.freeBytes / d.totalBytes < 0.1);
  return { line: `${list(each)}.${low ? " Lens Cleaner can make room." : ""}`, low };
}

/** Today's reminders in Lens's calendar that are still to come. */
export function todayLine(events: readonly CalEvent[], now: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const at = `${two(now.getHours())}:${two(now.getMinutes())}`;
  const left = todayOpen([...events], now).filter((e) => !e.time || e.time >= at);
  if (!left.length) return "Nothing more on your Lens calendar today.";
  const each = left.slice(0, 4).map((e) => {
    const [h, m] = (e.time || "").split(":").map(Number);
    const when = Number.isFinite(h) && Number.isFinite(m) ? ` at ${new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "";
    return `${clean(e.title, 60)}${when}`;
  });
  return `Today: ${list(each)}.${left.length > 4 ? ` And ${left.length - 4} more.` : ""}`;
}
