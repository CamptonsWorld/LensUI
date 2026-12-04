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
