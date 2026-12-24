// Lens Buddy: a short clip of a move, to post. One take is worked out frame by frame, each at the
// exact moment it is shown, so it comes out the same on a slow PC as on a fast one, and what is saved
// is what the preview showed. It ends where it began: the last few frames melt into the first ones,
// so it plays round and round without a jump.
//
// Everything is made in this window (WebCodecs, mp4.ts). There is no sound: the only thing the
// encoder is ever given is the canvas here.
import { BuddyEngine } from "./engine";
import { hsl, paintFor, type HSL, type LookPaint, type RGB } from "./looks";
import { moveById, type MoveId } from "./moves";
import { mp4, type Colours, type Sample } from "./mp4";
import { J, bodyRig, newBodyRig, soleY } from "./render/body";
import { HEADS } from "./render/head";
import { HEAD_H, layoutFor, type Box, type Frame } from "./render/layout";
import { BuddyRenderer } from "./render/renderer";
import { buildFor, headScale } from "./render/shape";
import { heldBox, riseOver, wearScale } from "./render/wearMeshes";
import { smooth } from "./spring";
import { TEMPER_FEEL } from "./temper";
import type { BuddyPose, BuddyRig, BuddyStyle, BuddyTemper } from "./types";
import { inHand, wearNow } from "./wear";

/** What it does in a clip: a move, or once round to show itself from every side. */
export type ClipAct = MoveId | "round";
export const CLIP_ACTS = ["hello", "dance", "cheer", "jump", "clap", "bow", "laugh", "round"] as const satisfies readonly ClipAct[];
/** What there is to choose from when one is made. */
export type ClipPick = (typeof CLIP_ACTS)[number];
/** What is behind it: next to black, next to white, the look's own colours, or the person's wallpaper, out of focus. */
export type ClipBehind = "dark" | "light" | "colour" | "wallpaper";
export type ClipShape = "square" | "tall" | "wide";
export const CLIP_SIZE: Record<ClipShape, readonly [number, number]> = { square: [1080, 1080], tall: [1080, 1920], wide: [1920, 1080] };
export const CLIP_FPS = 30;

/** A picture for behind it, and whether it is a light one. */
export interface ClipPicture {
  image: CanvasImageSource;
  width: number;
  height: number;
  light: boolean;
}

export interface ClipAsk {
  style: BuddyStyle;
  temper: BuddyTemper;
  act: ClipAct;
  behind: ClipBehind;
  /** Lens's accent, for a look that follows it. */
  accent: RGB;
  picture?: ClipPicture | null;
  /** The person's own words, written over it. */
  words?: string;
}
/** As many letters as still read well over a clip. */
export const WORDS_MAX = 60;

/** Seconds it stands before the move and after it, and how long once round takes. */
const BEFORE_S = 0.35;
const AFTER_S = 0.8;
const ROUND_S = 4.4;
/** The last frames, which melt into the ones before the first. */
export const MELT = 10;
/** How long it has stood when the clip begins: long enough for what it holds to be up. */
const STOOD = CLIP_FPS * 2;

/** How many frames a clip has. */
export function clipFrames(act: ClipAct, temper: BuddyTemper): number {
  const long = act === "round" ? ROUND_S : moveById(act).seconds / TEMPER_FEEL[temper].tempo;
  return Math.round((BEFORE_S + long + AFTER_S) * CLIP_FPS);
}

/** One Buddy, a frame at a time, from the moment the clip begins. */
class Actor {
  private readonly engine = new BuddyEngine({ seed: 7 });
  private readonly style: BuddyStyle;
  private frame: number;

  constructor(private readonly ask: ClipAsk, from: number) {
    const { engine } = this;
    engine.temper = ask.temper;
    engine.settle();
    this.style = wearNow(ask.style, engine);
    engine.hold = inHand(this.style)?.hold ?? null;
    this.frame = -STOOD;
    while (this.frame < from) this.step();
  }

  step(): void {
    this.frame++;
    const { engine, ask } = this;
    const at = this.frame / CLIP_FPS - BEFORE_S;
    if (ask.act === "round") engine.turn = { x: Math.PI * 2 * smooth(0, ROUND_S, at), y: 0 };
    else if (this.frame === Math.round(BEFORE_S * CLIP_FPS)) engine.perform(ask.act);
    // Twice for each picture: the springs are at their best at sixty a second.
    engine.step(1 / CLIP_FPS / 2);
    engine.step(1 / CLIP_FPS / 2);
  }

  get now(): { pose: BuddyPose; rig: BuddyRig } {
    return { pose: this.engine.pose, rig: this.engine.rig };
  }
}

