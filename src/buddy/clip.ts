// Lens Buddy: a short clip of a move, to post, or one picture from it. One take is worked out frame by
// frame, each at the exact moment it is shown, so it comes out the same on a slow PC as on a fast one,
// and what is saved is what the preview showed. It ends where it began: the last few frames melt into
// the first ones, so it plays round and round without a jump. The Buddies the person keeps can be in it
// too, beside and behind the one that is out (group.ts).
//
// Everything is made in this window (WebCodecs, mp4.ts). There is no sound: the only thing the
// encoder is ever given is the canvas here.
import { quiet } from "../failsafe/calls";
import { BuddyEngine } from "./engine";
import { standing } from "./group";
import { hsl, paintFor, type HSL, type LookPaint, type RGB } from "./looks";
import { moveById, sampleMove, type MoveId } from "./moves";
import { mp4, type Colours, type Sample } from "./mp4";
import { soleY } from "./render/body";
import { HEAD_H, goneOver, layoutFor, type Box, type Frame } from "./render/layout";
import { benchFor, type Drawer } from "./render/drawer";
import { STILL, crownOf, partsOf } from "./reach";
import { buildFor } from "./render/shape";
import { smooth } from "./spring";
import type { StickerFor } from "./sticker";
import { TEMPER_FEEL } from "./temper";
import type { BuddyPose, BuddyRig, BuddyStyle, BuddyTemper } from "./types";
import { inHand, wearNow } from "./wear";

/** What it does in a clip: a move, or once round to show itself from every side. It never sleeps in one: that has no end. */
export type ClipAct = Exclude<MoveId, "sleep"> | "round";
/** What there is to choose from when one is made. The first CLIP_FIRST of them are there from the start, the others a press away. */
export const CLIP_ACTS = [
  "hello", "thumbsUp", "heart", "laugh", "clap", "cheer", "dance", "moonwalk", "backflip", "dab", "bow", "round",
  "kiss", "hug", "flex", "shrug", "shush", "facepalm", "salute", "point", "winkRight", "surprised", "think", "yawn",
  "sulk", "smile", "nod", "shake", "floss", "robot", "airGuitar", "disco", "chicken", "twist", "twirl", "kick",
  "jump", "jacks", "squats", "balance", "run", "superhero",
] as const satisfies readonly ClipAct[];
export const CLIP_FIRST = 12;
/** What is made: a clip, one picture, or a moving sticker with nothing behind it (sticker.ts). */
export type ClipKind = "clip" | "picture" | "sticker";
/** What was asked for, with everyone in it or only the one that is out, and what they do where that was said. */
export interface ClipWish {
  kind: ClipKind;
  act: ClipAct | null;
  everyone: boolean;
  /** Where a sticker goes, and what is on it. */
  goes?: StickerFor;
  words?: string;
}
/** What is behind it: next to black, next to white, the look's own colours, the person's wallpaper, out of focus, or nothing. */
export type ClipBehind = "dark" | "light" | "colour" | "wallpaper" | "none";
export type ClipShape = "square" | "tall" | "wide";
export const CLIP_SIZE: Record<ClipShape, readonly [number, number]> = { square: [1080, 1080], tall: [1080, 1920], wide: [1920, 1080] };
/** A picture is twice as large each way: a wide one fills a 4K screen, and everyone in a group can be seen up close. */
export const pictureSize = (shape: ClipShape): readonly [number, number] => [CLIP_SIZE[shape][0] * 2, CLIP_SIZE[shape][1] * 2];
export const CLIP_FPS = 30;

/** A picture for behind it, and whether it is a light one. */
export interface ClipPicture {
  image: CanvasImageSource;
  width: number;
  height: number;
  light: boolean;
}

/** One Buddy in it: how it looks, and how it carries itself. */
export interface ClipOne {
  style: BuddyStyle;
  temper: BuddyTemper;
}

export interface ClipAsk extends ClipOne {
  /** The others in it, beside and behind this one. */
  others?: readonly ClipOne[];
  act: ClipAct;
  behind: ClipBehind;
  /** Whether it is drawn for a light place, where there is nothing behind it to go by. */
  light?: boolean;
  /** Lens's accent, for a look that follows it. */
  accent: RGB;
  picture?: ClipPicture | null;
  /** The person's own words, written over it. */
  words?: string;
  /** Pictures a second, where that isn't CLIP_FPS. */
  fps?: number;
  /** What is left free round it, where that isn't what a clip leaves. With this it stands on nothing: there is no light on a floor. */
  air?: Air;
  /** What of it is to fill the picture, where that was measured (sticker.ts). */
  box?: Box;
}

