// Selecting several tabs (docs/plans/tab-tools.md): Ctrl+click toggles one, Shift+click takes the
// run from the last one picked, Esc or a plain click lets go. The same rules in the left pane and
// the tab row. Pure, so the rules are tested without a window (src/__tests__/browserTabTools.test.ts).

export interface TabSelection {
  /** The picked tabs, in the order they were picked. */
  ids: string[];
  /** Where a Shift+click run starts from. */
  anchor: string | null;
}

export const NO_SELECTION: TabSelection = { ids: [], anchor: null };

export type PickHow = "toggle" | "range" | "plain";

/** What a click means: Ctrl (or Cmd) toggles, Shift takes a run, anything else is a plain click. */
export function pickHow(e: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean }): PickHow {
  if (e.shiftKey) return "range";
  if (e.ctrlKey || e.metaKey) return "toggle";
  return "plain";
}

/** Ctrl+click: the first one also takes in the open tab, like every other browser. */
export function toggleTab(sel: TabSelection, id: string, active: string | null | undefined): TabSelection {
  const base = sel.ids.length ? sel.ids : active && active !== id ? [active] : [];
  const ids = base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
  return ids.length ? { ids, anchor: id } : NO_SELECTION;
}

/** Shift+click: every tab between the anchor (or the open tab) and this one, in `order`. */
export function rangeTo(sel: TabSelection, id: string, order: string[], active: string | null | undefined): TabSelection {
  const anchor = sel.anchor ?? active ?? id;
  const a = order.indexOf(anchor);
  const b = order.indexOf(id);
  if (a < 0 || b < 0) return { ids: [id], anchor: id };
  const [from, to] = a <= b ? [a, b] : [b, a];
  return { ids: order.slice(from, to + 1), anchor };
}

/** Drops tabs that closed or left the space; one tab left is no selection. */
export function pruneSelection(sel: TabSelection, present: Iterable<string>): TabSelection {
  if (!sel.ids.length) return sel;
  const keep = new Set(present);
  const ids = sel.ids.filter((x) => keep.has(x));
  if (ids.length === sel.ids.length) return sel;
  return ids.length > 1 ? { ids, anchor: sel.anchor && keep.has(sel.anchor) ? sel.anchor : ids[ids.length - 1] } : NO_SELECTION;
}

/** Two or more tabs picked: menus and drags act on all of them. */
export const isMulti = (sel: TabSelection) => sel.ids.length > 1;

/** The tab ids under `root`, top to bottom as drawn (a Shift+click run follows what you see). */
export function domOrder(root: Element | null | undefined): string[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>("[data-tab-id]"), (el) => el.dataset.tabId ?? "").filter(Boolean);
}

/** The picked tabs in space order (how they're moved, filed and saved). */
export function inSpaceOrder<T extends { id: string; order: number }>(tabs: T[], ids: string[]): T[] {
  const want = new Set(ids);
  return tabs.filter((t) => want.has(t.id)).sort((a, b) => a.order - b.order);
}
