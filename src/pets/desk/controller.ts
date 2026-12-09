// Lens Pets on the desktop: the glue between what Rust tells the pet window (settings, the calm-down
// environment, the world facts), Lens Magic's presence and the pointer, and the pure engine (worldFrom,
// effectiveLevel, step). Pure and DOM-free: src/surfaces/PetSurface.tsx owns the canvas, the events and the
// pointer, and asks this module what to draw, where the pet's hit rect is and how fast the loop may run.
// Plan: docs/plans/pets.md §3 (the ladder and CPU budgets) and §5 (behaviour and the Magic link).
//
// Units: logical px of the pet window (one display) unless a name says "device". The sprite is drawn at a
// whole-number zoom in device px, so the pet stays crisp at 100/125/150/200 % scaling.

import type { MagicPresence, PetEnv, PetLevel, PetPose, PetSettings, PetSpec, PetWorld, Rect } from "../types";
import { generateFrames } from "../art/generate";
import { petZoom } from "../art/render";
import { command, newPetState, petRng, step, type Intent, type PetCommand, type PetState, type Rng } from "../life/behaviour";
import { pickPresence, type AgentStatus } from "../life/agentLink";
import type { AppCue } from "../life/apps";
import { bubbleText, MAGIC_STALE_MS, magicPose } from "../life/magicLink";
import { effectiveLevel, LEVEL_BUDGET, type EffectiveLevel, type Visibility } from "../life/visibility";
import { worldFrom, type Box } from "../life/world";

/** What Rust sends on `pet://world` (PetWorldFacts in src/types/generated.ts), reduced to what the pet uses. */
export interface DeskWorldFacts {
  width: number;
  height: number;
  scale: number;
  work: Rect;
  dock: Rect | null;
  topBar: Rect | null;
  windows: Rect[];
}

/** Everything the controller reads for one tick. */
export interface DeskFacts {
  settings: PetSettings;
  env: PetEnv;
  world: DeskWorldFacts;
  /** Lens Magic's latest presence (lens-magic:presence, or today's AI events through presenceFromEvent). */
  magic: MagicPresence | null;
  /** Wall clock, ms (the same clock as MagicPresence.at). */
  now: number;
  /** What the connected AI apps say they are doing (pet://agents), for when the person lets them show (§16). */
  agents?: readonly AgentStatus[];
  /** What a Lens app asks of the pet right now (src/pets/life/apps.ts appCue), or nothing. */
  cue?: AppCue | null;
  /** The Dock slid away (auto-hide): a pet on it sinks with it (pets.md §12.2). */
  dockHidden?: boolean;
}

/** What the pointer did since the last tick. */
export interface DeskPointer {
  /** While dragging: where the pet's feet should be (logical px). */
  dragTo?: { x: number; y: number } | null;
  /** The pet was let go this tick: it falls to the nearest floor. */
  released?: boolean;
  /** A quick double click: the pet was petted. */
  petted?: boolean;
  /** Where on the pet the quick double click landed: the head is a pat, the body a poke (pets.md §13.1). */
  touch?: "head" | "body";
  /** The pointer while it is next to the pet (Rust's pet://pointer, never reported elsewhere), and how
   *  long it has been near. Lets the pet look at it and step aside. */
  hover?: { x: number; y: number; down: boolean } | null;
  hoverMs?: number;
}

export interface DrawCommand {
  pose: PetPose;
  frame: number;
  /** Whole-number zoom in device px. */
  zoom: number;
  /** Top-left of the sprite box, device px. */
  x: number;
  y: number;
  flip: boolean;
  /** While carried: the lean in degrees, feet trailing the hand (0 when not carried). */
  tilt: number;
}

export interface DeskFrame {
  level: EffectiveLevel;
  vis: Visibility;
  /** null: draw nothing (Off, hidden, no world yet). */
  draw: DrawCommand | null;
  /** The pet's box in logical px, or null when nothing is drawn. */
  box: Rect | null;
  /** Frames per second the loop may run at; 0 = stop. */
  fps: number;
  /** When set, the loop may sleep this long (ms; Infinity = until an event) instead of running at fps. */
  sleepMs: number | null;
  /** One-line bubble (Speech on), from bubbleText only. */
  bubble: string | null;
  /** "Needs your OK": the one nudge. */
  ask: boolean;
  /** Behind the Dock: the window asks to sit under the Dock's (pet_layer). */
  behind: boolean;
  /** A small note floats over the pet (it is on the music player while a song plays). */
  note?: boolean;
}

