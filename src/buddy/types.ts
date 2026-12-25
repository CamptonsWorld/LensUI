// Lens Buddy: shared types (docs/plans/lens-buddy.md). Lens Buddy is a body for Lens: a soft figure
// with two bright eyes that looks at you, moves, listens, answers, and shows what Lens is doing.
import type { MagicState } from "../pets/types";

export type { MagicState };

/**
 * How lively the Buddy is. The same ladder Lens Magic and pets use (CAMPTON_PHILOSOPHY §7.3), without
 * "off": off means there is no Buddy on screen at all, which is the caller's choice, not the engine's.
 */
export type BuddyLevel = "resting" | "passive" | "lively" | "showtime";
export const BUDDY_LEVELS: readonly BuddyLevel[] = ["resting", "passive", "lively", "showtime"];

/** The two bodies, a choice in the Shape panel: "ray" is the broad one, "iris" the slender one (the ids are older than the choice). */
export type BuddyWho = "ray" | "iris";
export const BUDDY_WHO: readonly BuddyWho[] = ["ray", "iris"];

/** What the Buddy is made of (src/buddy/looks.ts). */
export type BuddyMaterial = "glass" | "matte" | "clay" | "chrome" | "hologram" | "line" | "cartoon" | "pencil" | "pixel";
export const BUDDY_MATERIALS: readonly BuddyMaterial[] = ["glass", "matte", "clay", "chrome", "hologram", "line", "cartoon", "pencil", "pixel"];

/** Its colours. "lens" is the Lens cloud itself; "accent" follows the person's accent; "own" is six colours the person picked. */
export type BuddyPalette = "lens" | "aurora" | "tide" | "dusk" | "rose" | "ember" | "gold" | "moss" | "mono" | "accent" | "own";
/** The sets that come ready. "own" is not one of them: it is there once the person has made it. */
export const BUDDY_PALETTES: readonly Exclude<BuddyPalette, "own">[] = ["lens", "aurora", "tide", "dusk", "rose", "ember", "gold", "moss", "mono", "accent"];

/**
 * Six colours of the person's own, each "#rrggbb". The first is the one a solid body wears and the
 * second is its crown and its hair; glass shows all six (src/buddy/own.ts).
 */
export type OwnColours = readonly string[];

export type BuddyEyes = "pill" | "round" | "wide" | "dot";
export const BUDDY_EYES: readonly BuddyEyes[] = ["pill", "round", "wide", "dot"];

export type BuddyHair = "none" | "crop" | "bob" | "waves" | "pony" | "bun" | "long";
export const BUDDY_HAIR: readonly BuddyHair[] = ["none", "crop", "bob", "waves", "pony", "bun", "long"];

/** Where a thing is worn. One thing per place. */
export type WearSlot = "head" | "face" | "neck" | "back" | "hand";
export const WEAR_SLOTS: readonly WearSlot[] = ["head", "face", "neck", "back", "hand"];

/**
 * How the figure is built, as nudges to the body it was drawn with (src/buddy/render/shape.ts). Each
 * is −1…1, and 0 is that body exactly as it was drawn.
 */
export interface BuddyShape {
  /** The head against the body. */
  head: number;
  shoulders: number;
  waist: number;
  hips: number;
  /** How long the body is from the shoulders to the hips. */
  torso: number;
  /** How long the arms and the legs are. */
  arms: number;
  legs: number;
  /** How thick the arms, the legs and the neck are. */
  limbs: number;
  /** The hands and the feet. */
  hands: number;
}
export const SHAPE_KEYS: readonly (keyof BuddyShape)[] = ["head", "shoulders", "waist", "hips", "torso", "arms", "legs", "limbs", "hands"];

/** The colour of one thing it wears, or of its hair. "look" takes the colour of the look, as every thing did before. */
export type WearColour = "look" | "ink" | "silver" | "snow" | "brown" | "red" | "orange" | "gold" | "green" | "blue" | "violet" | "pink";
export const WEAR_COLOURS: readonly WearColour[] = ["look", "ink", "silver", "snow", "brown", "red", "orange", "gold", "green", "blue", "violet", "pink"];

