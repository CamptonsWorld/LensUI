// Lens Buddy: where everyone stands in a picture of more than one. They stand in rows, as people do for a
// photograph: the one that is out in the middle of the front, the others beside and behind it, each in
// the gap between two in front. Pure, in block units (render/layout.ts), for figures as tall as Ray.

export interface Stand {
  /** Across, from the middle of its row. */
  x: number;
  /** How much further up the picture its feet are than the front row's. */
  up: number;
  /** Its size: further back is a little smaller. */
  k: number;
  /** 0 is the front. */
  row: number;
}

/** How far their hands reach: to a side, and over their own heads (less than nothing where they stay below). */
export interface Hands {
  aside: number;
  over: number;
}
const HANGING: Hands = { aside: 0.5, over: -1.5 };

/** From one to the next in a row: with their arms hanging side by side, and at the most. Out wide, a hand stops short of the next one's face. */
const APART: readonly [number, number] = [0.84, 1.08];
const FACE = 0.2;
/** How much smaller each row is than the one before it. */
const SMALLER = 0.93;
/** How much further up a row stands than the one before it: with everyone's hands down, and at the most, where there is room. */
const UP: readonly [number, number] = [0.42, 1];
/** For a hand as high as the head it belongs to, this much further up is where the faces behind it are clear of it. */
const CLEAR = 0.54;
/** The height of one with something on its head. */
const TALL = 2.5;
/** Another row hides more of the ones behind, so it has to make everyone this much larger to be worth it. */
const ROW_WORTH = 0.86;
/** The most rows: a row is about two or three of them, and never one behind the other. */
const rowsMost = (n: number): number => Math.min(5, Math.ceil(n / 2.5));

/**
 * How many are in each row, the front one first. One more or one fewer than in the row before it puts
 * everyone in a gap, with the rows still in the middle; of those, the narrowest. Null where `n` can't be
 * shared out like that.
 */
function shared(n: number, rows: number): number[] | null {
  let best: number[] | null = null;
  const go = (so: number[], left: number): void => {
    if (so.length === rows) {
      if (!left && (!best || Math.max(...so) < Math.max(...best))) best = so;
      return;
    }
    const last = so[so.length - 1];
    for (const count of so.length ? [last + 1, last - 1] : Array.from({ length: n }, (_, i) => i + 1)) {
      if (count > 0 && count <= left) go([...so, count], left - count);
    }
  };
  go([], n);
  return best;
}

/** `n` of them in this many rows, so far from one to the next. */
function inRows(n: number, rows: number, apart: number, up: number): Stand[] {
  // As many in each as in the next, every other row goes half a step aside. The longer ones are at the back.
  const even = () => Array.from({ length: rows }, (_, row) => Math.floor(n / rows) + (row >= rows - (n % rows) ? 1 : 0));
  const counts = shared(n, rows) ?? even();
  let aside = 0;
  return counts.flatMap((count, row) => {
    if (row && (count - counts[row - 1]) % 2 === 0) aside = aside ? 0 : apart / 2;
    return Array.from({ length: count }, (_, i): Stand => ({ x: (i - (count - 1) / 2) * apart + aside, up: up * row, k: SMALLER ** row, row }));
  });
}

/** From the furthest left to the furthest right, and how high the highest reaches. */
const span = (all: readonly Stand[], aside: number): { x0: number; x1: number; high: number } => ({
  x0: Math.min(...all.map((s) => s.x - aside * s.k)),
  x1: Math.max(...all.map((s) => s.x + aside * s.k)),
  high: Math.max(...all.map((s) => s.up + TALL * s.k)),
});

/** A place for each of `n` in a picture `w` × `h`. The first is the one in the middle of the front. */
export function standing(n: number, w: number, h: number, { aside, over }: Hands = HANGING): Stand[] {
  const apart = Math.min(APART[1], Math.max(APART[0], aside + FACE));
  const least = Math.min(UP[1], Math.max(UP[0], CLEAR + over));
  const sizeOf = (all: readonly Stand[]): number => {
    const { x0, x1, high } = span(all, aside);
    return Math.min(w / (x1 - x0), h / high);
  };
  const tries = Array.from({ length: rowsMost(n) }, (_, i) => inRows(n, i + 1, apart, least));
  const worth = tries.map((all, i) => sizeOf(all) * ROW_WORTH ** i);
  const rows = worth.indexOf(Math.max(...worth)) + 1;
  // Room that is left over their heads lets the rows stand further apart.
  const size = sizeOf(tries[rows - 1]);
  const up = rows > 1 ? Math.min(UP[1], least + Math.max(0, h / size - span(tries[rows - 1], aside).high) / (rows - 1)) : 0;
  const all = inRows(n, rows, apart, up);
  const { x0, x1 } = span(all, aside), middle = (x0 + x1) / 2;
  return all.sort((a, b) => a.row - b.row || Math.abs(a.x - middle) - Math.abs(b.x - middle) || a.x - b.x);
}