/** One take. `seek` goes to a frame; going back starts it over. */
export class Take {
  readonly frames: number;
  /** All it reaches from the first frame to the last, so the view can hold still. */
  readonly reach: Box;
  private actor: Actor;
  /** The one that is about to begin again, while the last one ends. */
  private next: Actor | null = null;
  private at = 0;

  constructor(readonly ask: ClipAsk) {
    this.frames = clipFrames(ask.act, ask.temper);
    this.reach = reachOf(ask, this.frames);
    this.actor = new Actor(ask, 0);
  }

  seek(frame: number): void {
    if (frame < this.at) {
      this.at = 0;
      this.next = null;
      this.actor = new Actor(this.ask, 0);
    }
    for (; this.at < frame; this.at++) {
      this.actor.step();
      this.next?.step();
    }
    if (!this.next && this.melting > 0) this.next = new Actor(this.ask, this.at - this.frames);
  }

  /** 0…1: how much of the next time round shows. */
  get melting(): number {
    return Math.max(0, (this.at - (this.frames - MELT) + 1) / (MELT + 1));
  }

  /** Who is on stage: one, or the one that ends and the one that begins. */
  get cast(): readonly { pose: BuddyPose; rig: BuddyRig; share: number }[] {
    const k = this.melting;
    return k > 0 && this.next ? [{ ...this.actor.now, share: 1 - k }, { ...this.next.now, share: k }] : [{ ...this.actor.now, share: 1 }];
  }
}

/** Everything it reaches in a take, in block units: what is on its head, its hands and what they hold, its feet. */
function reachOf(ask: ClipAsk, frames: number): Box {
  const style = wearNow(ask.style, STILL);
  const build = buildFor(style.who, style.shape);
  const crown = (1 + riseOver(HEADS[style.who], style.hair, style.wear.head)) * HEAD_H * headScale(style.shape);
  const held = inHand(style);
  const [k] = wearScale(build, "hand");
  const box = held ? heldBox(held.id) : null;
  const all: Box = { x0: 0, x1: 0, y0: -crown, y1: soleY(build) };
  const actor = new Actor(ask, 0);
  const rig = newBodyRig();
  for (let i = 0; i < frames; i++, actor.step()) {
    const { joints } = bodyRig(actor.now.pose, build, rig);
    all.y0 = Math.min(all.y0, rig.headY - crown);
    for (const hand of [J.handL, J.handR]) {
      const x = joints[hand * 2], y = joints[hand * 2 + 1];
      all.x0 = Math.min(all.x0, x - build.hand);
      all.x1 = Math.max(all.x1, x + build.hand);
      all.y0 = Math.min(all.y0, y - build.hand);
      if (!box || hand !== J.handL) continue;
      all.x0 = Math.min(all.x0, x + box.x0 * k);
      all.x1 = Math.max(all.x1, x + box.x1 * k);
      all.y0 = Math.min(all.y0, y + box.y0 * k);
    }
  }
  return all;
}

/** Where a picture from the waist up ends, in block units: just under its hips. */
const WAIST = HEAD_H * 2.6;
/** Whether a clip shows it from the waist up: what it does with its face is seen closer. */
const closer = (act: ClipAct): boolean => act !== "round" && moveById(act).group !== "body";

/**
 * Where a clip looks: so that everything it reaches is in the picture, with air round it and room
 * for the words over it. It never moves, so the clip can go round without a jump.
 */
export function clipFrame({ ask, reach }: Pick<Take, "ask" | "reach">, w: number, h: number): Frame {
  const over = ask.words?.trim() ? (h > w ? 0.21 : 0.24) : 0.08, under = 0.075;
  const wide = 2 * Math.max(-reach.x0, reach.x1, 0.5);
  /** How large a block is where everything down to `bottom` has `room` of the height. */
  const fit = (bottom: number, room: number) => Math.min((h * room) / (bottom - reach.y0), (w * 0.9) / wide);
  let unit = fit(WAIST, 1 - over), spare = 0;
  // In a narrow picture there is so much of its legs that the rest of them may as well show.
  if (!closer(ask.act) || reach.y0 + (h * (1 - over)) / unit > reach.y1 - 0.6) {
    unit = fit(reach.y1, 1 - over - under);
    // What is left over goes above and below alike.
    spare = Math.max(0, (h * (1 - over - under)) / unit - (reach.y1 - reach.y0)) / 2;
  }
  // As the renderer counts it: how large a block is at zoom 1.
  const zoom = unit / layoutFor(w, h, { zoom: 1, aim: 0 }).unit;
  return { zoom, aim: reach.y0 - (over * h) / unit - spare + h / 2 / unit, whole: true };
}