/** What is on the sign it can hold up: the person's own words, the time, or how long their next timer has left (src/buddy/sign.ts). */
export type SignShows = "words" | "time" | "timer";
export interface BuddySign {
  shows: SignShows;
  words: string;
  /** What was in its hand before it took the sign, to have back when it puts it down. */
  was: string;
}

/** Everything about how one Buddy looks. A look never changes how it moves or what it does (IDENTITY §3.1). */
export interface BuddyStyle {
  who: BuddyWho;
  material: BuddyMaterial;
  palette: BuddyPalette;
  /** The person's own six colours, once they have made some. They are kept while another set is on. */
  own: OwnColours | null;
  eyes: BuddyEyes;
  lashes: boolean;
  /** A small, thin smile under the eyes, in the same light as them. On unless it was turned off. */
  mouth: boolean;
  hair: BuddyHair;
  /** The hair's own colour, or "look" for the look's. */
  hairColour: WearColour;
  /** The id of what is worn in each place, or "none" (src/buddy/wear.ts). */
  wear: Record<WearSlot, string>;
  /** The colour of the thing in each place. */
  wearColour: Record<WearSlot, WearColour>;
  /** What is on its sign, also while it holds none. */
  sign: BuddySign;
  shape: BuddyShape;
}

/**
 * What else is going on around it, besides what Lens itself is doing (MagicState). What it wears where
 * a place "follows Lens" goes by this (src/buddy/wear.ts, `wearNow`).
 */
export interface Around {
  /** Music is playing. */
  music: boolean;
  /** Lens's Guide is open. */
  guide: boolean;
  /** A Focus session is running. */
  focus: boolean;
  /** Something long has just gone well. */
  party: boolean;
  /** What is falling outside, and whether it is cold or hot there (outside.ts). */
  falling: "rain" | "snow" | null;
  air: "cold" | "hot" | null;
  /** The person's birthday, or the turn of the year. */
  day: "birthday" | "newyear" | null;
  /** The Lens Timer that rings next, or is ringing. */
  timer: TimerNow | null;
  /** Lens watches what the person does, to learn it (docs/plans/buddy-watches-you.md). */
  learns: boolean;
}
/** A timer, as far as a sign that counts it down goes (around.ts, `NextTimer`). */
export interface TimerNow {
  /** When it rings, Unix ms, or null where it is paused with so much left. */
  endsAtMs: number | null;
  remainingMs: number;
  /** It is ringing. */
  done: boolean;
}
export const NOTHING_AROUND: Around = { music: false, guide: false, focus: false, party: false, falling: null, air: null, day: null, timer: null, learns: false };

/** How it carries itself, whatever its look and however lively it is (src/buddy/temper.ts). */
export type BuddyTemper = "calm" | "curious" | "sleepy" | "playful";
export const BUDDY_TEMPERS: readonly BuddyTemper[] = ["calm", "curious", "sleepy", "playful"];

/** How close the view is. */
export type BuddyShot = "full" | "bust" | "close";
export const BUDDY_SHOTS: readonly BuddyShot[] = ["full", "bust", "close"];

/** What the Buddy is paying attention to. */
export type AttentionSource = "idle" | "pointer" | "pad" | "voice";

/** Where a conversation is: nobody talking, the Buddy listening, thinking of an answer, or saying it. */
export type TalkPhase = "idle" | "listening" | "thinking" | "speaking";

export interface Vec2 {
  x: number;
  y: number;
}

/** The live inputs under "More options": each is added on top of whatever the Buddy is doing. */
export interface BuddyRig {
  /** 0…1: how far the left lid is held shut. */
  leftEye: number;
  rightEye: number;
  /** 0…1: happy, arched eyes. */
  smile: number;
  /** 0…1: how bright the eyes are. */
  glow: number;
  /** 0…1: how far the light around the eyes reaches. */
  glowWidth: number;
  /** 0…1: soft light from the upper left. 0 is flat, the default. */
  shading: number;
  /** 0…1: how strong the perspective is. 0 is nearly flat, 1 is a wide lens close to the face. */
  lens: number;
  /** 0.8…1.2: head size against the shoulders. */
  size: number;
}