export interface Desk {
  spec: PetSpec;
  state: PetState | null;
  rng: Rng;
  /** Wall clock of the last tick, or null before the first. */
  last: number | null;
  /** "Settle down": one level lower until this time (ms). */
  settleUntil: number;
  /** Which frame of a looping pose shows `ms` in. The surface passes render.ts frameAt (it knows painted
   *  sheets); the default reads the generated holds, so tests need no canvas. */
  frameOf: FrameOf;
  /** The world and box of the last tick, so a move asked for between ticks (deskCommand) knows the floors. */
  lastWorld?: PetWorld;
  lastBox?: Box;
  /** How far the pet has sunk with a hidden Dock, logical px (0 = not at all). */
  sink?: number;
  /** The Lens app one-off last played (AppCue.once.at), so each plays once. */
  onceAt?: number;
}

export type FrameOf = (spec: PetSpec, pose: PetPose, ms: number) => number;

const holds = new WeakMap<PetSpec, Record<PetPose, number[]>>();
/** frameAt without a canvas: the generated frames' hold times. */
export const generatedFrameAt: FrameOf = (spec, pose, ms) => {
  let h = holds.get(spec);
  if (!h) {
    const f = generateFrames(spec);
    h = Object.fromEntries(Object.entries(f.poses).map(([p, fr]) => [p, fr.map((x) => Math.max(1, x.ms))])) as Record<PetPose, number[]>;
    holds.set(spec, h);
  }
  const list = h[pose] ?? h.idle;
  const total = list.reduce((a, b) => a + b, 0) || 1;
  let t = ((ms % total) + total) % total;
  for (let i = 0; i < list.length; i++) {
    if (t < list[i]) return i;
    t -= list[i];
  }
  return list.length - 1;
};

/** "Settle down" lasts this long. */
export const SETTLE_MS = 30 * 60 * 1000;
/** The Rust side refuses a hit rect larger than this on either side (pets::clean_rect). */
export const HIT_MAX = 512;
/** The page re-reports its hit rect at least this often (Rust drops a rect older than 3 s). */
export const HEARTBEAT_MS = 800;
/** step() clamps dt to 100 ms, so longer gaps are walked in slices of this size. */
const SLICE_MS = 100;
/** A gap longer than this (a long sleep) is not walked: the pet was still, so only its timers move on. */
const MAX_WALK_MS = 6000;

/**
 * Poses that hold their first frame at Resting and with reduced motion: the pet still changes pose (a blink,
 * a nap, the look up for "Needs your OK"), but nothing loops, so the loop can stop between changes.
 */
const HELD_AT_REST: ReadonlySet<PetPose> = new Set<PetPose>(["idle", "look", "lookUp", "sit", "sleep", "think", "work", "ask"]);

const ORDER: PetLevel[] = ["off", "resting", "passive", "lively", "showtime"];

/** One level quieter, never below Resting ("Settle down" calms the pet; Put away is what hides it). */
export function lowerLevel(level: PetLevel): PetLevel {
  if (level === "off" || level === "resting") return level;
  return ORDER[ORDER.indexOf(level) - 1];
}

export function createDesk(spec: PetSpec, seed = spec.seed, frameOf: FrameOf = generatedFrameAt): Desk {
  return { spec, state: null, rng: petRng((seed ^ 0x5bd1e995) >>> 0), last: null, settleUntil: 0, frameOf };
}

/** Swap the pet (a new one adopted, or the studio changed it), keeping where it stands. */
export function setDeskPet(desk: Desk, spec: PetSpec): void {
  desk.spec = spec;
}

export function settleDown(desk: Desk, now: number): void {
  desk.settleUntil = now + SETTLE_MS;
}

export function settled(desk: Desk, now: number): boolean {
  return now < desk.settleUntil;
}

/** The level the person chose, after Put away (enabled), and Settle down. */
export function chosenLevel(settings: PetSettings, desk: Desk, now: number): PetLevel {
  const base = settings.enabled ? settings.level : "off";
  return settled(desk, now) ? lowerLevel(base) : base;
}

/** Lens Magic while it is busy, else the lead AI app when the person lets AI apps show on the pet. */
export function presenceOf(facts: DeskFacts): MagicPresence | null {
  const s = facts.settings;
  return pickPresence(facts.magic, facts.agents ?? [], facts.now, { magicBody: s.magicBody, agentPets: !!s.agentPets });
}

