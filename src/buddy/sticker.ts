// Lens Buddy: a sticker. A move with nothing behind it, cut out with an edge round it like the ones on a
// laptop, to paste in a chat or to add where an app keeps its stickers and emoji. The same take as a
// clip (clip.ts), seen from as close as it goes, in the kind of file and inside the limits each app has
// (docs/plans/buddy-stickers.md).
import { apng } from "./apng";
import { CLIP_FPS, Take, breathe, clipView, deepest, everyoneIn, flat, inLines, isWhole, type Air, type ClipAsk, type ClipBench } from "./clip";
import { gif } from "./gif";
import { hsl, paintFor, type HSL, type LookPaint } from "./looks";
import { Colours, type Pixels } from "./palette";
import { partsOf } from "./reach";
import type { Box } from "./render/layout";

/** Where it goes: pasted in a chat, or added as a Discord sticker or as an emoji. */
export type StickerFor = "chat" | "discord" | "emoji";
/** The edge it is cut out with. */
export type StickerEdge = "white" | "black" | "none";
export const STICKER_EDGES = ["white", "black", "none"] as const satisfies readonly StickerEdge[];

export interface StickerAsk extends Omit<ClipAsk, "behind" | "light" | "picture" | "fps" | "air" | "box"> {
  goes: StickerFor;
  edge: StickerEdge;
}

interface Kind {
  /** Px each way. */
  size: number;
  file: "gif" | "png";
  /** The most bytes, a little under what the app takes, and the most pictures where it counts them. */
  most: number;
  pictures: number;
  /** How wide its edge is, in px. */
  edge: number;
}
export const STICKERS: Record<StickerFor, Kind> = {
  chat: { size: 320, file: "gif", most: 8_000_000, pictures: Infinity, edge: 6 },
  // Discord: 512 KB, exactly 320 × 320.
  discord: { size: 320, file: "png", most: 500_000, pictures: Infinity, edge: 6 },
  // Slack is the strictest: 128 KB and 50 pictures.
  emoji: { size: 128, file: "gif", most: 125_000, pictures: 50, edge: 3 },
};

/** Seen from the waist up where its legs do nothing, so that a face can be read in a thumbnail. A cheer is arms. */
const fromClose = ({ act, others }: StickerAsk): boolean => !others?.length && (act === "cheer" || !isWhole(act));
/** From the waist up it ends somewhere between these two, in block units: its chest, and just under its hips. */
const CHEST = 0.6;
const HIPS = 1.04;

// ── Cutting out ────────────────────────────────────────────────────────────────────────────────

export interface Cut {
  /** How wide the edge is, in px. 0 for none. */
  edge: number;
  /** What the edge is, and what shows through a look that can be seen through. */
  ground: readonly [number, number, number];
  /** Nothing of the figure is kept from this row on: it is cut off flat there. */
  foot: number;
}

/** What is less solid than a tenth isn't there, and what lacks a tenth is. */
const cover = (a: number): number => (a <= 25 ? 0 : a >= 230 ? 1 : (a - 25) / 205);

/**
 * Cuts a figure out of a picture with nothing behind it, in place. `shape` is the same picture with the
 * figure solid, for a look that can be seen through. The edge goes round it, and a gap the edge goes all
 * the way round is filled.
 */
