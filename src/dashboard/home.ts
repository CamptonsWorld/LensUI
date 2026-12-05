// The Dashboard's home: which apps it shows (docs/plans/lens-menu.md §4). Pure, for tests.
// Lens's own apps first, then apps from the Lens Store that are on this PC, by name. Nothing is
// shown that the person can't open from here in one click.

export interface HomeApp {
  /** "lens:<id>" for Lens's own apps, "store:<id>" for catalogue apps. */
  key: string;
  name: string;
  kind: "lens" | "store";
  id: string;
}

export function homeApps(
  lens: readonly { id: string; short: string }[],
  catalog: readonly { id: string; name: string }[],
  installed: Readonly<Record<string, unknown>>,
): HomeApp[] {
  const own = lens.map((a) => ({ key: `lens:${a.id}`, name: a.short, kind: "lens" as const, id: a.id }));
  const store = catalog
    .filter((a) => installed[a.id])
    .map((a) => ({ key: `store:${a.id}`, name: a.name, kind: "store" as const, id: a.id }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return [...own, ...store];
}

/** "3 widgets" style counts for the section heads; empty string for none. */
export function countLine(n: number, one: string, many: string): string {
  return n <= 0 ? "" : `${n} ${n === 1 ? one : many}`;
}

// ---- The full-screen Home (docs/plans/lens-home.md) ---------------------------------------------

/** The Home's left-rail sections. The store sits inside it ("One shared Home", Campton 2026-12-05). */
export type HomeSection = "home" | "apps" | "widgets" | "store";

export const HOME_SECTIONS: readonly { id: HomeSection; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "apps", label: "Apps" },
  { id: "widgets", label: "Widgets" },
  { id: "store", label: "Lens Store" },
];

export const isHomeSection = (v: unknown): v is HomeSection => HOME_SECTIONS.some((s) => s.id === v);

/** The built-in widgets every Home starts with (desktop widget kinds, src/deskwidgets/Widgets.tsx).
 *  The big clock in the header already tells the time, so the dial here is the small one. In this
 *  order they fill five cells by two rows with no gaps (lensHome.css). */
export const HOME_WIDGETS: readonly { kind: string; size: "small" | "medium" | "large"; name: string }[] = [
  { kind: "today", size: "large", name: "Today" },
  { kind: "music", size: "medium", name: "Music" },
  { kind: "batteries", size: "small", name: "Batteries" },
  { kind: "notes", size: "medium", name: "Notes" },
  { kind: "clock", size: "small", name: "Clock" },
];

/** How many apps the Home section shows before "All apps". */
export const HOME_APPS_SHOWN = 12;

/** Apps whose name has every word of the search, in order shown. */
export function filterApps<T extends { name: string }>(apps: readonly T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...apps];
  return apps.filter((a) => {
    const n = a.name.toLowerCase();
    return words.every((w) => n.includes(w));
  });
}

/** "Saturday, December 5" for the header. */
export function heroDate(now: Date, locale?: string): string {
  return now.toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric" });
}

/** "10:09" (12-hour, no AM/PM: the header is a glance, not a schedule). */
export function heroTime(now: Date): string {
  const h = now.getHours() % 12 || 12;
  return `${h}:${String(now.getMinutes()).padStart(2, "0")}`;
}