export const DEFAULT_RIG: Readonly<BuddyRig> = Object.freeze({
  leftEye: 0,
  rightEye: 0,
  smile: 0,
  glow: 0.7,
  glowWidth: 0.45,
  shading: 0,
  lens: 0.35,
  size: 1,
});

/** Everything the renderer needs for one frame. Angles in radians, lengths in head or block units. */
export interface BuddyPose {
  yaw: number;
  pitch: number;
  roll: number;
  /** Head up (+) or down (−). */
  lift: number;
  /** Head towards the viewer (+) or away (−). */
  lean: number;
  /** Where the eyes sit on the face, −1…1 on both axes, +y up. */
  eyeX: number;
  eyeY: number;
  /** 0 open … 1 shut. */
  blinkL: number;
  blinkR: number;
  smile: number;
  squint: number;
  /** 1 is the resting size. */
  eyeScale: number;
  glow: number;
  glowWidth: number;
  /** Shoulders trail the head a little, in block units. */
  bodyShift: number;
  /** How far the person has turned the whole figure by hand, in radians (+ is to the right of the screen). */
  bodyTurn: number;
  /** −1…1, one slow breath. */
  breath: number;
  /**
   * The arms, by the turns of their joints (render/body.ts `ArmPose`). `arm` swings the upper arm out
   * from the side (0 hangs straight down, a quarter turn is straight out, a half turn is straight up),
   * and `armOn` swings it forwards, or back under 0. `fore` bends the elbow: + folds the forearm up
   * and out, − folds it in across the body, and `foreOn` folds it forwards. "L" is the arm on the left
   * of the screen.
   */
  armL: number;
  armOnL: number;
  foreL: number;
  foreOnL: number;
  armR: number;
  armOnR: number;
  foreR: number;
  foreOnR: number;
  /**
   * The wrists, by their turns too (render/body.ts `WristPose`): `wrist` tips the hand towards its thumb,
   * `wristOn` towards its palm, and `twist` turns it round on its forearm, thumb towards palm.
   */
  wristL: number;
  wristOnL: number;
  twistL: number;
  wristR: number;
  wristOnR: number;
  twistR: number;
  /** 0…1 each: a hand that is closed, one finger of it out straight, and its thumb up (render/body.ts `handShape`). */
  curlL: number;
  curlR: number;
  fingerL: number;
  fingerR: number;
  thumbL: number;
  thumbR: number;
  /** The whole figure off the ground, in block units. */
  hop: number;
  /**
   * Where each foot is from its place on the floor, in block units: out to its own side, up, and
   * forwards. `toe` tips it, in radians: + is toes up.
   */
  stepOutL: number;
  stepUpL: number;
  stepOnL: number;
  toeL: number;
  stepOutR: number;
  stepUpR: number;
  stepOnR: number;
  toeR: number;
  /** 0…1: how far the knees of legs that have left their place turn out to the sides. */
  knees: number;
  /** 0…1: how far its feet point the way it faces, and not out to their own sides. */
  ahead: number;
  /** The hips this much lower, in block units, on knees that bend to fit. */
  sink: number;
  /** The whole picture gone over, in radians (+ is clockwise), round the middle of the figure. */
  flip: number;
  /** The whole figure across its picture, in block units (+ is right). */
  glide: number;
  /** 0…1: how far there is no floor under its feet: in a leap, over an edge, in the person's hand. */
  aloft: number;
  /** 0…1: how far it is down on an edge. The floor is as high as its seat there, and behind its legs. */
  edge: number;
  /** The upper body to one side (+ is right on screen), in block units. The feet stay put. */
  sway: number;
  /** How far its hips go out from under it, to the right of the screen, in block units. */
  hips: number;
  /** How far each shoulder is up, in block units. Under 0 it is down. */
  shrugL: number;
  shrugR: number;
  /** 0…1: the knees bent. */
  crouch: number;
  /** Seconds of billow so far. It runs faster while Lens works, and never jumps. */
  cloud: number;
  /** 0…1.5: how bright the nebula is. */
  energy: number;
  /** 0…1: the nebula showing in the eyes (Lens is thinking). */
  iris: number;
  /** 0 below the frame and out of focus … 1 in place and sharp. */
  presence: number;
  /** How big the figure is against its size in place: under 1 while it arrives, a touch over as it lands (states.ts). */
  grow: number;
  /** 0…1: how much of the face shows (its eyes and mouth). Loading fades it out (states.ts). */
  face: number;
  /** 0…1: the light drifting inside the head while it loads. */
  inner: number;
  /** 0…1: how far the mouth is open: it moves with each word it says. */
  mouth: number;
  /**
   * What hangs loose on it (render/loose.ts: long hair, a cape, a balloon) comes after it when it
   * moves. How far behind the loose end is: across and up in block units, and round in radians, for
   * the head's turn and for the body's. The last two are for what its left hand holds.
   */
  trailX: number;
  trailY: number;
  trailYaw: number;
  trailTurn: number;
  trailHandX: number;
  trailHandY: number;
  /** What its hand holds, thrown in the air (a coin, a die): how high over the hand, in block units, and how far it has turned, in radians. */
  tossUp: number;
  tossTurn: number;
  time: number;
}

