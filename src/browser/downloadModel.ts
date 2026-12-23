// What the downloads button, its pop-out and the Downloads page say, worked out the way Chrome does
// (docs/plans/browser-downloads.md has the numbers and where they come from). Pure functions; tests
// in src/__tests__/browserDownloads.test.ts.
import type { Download } from "./api";
import { hostOf } from "./model";
import { fileName } from "./nav";

/** The pop-out lists the last day. */
export const RECENT_MS = 24 * 3600_000;
/** The button leaves the toolbar an hour after the last file is in. */
export const BUTTON_MS = 60 * 60_000;
/** It wears your accent for a minute after a file is in, or until you press it. */
export const FRESH_MS = 60_000;
/** The pop-out that opens by itself stays this long, and comes at most this often. */
export const GLIMPSE_MS = 5_000;
export const GLIMPSE_GAP_MS = 15_000;

const UNITS = ["B", "KB", "MB", "GB", "TB"];
const unitOf = (n: number) => (n < 1024 ? 0 : Math.min(UNITS.length - 1, Math.floor(Math.log(n) / Math.log(1024))));
const inUnit = (n: number, u: number) => {
  const v = n / 1024 ** u;
  return u === 0 || v >= 100 ? String(Math.round(v)) : v.toFixed(1);
};

/** "45.2 MB". */
export const bytes = (n: number) => `${inUnit(n, unitOf(n))} ${UNITS[unitOf(n)]}`;

/** "1.2/45.2 MB", or "1.2 MB" while the site hasn't said how big it is. */
export function amount(d: Download): string {
  const got = d.received ?? 0;
  if (!d.total) return got ? bytes(got) : "";
  const u = unitOf(d.total);
  return `${inUnit(got, u)}/${inUnit(d.total, u)} ${UNITS[u]}`;
}

/** 0–1, or null while there is no telling. */
export function fraction(d: Download): number | null {
  if (d.total) return Math.min(1, (d.received ?? 0) / d.total);
  return typeof d.progress === "number" ? d.progress : null;
}

