// Tab tools' pure parts (docs/plans/tab-tools.md): Reload every…, per-tab volume, "Save as a
// folder and close", Close tabs below. Tested in src/__tests__/browserTabTools.test.ts.
import type { BrowserState, Tab } from "./api";
import { hostOf } from "./model";

// ---- Reload every… (a frame timer per tab, for this session only) ----

/** The choices in the tab menu, in minutes. */
export const RELOAD_EVERY = [
  { min: 5, label: "5 min" },
  { min: 15, label: "15 min" },
  { min: 60, label: "1 h" },
] as const;

export interface ReloadTimer {
  /** Minutes between reloads. */
  every: number;
  /** When the next reload is due (ms). */
  next: number;
}
export type ReloadTimers = Record<string, ReloadTimer>;

/** Sets (minutes > 0) or clears (0) a tab's timer. */
export function setReloadEvery(timers: ReloadTimers, id: string, minutes: number, now: number): ReloadTimers {
  const next = { ...timers };
  if (minutes > 0) next[id] = { every: minutes, next: now + minutes * 60_000 };
  else delete next[id];
  return next;
}

/** Which timers are due, and the timers after it: due tabs that are awake reload and start a new
 *  wait. Sleeping, archived and busy tabs (unsaved typing in the page) are skipped, and wait a full
 *  turn again. Timers for closed tabs go. */
export function dueReloads(timers: ReloadTimers, tabs: Tab[], live: string[], now: number): { reload: string[]; timers: ReloadTimers } {
  const byId = new Map(tabs.map((t) => [t.id, t]));
  const awake = new Set(live);
  const reload: string[] = [];
  const next: ReloadTimers = {};
  for (const [id, tm] of Object.entries(timers)) {
    const t = byId.get(id);
    if (!t) continue;
    if (tm.next > now) { next[id] = tm; continue; }
    if (t.life !== "sleeping" && !t.archivedMs && !t.busy && awake.has(id)) reload.push(id);
    next[id] = { every: tm.every, next: now + tm.every * 60_000 };
  }
  return { reload, timers: next };
}

// ---- Volume ----

export const VOLUME = { min: 0, max: 300, step: 10 } as const;

/** Whole percent, kept to 0–300; anything unreadable is 100. */
export function clampVolume(v: unknown): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 100;
  return Math.max(VOLUME.min, Math.min(VOLUME.max, n));
}

/** A tab's volume (missing = 100). */
export const volumeOf = (t: Pick<Tab, "volume">) => clampVolume(t.volume ?? 100);

/** "150 %", the way Settings writes percentages. */
export const volumeLabel = (v: number) => `${clampVolume(v)} %`;

/** The small mark on a tab: only when its volume isn't 100 %. */
export function volumeMark(t: Pick<Tab, "volume">): string | null {
  const v = volumeOf(t);
  return v === 100 ? null : `${v}%`;
}

// ---- Save as a folder and close ----

/** A name for the folder: the site most of the tabs share, else "Saved tabs", made unique. */
export function savedFolderName(tabs: Pick<Tab, "url">[], taken: string[]): string {
  const counts = new Map<string, number>();
  for (const t of tabs) {
    const h = hostOf(t.url);
    if (h) counts.set(h, (counts.get(h) ?? 0) + 1);
  }
  const [top, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  const base = tabs.length > 1 && n / tabs.length > 0.5 ? top : "Saved tabs";
  const used = new Set(taken.map((x) => x.toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) if (!used.has(`${base} ${i}`.toLowerCase())) return `${base} ${i}`;
}

/** Every open tab in the active space ("Save all tabs as a folder"). */
export function spaceTabIds(s: BrowserState): string[] {
  return s.tabs.filter((t) => t.spaceId === s.activeSpace && !t.archivedMs).sort((a, b) => a.order - b.order).map((t) => t.id);
}

/** Tabs a folder holds that were saved away (archived), for its "Open saved tabs" row. */
export function savedIn(s: BrowserState, folder: string): Tab[] {
  return s.tabs.filter((t) => t.folderId === folder && !!t.archivedMs);
}

// ---- Close tabs below ----

/** The unpinned open tabs after `id` in its space, top to bottom. */
export function tabsBelow(s: BrowserState, id: string): string[] {
  const me = s.tabs.find((t) => t.id === id);
  if (!me) return [];
  return s.tabs.filter((t) => t.spaceId === me.spaceId && !t.archivedMs && !t.pinned && t.order > me.order).sort((a, b) => a.order - b.order).map((t) => t.id);
}

/** Tabs to offer in "Side by side with ▸": others in the space, most recently used first. */
export function splitPartners(s: BrowserState, id: string, max = 8): Tab[] {
  return s.tabs.filter((t) => t.spaceId === s.activeSpace && !t.archivedMs && t.id !== id).sort((a, b) => b.lastActiveMs - a.lastActiveMs).slice(0, max);
}