export function cutOut(p: Pixels, width: number, { edge, ground, foot }: Cut, shape: Pixels = p): void {
  const n = p.length / 4, height = n / width;
  const own = new Float32Array(n), all = new Float32Array(n);
  for (let i = 0, end = Math.min(height, foot) * width; i < end; i++) own[i] = all[i] = cover(shape[i * 4 + 3]);
  if (edge) {
    // Every pixel no further from its outline than the edge is wide. The outline is a pixel that is there next to one that isn't.
    const far = Math.ceil(edge + 1);
    const rings: [number, number, number][] = [];
    for (let y = -far; y <= far; y++) for (let x = -far; x <= far; x++) if (Math.hypot(x, y) < edge + 1) rings.push([x, y, Math.hypot(x, y)]);
    for (let i = 0; i < n; i++) {
      if (own[i] < 0.5) continue;
      const x = i % width, y = (i / width) | 0;
      if (x && own[i - 1] >= 0.5 && x < width - 1 && own[i + 1] >= 0.5 && y && own[i - width] >= 0.5 && y < height - 1 && own[i + width] >= 0.5) continue;
      for (const [dx, dy, d] of rings) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= width || Y >= height) continue;
        const v = edge + own[i] - d, j = Y * width + X;
        if (v > all[j]) all[j] = Math.min(1, v);
      }
    }
    // What can't be reached from outside is a gap.
    const outside = new Uint8Array(n), next: number[] = [];
    const reach = (i: number) => {
      if (outside[i] || all[i] >= 0.9) return;
      outside[i] = 1;
      next.push(i);
    };
    for (let x = 0; x < width; x++) reach(x), reach(n - 1 - x);
    for (let y = 0; y < height; y++) reach(y * width), reach(y * width + width - 1);
    for (let i = next.pop(); i !== undefined; i = next.pop()) {
      const x = i % width;
      if (x) reach(i - 1);
      if (x < width - 1) reach(i + 1);
      if (i >= width) reach(i - width);
      if (i < n - width) reach(i + width);
    }
    for (let i = 0; i < n; i++) if (!outside[i]) all[i] = 1;
  }
  for (let i = 0, k = 0; i < n; i++, k += 4) {
    if (!all[i]) {
      p[k] = p[k + 1] = p[k + 2] = p[k + 3] = 0;
      continue;
    }
    const figure = own[i] ? Math.min(1, (shape === p ? own[i] : (p[k + 3] / 255) * own[i]) / all[i]) : 0;
    // With no edge there is nothing behind the outline. What is behind a figure that can be seen through is there all the same.
    const mix = edge || shape !== p ? figure : 1;
    for (let c = 0; c < 3; c++) p[k + c] = p[k + c] * mix + ground[c] * (1 - mix);
    p[k + 3] = all[i] * 255;
  }
}

// ── Its words ──────────────────────────────────────────────────────────────────────────────────

const lightness = ([r, g, b]: readonly number[]): number => {
  const [R, G, B] = [r, g, b].map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
};
const against = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** The look's own hue for words on this edge, as deep or as light as it takes to read it. */
export function inkOn(edge: StickerEdge, { hues }: Pick<LookPaint, "hues">): readonly [number, number, number] {
  if (edge === "none") return [255, 255, 255];
  const [h, s] = edge === "white" ? deepest(hues)[0] : (deepest(hues).at(-1) as HSL);
  let l = edge === "white" ? 42 : 72;
  while (l > 4 && l < 96 && against(lightness(hsl(h, s, l)), edge === "white" ? 1 : 0) < 7) l += edge === "white" ? -2 : 2;
  return hsl(h, s * 0.9, l).map((v) => Math.round(v * 255)) as [number, number, number];
}

const GROUND: Record<StickerEdge, readonly [number, number, number]> = { white: [255, 255, 255], black: [16, 16, 20], none: [16, 16, 20] };
const rgb = (c: readonly number[]): string => `rgb(${c.join(" ")})`;

