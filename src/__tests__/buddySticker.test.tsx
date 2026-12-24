// Lens Buddy: moving stickers (src/buddy/sticker.ts, palette.ts, gif.ts, apng.ts; docs/plans/buddy-stickers.md).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { apng } from "../buddy/apng";
import { CLIP_FPS, WORDS_MAX, clipFrames, type ClipBench, type ClipWish, type Take } from "../buddy/clip";
import { gif, partOf } from "../buddy/gif";
import { LOOKS, hsl, paintFor } from "../buddy/looks";
import { Colours, type Pixels } from "../buddy/palette";
import { STICKERS, STICKER_EDGES, TooLarge, boxOf, cutOut, hardened, inkOn, makeSticker, type StickerAsk, type StickerFor } from "../buddy/sticker";
import { defaultSettings } from "../buddy/store";
import { ClipMaker } from "../buddy/studio/ClipMaker";
import { ShareTab } from "../buddy/studio/ShareTab";
import { CLIP_COPY, clipFileName, stickerLine } from "../buddy/studio/model";
import { styleFor } from "../buddy/style";
import { clipAsked, clipLineFor } from "../buddy/talk/quick";

const ACCENT = [0.49, 0.55, 1] as const;
/** The same numbers every time, 0…1. */
const chance = (seed: number) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) / 0x1000000;

// ── Reading the files back ─────────────────────────────────────────────────────────────────────

interface Read { width: number; height: number; loops: number | null; waits: number[]; /** Red, green, blue and how solid, as each picture is shown. */ shown: Uint8Array[] }

/** Unsqueezes the pixels of a GIF. */
function unsqueezed(data: Uint8Array, least: number, n: number): Uint8Array {
  const clear = 1 << least;
  const out = new Uint8Array(n);
  let rows: number[][] = [], size = least + 1, at = 0, bit = 0, before: number[] | null = null;
  const read = () => {
    let c = 0;
    for (let i = 0; i < size; i++, bit++) c |= ((data[bit >> 3] >> (bit & 7)) & 1) << i;
    return c;
  };
  for (;;) {
    const c = read();
    if (c === clear) {
      rows = Array.from({ length: clear + 2 }, (_, i) => (i < clear ? [i] : []));
      [size, before] = [least + 1, null];
      continue;
    }
    if (c === clear + 1) break;
    expect(c).toBeLessThanOrEqual(rows.length);
    const row: number[] = rows[c] ?? [...before!, before![0]];
    out.set(row, at);
    at += row.length;
    if (before && rows.length < 4096) rows.push([...before, row[0]]);
    if (rows.length === 1 << size && size < 12) size++;
    before = row;
  }
  expect(at).toBe(n);
  return out;
}

function readGif(b: Uint8Array): Read {
  const u16 = (at: number) => b[at] | (b[at + 1] << 8);
  expect(new TextDecoder().decode(b.subarray(0, 6))).toBe("GIF89a");
  const width = u16(6), height = u16(8), colours = b.subarray(13, 13 + 3 * (2 << (b[10] & 7)));
  expect(b[10] & 0x80).toBe(0x80);
  const got: Read = { width, height, loops: null, waits: [], shown: [] };
  let at = 13 + colours.length, clear = -1;
  while (b[at] !== 0x3b) {
    const blocks = (from: number) => {
      const all: number[] = [];
      let k = from;
      for (; b[k]; k += b[k] + 1) all.push(...b.subarray(k + 1, k + 1 + b[k]));
      at = k + 1;
      return Uint8Array.from(all);
    };
    if (b[at] === 0x21 && b[at + 1] === 0xff) {
      expect(new TextDecoder().decode(b.subarray(at + 3, at + 14))).toBe("NETSCAPE2.0");
      got.loops = u16(at + 16);
      blocks(at + 2);
    } else if (b[at] === 0x21) {
      // Wiped away when its time is over, and one colour is clear.
      expect(b[at + 3]).toBe((2 << 2) | 1);
      got.waits.push(u16(at + 4));
      clear = b[at + 6];
      blocks(at + 2);
    } else {
      expect(b[at]).toBe(0x2c);
      const x = u16(at + 1), y = u16(at + 3), w = u16(at + 5), h = u16(at + 7), least = b[at + 10];
      expect(x + w).toBeLessThanOrEqual(width);
      expect(y + h).toBeLessThanOrEqual(height);
      const pixels = unsqueezed(blocks(at + 11), least, w * h), shown = new Uint8Array(width * height * 4);
      pixels.forEach((c, i) => c !== clear && shown.set([...colours.subarray(c * 3, c * 3 + 3), 255], ((y + ((i / w) | 0)) * width + x + (i % w)) * 4));
      got.shown.push(shown);
    }
  }
  expect(at).toBe(b.length - 1);
  return got;
}