/** What a move, a mood or a voice adds to the pose at one instant. */
export interface PoseDelta {
  yaw: number;
  pitch: number;
  roll: number;
  lift: number;
  lean: number;
  blinkL: number;
  blinkR: number;
  smile: number;
  squint: number;
  /** Added to the eye size (0.3 is wide-eyed). */
  wide: number;
  glow: number;
  energy: number;
  iris: number;
  armL: number;
  armOnL: number;
  foreL: number;
  foreOnL: number;
  armR: number;
  armOnR: number;
  foreR: number;
  foreOnR: number;
  wristL: number;
  wristOnL: number;
  twistL: number;
  wristR: number;
  wristOnR: number;
  twistR: number;
  curlL: number;
  curlR: number;
  fingerL: number;
  fingerR: number;
  thumbL: number;
  thumbR: number;
  hop: number;
  sway: number;
  hips: number;
  shrugL: number;
  shrugR: number;
  crouch: number;
  stepOutL: number;
  stepUpL: number;
  stepOnL: number;
  toeL: number;
  stepOutR: number;
  stepUpR: number;
  stepOnR: number;
  toeR: number;
  knees: number;
  sink: number;
  /** The whole figure turned round, in radians (+ is to the right of the screen). A move that turns once round ends at a whole turn. */
  turn: number;
  flip: number;
  glide: number;
  aloft: number;
  edge: number;
  /** 0…1: its arms, legs and head keep up with a quick beat. Without it they are soft. */
  brisk: number;
  /** 0…1: how far its feet point the way it faces, and not out to their own sides. */
  ahead: number;
  /** 0…1: its legs and how far it is turned are where this says, to the frame, and not on their way there: a foot it walks on stands still. */
  sure: number;
  /** How stiff its wrists are: 0 is a hand that swings after its arm, 1 one that is part of it. */
  stiff: number;
  /** 0…1: how full of air it is, and how much of its own breathing makes way for that. */
  air: number;
  paced: number;
  /** 0…1: the mouth open. */
  mouth: number;
  /** How fast it is carried through the air, −1…1 across and up: what hangs loose on it streams the other way. */
  gustX: number;
  gustY: number;
  /** Over a half: it needs its legs for this, so it gets up from where it sits (seat.ts). */
  upright: number;
  /** A place to look that wins over the pointer, by `lookWeight` (0…1). */
  look: Vec2 | null;
  lookWeight: number;
}

/** How far the head goes along with where it looks, in radians for the furthest look to that side. */
export const GAZE_TURN = { yaw: (25 * Math.PI) / 180, pitch: (17 * Math.PI) / 180, roll: (3.5 * Math.PI) / 180 } as const;

export function noDelta(): PoseDelta {
  return {
    yaw: 0, pitch: 0, roll: 0, lift: 0, lean: 0, blinkL: 0, blinkR: 0, smile: 0, squint: 0, wide: 0, glow: 0,
    energy: 0, iris: 0, armL: 0, armOnL: 0, foreL: 0, foreOnL: 0, armR: 0, armOnR: 0, foreR: 0, foreOnR: 0, wristL: 0, wristOnL: 0, twistL: 0, wristR: 0, wristOnR: 0, twistR: 0, curlL: 0, curlR: 0, fingerL: 0, fingerR: 0, thumbL: 0, thumbR: 0,
    hop: 0, sway: 0, hips: 0, shrugL: 0, shrugR: 0, crouch: 0, stepOutL: 0, stepUpL: 0, stepOnL: 0, toeL: 0, stepOutR: 0, stepUpR: 0, stepOnR: 0, toeR: 0, knees: 0, sink: 0,
    turn: 0, flip: 0, glide: 0, aloft: 0, edge: 0, brisk: 0, ahead: 0, sure: 0, stiff: 0, air: 0, paced: 0, mouth: 0, gustX: 0, gustY: 0, upright: 0, look: null, lookWeight: 0,
  };
}

