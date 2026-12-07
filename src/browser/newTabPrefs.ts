// The Lens Browser new tab page, made yours (Make it yours › New tab). Which sections show, in what
// order, and how each looks. Defaults keep today's page and add two Lens widgets (Clock, Note).
// Pure; tested in src/__tests__/browserNewTabPrefs.test.ts. Plan: docs/plans/browser-layouts.md.
import type { Appearance } from "./api";

export type SectionId = "mark" | "search" | "clock" | "note" | "used" | "closed" | "widgets";

export const SECTIONS: { id: SectionId; label: string; line: string }[] = [
  { id: "mark", label: "Lens mark", line: "The Lens orb at the top." },
  { id: "search", label: "Search", line: "The search box." },
  { id: "used", label: "Most used", line: "The sites you visit most, and your bookmarks." },
  { id: "closed", label: "Recently closed", line: "A quick way back to what you just closed." },
  { id: "clock", label: "Clock", line: "The time, the date and a greeting." },
  { id: "note", label: "Note", line: "A sticky note, kept on this PC." },
  { id: "widgets", label: "Dashboard widgets", line: "The same widgets as your Dashboard." },
];

export interface NewTabPrefs {
  /** Sections top to bottom; a section not listed is hidden. */
  order: SectionId[];
  /** Column width. */
  width: "narrow" | "medium" | "wide";
  /** Start near the top (as Lens always has), or sit in the middle of the page. */
  align: "center" | "top";
  /** How many most-used sites, 4–16. */
  tiles: number;
  tileSize: "small" | "medium" | "large";
  /** The Lens orb, px. */
  markSize: number;
  /** Clock face. */
  clock24: boolean;
  clockSeconds: boolean;
  clockDate: boolean;
  clockGreeting: boolean;
  clockSize: "small" | "medium" | "large";
  /** A small clock face beside the time. */
  clockFace: boolean;
  /** The weather beside the greeting, from the Dashboard's Weather widget (only once you've added it there). */
  clockWeather: boolean;
  /** The note's tint ("plain" is the Obsidian panel, like Most used). */
  noteTint: "plain" | "yellow" | "green" | "blue" | "pink" | "violet";
  /** A faint field of stars behind the page that leans with the pointer (SpaceField.tsx). */
  space: boolean;
  /** The page takes on today's weather: a warm sky in sun, grey in cloud, blue in rain, pale in snow
   *  (2026-12-07, Campton). Needs the Dashboard's Weather widget, like the clock's weather. */
  weatherLook: boolean;
}

export const TILES = { min: 4, max: 16 } as const;
export const MARK = { min: 48, max: 220 } as const;

// Campton 2026-12-05: Clock, Note and the widgets sit below the shortcuts (Most used, Recently closed).
export const DEFAULT_ORDER: SectionId[] = ["mark", "search", "used", "closed", "clock", "note", "widgets"];

export const DEFAULT_NEWTAB: NewTabPrefs = {
  order: DEFAULT_ORDER,
  width: "medium",
  align: "top",
  tiles: 8,
  tileSize: "medium",
  markSize: 160,
  clock24: false,
  clockSeconds: false,
  clockDate: true,
  clockGreeting: true,
  clockSize: "medium",
  clockFace: true,
  clockWeather: true,
  noteTint: "plain",
  space: true,
  weatherLook: true,
};

const ids = SECTIONS.map((s) => s.id);
const pick = <T extends string>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const num = (v: unknown, r: { min: number; max: number }, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(r.max, Math.max(r.min, v))) : d);

