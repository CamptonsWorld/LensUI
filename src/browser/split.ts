// Split view, the UI side: the same layout maths as the core (model.rs split_rects), where a
// dragged tab lands, and the divider. Pure, tested in src/__tests__/browserSplit.test.ts.
import type { BrowserState, Split } from "./api";

export const SPLIT_MIN = 0.2;
export const SPLIT_MAX = 0.8;
/** Logical px between the two pages; the frame draws the divider here. */
export const SPLIT_GAP = 6;

export interface Rect { x: number; y: number; w: number; h: number }

export function clampRatio(r: number): number {
  return Number.isFinite(r) ? Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, r)) : 0.5;
}

/** Mirrors `model::split_rects` exactly (whole pixels, gap between, right edge reaches the end). */
export function splitRects(area: Rect, ratio: number): [Rect, Rect] {
  const r = clampRatio(ratio);
  const usable = Math.max(2, area.w - SPLIT_GAP);
  const lw = Math.max(1, Math.round(usable * r));
  const rx = Math.round(area.x + lw + SPLIT_GAP);
  const rw = Math.max(1, area.x + area.w - rx);
  const h = Math.max(1, area.h);
  return [{ x: area.x, y: area.y, w: lw, h }, { x: rx, y: area.y, w: rw, h }];
}

/** The most tabs one split shows (model.rs SPLIT_MAX_TABS). */
export const SPLIT_MAX_TABS = 4;

/** Every tab of a split in reading order: left, right, then the extras. */
export function members(sp: Split): string[] {
  return [sp.left, sp.right, ...(sp.more ?? [])];
}

/** Mirrors `model::split_tiles`: 2 side by side, 3 with two stacked on the right, 4 in a grid. */
export function splitTiles(area: Rect, ratio: number, n: number): Rect[] {
  const [l, r] = splitRects(area, ratio);
  const stack = (c: Rect): [Rect, Rect] => {
    const th = Math.max(1, Math.round(Math.max(2, c.h - SPLIT_GAP) / 2));
    const by = Math.round(c.y + th + SPLIT_GAP);
    return [{ ...c, h: th }, { ...c, y: by, h: Math.max(1, c.y + c.h - by) }];
  };
  if (n <= 1) return [{ ...area, w: Math.max(1, area.w), h: Math.max(1, area.h) }];
  if (n === 2) return [l, r];
  const [rt, rb] = stack(r);
  if (n === 3) return [l, rt, rb];
  const [lt, lb] = stack(l);
  return [lt, rt, lb, rb];
}

export function splitOf(s: BrowserState | null | undefined, tab: string | null | undefined): Split | null {
  if (!s || !tab) return null;
  return (s.splits ?? []).find((x) => members(x).includes(tab)) ?? null;
}

export function partnerOf(s: BrowserState | null | undefined, tab: string | null | undefined): string | null {
  const sp = splitOf(s, tab);
  return sp ? members(sp).find((m) => m !== tab) ?? null : null;
}

/** Which half of the page a dragged tab is over. */
export function dropSide(clientX: number, area: Rect): "left" | "right" {
  return clientX < area.x + area.w / 2 ? "left" : "right";
}

/** The pair to create when `dragged` is dropped on `side` of the page showing `active`. */
export function pairFor(side: "left" | "right", active: string, dragged: string): { left: string; right: string } | null {
  if (!active || !dragged || active === dragged) return null;
  return side === "left" ? { left: dragged, right: active } : { left: active, right: dragged };
}

/** The ratio for the divider dragged to `clientX` (centre of the gap under the pointer). */
export function ratioAt(clientX: number, area: Rect): number {
  const usable = Math.max(2, area.w - SPLIT_GAP);
  return clampRatio((clientX - area.x - SPLIT_GAP / 2) / usable);
}

/** Keyboard on the divider: arrows move it 2 %, Home/End to the limits, 5 (or =) centres it. */
export function ratioKey(key: string, ratio: number): number | null {
  switch (key) {
    case "ArrowLeft": return clampRatio(ratio - 0.02);
    case "ArrowRight": return clampRatio(ratio + 0.02);
    case "Home": return SPLIT_MIN;
    case "End": return SPLIT_MAX;
    case "5": case "=": return 0.5;
    default: return null;
  }
}

// ---- Pairing in the left pane (docs/plans/tab-pairs.md) ----
// Drop a tab on the middle of another tab's row and the two open side by side; the top and
// bottom edges of the row still reorder. A pair is drawn as one row with two halves.

/** Where on a tab row a dragged tab is: the top edge (before), the bottom edge (after) or the
 *  middle (pair). Each edge is a quarter of the row, never less than 6 px. With `pair` off (the
 *  icons-only pane, a full split, a row the tab can't join) the row only reorders: its top half
 *  is before, its bottom half after. */
export function rowZone(clientY: number, top: number, height: number, pair = true): "before" | "pair" | "after" {
  if (!pair) return clientY < top + height / 2 ? "before" : "after";
  const edge = Math.max(6, height / 4);
  if (clientY < top + edge) return "before";
  if (clientY > top + height - edge) return "after";
  return "pair";
}

/** The pair made by dropping `dragged` on `target`: the half of the row it was dropped on is
 *  the side it takes. Null when it's the same tab. */