/** What is left free round it, each as a part of the picture. */
export interface Air {
  over: number;
  under: number;
  side: number;
}
/** As many letters as still read well over a clip. */
export const WORDS_MAX = 60;

/** Seconds it stands before the move and after it, and how long once round takes. */
const BEFORE_S = 0.35;
const AFTER_S = 0.8;
const ROUND_S = 4.4;
/** The last frames of a clip, which melt into the ones before the first. */
export const MELT = 10;
const MELT_S = MELT / CLIP_FPS;
/** How long it has stood when the clip begins: long enough for what it holds to be up. */
const STOOD_S = 2;
/** Of several, each starts this much after the one before it, so the move goes through them like a wave. */
const LATE_S = 1 / 15;
const LATE_MOST_S = 8 / 15;
const lateBy = (i: number, fps = CLIP_FPS): number => Math.round(Math.min(LATE_MOST_S, i * LATE_S) * fps);

/** A picture waits this many frames for a blink to be over: for its lids to hang no lower than this much under where they always do. */
const WAITS = 14;
const BLINKS = 0.2;
/** Whether an eye is shut at the best moment of a move because the move shuts it: a wink, a yawn, the face in its hand. */
export function shutsAnEye(act: ClipAct): boolean {
  if (act === "round") return false;
  const { blinkL, blinkR } = sampleMove(act, moveById(act).best);
  return Math.max(blinkL, blinkR) > BLINKS;
}

/** How many frames a clip has. */
export function clipFrames(act: ClipAct, temper: BuddyTemper, fps = CLIP_FPS): number {
  const long = act === "round" ? ROUND_S : moveById(act).seconds / TEMPER_FEEL[temper].tempo;
  return Math.round((BEFORE_S + long + AFTER_S) * fps);
}

/** The frame a picture of a move is taken at. From every side, it is the first: its face. */
export const stillFrame = ({ act, temper, fps = CLIP_FPS }: Pick<ClipAsk, "act" | "temper" | "fps">): number =>
  act === "round" ? 0 : Math.round((BEFORE_S + moveById(act).best / TEMPER_FEEL[temper].tempo) * fps);

/** A part in a clip with others: how long all of it is, how late this one starts, and what makes its blinks its own. */
interface Part {
  frames: number;
  late: number;
  seed: number;
}

/** One Buddy, a frame at a time, from the moment the clip begins. */
class Actor {
  private readonly engine: BuddyEngine;
  private readonly style: BuddyStyle;
  private readonly fps: number;
  private frame: number;

  constructor(private readonly ask: ClipAsk, from: number, private readonly part: Pick<Part, "late" | "seed">) {
    this.fps = ask.fps ?? CLIP_FPS;
    const engine = (this.engine = new BuddyEngine({ seed: part.seed }));
    engine.temper = ask.temper;
    engine.settle();
    this.style = wearNow(ask.style, engine);
    engine.hold = inHand(this.style)?.hold ?? null;
    this.frame = -Math.round(STOOD_S * this.fps);
    while (this.frame < from) this.step();
  }

  step(): void {
    this.frame++;
    const { engine, ask, fps } = this;
    const frame = this.frame - this.part.late;
    if (ask.act === "round") engine.turn = { x: Math.PI * 2 * smooth(0, ROUND_S, frame / fps - BEFORE_S), y: 0 };
    else if (frame === Math.round(BEFORE_S * fps)) engine.perform(ask.act);
    // Twice or more for each picture: the springs are at their best at sixty a second.
    const times = Math.max(2, Math.ceil(60 / fps));
    for (let i = 0; i < times; i++) engine.step(1 / fps / times);
  }

  get now(): { pose: BuddyPose; rig: BuddyRig } {
    return { pose: this.engine.pose, rig: this.engine.rig };
  }
}

/** One take. `seek` goes to a frame; going back starts it over. */
export class Take {
  readonly frames: number;
  /** The same moment of everyone else who is in it. */
  readonly others: readonly Take[];
  private all: Reach | null = null;
  private actor: Actor;
  /** The one that is about to begin again, while the last one ends. */
  private next: Actor | null = null;
  private at = 0;
  private readonly part: Part;
  /** How many of its last frames melt into the first ones. */
  private readonly melt: number;

