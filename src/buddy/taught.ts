// Lens Buddy: moves of the person's own. Four seconds of being copied (mirror.ts) are kept as the
// joints of its own pose, fifteen times a second, a byte each, and nothing else: no picture, no
// face, nobody's points. A person can't be made out of that. They are kept in the Buddy's note
// (store.ts), with a name, and play like any other move (engine.ts).
import { solidArm } from "./arms";
import { HOP_HIGH, REST_ARM, REST_FORE } from "./render/body";
import { clamp, smooth } from "./spring";
import { noDelta, type PoseDelta } from "./types";

/** The parts of the pose a move is made of, in this order, each with the furthest it goes either way. After them comes where it looks, across and up. */
export const TAUGHT_PARTS = [
  ["yaw", 1.4], ["pitch", 1], ["roll", 1], ["lean", 0.2], ["sway", 0.1], ["crouch", 1], ["hop", HOP_HIGH], ["blinkL", 1], ["blinkR", 1], ["smile", 1], ["mouth", 1], ["wide", 0.5], ["squint", 1],
  ["armL", 3.6], ["armOnL", 3.6], ["foreL", 3.6], ["foreOnL", 3.6], ["armR", 3.6], ["armOnR", 3.6], ["foreR", 3.6], ["foreOnR", 3.6],
] as const satisfies readonly (readonly [keyof PoseDelta, number])[];
const LOOK = TAUGHT_PARTS.length;
const WIDTH = LOOK + 2;
/** Times a second, for how long, and how many are kept. */
export const TAUGHT_RATE = 15;
export const TAUGHT_SECONDS = 4;
export const TAUGHT_MAX = 8;
export const TAUGHT_NAME_MAX = 24;
const FRAMES = TAUGHT_RATE * TAUGHT_SECONDS;
const BYTES = FRAMES * WIDTH;
/**
 * The first moves were kept with flat arms: after the same first parts, both bones of each arm as they
 * looked from the front, how far each hand was in front of the body, and where it looked.
 */
const ARMS = TAUGHT_PARTS.findIndex(([part]) => part === "armL"), FLAT_WIDTH = ARMS + 8;
/** Eased in and out over this long, so it starts and ends where the Buddy is. */
const EASE_S = 0.3;

export interface TaughtMove {
  id: string;
  /** What the person calls it: "The floss". */
  name: string;
  /** `BYTES` bytes, as base64. */
  frames: string;
}

/** A name for a move, tidied to one short line; "" when there is nothing in it. */
export const tidyMoveName = (value: unknown): string => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, TAUGHT_NAME_MAX).trim() : "");

/** Watches a move being shown. */
export class Lesson {
  private readonly bytes = new Uint8Array(BYTES).fill(128);
  private next = 0;
  private t = 0;

  /** The pose copied now, `dt` seconds after the last. True once the move is whole. */
  add(d: PoseDelta | null, dt: number): boolean {
    this.t += Number.isFinite(dt) ? clamp(dt, 0, 0.5) : 0;
    // A slow PC looks less often than that: a moment it missed is like the one after it.
    while (this.next < FRAMES && this.next / TAUGHT_RATE <= this.t) {
      const at = this.next++ * WIDTH;
      if (d) this.bytes.set([...TAUGHT_PARTS.map(([part, most]) => byteOf(d[part] / most)), byteOf(d.look?.x ?? 0), byteOf(d.look?.y ?? 0)], at);
      // Nobody in view for a moment: it holds still.
      else if (at) this.bytes.copyWithin(at, at - WIDTH, at);
    }
    return this.next >= FRAMES;
  }

  /** 0…1 of the way. */
  get done(): number {
    return this.next / FRAMES;
  }

  frames(): string {
    return btoa(String.fromCharCode(...this.bytes));
  }
}

/** −1…1 as a byte, and back. */
const byteOf = (v: number): number => 128 + Math.round(clamp(v, -1, 1) * 127);
const fromByte = (byte: number): number => (byte - 128) / 127;

/** The frames of a move that was kept with flat arms, with the arms they were. */
function withDepth(flat: Uint8Array): Uint8Array {
  const out = new Uint8Array(BYTES);
  for (let i = 0; i < FRAMES; i++) {
    const was = flat.subarray(i * FLAT_WIDTH, (i + 1) * FLAT_WIDTH), to = i * WIDTH, of = (k: number): number => fromByte(was[ARMS + k]) * 3.6;
    out.set(was.subarray(0, ARMS), to);
    [0, 1].forEach((side) => {
      const a = solidArm(REST_ARM + of(side * 2), REST_FORE + of(side * 2 + 1), fromByte(was[ARMS + 4 + side]));
      out.set([a.arm - REST_ARM, a.armOn, a.fore - REST_FORE, a.foreOn].map((v) => byteOf(v / 3.6)), to + ARMS + side * 4);
    });
    out.set(was.subarray(ARMS + 6), to + LOOK);
  }
  return out;
}

const opened = new WeakMap<TaughtMove, Uint8Array | null>();
function bytesOf(move: TaughtMove): Uint8Array | null {
  let bytes = opened.get(move);
  if (bytes === undefined) {
    try {
      const all = Uint8Array.from(atob(move.frames), (c) => c.charCodeAt(0));
      bytes = all.length === BYTES ? all : all.length === FRAMES * FLAT_WIDTH ? withDepth(all) : null;
    } catch {
      // A damaged note: the move is left out when it is read (`readTaught`).
      bytes = null;
    }
    opened.set(move, bytes);
  }
  return bytes;
}

/** What the move adds to the pose `t` seconds after it began. */
export function sampleTaught(move: TaughtMove, t: number): PoseDelta {
  const d = noDelta(), bytes = bytesOf(move);
  if (!bytes || t <= 0 || t >= TAUGHT_SECONDS) return d;
  const at = Math.min(t * TAUGHT_RATE, FRAMES - 1), from = Math.floor(at), k = at - from, to = Math.min(from + 1, FRAMES - 1);
  const now = (i: number): number => fromByte(bytes[from * WIDTH + i] * (1 - k) + bytes[to * WIDTH + i] * k);
  const e = smooth(0, EASE_S, t) * smooth(0, EASE_S, TAUGHT_SECONDS - t);
  TAUGHT_PARTS.forEach(([part, most], i) => {
    d[part] = now(i) * most * e;
  });
  return { ...d, look: { x: now(LOOK), y: now(LOOK + 1) }, lookWeight: e };
}

/** The kept moves out of a note. One that is damaged, or has no name, is left out. */
export function readTaught(value: unknown): TaughtMove[] {
  if (!Array.isArray(value)) return [];
  const out: TaughtMove[] = [];
  for (const one of value.slice(0, TAUGHT_MAX)) {
    if (!one || typeof one !== "object") continue;
    const { id, name, frames } = one as Record<string, unknown>;
    const move = { id: typeof id === "string" && /^[a-z0-9]{1,24}$/.test(id) ? id : "", name: tidyMoveName(name), frames: typeof frames === "string" ? frames : "" };
    if (move.id && move.name && bytesOf(move) && !out.some((m) => m.id === move.id || same(m.name, move.name))) out.push(move);
  }
  return out;
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** The moves with this one among them, newest first. One by the same name makes way. */
export const withTaught = (moves: readonly TaughtMove[], move: TaughtMove): TaughtMove[] =>
  [move, ...moves.filter((m) => m.id !== move.id && !same(m.name, move.name))].slice(0, TAUGHT_MAX);
