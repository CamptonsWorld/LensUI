// Most-recent-first tab switching (docs/plans/command-palette.md, research row #3).
// The frame keeps tab ids in the order they were last used. A quick Ctrl+Tab goes back to the
// tab before this one; holding Ctrl and pressing Tab again shows the cycler, and letting go of
// Ctrl switches. Ctrl+PgUp and Ctrl+PgDn keep the row's own order (nav.ts cycleTab).
// Pure, so it is unit-tested (src/__tests__/browserTabOrder.test.ts).
import type { Tab } from "./api";

/** Ids by `lastActiveMs`, newest first: where the order starts before anything is switched. */
export function seedOrder(tabs: readonly Tab[]): string[] {
  return tabs
    .filter((t) => !t.archivedMs)
    .slice()
    .sort((a, b) => b.lastActiveMs - a.lastActiveMs || a.order - b.order)
    .map((t) => t.id);
}

/** `id` moves to the front (it was just used). */
export function touch(order: readonly string[], id: string | null | undefined): string[] {
  if (!id) return order.slice();
  return [id, ...order.filter((x) => x !== id)];
}

/** Drops ids that are gone (closed or archived) and adds new tabs after the ones already known,
 *  newest first, so the order always covers exactly the open tabs. */
export function reconcile(order: readonly string[], tabs: readonly Tab[]): string[] {
  const open = new Map(tabs.filter((t) => !t.archivedMs).map((t) => [t.id, t]));
  const kept = order.filter((id, i) => open.has(id) && order.indexOf(id) === i);
  const known = new Set(kept);
  const fresh = seedOrder([...open.values()].filter((t) => !known.has(t.id)));
  return [...kept, ...fresh];
}

/** The tabs Ctrl+Tab walks: the active space's open tabs, last used first, the active tab at the front. */
export function recentTabs(order: readonly string[], tabs: readonly Tab[], spaceId: string, activeTab?: string | null): Tab[] {
  const full = touch(reconcile(order, tabs), activeTab && tabs.some((t) => t.id === activeTab) ? activeTab : null);
  const by = new Map(tabs.map((t) => [t.id, t]));
  return full.map((id) => by.get(id)!).filter((t) => t && t.spaceId === spaceId && !t.archivedMs);
}

/** A Ctrl+Tab run while Ctrl is held: the list is fixed when it starts, so it doesn't shuffle. */
export interface Cycle {
  ids: string[];
  index: number;
  /** The cycler list is on screen (Tab was pressed a second time while Ctrl stayed down). */
  shown: boolean;
}

/** The first press: one step from the active tab (forward is the tab used before this one). */
export function cycleStart(ids: readonly string[], dir: 1 | -1): Cycle | null {
  if (ids.length < 2) return null;
  return { ids: ids.slice(), index: dir > 0 ? 1 : ids.length - 1, shown: false };
}

/** Another press while Ctrl is still held: one more step, wrapping, and the list shows. */
export function cycleStep(c: Cycle, dir: 1 | -1): Cycle {
  const n = c.ids.length;
  return { ...c, index: (c.index + dir + n) % n, shown: true };
}

/** Letting go of Ctrl: the tab to switch to (null when the run ended on the tab it started from). */
export function cyclePick(c: Cycle | null): string | null {
  if (!c || c.index === 0) return null;
  return c.ids[c.index] ?? null;
}