  constructor(readonly ask: ClipAsk, part?: Part) {
    const { act, temper, others = [], fps = CLIP_FPS } = ask;
    this.frames = part?.frames ?? Math.max(clipFrames(act, temper, fps), ...others.map((o, i) => clipFrames(act, o.temper, fps) + lateBy(i + 1, fps)));
    this.part = part ?? { frames: this.frames, late: 0, seed: 7 };
    this.melt = Math.max(1, Math.round(MELT_S * fps));
    this.others = others.map((o, i) => new Take({ ...ask, ...o, others: undefined }, { frames: this.frames, late: lateBy(i + 1, fps), seed: 8 + i }));
    this.actor = new Actor(ask, 0, this.part);
  }

  /** All it reaches from the first frame to the last, so the view can hold still. In a picture, all it reaches there. */
  get reach(): Reach {
    return (this.all ??= reachOf(this.ask, this.part));
  }

  seek(frame: number, alone = false): void {
    if (frame < this.at) {
      this.at = 0;
      this.next = null;
      this.actor = new Actor(this.ask, 0, this.part);
    }
    for (; this.at < frame; this.at++) {
      this.actor.step();
      this.next?.step();
    }
    if (!this.next && this.melting > 0) this.next = new Actor(this.ask, this.at - this.frames, this.part);
    if (!alone) for (const other of this.others) other.seek(frame);
  }

  /** Goes to where a picture is taken: each of them at the best moment of its own move, and as soon after it as its eyes are open. */
  pose(): void {
    const best = this.part.late + stillFrame(this.ask);
    let at = best;
    const shut = () => Math.max(this.actor.now.pose.blinkL, this.actor.now.pose.blinkR) > TEMPER_FEEL[this.ask.temper].lids + BLINKS;
    this.seek(best, true);
    if (!shutsAnEye(this.ask.act)) {
      while (at < best + WAITS && shut()) this.seek(++at, true);
      if (shut()) this.seek(best, true);
    }
    this.all = grow(null, this.ask, this.actor.now.pose);
    for (const other of this.others) other.pose();
  }

  /** 0…1: how much of the next time round shows. */
  get melting(): number {
    return Math.max(0, (this.at - (this.frames - this.melt) + 1) / (this.melt + 1));
  }

  /** Who is on stage: one, or the one that ends and the one that begins. */
  get cast(): readonly { pose: BuddyPose; rig: BuddyRig; share: number }[] {
    const k = this.melting;
    return k > 0 && this.next ? [{ ...this.actor.now, share: 1 - k }, { ...this.next.now, share: k }] : [{ ...this.actor.now, share: 1 }];
  }
}

/** All of it, in block units: what is on its head, its hands and what they hold, its feet. */
interface Reach extends Box {
  /** How high its hands go. */
  hands: number;
}

/** The same with what it reaches in this pose in it too. */
function grow(was: Reach | null, ask: ClipAsk, pose: BuddyPose): Reach {
  const style = wearNow(ask.style, STILL), sole = soleY(buildFor(style.who, style.shape));
  const { head, hands, held, legs } = partsOf(ask.style, pose);
  const all: Reach = was ?? { x0: 0, x1: 0, y0: -crownOf(style), y1: sole, hands: sole };
  all.y0 = Math.min(all.y0, head.y0);
  all.hands = Math.min(all.hands, ...hands.map((hand) => hand.y0));
  // Standing, its head is no wider than what is under it.
  for (const { x0, x1, y0, y1 } of [...hands, ...held, ...legs, ...(pose.flip ? [head] : [])]) {
    all.x0 = Math.min(all.x0, x0);
    all.x1 = Math.max(all.x1, x1);
    all.y0 = Math.min(all.y0, y0);
    if (pose.flip) all.y1 = Math.max(all.y1, y1);
  }
  return all;
}

/** Everything it reaches in a take. */
function reachOf(ask: ClipAsk, part: Part): Reach {
  const actor = new Actor(ask, 0, part);
  let all: Reach | null = null;
  for (let i = 0; i < part.frames; i++, actor.step()) all = grow(all, ask, actor.now.pose);
  return all!;
}

/** Where a picture from the waist up ends, in block units: just under its hips. And one of its head and shoulders. */
const WAIST = HEAD_H * 2.6, CHEST = HEAD_H * 1.75;
/** Hands that are no higher than this in all of a clip are only hanging there. */
const HANGING = 0.7;