function readApng(b: Uint8Array): Read {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  expect([...b.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  const got: Read = { width: 0, height: 0, loops: null, waits: [], shown: [] };
  let colours = new Uint8Array(), clear = new Uint8Array(), part = [0, 0, 0, 0], order = 0, pictures = 0, last = "";
  const draw = (data: Uint8Array) => {
    const rows = inflateSync(data), [w, h, x, y] = part;
    expect(rows.length).toBe((w + 1) * h);
    // It takes the place of what is there.
    const shown = got.shown.length ? got.shown.at(-1)!.slice() : new Uint8Array(got.width * got.height * 4);
    for (let r = 0; r < h; r++) {
      expect(rows[r * (w + 1)]).toBe(0);
      for (let c = 0; c < w; c++) {
        const of = rows[r * (w + 1) + 1 + c];
        shown.set([...colours.subarray(of * 3, of * 3 + 3), clear[of] ?? 255], ((y + r) * got.width + x + c) * 4);
      }
    }
    got.shown.push(shown);
  };
  for (let at = 8; at < b.length; ) {
    const size = v.getUint32(at), kind = (last = String.fromCharCode(...b.subarray(at + 4, at + 8))), body = b.slice(at + 8, at + 8 + size), d = new DataView(body.buffer);
    expect(v.getUint32(at + 8 + size)).toBe(Bun.hash.crc32(b.subarray(at + 4, at + 8 + size)));
    at += size + 12;
    if (kind === "IHDR") [got.width, got.height] = [d.getUint32(0), d.getUint32(4)];
    else if (kind === "acTL") [pictures, got.loops] = [d.getUint32(0), d.getUint32(4)];
    else if (kind === "PLTE") colours = body;
    else if (kind === "tRNS") clear = body;
    else if (kind === "fcTL") {
      expect(d.getUint32(0)).toBe(order++);
      part = [4, 8, 12, 16].map((o) => d.getUint32(o));
      got.waits.push((d.getUint16(20) * 100) / d.getUint16(22));
      expect([body[24], body[25]]).toEqual([0, 0]);
    } else if (kind === "IDAT") draw(body);
    else if (kind === "fdAT") {
      expect(d.getUint32(0)).toBe(order++);
      draw(body.subarray(4));
    }
  }
  expect(last).toBe("IEND");
  expect(got.shown.length).toBe(pictures);
  return got;
}

/** What these pictures look like in these colours. */
const inColours = (colours: Uint8Array, pictures: readonly Uint8Array[]) => pictures.map((p) => Uint8Array.from({ length: p.length * 4 }, (_, i) => (p[i >> 2] ? colours[p[i >> 2] * 4 + (i & 3)] : 0)));

describe("the files", () => {
  /** Pictures of all kinds: noise that fills every table, long runs, nothing at all, one dot, the same again. */
  const sample = (many: number, width = 96, height = 70) => {
    const next = chance(many), n = width * height;
    const colours = Uint8Array.from({ length: many * 4 }, (_, i) => (i < 4 ? 0 : (i & 3) === 3 ? 255 : (next() * 256) | 0));
    const noise = Uint8Array.from({ length: n }, () => (next() * many) | 0);
    const runs = Uint8Array.from({ length: n }, (_, i) => ((i / 37) | 0) % many);
    const dot = new Uint8Array(n);
    dot[n - 1] = many - 1;
    return { width, height, colours, wait: 4, pictures: [noise, runs, runs.slice(), new Uint8Array(n), dot, new Uint8Array(n).fill(many - 1)] };
  };

  test("a GIF is read back pixel for pixel, whatever is in it", () => {
    for (const many of [2, 3, 4, 5, 16, 17, 128, 200, 256]) {
      const it = sample(many), got = readGif(gif(it));
      expect([got.width, got.height, got.loops]).toEqual([96, 70, 0]);
      expect(got.waits).toEqual(it.pictures.map(() => 4));
      expect(got.shown).toEqual(inColours(it.colours, it.pictures));
    }
    // More noise than one table of codes holds, several times over.
    const large = sample(256, 320, 320);
    expect(readGif(gif(large)).shown).toEqual(inColours(large.colours, large.pictures));
  });

  test("an APNG too, and what is only half there stays half there", async () => {
    for (const many of [2, 5, 256]) {
      const it = sample(many);
      it.colours[(many - 1) * 4 + 3] = 90;
      const got = readApng(await apng(it));
      expect([got.width, got.height, got.loops]).toEqual([96, 70, 0]);
      expect(got.waits).toEqual(it.pictures.map(() => 4));
      const alpha = (p: Uint8Array) => p.map((v, i) => (p[i | 3] ? v : 0));
      expect(got.shown.map(alpha)).toEqual(inColours(it.colours, it.pictures).map(alpha));
    }
  });

  test("only the part with something in it is written", () => {
    const at = new Set([12, 25]);
    expect(partOf(10, 4, (i) => at.has(i))).toEqual({ x: 2, y: 1, w: 4, h: 2 });
    expect(partOf(10, 4, () => false)).toBeNull();
  });
});

// ── Its colours ────────────────────────────────────────────────────────────────────────────────

const canvasOf = (w: number, h: number, at: (x: number, y: number) => readonly number[]): Pixels => {
  const p = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) p.set(at(i % w, (i / w) | 0), i * 4);
  return p;
};
/** How far a picture is from itself in fewer colours, a channel of a pixel, on average. */
function off(p: Pixels, colours: Uint8Array, by: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < p.length; i++) if (p[i | 3]) sum += Math.abs(p[i] - colours[by[i >> 2] * 4 + (i & 3)]);
  return sum / p.length;
}