/** The words across the bottom, with an edge of their own, and how much of the picture they take. Null where there are none. */
function wordsFor({ words = "", edge, goes, style, accent }: StickerAsk, light: boolean): { pixels: Pixels; high: number } | null {
  if (!words.trim()) return null;
  const { size: s, edge: wide } = STICKERS[goes];
  const g = flat(s, s, true), family = getComputedStyle(document.body).fontFamily || "sans-serif";
  const round = edge === "none" ? Math.max(2, Math.round(wide * 0.6)) : wide, room = s - 2 * round - 4;
  let size = 0, lines: string[] = [];
  // On one line, unless that makes them small. Then on two.
  for (const [most, from, to] of [[1, 0.21, 0.13], [2, 0.17, 0.02]] as const) {
    for (size = Math.round(s * from); size >= s * to; size--) {
      g.font = `800 ${size}px ${family}`;
      lines = inLines(words, room, (t) => g.measureText(t).width);
      if (lines.length <= most && lines.every((t) => g.measureText(t).width <= room)) break;
    }
    if (size >= s * to) break;
  }
  g.textAlign = "center";
  g.lineJoin = "round";
  g.lineWidth = round * 2;
  g.strokeStyle = rgb(GROUND[edge]);
  g.fillStyle = rgb(inkOn(edge, paintFor(style, light, accent)));
  const deep = Math.max(...lines.map((t) => g.measureText(t).actualBoundingBoxDescent)), tall = Math.max(...lines.map((t) => g.measureText(t).actualBoundingBoxAscent));
  const at = (i: number) => s - 2 - round - deep - (lines.length - 1 - i) * size * 1.02;
  lines.forEach((t, i) => g.strokeText(t, s / 2, at(i)));
  lines.forEach((t, i) => g.fillText(t, s / 2, at(i)));
  return { pixels: g.getImageData(0, 0, s, s).data, high: s - (at(0) - tall - round) };
}

/** Puts one picture over another. */
function lay(under: Pixels, over: Pixels): void {
  for (let k = 0; k < over.length; k += 4) {
    const a = over[k + 3] / 255;
    if (!a) continue;
    const all = a + (under[k + 3] / 255) * (1 - a);
    for (let c = 0; c < 3; c++) under[k + c] = (over[k + c] * a + under[k + c] * (under[k + 3] / 255) * (1 - a)) / all;
    under[k + 3] = all * 255;
  }
}

// ── Its pictures ───────────────────────────────────────────────────────────────────────────────

/** Px each way of the pictures it is measured in, and how many of them. Its arms are quicker than that: where they are is known in every frame. */
const MEASURE = 224;
const LOOKS = 12;

/**
 * Looks at all it does, and says what is to fill the picture. It is the same for every edge and all words, so
 * whoever has it needs no other for those.
 */
export async function measured(bench: ClipBench, ask: StickerAsk, signal: AbortSignal): Promise<Box> {
  await bench.up(signal);
  signal.throwIfAborted();
  const air: Air = { over: 0.14, under: 0.1, side: 0.16 };
  const take = new Take({ ...ask, words: "", behind: "none", air }), g = flat(MEASURE, MEASURE, true), solid = anySeeThrough(ask);
  const { unit, x: midX, y: midY } = clipView(take, MEASURE, MEASURE), half = MEASURE / 2;
  // How far to either side there is something of it, for each row.
  const left = new Float64Array(MEASURE).fill(Infinity), right = new Float64Array(MEASURE).fill(-Infinity);
  const row = (y: number, x0: number, x1: number) => {
    if (x0 < left[y]) left[y] = x0;
    if (x1 > right[y]) right[y] = x1;
  };
  for (let i = 0; i < take.frames; i++) {
    take.seek(i);
    if (!take.others.length) {
      const { pose } = take.cast[0], { head, hands, elbows, held, legs } = partsOf(ask.style, pose);
      for (const { x0, x1, y0, y1 } of [...hands, ...elbows, ...held, ...legs, ...(pose.flip ? [head] : [])]) {
        const end = Math.min(MEASURE - 1, Math.floor(half + (y1 - midY) * unit));
        for (let y = Math.max(0, Math.floor(half + (y0 - midY) * unit)); y <= end; y++) row(y, half + (x0 - midX) * unit, half + (x1 - midX) * unit);
      }
    }
    if (i % Math.ceil(take.frames / LOOKS)) continue;
    bench.draw(g, take, 0, solid);
    const { data } = g.getImageData(0, 0, MEASURE, MEASURE);
    for (let y = 0, k = 3; y < MEASURE; y++) for (let x = 0; x < MEASURE; x++, k += 4) if (data[k] >= 64) row(y, x, x + 1);
    await breathe();
    signal.throwIfAborted();
  }
  // A pixel more all round, for what sways between two looks.
  const box = boxOf({ left: left.map((x) => x - 1), right: right.map((x) => x + 1) }, fromClose(ask), { x: (px) => midX + (px - half) / unit, y: (px) => midY + (px - half) / unit });
  if (!take.others.length) return { ...box, y0: Math.min(box.y0, take.reach.y0) };
  const all = everyoneIn(take, MEASURE, MEASURE);
  return { x0: Math.min(box.x0, all.x0), x1: Math.max(box.x1, all.x1), y0: Math.min(box.y0, all.y0), y1: Math.max(box.y1, all.y1) };
}