/** Whether all of it is in it for that: its legs, or what its whole body does. */
export const isWhole = (act: ClipAct): boolean => act === "round" || moveById(act).group === "body" || moveById(act).group === "dances";

/** What a clip leaves free: over the highest of it, more where there are words, under its feet, and to its sides. */
const airOf = ({ words, others }: Pick<ClipAsk, "words" | "others">, w: number, h: number): Air => ({
  over: words?.trim() ? (h > w ? 0.21 : 0.24) : 0.08, under: 0.075, side: others?.length ? 0.04 : 0.05,
});

/** What a picture shows: how large a block is, in px, and what is in its middle, in block units. */
export interface View {
  unit: number;
  x: number;
  y: number;
}

/** The view in which this box fills what is free. What is left over goes to both sides, or above and below, alike. */
function viewOf(box: Box, { over, under, side }: Air, w: number, h: number): View {
  const room = h * (1 - over - under);
  const unit = Math.min(room / (box.y1 - box.y0), (w * (1 - 2 * side)) / (box.x1 - box.x0));
  return { unit, x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 + (h / 2 - over * h - room / 2) / unit };
}

/**
 * Where a clip of one looks: so that everything it reaches is in the picture, with air round it and
 * room for the words over it. It never moves, so the clip can go round without a jump.
 */
function viewOfOne({ ask, reach }: Pick<Take, "ask" | "reach">, w: number, h: number): View {
  const air = ask.air ?? airOf(ask, w, h), room = h * (1 - air.over);
  const wide = Math.max(-reach.x0, reach.x1, 0.5);
  if (!ask.air && !isWhole(ask.act)) {
    // From the waist up it runs out of the picture below. What it does with its face alone is seen closer.
    const unit = Math.min(room / ((reach.hands > HANGING ? CHEST : WAIST) - reach.y0), (w * (1 - 2 * air.side)) / (2 * wide));
    // In a narrow picture there is so much of its legs that the rest of them may as well show.
    if (reach.y0 + room / unit <= reach.y1 - 0.6) return { unit, x: 0, y: reach.y0 + (h / 2 - air.over * h) / unit };
  }
  return viewOf(ask.box ?? { x0: -wide, x1: wide, y0: reach.y0, y1: reach.y1 }, air, w, h);
}

/** The same for the renderer, which counts in how large a block is at zoom 1. */
export function clipFrame(take: Pick<Take, "ask" | "reach">, w: number, h: number): Frame {
  const { unit, x, y } = viewOfOne(take, w, h);
  return { zoom: unit / layoutFor(w, h, { zoom: 1, aim: 0 }).unit, aim: y, side: x, whole: true };
}

/** Air round one of several, for the light it throws: to the sides, over it and under its feet, in block units. */
const ROUND_ONE = { side: 0.42, over: 0.25, under: 0.32 };

/** One of several in the picture: the part of it that it is drawn in, in px, and how it is looked at there. */
export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
  frame: Frame;
}

/** Where each of several stands, in block units. */
function places(take: Take, w: number, h: number) {
  const everyone = [take, ...take.others].map(({ reach }) => reach);
  const stands = standing(everyone.length, w, h, {
    aside: Math.max(...everyone.map(({ x0, x1 }) => Math.max(-x0, x1))),
    over: Math.max(...everyone.map(({ hands }) => -hands - HEAD_H)),
  });
  // Their feet are on the floor of their row, however tall each one is.
  return everyone.map((reach, i) => {
    const { x, up, k } = stands[i], y = -up - k * reach.y1;
    return { x, y, k, x0: x + k * reach.x0, x1: x + k * reach.x1, y0: y + k * reach.y0, y1: -up };
  });
}

/** All that several of them reach. */
export function everyoneIn(take: Take, w: number, h: number): Box {
  const all = places(take, w, h);
  return { x0: Math.min(...all.map((a) => a.x0)), x1: Math.max(...all.map((a) => a.x1)), y0: Math.min(...all.map((a) => a.y0)), y1: 0 };
}

/** Where a picture looks, of one or of several, so that all they reach is in it. */
export const clipView = (take: Take, w: number, h: number): View =>
  take.others.length ? viewOf(take.ask.box ?? everyoneIn(take, w, h), take.ask.air ?? airOf(take.ask, w, h), w, h) : viewOfOne(take, w, h);