describe("its colours", () => {
  test("a few are kept as they are", () => {
    const few = [[0, 0, 0, 0], [255, 255, 255, 255], [200, 30, 40, 255], [20, 160, 90, 255], [16, 16, 20, 255]];
    const p = canvasOf(40, 40, (x, y) => few[(x * 7 + y * 3) % 5]), all = new Colours();
    all.add(p);
    const { colours, indexed } = all.best(256);
    expect(colours.length / 4).toBe(5);
    expect(off(p, colours, indexed(p, 40))).toBe(0);
  });

  test("of many it finds the ones that stand for all, and the more it may have the closer it comes", () => {
    const p = canvasOf(160, 160, (x, y) => (Math.hypot(x - 80, y - 80) > 78 ? [0, 0, 0, 0] : [...hsl((x * 2 + y) % 360, 80, 30 + y / 4).map((v) => v * 255), 255]));
    const all = new Colours();
    all.add(p);
    const by = [16, 32, 64, 128, 256].map((most) => {
      const { colours, indexed } = all.best(most);
      expect(colours.length / 4).toBeLessThanOrEqual(most);
      return off(p, colours, indexed(p, 160));
    });
    for (let i = 1; i < by.length; i++) expect(by[i]).toBeLessThan(by[i - 1]);
    expect(by[4]).toBeLessThan(4);
  });

  test("clear stays clear, solid stays solid, and an outline stays half there", () => {
    const p = canvasOf(64, 64, (x) => [250, 120, 40, Math.min(255, x * 5)]), all = new Colours();
    all.add(p);
    const { colours, indexed } = all.best(64), by = indexed(p, 64, 4);
    expect([...colours.subarray(0, 4)]).toEqual([0, 0, 0, 0]);
    for (let x = 0; x < 64; x++) {
      const was = p[x * 4 + 3], is = colours[by[x] * 4 + 3];
      if (was < 8) expect(by[x]).toBe(0);
      else expect(Math.abs(is - was)).toBeLessThan(18);
      if (was === 255) expect(is).toBeGreaterThan(250);
    }
  });

  test("a slow change shows no steps, and what hides them holds still", () => {
    const grey = (from: number) => canvasOf(256, 16, (x) => { const v = from + x / 10; return [v, v, v, 255]; });
    const all = new Colours(), p = grey(100);
    all.add(p);
    const { colours, indexed } = all.best(8);
    /** The widest run of one colour in a row. */
    const widest = (by: Uint8Array) => {
      let most = 0, run = 0;
      for (let x = 1; x < 256; x++) most = Math.max(most, (run = colours[by[x] * 4] === colours[by[x - 1] * 4] ? run + 1 : 0));
      return most;
    };
    expect(widest(indexed(p, 256, 6))).toBeLessThan(widest(indexed(p, 256)) * 0.8);
    expect(indexed(p, 256, 6)).toEqual(indexed(grey(100), 256, 6));
  });

  test("a picture with nothing in it is clear", () => {
    const nothing = new Uint8ClampedArray(64), all = new Colours();
    all.add(nothing);
    expect([...all.best(256).indexed(nothing, 4)]).toEqual(Array(16).fill(0));
  });
});