/** Everything about a sticker that is the same in all of its pictures. */
export class Sticker {
  readonly size: number;
  private readonly g: CanvasRenderingContext2D;
  private readonly shape: CanvasRenderingContext2D | null;
  private readonly cut: Cut;
  private readonly words: Pixels | null;
  private readonly asked: ClipAsk;

  constructor(ask: StickerAsk, box: Box) {
    const { size, edge: wide } = STICKERS[ask.goes];
    const edge = ask.edge === "none" ? 0 : wide, light = ask.edge === "white", near = fromClose(ask);
    const words = wordsFor(ask, light);
    this.size = size;
    this.words = words?.pixels ?? null;
    // From close by the words lie over it. Under its feet they are what it stands on.
    const under = near ? edge : Math.max(edge + 2, words ? words.high - edge : 0);
    this.asked = { ...ask, words: "", behind: "none", light, box, air: { over: (edge + 2) / size, under: under / size, side: (edge + 2) / size } };
    this.cut = { edge, ground: GROUND[ask.edge], foot: near ? size - edge : size };
    this.g = flat(size, size, true);
    this.shape = anySeeThrough(ask) ? flat(size, size, true) : null;
  }

  take(fps = CLIP_FPS): Take {
    return new Take({ ...this.asked, fps });
  }

  /** The picture a take is at, cut out. */
  picture(bench: ClipBench, take: Take, fine = 0): ImageData {
    const { g, shape, size } = this;
    bench.draw(g, take, fine);
    const got = g.getImageData(0, 0, size, size);
    let solid: Pixels | undefined;
    if (shape) {
      bench.draw(shape, take, fine, true);
      solid = shape.getImageData(0, 0, size, size).data;
    }
    cutOut(got.data, size, this.cut, solid);
    if (this.words) lay(got.data, this.words);
    return got;
  }
}

/** Whether what is behind any of them shows through it. */
const anySeeThrough = (ask: StickerAsk): boolean =>
  [ask, ...(ask.others ?? [])].some(({ style }) => {
    const { holo, line } = paintFor(style, false, ask.accent);
    return holo > 0 || (line > 0 && line <= 1);
  });

/** The box to fill the picture with: all of it, or as much of it from the top as makes it as large as it can be. */
export function boxOf({ left, right }: { left: ArrayLike<number>; right: ArrayLike<number> }, near: boolean, at: { x: (px: number) => number; y: (px: number) => number }): Box {
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (let row = 0; row < left.length; row++) {
    if (left[row] >= right[row]) continue;
    const top = at.y(row), end = at.y(row + 1);
    // Down to its chest in any case. Below that for as long as it makes nothing smaller.
    if (near && end > CHEST && (end > HIPS || end - box.y0 > Math.max(box.x1, at.x(right[row])) - Math.min(box.x0, at.x(left[row])))) break;
    box.x0 = Math.min(box.x0, at.x(left[row]));
    box.x1 = Math.max(box.x1, at.x(right[row]));
    box.y0 = Math.min(box.y0, top);
    box.y1 = end;
  }
  return box.x0 < box.x1 ? box : { x0: -0.5, x1: 0.5, y0: -0.5, y1: 2 };
}

// ── The file ───────────────────────────────────────────────────────────────────────────────────