/** The part of the picture each of several is drawn in, the one that is out first. They are drawn from the last to the first. */
export function groupSpots(take: Take, w: number, h: number): Spot[] {
  const all = places(take, w, h), { unit, x: midX, y: midY } = clipView(take, w, h);
  const across = (x: number) => w / 2 + (x - midX) * unit, down = (y: number) => h / 2 + (y - midY) * unit;
  const wide = Math.ceil(Math.max(...all.map((a) => (a.x1 - a.x0 + 2 * ROUND_ONE.side * a.k) * unit)));
  const high = Math.ceil(Math.max(...all.map((a) => (a.y1 - a.y0 + (ROUND_ONE.over + ROUND_ONE.under) * a.k) * unit)));
  return all.map((a) => {
    const one = unit * a.k;
    const x = Math.round(across((a.x0 + a.x1) / 2) - wide / 2), y = Math.round(down(a.y1) + ROUND_ONE.under * one - high);
    const zoom = one / layoutFor(wide, high, { zoom: 1, aim: 0 }).unit;
    return { x, y, w: wide, h: high, frame: { zoom, aim: (high / 2 - (down(a.y) - y)) / one, side: (wide / 2 - (across(a.x) - x)) / one, whole: true } };
  });
}

/** Whether the glass is the light kind here. */
export const clipLight = ({ behind, picture, light }: Pick<ClipAsk, "behind" | "picture" | "light">): boolean =>
  behind === "light" || (behind === "wallpaper" && picture?.light === true) || (behind === "none" && light === true);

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

/** Paints what is behind it, words and all. */
export function paintBehind(g: CanvasRenderingContext2D, ask: ClipAsk, paint: LookPaint): void {
  paintGround(g, ask, paint);
  if (ask.words?.trim()) paintWords(g, ask.words, clipLight(ask));
}

function paintGround(g: CanvasRenderingContext2D, ask: ClipAsk, paint: LookPaint): void {
  const { width: w, height: h } = g.canvas;
  const { behind, picture } = ask;
  if (behind === "none") return g.clearRect(0, 0, w, h);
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

/** A canvas of its own. `read`: its pixels are read back each time. */
export const flat = (w: number, h: number, read = false): CanvasRenderingContext2D => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d", { willReadFrequently: read })!;
};

/** The longest a file waits for the solid body: some graphics cards never build it. */
const SOLID_MS = 20_000;

/** The one hidden canvas a clip is drawn with, for the preview and for the file. */
export class ClipBench {
  private readonly glass: HTMLCanvasElement;
  private readonly renderer: Drawer;
  /** What is behind it and where each of them is, kept: they are the same in every frame. */
  private scene: { of: Take; canvas: HTMLCanvasElement; spots: readonly Spot[] } | null = null;

  /** Throws a BuddyRenderError where the Buddy can't be drawn at all. */
  constructor(onTrouble: () => void) {
    ({ canvas: this.glass, drawer: this.renderer } = benchFor(2, 2, onTrouble, { keep: true, round: true }));
  }

  get ready(): boolean {
    return this.renderer.ready;
  }
  /** The most pictures a second it can play this at. The file has them all, however long that takes. */
  mostFps({ others }: Pick<Take, "others">): number {
    return this.renderer.mostFps / (this.renderer.byProcessor ? 1 + others.length : 1);
  }

  /** There is nothing to see until the graphics driver is ready, and it takes its time. */
  async up(signal: AbortSignal): Promise<void> {
    while (!this.renderer.ready && !signal.aborted) await new Promise((go) => setTimeout(go, 40));
  }

  /** The solid body takes a little longer than the flat one that stands in for it. A file waits for it, but not for ever. */
  async solid(signal: AbortSignal): Promise<void> {
    const until = performance.now() + SOLID_MS;
    while (!this.whole && performance.now() < until && !signal.aborted) {
      await new Promise((go) => setTimeout(go, 60));
    }
  }

  /** Whether what it draws is as good as it gets: the solid body has arrived. */
  get whole(): boolean {
    return this.renderer.ready && this.renderer.turnsRound;
  }

  /**
   * Draws the frame a take is at. `fine` is how many times finer than the picture the figure is drawn, before it
   * is made smaller: for a picture that is kept, not for one that plays. `solid`: only where it is, for a look
   * that can be seen through.
   */
  draw(g: CanvasRenderingContext2D, take: Take, fine = 0, solid = false): void {
    const steps = this.steps(g, take, fine, solid);
    while (!steps.next().done);
  }