export function deskVisibility(facts: DeskFacts, desk: Desk): Visibility {
  const s = facts.settings;
  const magicWaiting = presenceOf(facts)?.state === "waiting";
  return effectiveLevel(chosenLevel(s, desk, facts.now), facts.env, { pauseOnBattery: s.pauseOnBattery, magicWaiting });
}

/** Floors and walls for one display. Ground is the bottom of the work area (above the Windows taskbar). */
export function deskWorld(w: DeskWorldFacts, settings: PetSettings): PetWorld {
  const groundY = w.work && w.work.h > 0 ? Math.min(w.height, w.work.y + w.work.h) : w.height;
  return worldFrom({
    width: w.width,
    height: groundY,
    dock: w.dock ?? undefined,
    topbar: w.topBar ?? undefined,
    windows: w.windows,
    // On the Dock and Along the bottom use the Dock and the ground only (§12.1); Everywhere uses walkOn.
    walkOn: settings.reach === "everywhere" ? settings.walkOn : { dock: true, topbar: false, windows: false },
  });
}

/**
 * The sprite's whole-number zoom in device px, and its box in logical px. Automatic: petZoom(scale) (2× at
 * 100 %, 3× at 150 %). A chosen zoom (1..4) is on top of display scaling, so zoom 2 matches automatic at 100 %.
 */
export function deskBox(spec: PetSpec, scale: number, zoomSetting: number): { zoom: number; w: number; h: number } {
  const s = Number.isFinite(scale) && scale > 0.1 ? scale : 1;
  const zoom = zoomSetting > 0 ? Math.max(1, Math.round(Math.min(4, Math.round(zoomSetting)) * s)) : petZoom(s);
  const side = (spec.size * zoom) / s;
  return { zoom, w: side, h: side };
}

/** The pet's box for state s: feet at (x, y), centred, snapped to device pixels. */
function boxAt(s: PetState, spec: PetSpec, scale: number, zoom: number, sink = 0): { draw: { x: number; y: number }; box: Rect } {
  const dev = spec.size * zoom;
  const x = Math.round(s.x * scale - dev / 2);
  const y = Math.round((s.y - (s.peek ?? 0) + sink) * scale) - dev;
  return { draw: { x, y }, box: { x: x / scale, y: y / scale, w: dev / scale, h: dev / scale } };
}

/** How quickly the pet follows the Dock down and up (ms per e-fold; the Dock's own slide is about 3 of these). */
const SINK_MS = 70;

/** Standing on the Dock's rim. */
function onDock(world: PetWorld, s: PetState): boolean {
  return s.onFloor && world.floors.some((f) => f.kind === "dock" && Math.abs(f.y - s.y) < 1 && s.x >= f.x && s.x <= f.x + f.w);
}

const NOTHING = (level: EffectiveLevel, vis: Visibility): DeskFrame => ({
  level, vis, draw: null, box: null, fps: 0, sleepMs: Infinity, bubble: null, ask: false, behind: false,
});

/** The behaviours switched off in Settings, as the engine's allow map (undefined when none are). */
function offMap(off: readonly string[] | undefined): Partial<Record<Intent, boolean>> | undefined {
  if (!off?.length) return undefined;
  return Object.fromEntries(off.map((k) => [k, false])) as Partial<Record<Intent, boolean>>;
}

/** A move someone asked for (Pet lab, lens_pet_do). False before the first tick or when the move can't happen. */
export function deskCommand(desk: Desk, cmd: PetCommand): boolean {
  if (!desk.state || !desk.lastWorld) return false;
  const r = command(desk.state, cmd, desk.lastWorld, desk.lastBox, desk.rng);
  if (r.ok) desk.state = r.state;
  return r.ok;
}

/**
 * One tick: advance the pet from the last tick to facts.now and say what to draw. Off and hidden draw nothing,
 * keep no hit rect and stop the loop; the pet keeps its place for when it comes back.
 */