// ── Cutting out ────────────────────────────────────────────────────────────────────────────────

const WHITE = [255, 255, 255] as const;
const disc = (r: number, size = 80, rgb: readonly number[] = [200, 40, 60], a = 255) => canvasOf(size, size, (x, y) => (Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) <= r ? [...rgb, a] : [0, 0, 0, 0]));
const at = (p: Pixels, x: number, y: number, size = 80) => [...p.subarray((y * size + x) * 4, (y * size + x) * 4 + 4)];

describe("cutting it out", () => {
  test("its edge goes all the way round, as wide as asked", () => {
    const p = disc(20);
    cutOut(p, 80, { edge: 6, ground: WHITE, foot: 80 });
    expect(at(p, 40, 40)).toEqual([200, 40, 60, 255]);
    for (let turn = 0; turn < 64; turn++) {
      const [x, y] = [Math.cos((turn / 32) * Math.PI), Math.sin((turn / 32) * Math.PI)];
      const there = (far: number) => at(p, Math.floor(40 + x * far), Math.floor(40 + y * far));
      expect(there(23)).toEqual([255, 255, 255, 255]);
      expect(there(28.5)[3]).toBe(0);
    }
  });

  test("a gap it goes all the way round is filled, and one that is open is not", () => {
    /** A ring, with a way in from the right that is so wide. */
    const ring = (way: number) => canvasOf(80, 80, (x, y) => { const d = Math.hypot(x - 39.5, y - 39.5); return d <= 30 && d > 16 && !(x > 40 && Math.abs(y - 39.5) < way / 2) ? [9, 9, 9, 255] : [0, 0, 0, 0]; });
    const [shut, narrow, open] = [0, 6, 14].map((way) => {
      const p = ring(way);
      cutOut(p, 80, { edge: 4, ground: WHITE, foot: 80 });
      return p;
    });
    expect(at(shut, 40, 40)).toEqual([255, 255, 255, 255]);
    // Its edge closes a way in that is narrower than two of them.
    expect(at(narrow, 40, 40)).toEqual([255, 255, 255, 255]);
    expect(at(open, 40, 40)[3]).toBe(0);
    expect(at(open, 40, 26)).toEqual([255, 255, 255, 255]);
  });

  test("from close by it ends in a straight line, with its edge under that", () => {
    const p = disc(30);
    cutOut(p, 80, { edge: 5, ground: WHITE, foot: 50 });
    expect(at(p, 40, 49)).toEqual([200, 40, 60, 255]);
    expect(at(p, 40, 53)).toEqual([255, 255, 255, 255]);
    expect(at(p, 40, 57)[3]).toBe(0);
  });

  test("with no edge its outline is as soft as it was, and keeps its own colour", () => {
    const p = canvasOf(80, 80, (x) => [200, 40, 60, x < 20 ? 0 : x === 20 ? 128 : 255]);
    cutOut(p, 80, { edge: 0, ground: [16, 16, 20], foot: 80 });
    expect(at(p, 20, 40).slice(0, 3)).toEqual([200, 40, 60]);
    expect(at(p, 20, 40)[3]).toBeGreaterThan(100);
    expect(at(p, 20, 40)[3]).toBeLessThan(156);
    expect(at(p, 19, 40)[3]).toBe(0);
  });

  test("a look that can be seen through has its edge's colour behind it, not the chat", () => {
    const glass = disc(20, 80, [0, 200, 255], 102), solid = disc(20);
    cutOut(glass, 80, { edge: 4, ground: WHITE, foot: 80 }, solid);
    // Two fifths of its own, and white behind that.
    expect(at(glass, 40, 40).map((v) => Math.round(v / 5) * 5)).toEqual([155, 235, 255, 255]);
    const bare = disc(20, 80, [0, 200, 255], 102);
    cutOut(bare, 80, { edge: 0, ground: [16, 16, 20], foot: 80 }, solid);
    expect(at(bare, 40, 40)[3]).toBe(255);
  });

  test("a GIF has nothing that is only half there", () => {
    const p = canvasOf(16, 1, (x) => [1, 2, 3, x * 17]);
    hardened(p);
    expect([...p].filter((_, i) => (i & 3) === 3)).toEqual([...Array(8).fill(0), ...Array(8).fill(255)]);
  });
});