/** "12 secs left". Null while it can't be told. */
export function timeLeft(d: Download): string | null {
  if (!d.total || !d.speed || d.speed <= 0) return null;
  const s = Math.max(1, Math.round((d.total - (d.received ?? 0)) / d.speed));
  const say = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many} left`;
  if (s < 60) return say(s, "sec", "secs");
  if (s < 3600) return say(Math.round(s / 60), "min", "mins");
  if (s < 86_400) return say(Math.round(s / 3600), "hour", "hours");
  return say(Math.round(s / 86_400), "day", "days");
}

const endOf = (d: Download) => d.endedMs ?? d.startedMs;

/** "5 minutes ago". */
export function ago(ms: number, now: number): string {
  const m = Math.floor(Math.max(0, now - ms) / 60_000);
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (m < 60) return say(Math.max(1, m), "minute");
  if (m < 1440) return say(Math.floor(m / 60), "hour");
  return say(Math.floor(m / 1440), "day");
}

const dot = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" • ");
const running = (d: Download) => d.state === "downloading";
export const isRunning = running;
export const nameOf = (d: Download) => fileName(d.path || d.url);

/** The line under a file's name in the pop-out. */
export function statusLine(d: Download, now: number, missing = false): string {
  if (running(d)) {
    if (d.paused) return dot(amount(d), "Paused");
    const pct = !d.total && typeof d.progress === "number" ? `${Math.round(d.progress * 100)} %` : null;
    if (!amount(d) && !pct) return d.openWhenDone ? "Opens when done" : "Starting…";
    return dot(amount(d) || pct, d.openWhenDone ? "Opens when done" : timeLeft(d));
  }
  if (d.canceled) return "Cancelled";
  if (d.state === "failed") return d.error || "Didn't finish";
  if (missing) return "Moved or deleted";
  return dot(d.received ? bytes(d.received) : null, now - endOf(d) < 60_000 ? "Done" : ago(endOf(d), now));
}

/** The Downloads page says a little more while a file runs: its speed. */
export function pageLine(d: Download, now: number, missing = false): string {
  if (!running(d) || d.paused) return running(d) || d.state === "failed" || missing ? statusLine(d, now, missing) : d.received ? bytes(d.received) : "";
  const of = d.total ? `${bytes(d.received ?? 0)} of ${bytes(d.total)}` : amount(d);
  return d.speed ? dot(`${bytes(d.speed)}/s`, of, d.openWhenDone ? "Opens when done" : timeLeft(d)) : dot(of, d.openWhenDone ? "Opens when done" : null) || statusLine(d, now);
}

/** What the pop-out lists: the last day, newest first. */
export const recent = (list: Download[], now: number) =>
  list.filter((d) => running(d) || now - endOf(d) < RECENT_MS).sort((a, b) => b.startedMs - a.startedMs || b.id - a.id);

export interface ButtonLook {
  show: boolean;
  /** Your accent: something runs, or a file came in just now. */
  active: boolean;
  /** The ring: 0–1, null for a turning one, undefined for none. */
  ring?: number | null;
  /** Two or more at once show how many. */
  count: number;
}

/** The toolbar button. `seen`: when it was last pressed. */
export function buttonLook(list: Download[], now: number, seen: number): ButtonLook {
  const live = list.filter(running);
  if (live.length) {
    const parts = live.map(fraction);
    const known = parts.every((p) => p !== null);
    const sized = live.every((d) => d.total);
    const all = sized ? live.reduce((n, d) => n + (d.received ?? 0), 0) / live.reduce((n, d) => n + d.total!, 0) : parts.reduce<number>((n, p) => n + (p ?? 0), 0) / live.length;
    const paused = live.every((d) => d.paused);
    return { show: true, active: !paused, ring: known ? Math.min(1, all) : paused ? 0 : null, count: live.length };
  }
  const last = Math.max(0, ...list.filter((d) => d.endedMs).map(endOf));
  return { show: now - last < BUTTON_MS, active: now - last < FRESH_MS && last > seen, count: 0 };
}

/** When the button next changes by itself, in ms from now (its colour, then its place). Null: it won't. */
export function nextChange(list: Download[], now: number): number | null {
  const last = Math.max(0, ...list.filter((d) => d.endedMs).map(endOf));
  const due = [last + FRESH_MS, last + BUTTON_MS].filter((t) => t > now);
  return last && due.length ? due[0] - now + 20 : null;
}

/** Files that came in between two lists (an open window hears every change), when nothing else is
 *  still running: that's when Chrome shows its pop-out. Something you cancelled isn't news. */
export function justIn(was: Download[], is: Download[]): number[] {
  const before = new Map(was.map((d) => [d.id, d.state]));
  if (is.some((d) => running(d) && !d.paused)) return [];
  return is.filter((d) => !running(d) && !d.canceled && before.get(d.id) !== d.state && (before.get(d.id) === "downloading" || !before.has(d.id))).map((d) => d.id);
}

/** Its address can be asked for again. */
export const canRetry = (d: Download) => d.state === "failed" && (!!d.resumable || /^https?:/i.test(d.url));

const RUNS = /^(|exe|msi|msix|appx|appxbundle|msixbundle|appinstaller|bat|cmd|com|scr|pif|cpl|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|lnk|url|reg|jar|py|pyw|iso|img|vhd|vhdx|html?|xhtml|mht|mhtml|svg|chm|inf|dll|sys|docm|dotm|xlsm|xltm|xlam|xlsb|pptm|potm|ppsm|rdp)$/;
export const extOf = (d: Download) => {
  const n = nameOf(d);
  const i = n.lastIndexOf(".");
  return i > 0 ? n.slice(i + 1).toLowerCase() : "";
};
/** Lens may open this kind by itself (downloads.rs `opens_by_itself` has the last word). */
export const mayAutoOpen = (d: Download) => !RUNS.test(extOf(d));

export interface DayOf { label: string; items: Download[] }
/** The Downloads page: by day, newest first, filtered by `query`. */
export function byDay(list: Download[], now: number, query = ""): DayOf[] {
  const q = query.trim().toLowerCase();
  const day = (ms: number) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const today = day(now);
  const groups = new Map<number, Download[]>();
  for (const d of [...list].sort((a, b) => b.startedMs - a.startedMs || b.id - a.id)) {
    if (q && !nameOf(d).toLowerCase().includes(q) && !d.url.toLowerCase().includes(q)) continue;
    const k = day(d.startedMs);
    groups.set(k, [...(groups.get(k) ?? []), d]);
  }
  return [...groups].map(([k, items]) => ({
    label: k === today ? "Today" : k === day(today - 43_200_000) ? "Yesterday" : new Date(k).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }),
    items,
  }));
}

/** Where it came from, for the page: the site, or nothing for a file Lens made here. */
export const sourceOf = (d: Download) => (/^https?:/i.test(d.url) ? d.url : /^blob:https?:/i.test(d.url) ? hostOf(d.url.slice(5)) : "");