  /** The same, one figure at a time: a group takes a processor a while, and the window needs its turn. */
  *steps(g: CanvasRenderingContext2D, take: Take, fine = 0, solid = false): Generator<void> {
    const { ask } = take;
    const { width: w, height: h } = g.canvas;
    const light = clipLight(ask);
    if (this.scene?.of !== take || this.scene.canvas.width !== w || this.scene.canvas.height !== h) {
      const back = flat(w, h);
      paintBehind(back, ask, paintFor(ask.style, light, ask.accent));
      this.scene = { of: take, canvas: back.canvas, spots: take.others.length ? groupSpots(take, w, h) : [{ x: 0, y: 0, w, h, frame: clipFrame(take, w, h) }] };
    }
    const { canvas, spots } = this.scene;
    g.globalAlpha = 1;
    g.globalCompositeOperation = "copy";
    g.drawImage(canvas, 0, 0);
    g.globalCompositeOperation = "source-over";
    // The furthest back first.
    const all = [take, ...take.others];
    for (let i = all.length - 1; i >= 0; i--) {
      this.one(g, all[i], spots[i], light, fine, solid);
      yield;
    }
  }

  /** Draws one of them, in its part of the picture. */
  private one(g: CanvasRenderingContext2D, { ask, cast }: Take, { x, y, w, h, frame }: Spot, light: boolean, fine: number, solid: boolean): void {
    // The processor draws an outline a quarter finer than the picture and no more: twice as fine is four times the wait.
    const by = this.renderer.byProcessor ? 1 : fine || 1, kept = fine ? Math.min(1.25, fine) : undefined;
    if (this.glass.width !== w * by) this.glass.width = w * by;
    if (this.glass.height !== h * by) this.glass.height = h * by;
    const style: BuddyStyle = { ...ask.style, material: solid ? "matte" : ask.style.material, wear: wearNow(ask.style, STILL).wear };
    const usual = paintFor(style, light, ask.accent), paint = ask.air || ask.behind === "none" ? { ...usual, floorStrength: 0 } : usual;
    const show = (to: CanvasRenderingContext2D, left: number, top: number) =>
      cast.forEach(({ pose, rig, share }, i) => {
        this.renderer.draw({ pose, rig, style, paint, light, frame, held: inHand(style) }, kept);
        // Two at once add up to one, so nothing thins out where they are the same.
        to.globalCompositeOperation = i ? "lighter" : "source-over";
        to.globalAlpha = share;
        const over = goneOver(layoutFor(w, h, frame, pose.presence, pose.grow, pose.glide), frame, pose, paint.squares > 0);
        to.save();
        to.translate(left + (over?.x ?? 0), top + (over?.y ?? 0));
        if (over) to.rotate(over.angle);
        to.drawImage(this.glass, -(over?.x ?? 0), -(over?.y ?? 0), w, h);
        to.restore();
      });
    if (cast.length === 1) show(g, x, y);
    else {
      const both = flat(w, h);
      show(both, 0, 0);
      g.drawImage(both.canvas, x, y);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  dispose(): void {
    this.renderer.dispose();
  }
}

/** Nothing going on: what follows Lens stays off in a clip. */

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
    const can = await VideoEncoder.isConfigSupported(config).catch(quiet);
    if (can?.supported) return config;
  }
  return null;
}

/** Gives the window its turn. A timer would be held back to one a second with the window out of sight. */
export const breathe = (): Promise<void> =>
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

/** One picture from it, at its best moment, as a PNG. `on` and `signal` are as they are for a clip. */
export async function makePicture(
  bench: ClipBench, ask: ClipAsk, [width, height]: readonly [number, number], on: (done: number, frame: HTMLCanvasElement) => void, signal: AbortSignal,
): Promise<Blob> {
  await bench.solid(signal);
  const take = new Take(ask), g = flat(width, height), many = 1 + take.others.length;
  take.pose();
  // It is twice the size already, so its figures are drawn no finer than that.
  const steps = bench.steps(g, take, 1);
  for (let done = 0; !signal.aborted && !steps.next().done; await breathe()) on(++done / many, g.canvas);
  signal.throwIfAborted();
  const file = await new Promise<Blob | null>((got) => g.canvas.toBlob(got, "image/png"));
  if (!file) throw new Error("The canvas gave no picture back.");
  return file;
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