// ── How close it is seen ───────────────────────────────────────────────────────────────────────

describe("how close it is seen", () => {
  const px = { x: (v: number) => v / 10 - 1, y: (v: number) => v / 10 - 1 };
  /** A row for each tenth: narrow at its head, then as wide as its arms go. */
  const rows = (wide: (row: number) => number, n = 32) => ({ left: Array.from({ length: n }, (_, r) => (wide(r) ? 10 - wide(r) : Infinity)), right: Array.from({ length: n }, (_, r) => (wide(r) ? 10 + wide(r) : -Infinity)) });

  test("all of it for what is done with its feet", () => {
    const box = boxOf(rows((r) => (r < 4 || r > 29 ? 0 : r < 9 ? 2 : 5)), false, px);
    expect([box.x0, box.x1, box.y0, box.y1].map((v) => Math.round(v * 10) / 10)).toEqual([-0.5, 0.5, -0.6, 2]);
  });

  test("as much of it from the top as makes it no smaller for the rest", () => {
    // It is 1.2 high down to its chest: with narrow arms no more than that fits without making it smaller.
    const narrow = boxOf(rows((r) => (r < 4 ? 0 : 3)), true, px), wide = boxOf(rows((r) => (r < 4 ? 0 : 8)), true, px);
    expect(narrow.y1).toBeGreaterThan(0.4);
    expect(narrow.y1).toBeLessThan(0.65);
    expect(wide.y1).toBeGreaterThan(0.9);
    expect(wide.y1).toBeLessThanOrEqual(1.05);
    expect(wide.x1 - wide.x0).toBeCloseTo(1.6, 5);
  });

  test("nothing there is no reason to fall over", () => {
    expect(boxOf(rows(() => 0), true, px)).toEqual({ x0: -0.5, x1: 0.5, y0: -0.5, y1: 2 });
  });
});

// ── Its words ──────────────────────────────────────────────────────────────────────────────────

test("words on it can be read on their edge in every look", () => {
  const light = (c: readonly number[]) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  for (const look of LOOKS) {
    for (const edge of STICKER_EDGES) {
      const { id } = look, ink = light(inkOn(edge, paintFor(look, edge === "white", ACCENT))), behind = light(edge === "white" ? WHITE : [16, 16, 20]);
      expect({ id, edge, read: (Math.max(ink, behind) + 0.05) / (Math.min(ink, behind) + 0.05) >= 6 }).toEqual({ id, edge, read: true });
    }
  }
});

// ── Inside what each app takes ─────────────────────────────────────────────────────────────────

/** A canvas with nothing in it but its pixels. */
function fakeCanvas() {
  let p = new Uint8ClampedArray(4);
  const canvas = { width: 1, height: 1, getContext: () => g };
  const g = {
    canvas,
    draw(paint: (p: Pixels, w: number, h: number) => void) {
      p = new Uint8ClampedArray(canvas.width * canvas.height * 4);
      paint(p, canvas.width, canvas.height);
    },
    getImageData: () => ({ data: p.slice(), width: canvas.width, height: canvas.height }),
    putImageData: (im: { data: Pixels }) => void (p = im.data.slice()),
  };
  return canvas;
}