/** How many colours there are, and how far neighbours differ so that a slow change shows no steps. From the best to the smallest. */
const COLOURS = [[256, 4], [256, 0], [128, 0], [64, 0], [32, 0], [16, 0]] as const;
/** From as good as it gets to as small as it gets: hundredths of a second for each picture, and which of those colours. */
const WAYS = [
  [4, 0], [5, 0], [5, 1], [6, 1], [6, 2], [7, 2], [8, 2], [8, 3], [10, 3], [12, 3], [12, 4], [15, 4], [20, 4], [25, 5],
] as const;
/** Where it is looked at to see how large a picture comes out, and how many pictures in a row there: one after another they share a lot. */
const TRIED = [0.12, 0.4, 0.7] as const;
const IN_A_ROW = 5;

/** It comes out larger than the app takes, however it is made. */
export class TooLarge extends Error {}

/**
 * Makes the file: as good as it can be and still go where it is meant to. `on` hears how far it is (0…1)
 * and sees each picture. Stopping it throws the signal's own reason.
 */
export async function makeSticker(bench: ClipBench, ask: StickerAsk, on: (done: number, frame: HTMLCanvasElement) => void, signal: AbortSignal): Promise<Blob> {
  await bench.solid(signal);
  signal.throwIfAborted();
  const sticker = new Sticker(ask, await measured(bench, ask, signal)), { size, file, most, pictures: count } = STICKERS[ask.goes];
  const g = flat(size, size);
  let far = 0;
  /** Draws these frames of a take, and tells how far it is, up to `end`. */
  const drawn = async (take: Take, frames: readonly number[], end: number): Promise<{ pictures: Pixels[]; colours: Colours }> => {
    const pictures: Pixels[] = [], colours = new Colours(), from = far;
    for (const [i, frame] of frames.entries()) {
      take.seek(frame);
      const picture = sticker.picture(bench, take, FINE);
      if (file === "gif") hardened(picture.data);
      pictures.push(picture.data);
      colours.add(picture.data);
      g.putImageData(picture, 0, 0);
      on((far = from + ((end - from) * (i + 1)) / frames.length), g.canvas);
      await breathe();
      signal.throwIfAborted();
    }
    return { pictures, colours };
  };
  const written = async ({ pictures, colours }: Awaited<ReturnType<typeof drawn>>, wait: number, which: number): Promise<Uint8Array<ArrayBuffer>> => {
    const [many, soft] = COLOURS[which], palette = colours.best(many);
    const moving = { width: size, height: size, colours: palette.colours, pictures: pictures.map((p) => palette.indexed(p, size, soft)), wait };
    return file === "gif" ? gif(moving) : apng(moving);
  };

  const look = sticker.take(100 / WAYS[0][0]);
  const some = await drawn(look, TRIED.flatMap((part) => Array.from({ length: IN_A_ROW }, (_, i) => Math.round(part * look.frames) + i)), 0.1);
  /** About how many bytes a picture takes in each of the colours. */
  const each: number[] = [];
  for (const [wait, which] of WAYS) {
    const frames = (look.frames * WAYS[0][0]) / wait;
    if (frames > count) continue;
    each[which] ??= (await written(some, wait, which)).length / some.pictures.length;
    if (each[which] * frames > most * 0.98) continue;
    const take = sticker.take(100 / wait);
    if (take.frames > count) continue;
    const bytes = await written(await drawn(take, [...Array(take.frames).keys()], 1 - (1 - far) * 0.1), wait, which);
    signal.throwIfAborted();
    if (bytes.length <= most) return new Blob([bytes], { type: `image/${file}` });
  }
  throw new TooLarge(`More than ${most} bytes.`);
}
/** Drawn finer than it is and made smaller, so its outline is smooth. */
const FINE = 2;

/** Nothing in it is only half there: a GIF has no such thing. */
export function hardened(p: Pixels): void {
  for (let k = 3; k < p.length; k += 4) p[k] = p[k] < 128 ? 0 : 255;
}