/** A complete, valid NewTabPrefs from what was saved. `newtabWidgets: false` (the older switch) hides widgets. */
export function newTabOf(a: Pick<Appearance, "newtab" | "newtabWidgets"> | null | undefined): NewTabPrefs {
  const n = (a?.newtab ?? {}) as Partial<NewTabPrefs>;
  const d = DEFAULT_NEWTAB;
  const seen = new Set<SectionId>();
  let order = Array.isArray(n.order) ? n.order.filter((x): x is SectionId => ids.includes(x as SectionId) && !seen.has(x as SectionId) && !!seen.add(x as SectionId)) : [...d.order];
  if (a?.newtabWidgets === false) order = order.filter((x) => x !== "widgets");
  return {
    order,
    width: pick(n.width, ["narrow", "medium", "wide"] as const, d.width),
    align: pick(n.align, ["top", "center"] as const, d.align),
    tiles: num(n.tiles, TILES, d.tiles),
    tileSize: pick(n.tileSize, ["small", "medium", "large"] as const, d.tileSize),
    markSize: num(n.markSize, MARK, d.markSize),
    clock24: bool(n.clock24, d.clock24),
    clockSeconds: bool(n.clockSeconds, d.clockSeconds),
    clockDate: bool(n.clockDate, d.clockDate),
    clockGreeting: bool(n.clockGreeting, d.clockGreeting),
    clockFace: bool(n.clockFace, d.clockFace),
    clockWeather: bool(n.clockWeather, d.clockWeather),
    clockSize: pick(n.clockSize, ["small", "medium", "large"] as const, d.clockSize),
    noteTint: pick(n.noteTint, ["plain", "yellow", "green", "blue", "pink", "violet"] as const, d.noteTint),
    space: bool(n.space, d.space),
    weatherLook: bool(n.weatherLook, d.weatherLook),
  };
}

/** Shows or hides a section. A section shown again goes back to its usual place. */
export function toggleSection(order: SectionId[], id: SectionId, on: boolean): SectionId[] {
  if (!on) return order.filter((x) => x !== id);
  if (order.includes(id)) return order;
  const at = DEFAULT_ORDER.indexOf(id);
  const after = DEFAULT_ORDER.slice(0, at).reverse().find((x) => order.includes(x));
  const i = after ? order.indexOf(after) + 1 : 0;
  return [...order.slice(0, i), id, ...order.slice(i)];
}

/** Moves a shown section up (-1) or down (+1). */
export function moveSection(order: SectionId[], id: SectionId, delta: -1 | 1): SectionId[] {
  const i = order.indexOf(id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= order.length) return order;
  const next = [...order];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** "Good morning" etc. for an hour 0–23. */
export function greeting(hour: number): string {
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** The clock's time text: "9:41" / "09:41" / with seconds. */
export function clockText(d: Date, h24: boolean, seconds: boolean): string {
  const h = d.getHours();
  const hh = h24 ? String(h).padStart(2, "0") : String(h % 12 || 12);
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return seconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
}

/** "AM"/"PM" for the 12-hour clock, else "". */
export function clockSuffix(d: Date, h24: boolean): string {
  return h24 ? "" : d.getHours() < 12 ? "AM" : "PM";
}

/** An emoji for an Open-Meteo (WMO) weather code; clear and partly cloudy skies turn to night after dark. */
export function weatherEmoji(code: number, hour: number): string {
  const night = hour < 6 || hour >= 19;
  if (code === 0) return night ? "🌙" : "☀️";
  if (code === 1 || code === 2) return night ? "☁️" : "🌤️";
  if (code === 3) return "☁️";
  if (code === 45 || code === 48) return "🌫️";
  if (code >= 51 && code <= 57) return "🌦️";
  if (code >= 61 && code <= 67) return "🌧️";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "🌨️";
  if (code >= 80 && code <= 82) return "🌦️";
  if (code >= 95) return "⛈️";
  return "🌡️";
}

export type WeatherMood = "sun" | "night" | "cloud" | "fog" | "rain" | "snow" | "storm";

/** Which sky the new tab wears for a WMO weather code at this hour. */
export function weatherMood(code: number, hour: number): WeatherMood {
  const night = hour < 6 || hour >= 19;
  if (code === 0 || code === 1) return night ? "night" : "sun";
  if (code === 2 || code === 3) return "cloud";
  if (code === 45 || code === 48) return "fog";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "storm";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  return night ? "night" : "cloud";
}

/** Clock hand angles in degrees (12 o'clock is 0): hour, minute, second. */
export function handAngles(d: Date): { h: number; m: number; s: number } {
  const s = d.getSeconds();
  const m = d.getMinutes() + s / 60;
  const h = (d.getHours() % 12) + m / 60;
  return { h: h * 30, m: m * 6, s: s * 6 };
}