describe("inside what each app takes", () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  beforeAll(() => void Object.defineProperty(globalThis, "document", { value: { createElement: fakeCanvas, documentElement: { dataset: { scheme: "dark" } } }, configurable: true }));
  afterAll(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else Reflect.deleteProperty(globalThis, "document");
  });
  /** A bench that draws a blob where its hand is. `rough`: so much of it is noise that nothing can squeeze it. */
  const benchOf = (rough: number) => {
    const next = chance(3), noise = Float32Array.from({ length: 9973 }, () => rough * (next() - 0.5));
    let n = 0;
    const bench = {
      up: async () => undefined,
      solid: async () => undefined,
      draw: (g: { draw: (paint: (p: Pixels, w: number, h: number) => void) => void }, take: Take) => {
        const swing = Math.sin(take.cast[0].pose.armL * 2) * 0.2;
        g.draw((p, w, h) => {
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const u = x / w - 0.5 - swing, v = y / h - 0.5, i = (y * w + x) * 4;
              if (u * u + v * v > 0.08) continue;
              p[i] = 200 * (u + 0.5) + noise[(n += 3) % 9973];
              p[i + 1] = 120 + 200 * v + noise[(n + 1) % 9973];
              p[i + 2] = 180 + noise[(n + 2) % 9973];
              p[i + 3] = 255;
            }
          }
        });
      },
    };
    return bench as unknown as ClipBench;
  };
  // A jump is the shortest there is.
  const ask = (goes: StickerFor, act: StickerAsk["act"] = "jump"): StickerAsk => ({ style: styleFor("ray"), temper: "calm", act, accent: ACCENT, goes, edge: "white" });
  const made = async (goes: StickerFor, rough: number, act?: StickerAsk["act"]) => {
    const far: number[] = [], bench = benchOf(rough);
    const file = await makeSticker(bench, ask(goes, act), (done) => void far.push(done), new AbortController().signal);
    const bytes = new Uint8Array(await file.arrayBuffer());
    return { file, bytes, far, read: file.type === "image/gif" ? readGif(bytes) : readApng(bytes) };
  };

  test("the limits are the apps' own, with a little room", () => {
    // Discord: exactly 320 × 320 and 512 KB. Slack: 128 KB and 50 pictures.
    expect([STICKERS.discord.size, STICKERS.discord.file]).toEqual([320, "png"]);
    expect(STICKERS.discord.most).toBeLessThan(512 * 1024);
    expect(STICKERS.emoji.most).toBeLessThan(128 * 1024);
    expect(STICKERS.emoji.pictures).toBe(50);
    expect(STICKERS.chat.file).toBe("gif");
  });

  test("a smooth one is as good as it gets: 25 pictures a second, as long as the clip", async () => {
    const { file, read, far } = await made("chat", 0);
    expect(file.type).toBe("image/gif");
    expect([read.width, read.height, read.loops]).toEqual([320, 320, 0]);
    expect(new Set(read.waits)).toEqual(new Set([4]));
    expect(read.waits.length / 25).toBeCloseTo(clipFrames("jump", "calm") / CLIP_FPS, 1);
    // It moves, and it is told how far it is all the way.
    expect(read.shown[0]).not.toEqual(read.shown[20]);
    expect(far).toEqual([...far].sort((a, b) => a - b));
    expect(far.at(-1)).toBeGreaterThan(0.85);
    expect(far.at(-1)).toBeLessThanOrEqual(1);
  }, 20_000);

  test("one that is hard to squeeze gets fewer colours and fewer pictures, and still fits", async () => {
    for (const goes of ["discord", "emoji"] as const) {
      const { file, read } = await made(goes, 160), { most, pictures, size } = STICKERS[goes];
      expect(file.size).toBeLessThanOrEqual(most);
      // It uses what there is: no smaller than it has to be.
      expect(file.size).toBeGreaterThan(most * 0.4);
      expect(read.waits.length).toBeLessThanOrEqual(pictures);
      expect(read.width).toBe(size);
      // It lasts as long as the move, whatever its rate.
      const seconds = read.waits.reduce((s, w) => s + w, 0) / 100;
      expect(Math.abs(seconds - clipFrames("jump", "calm") / CLIP_FPS)).toBeLessThan(0.3);
    }
  }, 20_000);

  test("one that can't be made to fit says so", async () => {
    const bench = benchOf(500);
    const slow = { ...ask("discord", "round"), others: Array.from({ length: 3 }, () => ({ style: styleFor("ray"), temper: "sleepy" as const })) };
    const was = STICKERS.discord.most;
    STICKERS.discord.most = 20_000;
    try {
      await expect(makeSticker(bench, slow, () => undefined, new AbortController().signal)).rejects.toBeInstanceOf(TooLarge);
    } finally {
      STICKERS.discord.most = was;
    }
  });

  test("Stop stops it, with the reason it was given", async () => {
    const stop = new AbortController(), reason = new Error("enough");
    let seen = 0;
    const making = makeSticker(benchOf(0), ask("chat"), () => void (++seen === 4 && stop.abort(reason)), stop.signal);
    await expect(making).rejects.toBe(reason);
    expect(seen).toBe(4);
  });
});

