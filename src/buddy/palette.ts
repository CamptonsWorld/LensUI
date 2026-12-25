// Lens Buddy: the colours of a moving picture, as few of them as a GIF or a small PNG may have. There is
// one set for all of its pictures, so nothing flickers from one to the next. Pure: pixels in, numbers out.

/** Pixels as a canvas hands them over: red, green, blue and how solid, a byte each. */
export type Pixels = Uint8ClampedArray;

export interface Palette {
  /** Red, green, blue and how solid, a byte each. The first one is clear. */
  readonly colours: Uint8Array;
  /** The number of its colour for each pixel of a picture. `soft`: how far neighbours may differ, so a slow change shows no steps. */
  indexed: (pixels: Pixels, width: number, soft?: number) => Uint8Array;
}

/** Less solid than this is clear, and more than that is solid. */
const CLEAR = 8;
const SOLID = 248;
/**
 * Colours are counted in bins: 64 steps each of red, green and blue for what is solid. Of what is only half
 * there, an outline, there is little, so 16 steps do.
 */
const SOLIDS = 1 << 18;
const BINS = SOLIDS + (1 << 16);
const binOf = (r: number, g: number, b: number, a: number): number =>
  a >= SOLID ? ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2) : SOLIDS | ((r >> 4) << 12) | ((g >> 4) << 8) | (b & 0xf0) | (a >> 4);
/** With more bins than this to go through, those next to each other are taken together: half as many steps each way. */
const MANY = 4096;
const broader = (bin: number): number =>
  bin < SOLIDS ? ((bin >> 13) << 10) | (((bin >> 7) & 31) << 5) | ((bin >> 1) & 31) : 32768 | ((bin >> 1) & 0x7777);
/** What the eye minds: green the most, red the least. How solid it is counts as much as all three. */
const MINDS = [2, 4, 3, 9] as const;
/** How often the colours are moved to the middle of what they stand for. */
const SETTLES = 3;
/** A small pattern that is the same in every picture, so what it hides doesn't crawl. */
const PATTERN = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

/** Counts what colours there are, a picture at a time, and picks the few that stand best for all of them. */
export class Colours {
  /** Which of `count` a bin is, plus one. */
  private readonly slot = new Int32Array(BINS);
  private readonly count: number[] = [];
  /** Red, green, blue and how solid, added up. What is less solid counts for less. */
  private readonly sums: number[] = [];

  add(p: Pixels): void {
    const { slot, count, sums } = this;
    for (let i = 0; i < p.length; i += 4) {
      const a = p[i + 3] >= SOLID ? 255 : p[i + 3];
      if (a < CLEAR) continue;
      const bin = binOf(p[i], p[i + 1], p[i + 2], a);
      let s = slot[bin] - 1;
      if (s < 0) {
        s = count.length;
        slot[bin] = s + 1;
        count.push(0);
        sums.push(0, 0, 0, 0);
      }
      count[s]++;
      const k = a / 255;
      s *= 4;
      sums[s] += p[i] * k;
      sums[s + 1] += p[i + 1] * k;
      sums[s + 2] += p[i + 2] * k;
      sums[s + 3] += a;
    }
  }

  /** The `most` colours, the clear one among them. */
  best(most: number): Palette {
    const { slot } = this, n = this.count.length;
    const at = Float64Array.from(this.sums, (v, i) => v / this.count[i >> 2]);
    const { count, sums } = n > MANY ? this.together() : { count: this.count, sums: this.sums };
    const by = Float64Array.from(sums, (v, i) => v / count[i >> 2]);
    const middles = settled(by, count, split(by, count, Math.max(1, most - 1)));
    const colours = new Uint8Array((middles.length / 4 + 1) * 4);
    for (let c = 0; c < middles.length; c += 4) {
      const a = middles[c + 3];
      for (let k = 0; k < 3; k++) colours[c + 4 + k] = Math.min(255, Math.round((middles[c + k] * 255) / Math.max(1, a)));
      colours[c + 7] = Math.round(a);
    }
    // The colour of a bin, worked out the first time it is asked for. 0 is clear, which no bin is.
    const known = new Uint8Array(BINS), one = new Float64Array(4);
    const colourOf = (r: number, g: number, b: number, a: number): number => {
      const bin = binOf(r, g, b, a);
      if (known[bin]) return known[bin];
      if (slot[bin]) return (known[bin] = nearest(middles, at, (slot[bin] - 1) * 4) + 1);
      const k = a / 255;
      one.set([r * k, g * k, b * k, a]);
      return (known[bin] = nearest(middles, one, 0) + 1);
    };
    return {
      colours,
      indexed: (p, width, soft = 0) => {
        const out = new Uint8Array(p.length / 4);
        for (let i = 0, px = 0; px < out.length; i += 4, px++) {
          const a = p[i + 3];
          if (a < CLEAR || !n) continue;
          const by = soft && a >= SOLID ? soft * PATTERN[((px % width) & 3) | (((px / width) & 3) << 2)] : 0;
          const keep = (v: number) => (by ? Math.min(255, Math.max(0, Math.round(v + by))) : v);
          out[px] = colourOf(keep(p[i]), keep(p[i + 1]), keep(p[i + 2]), a >= SOLID ? 255 : a);
        }
        return out;
      },
    };
  }