/** `k` (0…1) of all that it adds. Where it looks is one place, and only how much that counts goes down. */
export function eased(d: PoseDelta, k: number): PoseDelta {
  const out = { ...d };
  for (const part of Object.keys(out) as (keyof PoseDelta)[]) if (part !== "look") out[part] = d[part] * k;
  return out;
}

/** Layers `b` onto `a`: turns, leans and limbs add up, lids and expressions take the stronger, the firmer look wins. */
export function addDelta(a: PoseDelta, b: PoseDelta): PoseDelta {
  a.yaw += b.yaw;
  a.pitch += b.pitch;
  a.roll += b.roll;
  a.lift += b.lift;
  a.lean += b.lean;
  a.blinkL = Math.max(a.blinkL, b.blinkL);
  a.blinkR = Math.max(a.blinkR, b.blinkR);
  a.smile = Math.max(a.smile, b.smile);
  a.squint = Math.max(a.squint, b.squint);
  a.wide += b.wide;
  a.glow += b.glow;
  a.energy += b.energy;
  a.iris = Math.max(a.iris, b.iris);
  a.armL += b.armL;
  a.armOnL += b.armOnL;
  a.foreL += b.foreL;
  a.foreOnL += b.foreOnL;
  a.armR += b.armR;
  a.armOnR += b.armOnR;
  a.foreR += b.foreR;
  a.foreOnR += b.foreOnR;
  a.wristL += b.wristL;
  a.wristOnL += b.wristOnL;
  a.twistL += b.twistL;
  a.wristR += b.wristR;
  a.wristOnR += b.wristOnR;
  a.twistR += b.twistR;
  a.curlL = Math.max(a.curlL, b.curlL);
  a.curlR = Math.max(a.curlR, b.curlR);
  a.fingerL = Math.max(a.fingerL, b.fingerL);
  a.fingerR = Math.max(a.fingerR, b.fingerR);
  a.thumbL = Math.max(a.thumbL, b.thumbL);
  a.thumbR = Math.max(a.thumbR, b.thumbR);
  a.hop += b.hop;
  a.sway += b.sway;
  a.hips += b.hips;
  a.shrugL += b.shrugL;
  a.shrugR += b.shrugR;
  a.crouch = Math.max(a.crouch, b.crouch);
  a.stepOutL += b.stepOutL;
  a.stepUpL += b.stepUpL;
  a.stepOnL += b.stepOnL;
  a.toeL += b.toeL;
  a.stepOutR += b.stepOutR;
  a.stepUpR += b.stepUpR;
  a.stepOnR += b.stepOnR;
  a.toeR += b.toeR;
  a.knees = Math.max(a.knees, b.knees);
  a.sink += b.sink;
  a.turn += b.turn;
  a.flip += b.flip;
  a.glide += b.glide;
  a.aloft = Math.max(a.aloft, b.aloft);
  a.edge = Math.max(a.edge, b.edge);
  a.brisk = Math.max(a.brisk, b.brisk);
  a.ahead = Math.max(a.ahead, b.ahead);
  a.sure = Math.max(a.sure, b.sure);
  a.air = Math.max(a.air, b.air);
  a.paced = Math.max(a.paced, b.paced);
  a.stiff = Math.max(a.stiff, b.stiff);
  a.mouth = Math.max(a.mouth, b.mouth);
  a.gustX += b.gustX;
  a.gustY += b.gustY;
  a.upright = Math.max(a.upright, b.upright);
  if (b.look && b.lookWeight >= a.lookWeight) {
    a.look = b.look;
    a.lookWeight = b.lookWeight;
  }
  return a;
}