// ── The panel ──────────────────────────────────────────────────────────────────────────────────

describe("the panel", () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  beforeAll(() => void Object.defineProperty(globalThis, "document", { value: { documentElement: { dataset: { scheme: "dark" } } }, configurable: true }));
  afterAll(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else Reflect.deleteProperty(globalThis, "document");
  });
  const wish = (over: Partial<ClipWish> = {}): ClipWish => ({ kind: "sticker", act: null, everyone: false, ...over });
  const page = (asked: ClipWish, copyFile?: () => Promise<boolean>) =>
    renderToStaticMarkup(<ClipMaker name="Pip" style={styleFor("ray")} temper="calm" asked={asked} copyFile={copyFile} onBack={() => undefined} />);
  /** The name of what is chosen: what a screen reader says for it, or its word. */
  const checked = (html: string) => [...html.matchAll(/<button([^>]*aria-checked="true"[^>]*)>(?:<span[^>]*>)?([^<]*)</g)].map(([, tag, word]) => /aria-label="([^"]+)"/.exec(tag)?.[1] ?? word);

  test("what it does, where it goes, its edge and its words", () => {
    const html = page(wish({ act: "bow", goes: "discord", words: "Thanks" }), async () => true);
    expect(html).toContain(`>${CLIP_COPY.make.sticker}</h2>`);
    expect(checked(html)).toEqual(["Sticker", "Bow", "Discord sticker", "White", CLIP_COPY.wordsOver(true)]);
    expect(html).toContain('value="Thanks"');
    // A sticker has no shape and nothing behind it.
    expect(html).not.toContain(CLIP_COPY.shape);
    expect(html).not.toContain(CLIP_COPY.behind(false));
    expect(html).toContain('aria-label="Pip: Bow"');
    expect(html).not.toContain(" title=");
  });

  test("Copy comes first for a chat, where there is a PC to copy to", () => {
    const main = (html: string) => [...html.matchAll(/is-primary"[^>]*>(?:<[^>]+>)*([^<]+)</g)].map((m) => m[1]);
    const chat = page(wish({ goes: "chat" }), async () => true);
    expect(main(chat)).toEqual([CLIP_COPY.copy]);
    expect(chat).toContain(CLIP_COPY.save);
    expect(main(page(wish({ goes: "emoji" }), async () => true))).toEqual([CLIP_COPY.save]);
    const nowhere = page(wish({ goes: "chat" }));
    expect(main(nowhere)).toEqual([CLIP_COPY.save]);
    expect(nowhere).not.toContain(`>${CLIP_COPY.copy}</`);
  });

  test("an emoji shows as large as it is and as small as in a line, on dark and on light", () => {
    const html = page(wish({ goes: "emoji" }));
    expect(html.match(/<canvas[^>]*width="128"/g)).toHaveLength(4);
    expect(html.match(/<canvas[^>]*is-small/g)).toHaveLength(2);
    // One of them is told to a screen reader. The rest are the same.
    expect(html.match(/<canvas[^>]*role="img"/g)).toHaveLength(1);
    expect(html.match(/<canvas[^>]*aria-hidden="true"/g)).toHaveLength(3);
  });

  test("the Share panel has a key for it, and hands the clipboard on", () => {
    expect(renderToStaticMarkup(<ShareTab settings={defaultSettings()} onSettings={() => undefined} />)).toContain(`>${CLIP_COPY.make.sticker}</`);
    expect(readFileSync("src/buddy/studio/BuddyStudio.tsx", "utf8")).toContain("copyFile={ports.copyFile}");
    // Lens Core names the file by what is in it, so its ending stays here.
    expect(readFileSync("src/buddy/talk/lensPorts.ts", "utf8")).toMatch(/invoke\("buddy_copy_file", \{ name: name\.replace\(\/\\\.\\w\+\$\/, ""\), bytes \}\)/);
  });

  test("its words", () => {
    expect(clipFileName("Pip", "hello", { kind: "sticker" })).toBe("pip-wave-hello.gif");
    expect(clipFileName("Pip", "round", { kind: "sticker", goes: "discord", others: true })).toBe("pip-and-friends-turn-round.png");
    expect(stickerLine("chat", 3.62, null)).toBe("3.6 seconds, 320 × 320. A GIF, so it moves wherever you paste it.");
    expect(stickerLine("chat", 3.62, 1_240_000)).toContain("1.2 MB");
    expect(stickerLine("discord", 3.62, 456_178)).toContain("456 KB");
    const said = [JSON.stringify(CLIP_COPY), ...(Object.keys(STICKERS) as StickerFor[]).map((g) => stickerLine(g, 1, 1))].join(" ");
    expect(said).not.toMatch(/[!—]|\b(please|simply|just|oops|seamless|companion|assistant|helper|powerful|magical|smart)\b/i);
  });
});