  private together(): { count: number[]; sums: number[] } {
    const slot = new Int32Array(1 << 16), count: number[] = [], sums: number[] = [];
    for (let bin = 0; bin < BINS; bin++) {
      const s = this.slot[bin] - 1;
      if (s < 0) continue;
      const wide = broader(bin);
      if (!slot[wide]) {
        slot[wide] = count.push(0);
        sums.push(0, 0, 0, 0);
      }
      const to = slot[wide] - 1;
      count[to] += this.count[s];
      for (let k = 0; k < 4; k++) sums[to * 4 + k] += this.sums[s * 4 + k];
    }
    return { count, sums };
  }
}

function nearest(middles: Float64Array, of: Float64Array, o: number): number {
  let best = 0, least = Infinity;
  for (let c = 0; c < middles.length; c += 4) {
    let d = 0;
    for (let k = 0; k < 4 && d < least; k++) d += MINDS[k] * (middles[c + k] - of[o + k]) ** 2;
    if (d < least) [best, least] = [c / 4, d];
  }
  return best;
}

/** Splits all bins in groups, always the one whose colours differ most, across the way they differ. The middle of each. */
function split(at: Float64Array, count: readonly number[], most: number): Float64Array {
  interface Group { bins: Int32Array; middle: number[]; axis: number; differs: number }
  const about = (bins: Int32Array): Group => {
    let all = 0;
    const sum = [0, 0, 0, 0], square = [0, 0, 0, 0];
    for (const b of bins) {
      all += count[b];
      for (let k = 0; k < 4; k++) {
        const v = at[b * 4 + k];
        sum[k] += v * count[b];
        square[k] += v * v * count[b];
      }
    }
    const middle = sum.map((s) => s / Math.max(1, all));
    const spread = square.map((s, k) => MINDS[k] * (s - middle[k] * sum[k]));
    const axis = spread.indexOf(Math.max(...spread));
    return { bins, middle, axis, differs: bins.length > 1 ? spread[axis] : 0 };
  };
  const groups = [about(Int32Array.from(count.keys()))];
  while (groups.length < Math.min(most, count.length)) {
    const i = groups.reduce((b, g, j) => (g.differs > groups[b].differs ? j : b), 0);
    const { bins, middle, axis, differs } = groups[i];
    if (!(differs > 0)) break;
    const under = bins.filter((b) => at[b * 4 + axis] < middle[axis]), over = bins.filter((b) => at[b * 4 + axis] >= middle[axis]);
    if (!under.length || !over.length) {
      groups[i].differs = 0;
      continue;
    }
    groups.splice(i, 1, about(under), about(over));
  }
  return Float64Array.from(groups.flatMap((g) => g.middle));
}

/** Moves each colour to the middle of what is nearest to it, a few times over. */
function settled(at: Float64Array, count: readonly number[], middles: Float64Array): Float64Array {
  for (let round = 0; round < SETTLES; round++) {
    const sum = new Float64Array(middles.length), all = new Float64Array(middles.length / 4);
    for (let b = 0; b < count.length; b++) {
      const c = nearest(middles, at, b * 4);
      all[c] += count[b];
      for (let k = 0; k < 4; k++) sum[c * 4 + k] += at[b * 4 + k] * count[b];
    }
    for (let c = 0; c < all.length; c++) if (all[c]) for (let k = 0; k < 4; k++) middles[c * 4 + k] = sum[c * 4 + k] / all[c];
  }
  return middles;
}
