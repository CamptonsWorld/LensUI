// What sits on the Top Bar, and which parts the person took off (topBar.hiddenItems). One list for
// the bar (TopBarSurface), Settings' chips and the tests, so a new part can't be shown in one place
// and missing from the other. Search has its own switch (topBar.showSearch) and is not listed here.
// A hidden part's way back is the same chip in Settings › Dock & Bar › Top Bar (DESIGN.md P12).
import type { LensConfig } from "../types/lens";

export const TOPBAR_ITEMS = [
  { id: "launcher", label: "Launcher", side: "left" },
  { id: "overview", label: "All windows", side: "left" },
  { id: "desktops", label: "Desktops", side: "left" },
  { id: "notifications", label: "Notifications", side: "right" },
  { id: "keyboard", label: "Keyboard", side: "right" },
  { id: "battery", label: "Battery", side: "right" },
  { id: "network", label: "Wi-Fi", side: "right" },
  { id: "volume", label: "Volume", side: "right" },
  { id: "quick", label: "Quick settings", side: "right" },
  { id: "clock", label: "Clock", side: "right" },
] as const;

export type TopBarItemId = (typeof TOPBAR_ITEMS)[number]["id"];

type TopBarLike = Partial<Pick<LensConfig["topBar"], "hiddenItems">> | null | undefined;

/** Shown unless the person took it off. Quick settings can't be taken off: it holds the way back. */
export function itemShown(topBar: TopBarLike, id: TopBarItemId): boolean {
  if (id === "quick") return true;
  return !(topBar?.hiddenItems ?? []).includes(id);
}

/** The list with `id` shown or hidden, in bar order, with no unknown or repeated ids. */
export function withItem(hidden: readonly string[] | undefined, id: TopBarItemId, shown: boolean): string[] {
  const set = new Set((hidden ?? []).filter((h) => TOPBAR_ITEMS.some((i) => i.id === h)));
  if (shown || id === "quick") set.delete(id);
  else set.add(id);
  return TOPBAR_ITEMS.map((i) => i.id as string).filter((i) => set.has(i));
}

/** The see-through ring's look as CSS custom properties (sizes clamped to what Settings offers). */
export function haloVars(topBar: Partial<Pick<LensConfig["topBar"], "haloSize" | "haloStrength" | "haloEdge">> | null | undefined): Record<string, string> {
  const r = Math.min(96, Math.max(24, Math.round(topBar?.haloSize ?? 46)));
  const k = Math.min(100, Math.max(30, Math.round(topBar?.haloStrength ?? 72))) / 100;
  return {
    "--tb-halo-r": `${r}px`,
    // The clear middle and the light edge keep the proportions of the 46 px original (18 / 46, 34 / 46).
    "--tb-halo-core": `${Math.round(r * 0.39)}px`,
    "--tb-halo-edge-r": `${Math.round(r * 0.74)}px`,
    "--tb-halo-k": String(k),
    "--tb-halo-edge": topBar?.haloEdge === false ? "0" : "1",
  };
}

/** The clock's words: date and time, or time only, in 12 or 24 hours (or Windows' own choice). */
export function clockText(now: Date, topBar: Partial<Pick<LensConfig["topBar"], "clockFormat" | "clockHours">> | null | undefined, locale?: string): string {
  const hours = topBar?.clockHours ?? "auto";
  const opts: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" };
  if (hours === "12") opts.hour12 = true;
  if (hours === "24") opts.hourCycle = "h23";
  const time = now.toLocaleTimeString(locale ?? [], opts);
  if ((topBar?.clockFormat ?? "datetime") === "time") return time;
  const date = now.toLocaleDateString(locale ?? [], { weekday: "short", month: "short", day: "numeric" });
  return `${date} · ${time}`;
}

/** The bar's controls grow with the bar: 22 px keys on the 34 px default, never past 32 or under 20. */
export function controlSize(height: number | undefined): number {
  const h = Number.isFinite(height) ? (height as number) : 34;
  return Math.min(32, Math.max(20, Math.round(h - 12)));
}