export function tickDesk(desk: Desk, facts: DeskFacts, pointer: DeskPointer = {}): DeskFrame {
  const vis = deskVisibility(facts, desk);
  const level = vis.level;
  const budget = LEVEL_BUDGET[level];
  const cue = facts.cue ?? null;
  if (level === "off" || level === "hidden" || budget.fpsMoving === 0 || cue?.hide) {
    desk.last = facts.now;
    return NOTHING(level, vis);
  }
  const { settings, env, now } = facts;
  const world = deskWorld(facts.world, settings);
  const scale = facts.world.scale > 0.1 ? facts.world.scale : 1;
  const { zoom, w, h } = deskBox(desk.spec, scale, settings.zoom);
  const box: Box = { w, h };
  const magic = presenceOf(facts);

  if (!desk.state) desk.state = newPetState(world, box);
  desk.lastWorld = world;
  desk.lastBox = box;
  const gap = desk.last === null ? 0 : Math.max(0, now - desk.last);
  desk.last = now;

  // Walk the gap in slices (step clamps dt). A long gap means the loop slept with the pet still: only its
  // timers move on, so they are wound forward in one go rather than replayed.
  let walk = Math.min(gap, MAX_WALK_MS);
  const skipped = gap - walk;
  let s = desk.state;
  if (skipped > 0) s = { ...s, intentT: s.intentT - skipped, poseT: s.poseT + skipped };
  // A Lens app's one-off (a timer rang, a download finished): once per event.
  if (cue?.once && cue.once.at !== desk.onceAt && !s.held) {
    desk.onceAt = cue.once.at;
    s = { ...s, oneShot: { pose: cue.once.pose, left: cue.once.ms } };
  }
  let first = true;
  do {
    const dt = Math.min(SLICE_MS, walk);
    s = step(s, {
      dt,
      level,
      world,
      pointer: pointer.hover ?? null,
      pointerNearMs: pointer.hover ? pointer.hoverMs ?? 0 : 0,
      magic,
      personality: desk.spec.personality,
      idleMs: env.idleMs,
      petted: first && !!pointer.petted,
      touch: first && pointer.touch ? (settings.touchZones === false ? "head" : pointer.touch) : null,
      hour: settings.dayNight === false ? undefined : new Date(now).getHours(),
      throwStrength: (settings.throwStrength ?? 100) / 100,
      gravity: (settings.gravity ?? 100) / 100,
      rideWindows: settings.rideWindows !== false,
      allow: offMap(settings.off),
      cue: cue?.pose ? { x: cue.x, floor: cue.floor, pose: cue.pose } : null,
      dragTo: pointer.dragTo ?? null,
      released: first && !!pointer.released,
      now,
      box,
      tuck: settings.layer === "free",
      reach: settings.reach,
    }, desk.rng);
    walk -= dt;
    first = false;
  } while (walk > 0);
  desk.state = s;

  // Asleep because the person is away: nobody is watching, so the nap holds still too.
  const still = level === "resting" || env.reducedMotion || s.asleep;
  const held = still && HELD_AT_REST.has(s.pose);
  const frame = held ? 0 : desk.frameOf(desk.spec, s.pose, s.poseT);
  // Hides with the Dock: on its rim (or behind it) the pet sinks out of sight with it, and rises with it (§12.2).
  const sinkTo = facts.dockHidden && !s.held && (s.behind || onDock(world, s)) ? world.height - s.y + h + 8 : 0;
  const sunk = desk.sink ?? 0;
  const sink = Math.abs(sinkTo - sunk) < 0.5 ? sinkTo : sunk + (sinkTo - sunk) * (1 - Math.exp(-gap / SINK_MS));
  desk.sink = sink;
  const at = boxAt(s, desk.spec, scale, zoom, sink);
  const moving = s.held || s.climbing || !s.onFloor || s.vx !== 0 || s.force > 0 || s.intent === "tucked" || sink !== sinkTo;
  const cap = settings.fpsCap > 0 ? Math.max(5, settings.fpsCap) : Infinity;
  const fps = Math.min(cap, moving || s.oneShot ? budget.fpsMoving : budget.fpsStill);

  // The loop may sleep when the picture can't change by itself: a held pose, standing, nothing playing.
  // It wakes for the next pick (intentT), when a Magic reaction would fade, or for any event.
  const mp = magicPose(magic, now);
  let sleepMs: number | null = null;
  if (held && !moving && !s.oneShot) {
    let wake = Math.max(0, s.intentT);
    if (magic && mp && magic.state !== "waiting") wake = Math.min(wake, MAGIC_STALE_MS - (now - magic.at));
    sleepMs = Math.max(SLICE_MS, wake);
  }

  const bubble = settings.speech && budget.speech && mp ? bubbleText(magic) : null;
  return {
    level,
    vis,
    draw: { pose: s.pose, frame, zoom, x: at.draw.x, y: at.draw.y, flip: s.facing === -1, tilt: env.reducedMotion ? 0 : Math.round((s.sway ?? 0) * 1.5) },
    box: at.box,
    fps,
    sleepMs,
    bubble,
    ask: vis.ask && mp === "ask",
    behind: s.behind,
    note: !!cue?.note && !!s.perched && !still,
  };
}