/** Whether the glass is the light kind here. */
export const clipLight = ({ behind, picture }: Pick<ClipAsk, "behind" | "picture">): boolean =>
  behind === "light" || (behind === "wallpaper" && picture?.light === true);

/** Where a picture goes to fill w × h with nothing left over: its middle shows. */
export function cover(pw: number, ph: number, w: number, h: number): { x: number; y: number; w: number; h: number } {
  const k = Math.max(w / Math.max(1, pw), h / Math.max(1, ph));
  return { x: (w - pw * k) / 2, y: (h - ph * k) / 2, w: pw * k, h: ph * k };
}

const tone = ([h, s]: HSL, light: number, clear = 1): string => `hsl(${h.toFixed(0)} ${(s * 0.9).toFixed(0)}% ${light}% / ${clear})`;
const css = (c: RGB, clear: number): string => `rgb(${c.map((v) => Math.round(v * 255)).join(" ")} / ${clear})`;

/** The look's hues, the deepest first. A blue or a red stays rich in the dark; a yellow turns to mud there. */
export function deepest(hues: readonly HSL[]): HSL[] {
  const bright = ([h, s]: HSL): number => {
    const [r, g, b] = hsl(h, s, 50);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  return [...hues].sort((a, b) => bright(a) - bright(b));
}

/** The person's words over it: as large as they fit in two lines, three in a tall picture. */
function paintWords(g: CanvasRenderingContext2D, words: string, light: boolean): void {
  const { width: w, height: h } = g.canvas;
  const most = h > w ? 3 : 2;
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  let size = Math.round(Math.min(w, h) * 0.078), lines: string[] = [];
  for (; size > 8; size = Math.floor(size * 0.93)) {
    g.font = `600 ${size}px ${family}`;
    lines = inLines(words, w * 0.86, (s) => g.measureText(s).width);
    if (lines.length <= most && lines.every((s) => g.measureText(s).width <= w * 0.86)) break;
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = light ? "rgb(20 20 26 / 0.92)" : "rgb(255 255 255 / 0.96)";
  const middle = 0.128 * h;
  lines.forEach((s, i) => g.fillText(s, w / 2, middle + (i - (lines.length - 1) / 2) * size * 1.16));
}

/** Words in lines no wider than `wide`. A word that is wider still has a line to itself. */
export function inLines(words: string, wide: number, widthOf: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const word of words.trim().split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && widthOf(`${last} ${word}`) <= wide) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** What is behind it as a style sheet would write it, for the key that chooses it. */
export function groundOf(behind: Exclude<ClipBehind, "wallpaper">, paint: Pick<LookPaint, "hues">): string {
  if (behind === "dark") return "#08080b";
  if (behind === "light") return "#f1f1f4";
  const [first, second, third] = deepest(paint.hues);
  return `linear-gradient(135deg, ${tone(first, 42)}, ${tone(second, 40)} 60%, ${tone(third, 36)})`;
}

/** Paints what is behind it, words and all. */
export function paintBehind(g: CanvasRenderingContext2D, ask: ClipAsk, paint: LookPaint): void {
  paintGround(g, ask, paint);
  if (ask.words?.trim()) paintWords(g, ask.words, clipLight(ask));
}

function paintGround(g: CanvasRenderingContext2D, ask: ClipAsk, paint: LookPaint): void {
  const { width: w, height: h } = g.canvas;
  const { behind, picture } = ask;
  const glow = (x: number, y: number, r: number, colour: string, none: string) => {
    const soft = g.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * Math.max(w, h));
    soft.addColorStop(0, colour);
    soft.addColorStop(1, none);
    g.fillStyle = soft;
    g.fillRect(0, 0, w, h);
  };
  if (behind === "wallpaper" && picture) {
    const at = cover(picture.width, picture.height, w, h);
    // Out of focus, and a little larger than the picture, so its soft edges stay outside.
    const soft = Math.round(Math.min(w, h) / 60);
    g.filter = `blur(${soft}px)`;
    g.drawImage(picture.image, at.x - soft * 2, at.y - soft * 2, at.w + soft * 4, at.h + soft * 4);
    g.filter = "none";
    glow(0.5, 0.5, 0.75, "rgb(0 0 0 / 0)", picture.light ? "rgb(0 0 0 / 0.16)" : "rgb(0 0 0 / 0.42)");
    return;
  }
  if (behind === "light") {
    g.fillStyle = "#f1f1f4";
    g.fillRect(0, 0, w, h);
    glow(0.5, 0.4, 0.62, "rgb(255 255 255 / 1)", "rgb(255 255 255 / 0)");
    return;
  }
  if (behind === "colour") {
    const [first, second, third] = deepest(paint.hues);
    g.fillStyle = tone(first, 12);
    g.fillRect(0, 0, w, h);
    glow(0.08, 0.04, 0.75, tone(first, 42), tone(first, 42, 0));
    glow(1, 0.3, 0.6, tone(second, 40, 0.85), tone(second, 40, 0));
    glow(0.2, 1, 0.65, tone(third, 36, 0.8), tone(third, 36, 0));
    // Darker in the middle, so it stands out from its own colours.
    glow(0.5, 0.5, 0.4, "rgb(6 6 10 / 0.4)", "rgb(6 6 10 / 0)");
    return;
  }
  g.fillStyle = "#08080b";
  g.fillRect(0, 0, w, h);
  // The light it throws on the floor, all round it.
  glow(0.5, 0.45, 0.6, css(paint.floor, 0.16), css(paint.floor, 0));
}

const flat = (w: number, h: number): CanvasRenderingContext2D => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d")!;
};