// ── In words ───────────────────────────────────────────────────────────────────────────────────

describe("asked for in words", () => {
  const got = (say: string) => clipAsked(say);
  const wish = (over: Partial<ClipWish> = {}): ClipWish => ({ kind: "sticker", act: null, everyone: false, goes: "chat", ...over });

  test("a sticker, an emoji or a GIF of it, what it does and where it goes", () => {
    for (const [say, over] of [
      ["make a sticker", {}], ["Make a sticker of you.", {}], ["make a sticker of you waving", { act: "hello" }], ["can you make me a moving sticker of you dancing", { act: "dance" }],
      ["make an emoji of you clapping", { act: "clap", goes: "emoji" }], ["make a waving emoji", { act: "hello", goes: "emoji" }], ["create an animated emoji", { goes: "emoji" }],
      ["make a gif of you dancing", { act: "dance" }], ["make a gif of yourself", {}], ["turn yourself into a sticker", {}], ["turn yourself into an emoji", { goes: "emoji" }], ["turn yourself into a gif", {}],
      ["make a sticker for Discord", { goes: "discord" }], ["make a Discord sticker of you cheering", { act: "cheer", goes: "discord" }], ["make a sticker for slack", {}], ["make an emoji for teams", { goes: "emoji" }],
      ["make a sticker of all of you jumping", { act: "jump", everyone: true }], ["make a gif of everyone dancing", { act: "dance", everyone: true }],
    ] as const) expect({ say, got: got(say) }).toEqual({ say, got: wish(over) });
  });

  test("the words on it, kept as they were said, and a move that goes with them", () => {
    for (const [say, over] of [
      ["make a sticker that says thanks", { words: "Thanks", act: "bow" }], ["make a sticker that says \"See you at 5, Sam!\"", { words: "See you at 5, Sam!" }],
      ["make a sticker of you waving that says Hi from Nova", { words: "Hi from Nova", act: "hello" }], ["make a thank you sticker", { words: "Thank you", act: "bow" }],
      ["make a happy birthday sticker for Discord", { words: "Happy birthday", act: "cheer", goes: "discord" }], ["make an emoji saying lol", { words: "Lol", act: "laugh", goes: "emoji" }],
      ["make a sticker with the words well done", { words: "Well done", act: "clap" }], ["make a sticker of you dancing that says happy new year", { words: "Happy new year", act: "dance" }],
    ] as const) expect({ say, got: got(say) }).toEqual({ say, got: wish(over) });
    // No more letters than fit on one, and the panel takes as many.
    expect(got(`make a sticker that says ${"ha".repeat(80)}`)?.words).toHaveLength(WORDS_MAX);
  });

  test("a sticker of anything else is not for it", () => {
    for (const say of ["make a gif", "make a cat sticker", "make a sticker of my dog", "make a gif of the match", "make a sticker of a sunset", "buy a sticker", "open stickers", "sticker", "what is a sticker", "make an emoji of a pizza", "find a gif of a cat"]) {
      expect({ say, got: got(say) }).toEqual({ say, got: null });
    }
  });

  test("it says what to do with it", () => {
    const line = (over: Partial<ClipWish>, others = false, here = true) => clipLineFor(wish(over), others, here);
    expect(line({})).toBe("Here it is. Copy it, then paste it in a chat.");
    expect(line({ goes: "discord" })).toBe("Here it is. Save it, then add it to your server in Discord.");
    expect(line({ goes: "emoji", everyone: true }, true)).toBe("Here we all are. Save it, then add it as an emoji in Slack, Teams or Discord.");
    expect(line({ everyone: true })).toBe("It's only me so far. Keep another Buddy, and we'll both be in it.");
    expect(line({ everyone: true }, true, false)).toBe("Open my studio for that. It's under Your Buddies and sharing › Make a sticker.");
  });
});