export function pairOnRow(dragged: string, target: string, side: "left" | "right"): { left: string; right: string } | null {
  if (!dragged || !target || dragged === target) return null;
  return side === "left" ? { left: dragged, right: target } : { left: target, right: dragged };
}

/** Whether `dragged` can join the split drawn as a row of `row` tabs: not one of them, and the
 *  split still has room (SPLIT_MAX_TABS). */
export function canJoin(dragged: string, row: string[]): boolean {
  return !!dragged && !row.includes(dragged) && row.length < SPLIT_MAX_TABS;
}

/** "Put `id` just after a tab", where `next` is the tab that follows that one: move it before
 *  `next`. Null when `id` already is `next`, so there is nothing to move (moving a tab before
 *  itself would send it to the end of the list). */
export function moveAfter(id: string, next: string | null): { before: string | null } | null {
  return next === id ? null : { before: next };
}

/** Where "just after `target`" puts `id` in its space's list: before the tab that follows
 *  `target`. When `id` already is that tab it stays put (null), unless it is going into a
 *  different folder, where it goes before the tab that follows it instead. */
export function placeAfter(s: BrowserState | null | undefined, id: string, target: string, folder: string | null): { before: string | null } | null {
  const next = tabAfter(s, target);
  if (next !== id) return { before: next };
  const own = s?.tabs.find((t) => t.id === id)?.folderId ?? null;
  return own === folder ? null : { before: tabAfter(s, id) };
}

export type PaneRow<T> = { kind: "tab"; tab: T } | { kind: "split"; tabs: T[] };

/** The rows for a list of tabs: the tabs of one split (two to four) become one row, drawn where
 *  the earliest of them sits, in the split's own order (left, right, then the extras). A tab
 *  whose split mates are all in other lists stays a row of its own. */
export function paneRows<T extends { id: string }>(tabs: T[], splits: Split[] | undefined): PaneRow<T>[] {
  const byId = new Map(tabs.map((t) => [t.id, t]));
  const done = new Set<string>();
  const rows: PaneRow<T>[] = [];
  for (const t of tabs) {
    if (done.has(t.id)) continue;
    const sp = (splits ?? []).find((x) => members(x).includes(t.id));
    const here = sp ? members(sp).map((id) => byId.get(id)).filter((x): x is T => !!x && !done.has(x.id)) : [];
    if (here.length >= 2) {
      here.forEach((x) => done.add(x.id));
      rows.push({ kind: "split", tabs: here });
    } else {
      done.add(t.id);
      rows.push({ kind: "tab", tab: t });
    }
  }
  return rows;
}

/** The tab after `id` in its space's order (what "put it just after this tab" goes before), or null. */
export function tabAfter(s: BrowserState | null | undefined, id: string): string | null {
  const t = s?.tabs.find((x) => x.id === id);
  if (!s || !t) return null;
  const list = s.tabs.filter((x) => x.spaceId === t.spaceId && !x.archivedMs).sort((a, b) => a.order - b.order);
  return list[list.findIndex((x) => x.id === id) + 1]?.id ?? null;
}

/** Grouped lists (by site or by when you last used them) can put the tabs of one split in
 *  different groups: the later ones move up beside the earliest one, so a split stays one row. */
export function keepPairsTogether<T extends { id: string }, S extends { tabs: T[] }>(groups: S[], splits: Split[] | undefined): S[] {
  if (!splits?.length) return groups;
  const where = new Map<string, number>();
  groups.forEach((g, i) => g.tabs.forEach((t) => where.set(t.id, i)));
  const out = groups.map((g) => ({ ...g, tabs: [...g.tabs] }));
  for (const sp of splits) {
    const ids = members(sp).filter((id) => where.has(id));
    if (ids.length < 2) continue;
    const keep = Math.min(...ids.map((id) => where.get(id)!));
    for (const moving of ids) {
      const from = where.get(moving)!;
      if (from === keep) continue;
      const [tab] = out[from].tabs.splice(out[from].tabs.findIndex((t) => t.id === moving), 1);
      // Just after the last tab of this split already in the group it joins.
      let at = -1;
      out[keep].tabs.forEach((t, i) => { if (ids.includes(t.id)) at = i; });
      out[keep].tabs.splice(at + 1, 0, tab);
      where.set(moving, keep);
    }
  }
  return out.filter((g) => g.tabs.length);
}

/** Where tab `i` of a split of `n` sits on the page (and in its pane row), in words for screen
 *  readers: two side by side, three with two stacked on the right, four in a grid (splitTiles). */
export function tilePlace(n: number, i: number): string {
  if (n <= 2) return i === 0 ? "left" : "right";
  if (n === 3) return ["left", "top right", "bottom right"][i] ?? "right";
  return ["top left", "top right", "bottom left", "bottom right"][i] ?? "right";
}

/** Arrow keys inside a split's pane row: the index of the part the key moves to, or null when
 *  the key leaves the row (up and down past its edge, left and right go on through the list). */
export function tileStep(n: number, i: number, key: string): number | null {
  if (key === "ArrowDown") return n === 4 && i < 2 ? i + 2 : n === 3 && i === 1 ? 2 : null;
  if (key === "ArrowUp") return n === 4 && i >= 2 ? i - 2 : n === 3 && i === 2 ? 1 : null;
  return null;
}
