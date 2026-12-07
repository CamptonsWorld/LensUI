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

export function splitOf(s: BrowserState | null | undefined, tab: string | null | undefined): Split | null {
  if (!s || !tab) return null;
  return (s.splits ?? []).find((x) => x.left === tab || x.right === tab) ?? null;
}

export function partnerOf(s: BrowserState | null | undefined, tab: string | null | undefined): string | null {
  const sp = splitOf(s, tab);
  return sp ? (sp.left === tab ? sp.right : sp.left) : null;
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
 *  middle (pair). Each edge is a quarter of the row, never less than 6 px. */
export function rowZone(clientY: number, top: number, height: number): "before" | "pair" | "after" {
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

export type PaneRow<T> = { kind: "tab"; tab: T } | { kind: "pair"; left: T; right: T };

/** The rows for a list of tabs: two tabs of one split become one pair row, drawn where the
 *  earlier of the two sits. A tab whose partner is in another list stays a row of its own. */
export function paneRows<T extends { id: string }>(tabs: T[], splits: Split[] | undefined): PaneRow<T>[] {
  const byId = new Map(tabs.map((t) => [t.id, t]));
  const done = new Set<string>();
  const rows: PaneRow<T>[] = [];
  for (const t of tabs) {
    if (done.has(t.id)) continue;
    const sp = (splits ?? []).find((x) => x.left === t.id || x.right === t.id);
    const left = sp ? byId.get(sp.left) : undefined;
    const right = sp ? byId.get(sp.right) : undefined;
    if (sp && left && right) {
      done.add(left.id).add(right.id);
      rows.push({ kind: "pair", left, right });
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

/** Grouped lists (by site or by when you last used them) can put the two tabs of one pair in
 *  different groups: the later one moves up beside the earlier one, so the pair stays one row. */
export function keepPairsTogether<T extends { id: string }, S extends { tabs: T[] }>(groups: S[], splits: Split[] | undefined): S[] {
  if (!splits?.length) return groups;
  const where = new Map<string, number>();
  groups.forEach((g, i) => g.tabs.forEach((t) => where.set(t.id, i)));
  const out = groups.map((g) => ({ ...g, tabs: [...g.tabs] }));
  for (const sp of splits) {
    const a = where.get(sp.left), b = where.get(sp.right);
    if (a === undefined || b === undefined || a === b) continue;
    const [keep, from, moving] = a < b ? [a, b, sp.right] : [b, a, sp.left];
    const stay = moving === sp.right ? sp.left : sp.right;
    const i = out[from].tabs.findIndex((t) => t.id === moving);
    const [tab] = out[from].tabs.splice(i, 1);
    const at = out[keep].tabs.findIndex((t) => t.id === stay);
    out[keep].tabs.splice(at + 1, 0, tab);
    where.set(moving, keep);
  }
  return out.filter((g) => g.tabs.length);
}