/** Rows the pet menu shows, in order. "Ask Lens Magic" only when the pet is Magic's body (decision D1). "Chat"
 *  opens the pet chat and "studio" the Pet maker (docs/plans/pets.md §10). */
export type MenuAction = "chat" | "pet" | "sitHere" | "settle" | "putAway" | "studio" | "magic";
export function menuActions(settings: PetSettings): MenuAction[] {
  const rows: MenuAction[] = ["chat", "pet", "sitHere", "settle", "putAway", "studio"];
  if (settings.magicBody) rows.push("magic");
  return rows;
}

/** The menu's size for n rows (PetMenu.css keeps the same numbers). */
export const MENU = { w: 184, row: 30, pad: 5, gap: 8, margin: 8 } as const;
export function menuSize(rows: number): { w: number; h: number } {
  return { w: MENU.w, h: rows * MENU.row + MENU.pad * 2 };
}

/**
 * Next to the pet: to its right when there is room, else to its left; feet-aligned, kept on screen and below
 * `top` (the Top Bar's bottom edge, so the menu never covers the bar).
 */
export function placeMenu(pet: Rect, size: { w: number; h: number }, view: { width: number; height: number; top?: number }): Rect & { side: "right" | "left" } {
  const right = pet.x + pet.w + MENU.gap;
  const side: "right" | "left" = right + size.w <= view.width - MENU.margin || pet.x - MENU.gap - size.w < MENU.margin ? "right" : "left";
  let x = side === "right" ? right : pet.x - MENU.gap - size.w;
  x = Math.max(MENU.margin, Math.min(x, view.width - MENU.margin - size.w));
  let y = pet.y + pet.h - size.h;
  y = Math.max((view.top ?? 0) + MENU.margin, Math.min(y, view.height - MENU.margin - size.h));
  return { x, y, w: size.w, h: size.h, side };
}

/**
 * The rect the window takes the pointer over: the pet's box, or the pet plus its menu while the menu is open.
 * Never larger than HIT_MAX on either side (the Rust cap); when the two can't fit, the menu wins.
 */
export function hitRect(pet: Rect | null, menu: Rect | null = null): Rect | null {
  if (!pet && !menu) return null;
  if (!menu) return clampRect(pet!, null);
  if (!pet) return clampRect(menu, null);
  const x0 = Math.min(pet.x, menu.x), y0 = Math.min(pet.y, menu.y);
  const x1 = Math.max(pet.x + pet.w, menu.x + menu.w), y1 = Math.max(pet.y + pet.h, menu.y + menu.h);
  return clampRect({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, menu);
}

function clampRect(r: Rect, keep: Rect | null): Rect {
  const fit = (start: number, len: number, kStart: number, kLen: number): [number, number] => {
    if (len <= HIT_MAX) return [start, len];
    // Keep the menu whole and as much of the pet as fits next to it.
    const s = kLen >= HIT_MAX ? kStart : Math.max(start, Math.min(kStart, kStart + kLen - HIT_MAX));
    return [s, HIT_MAX];
  };
  const [x, w] = fit(r.x, r.w, keep?.x ?? r.x, keep?.w ?? HIT_MAX);
  const [y, h] = fit(r.y, r.h, keep?.y ?? r.y, keep?.h ?? HIT_MAX);
  const X = Math.floor(x), Y = Math.floor(y);
  return { x: X, y: Y, w: Math.min(HIT_MAX, Math.ceil(x + w) - X), h: Math.min(HIT_MAX, Math.ceil(y + h) - Y) };
}

/** Two hit rects are the same report (a resend is still due for the heartbeat). */
export function sameRect(a: Rect | null, b: Rect | null): boolean {
  if (!a || !b) return a === b;
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

/** Head or body: a touch in the upper part of the pet's box is a pat on the head, lower down a poke (§13.1). */
export function touchZone(pet: Rect, y: number): "head" | "body" {
  return y < pet.y + pet.h * 0.55 ? "head" : "body";
}