/** The longest a file waits for the solid body: some graphics cards never build it. */
const SOLID_MS = 20_000;

/** The one hidden canvas a clip is drawn with, for the preview and for the file. */
export class ClipBench {
  private readonly glass = document.createElement("canvas");
  private readonly renderer: BuddyRenderer;
  /** What is behind it, kept: it is the same in every frame. */
  private behind: { of: ClipAsk; canvas: HTMLCanvasElement } | null = null;

  /** Throws a BuddyRenderError where the Buddy can't be drawn at all. */
  constructor(onTrouble: () => void) {
    this.renderer = new BuddyRenderer(this.glass, onTrouble, { keep: true, round: true });
  }

  get ready(): boolean {
    return this.renderer.ready;
  }

  /** The solid body takes a little longer than the flat one that stands in for it. A file waits for it, but not for ever. */
  async solid(signal: AbortSignal): Promise<void> {
    const until = performance.now() + SOLID_MS;
    while (!(this.renderer.ready && this.renderer.turnsRound) && performance.now() < until && !signal.aborted) {
      await new Promise((go) => setTimeout(go, 60));
    }
  }

  /** Draws the frame a take is at. `fine` is how many times finer than the picture the figure is drawn, before it is made smaller. */
  draw(g: CanvasRenderingContext2D, take: Take, fine = 1): void {
    const { ask } = take;
    const { width: w, height: h } = g.canvas;
    const light = clipLight(ask);
    const paint = paintFor(ask.style, light, ask.accent);
    if (this.behind?.of !== ask || this.behind.canvas.width !== w || this.behind.canvas.height !== h) {
      const back = flat(w, h);
      paintBehind(back, ask, paint);
      this.behind = { of: ask, canvas: back.canvas };
    }
    if (this.glass.width !== w * fine) this.glass.width = w * fine;
    if (this.glass.height !== h * fine) this.glass.height = h * fine;
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    g.drawImage(this.behind.canvas, 0, 0);
    const style = { ...ask.style, wear: wearNow(ask.style, STILL).wear };
    const frame = clipFrame(take, w, h);
    const { cast } = take;
    const show = (to: CanvasRenderingContext2D) =>
      cast.forEach(({ pose, rig, share }, i) => {
        this.renderer.draw({ pose, rig, style, paint, light, frame, held: inHand(style) });
        // Two at once add up to one, so nothing thins out where they are the same.
        to.globalCompositeOperation = i ? "lighter" : "source-over";
        to.globalAlpha = share;
        to.drawImage(this.glass, 0, 0, w, h);
      });
    if (cast.length === 1) show(g);
    else {
      const both = flat(w, h);
      show(both);
      g.drawImage(both.canvas, 0, 0);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  dispose(): void {
    this.renderer.dispose();
  }
}

/** Nothing going on: what follows Lens stays off in a clip. */
const STILL = { magic: "idle", asleep: false, around: { music: false, guide: false, focus: false, party: false } } as const;

// ── The file ───────────────────────────────────────────────────────────────────────────────────

/** H.264 as every phone and chat plays it: High at the level these sizes need, then Main, then Baseline. */
const CODECS = ["avc1.640028", "avc1.4d0028", "avc1.42e028"] as const;
/** Bits for each pixel of each frame. Plenty for soft light on a plain ground. */
const BITS = 0.24;
/** The file's figure is drawn at twice its size and made smaller, so its outline is as smooth as a photograph's. */
const FINE = 2;

const PRIMARIES: Record<string, number> = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 };
const TRANSFERS: Record<string, number> = { bt709: 1, smpte170m: 6, "iec61966-2-1": 13, linear: 8, pq: 16, hlg: 18 };
const MATRICES: Record<string, number> = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, "bt2020-ncl": 9 };

/** What the encoder says its colours are, in the file's numbers. Null where it doesn't say. */
export function coloursOf(c: VideoColorSpaceInit | null | undefined): Colours | null {
  const primaries = PRIMARIES[c?.primaries ?? ""], transfer = TRANSFERS[c?.transfer ?? ""], matrix = MATRICES[c?.matrix ?? ""];
  return primaries === undefined || transfer === undefined || matrix === undefined ? null : { primaries, transfer, matrix, full: c?.fullRange === true };
}

async function encoderFor(width: number, height: number): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === "undefined") return null;
  for (const codec of CODECS) {
    const config: VideoEncoderConfig = {
      codec, width, height, framerate: CLIP_FPS, bitrate: Math.round(width * height * CLIP_FPS * BITS), avc: { format: "avc" }, latencyMode: "quality",
    };
    const can = await VideoEncoder.isConfigSupported(config).catch(() => null);
    if (can?.supported) return config;
  }
  return null;
}

/** Gives the window its turn. A timer would be held back to one a second with the window out of sight. */
const breathe = (): Promise<void> =>
  new Promise((go) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      go();
    };
    port2.postMessage(0);
  });

/** This browser has no H.264 encoder to make a clip with. */
export class NoEncoder extends Error {}

/**
 * Makes the file. `on` hears how far it is (0…1) and sees each frame as it is drawn. Stopping it
 * throws the signal's own reason.
 */
export async function makeClip(
  bench: ClipBench, ask: ClipAsk, [width, height]: readonly [number, number], on: (done: number, frame: HTMLCanvasElement) => void, signal: AbortSignal,
): Promise<Blob> {
  const config = await encoderFor(width, height);
  if (!config) throw new NoEncoder("There is no H.264 encoder here.");
  await bench.solid(signal);
  signal.throwIfAborted();
  const samples: Sample[] = [];
  let about: VideoDecoderConfig | null = null;
  let failed: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (meta?.decoderConfig?.description) about = meta.decoderConfig;
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data, key: chunk.type === "key", shown: Math.round((chunk.timestamp * CLIP_FPS) / 1e6) });
    },
    error: (e) => {
      failed = e;
    },
  });
  try {
    encoder.configure(config);
    const take = new Take(ask);
    const g = flat(width, height);
    for (let i = 0; i < take.frames; i++) {
      signal.throwIfAborted();
      if (failed) throw failed;
      take.seek(i);
      bench.draw(g, take, FINE);
      const picture = new VideoFrame(g.canvas, { timestamp: Math.round((i * 1e6) / CLIP_FPS), duration: Math.round(1e6 / CLIP_FPS) });
      encoder.encode(picture, { keyFrame: i % (CLIP_FPS * 2) === 0 });
      picture.close();
      on((i + 1) / take.frames, g.canvas);
      // The encoder keeps up, and the window stays awake.
      do await breathe();
      while (encoder.encodeQueueSize > 3 && !failed && !signal.aborted);
    }
    await encoder.flush();
    if (failed) throw failed;
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
  signal.throwIfAborted();
  const { description, colorSpace } = about ?? ({} as Partial<VideoDecoderConfig>);
  if (!description || !samples.length) throw new Error("The encoder gave nothing back.");
  const record = ArrayBuffer.isView(description) ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength) : new Uint8Array(description);
  return new Blob([mp4({ width, height, fps: CLIP_FPS, description: record, colours: coloursOf(colorSpace), samples })], { type: "video/mp4" });
}

/** A picture to put behind it, from an address this window can open. Null when it can't be read. */
export function pictureAt(src: string): Promise<ClipPicture | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const { naturalWidth: width, naturalHeight: height } = image;
      if (!width || !height) return resolve(null);
      const g = flat(16, 16);
      try {
        g.drawImage(image, 0, 0, 16, 16);
        const { data } = g.getImageData(0, 0, 16, 16);
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        resolve({ image, width, height, light: sum / 256 / 255 > 0.62 });
      } catch {
        // A picture this window isn't allowed to read can't go into a file either.
        resolve(null);
      }
    };
    image.onerror = () => resolve(null);
    image.src = src;
  });
}
