// Lens Buddy: the engine. One instance per Buddy on screen. It owns every piece of the Buddy's state
// (DESIGN.md P9): what it is looking at, which moves are playing, what Lens is doing, whether it is
// asleep. `step(dt)` is a pure function of that state, a clock and a seeded generator, so the whole
// behaviour can be replayed in tests without a canvas. The renderer only reads `pose`.
import { MAGIC_STALE_MS } from "../pets/life/magicLink";
import { loudAt, type Loudness } from "../voice/loudness";
import { HANGING, between, type ArmTo } from "./arms";
import { AFTER_S, GIVES_UP_S, WAITS_S, fiving, isFive, type Five } from "./five";
import { MOOD_SECONDS, MOVES, mood, moveById, sampleMove, sleeping, stroked, talking, type LongMove, type MoveId } from "./moves";
import { BUILDS, CROUCH_DROP, HOP_HIGH, J, REST_ARM, REST_FORE, armWays, bodyRig, newBodyRig, thumbOn } from "./render/body";
import { TURN_UP } from "./render/shape";
import { SIT_S, UP_S, offItsFeet, seatDrop, sitting, type Seat } from "./seat";
import { DEG, Spring, clamp, mix, seeded, smooth } from "./spring";
import { ENTER_SECONDS, STATE_FACE, enterGrow, mouthFor, mouthOpen, stateFor, stateLayer, type BuddyState } from "./states";
import { TAUGHT_SECONDS, sampleTaught, type TaughtMove } from "./taught";
import { TEMPER_FEEL, type TemperFeel } from "./temper";
import {
  DEFAULT_RIG, GAZE_TURN, NOTHING_AROUND, addDelta, eased, noDelta,
  type Around, type AttentionSource, type BuddyLevel, type BuddyPose, type BuddyRig, type BuddyTemper, type MagicState, type PoseDelta, type TalkPhase, type Vec2,
} from "./types";
import { propById, type Hold } from "./wear";
import { Wrist } from "./wrist";

/** A pointer that stops moving is let go after this long, and the Buddy goes back to its own thoughts. */
export const POINTER_LAPSE_S = 2.2;
/** A gaze that jumps further than this (in look units) gets a blink, the way eyes do. */
export const GAZE_JUMP = 0.75;
/** No step is longer than this, so a window that was hidden for a minute doesn't fling the head. */
export const MAX_STEP_S = 0.1;

interface LevelFeel {
  /** How much of the idle life shows: breathing, wander, small eye darts. */
  motion: number;
  /** Follows the pointer. The look pad always works: that is the person steering by hand. */
  followsPointer: boolean;
  /** Seconds between blinks. */
  blink: [number, number];
  /** Seconds between moves it makes by itself, or null for never. */
  whim: [number, number] | null;
}

/** What each step of the ladder means for the Buddy (CAMPTON_PHILOSOPHY §7.3). */
export const LEVEL_FEEL: Record<BuddyLevel, LevelFeel> = {
  resting: { motion: 0.3, followsPointer: false, blink: [4, 9], whim: null },
  passive: { motion: 0.75, followsPointer: true, blink: [2.4, 6.2], whim: null },
  lively: { motion: 1, followsPointer: true, blink: [2.2, 5.6], whim: [11, 24] },
  showtime: { motion: 1.2, followsPointer: true, blink: [2, 5], whim: [5, 12] },
};

/** Frames per second the Buddy asks for at each level when it is small on the desktop. A Buddy the
 *  person is looking at in its own window always gets the display's rate. */
export const LEVEL_FPS: Record<BuddyLevel, number> = { resting: 15, passive: 30, lively: 60, showtime: 60 };

/** An arm that is holding something only joins in a move this much, so it keeps hold of it. */
const HOLDING_JOINS = 0.3;
/** What it holds in both hands is up as far as it goes (wear.ts `Hold.both`) in a move that lifts its arms this far, in radians. */
const LIFTS_BOTH = 1.3;
/** An arm with nothing in its hand. */
const FREE: Holding = { from: HANGING, joins: 1, firm: 0 };
/**
 * What a body can do, whatever is asked of it. A shoulder covers every pose the moves use (palms that
 * meet over the head take it a little past straight up), an elbow bends but never folds flat, the upper
 * body leans only so far over feet that stay put, and nothing goes higher than a jump does.
 */
export const ARM_SWING: readonly [number, number] = [-2.1, 3.3];
export const ELBOW_BEND = 2.7;
export const SWAY_MAX = 0.09;
/** And its hips from under it, and a shoulder down and up. */
const HIPS_MAX = 0.12, SHRUGS = [-0.045, 0.07] as const;
/** Just standing there, its weight goes from one foot to the other now and then: its hips go this far that way, and that shoulder this far down. */
const STANDS = { hips: 0.03, shoulder: 0.01 } as const;
export const HOP_MAX = HOP_HIGH;
/** How far a foot tips, toes up or down, and how low the hips go: on the floor. */
const TOE_BEND = 1.6;
const SINK_MOST = 1;
/** A layer that moves an arm this much (its two joints added up, in radians) has taken that arm for itself. */
const ARM_TAKEN = 0.35;
/** The party hat stays on for this long of being seen in it, and is not worth putting on after this long. */
export const PARTY_S = 25;
export const PARTY_STALE_MS = 30 * 60_000;
/** A hand is off its head once nothing has been heard of it for this long. */
export const PET_LAPSE_S = 0.7;
/** Stroked for this long without a break, something may come of it (temper.ts `petted`). */
export const PET_LONG_S = 6;
/** What it holds up to show something (`holdUp`) stays up for this long. */
export const PROP_S = 12;
/** A coin or a die leaves the hand after this long, and is in the air for this long. */
export const WIND_UP_S = 0.14;
export const TOSS_S = 0.8;
/** How high it goes, in block units, and how many times round. */
const TOSS_HIGH = 0.34;
const TOSS_ROUND = 4;
/**
 * How far what hangs loose falls behind at the very most: to the side, up or down, and round
 * (block units and radians). A cape is only so long, however hard it is swung.
 */
export const TRAIL_MOST = { x: 0.16, y: 0.1, turn: 0.6 } as const;
/** How much quicker its head is while it copies a face, and its arms. Slower than this and it is always a moment behind. */
const COPY_QUICK = 2.2;
const COPY_LIMBS = 1.25;
/** How much quicker all of it is in a move with a quick beat (`brisk`). */
const BRISK = 1.9;
/** The furthest a foot goes from its place, and the whole figure from the middle, in block units. */
const STEP_MOST = 1;
export const GLIDE_MOST = 0.45;
/** The whole turns in an angle, in radians: what of it can go without anyone seeing. */
const wholeTurns = (angle: number): number => Math.round(angle / (Math.PI * 2)) * Math.PI * 2;
/** Lids that hang lift this far of the way open for someone: a pointer, a talk, or Lens asking for them. */
const LIDS_LIFT = 0.65;
/** A chest full of air is this much wider than one of its own breaths makes it. */
const FULL = 4;

/** Its pose while it does something together with the person, asked for in every step. `calm`: nothing loops. */
export type Joined = (calm: boolean) => PoseDelta;

/**
 * One of its own moves, by its id, one that goes on for longer, one the person taught it, or getting up from
 * where it sits. By its id it stays seated, and with a hand up it waits for the person's.
 */
export type Playable = MoveId | "stand" | LongMove | TaughtMove;
const isLong = (move: Playable): move is LongMove => typeof move !== "string" && "move" in move;
const isTaught = (move: Playable): move is TaughtMove => typeof move !== "string" && !isLong(move);
/** How an arm is held before a move has it. */
interface Holding {
  from: ArmTo;
  /** How much of a move it joins in, and how firm its hand is on it (0…1). */
  joins: number;
  firm: number;
}

interface Clip {
  move: Playable;
  start: number;
  /** How quickly it plays: its temper's, when it began. One it was taught keeps the pace it was shown at. */
  tempo: number;
  /** When it was told to stop: it eases out from there. */
  ends?: number;
  /** The one it runs on from. */
  from?: Clip;
  /** It holds up a hand, and waits: when the person's came, or when it gave up. */
  hand?: { met?: number; over?: number };
}
/** Told to stop, it is standing still this much later. */
const STILL_S = 0.35;
/** A move in a row begins this much before the one ahead of it is over, so one runs into the next. */
const RUNS_ON_S = 0.5;
/** Put down on its seat it is there so many times sooner than when it sits down by itself. */
const PUT_DOWN = 3.5;
/** This far of the way up from its seat it is steady enough to go on. */
const ON_ITS_FEET = 0.75;
/** What a move takes in a row of them. It is down, or up, before the next one runs on from it. */
const secondsOf = (move: Playable): number =>
  move === "sit" ? SIT_S + RUNS_ON_S : move === "stand" ? UP_S + RUNS_ON_S : typeof move === "string" ? moveById(move).seconds : isLong(move) ? move.seconds : TAUGHT_SECONDS;
const sampleOf = (move: Playable, t: number, handFull: boolean): PoseDelta =>
  move === "stand" ? noDelta() : typeof move === "string" ? sampleMove(move, t, undefined, handFull) : isLong(move) ? sampleMove(move.move, t, move.seconds, handFull) : sampleTaught(move, t);
const idOf = (move: Playable): string => (typeof move === "string" ? move : isLong(move) ? move.move : `taught ${move.id}`);
const isSame = (a: Playable, b: Playable): boolean => idOf(a) === idOf(b);
const isBlink = (move: Playable): boolean => move === "blink" || move === "blinkTwice";
/** Moves that need all of its body, so two of them are never played at once. */
const isWhole = (move: Playable): boolean => isTaught(move) || (move !== "stand" && ["body", "dances"].includes(moveById(isLong(move) ? move.move : move).group));
/** How it sits, and gets up: a state, not a clip (`sit`). */
const sitsDown = (move: Playable): boolean => idOf(move) === "sit";
/** Moves it gets up for. The rest go on top of how it sits. */
const IN_ITS_SEAT: ReadonlySet<string> = new Set<MoveId>(["sit", "cheer", "bow", "stretch"]);
const needsLegs = (move: Playable): boolean => isWhole(move) && !isTaught(move) && !IN_ITS_SEAT.has(idOf(move));
/** The same move by itself, from start to end: it gets up again, and waits for nobody's hand. */
export const byItself = (move: Playable): Playable => (typeof move === "string" && (move === "sit" || isFive(move)) ? { move, seconds: moveById(move).seconds } : move);
/** Moves it can't make while it does something together with the person. */
const takesAll = (move: Playable): boolean => move === "sleep" || isWhole(move);
/** How far a layer moves an arm: its two joints added up, in radians. */
const takes = (d: PoseDelta, side: "L" | "R"): number =>
  side === "L" ? Math.sqrt(d.armL ** 2 + d.armOnL ** 2) + Math.sqrt(d.foreL ** 2 + d.foreOnL ** 2) : Math.sqrt(d.armR ** 2 + d.armOnR ** 2) + Math.sqrt(d.foreR ** 2 + d.foreOnR ** 2);
/** Moves that do something with an arm. The next one of those takes over from it. */
const WITH_ARMS = new Set<string>(MOVES.filter((m) => ["L", "R"].some((side) => takes(sampleMove(m.id, m.best), side as "L" | "R") > ARM_TAKEN)).map((m) => m.id));
const usesArms = (move: Playable): boolean => isTaught(move) || WITH_ARMS.has(idOf(move));

/** Something it has thrown is in the air, 0…1 of the way: the hand sends it up and dips as it lands, and the eyes go with it. */
const tossing = (k: number): PoseDelta => {
  const high = 4 * k * (1 - k), dip = 1 - smooth(0, 0.16, Math.min(k, 1 - k));
  return { ...noDelta(), armL: 0.2 * high, foreL: -0.8 * dip, smile: 0.3, wide: 0.05, look: { x: -0.85, y: mix(-0.15, 0.95, high) }, lookWeight: 0.95 };
};

const startPose = (): BuddyPose => ({
  yaw: 0, pitch: 0, roll: 0, lift: 0, lean: 0, eyeX: 0, eyeY: 0, blinkL: 0, blinkR: 0, smile: 0, squint: 0,
  eyeScale: 1, glow: DEFAULT_RIG.glow, glowWidth: DEFAULT_RIG.glowWidth, bodyShift: 0, bodyTurn: 0, breath: 0,
  armL: REST_ARM, armOnL: 0, foreL: REST_FORE, foreOnL: 0, armR: REST_ARM, armOnR: 0, foreR: REST_FORE, foreOnR: 0,
  wristL: 0, wristOnL: 0, twistL: 0, wristR: 0, wristOnR: 0, twistR: 0, curlL: 0, curlR: 0, fingerL: 0, fingerR: 0, thumbL: 0, thumbR: 0, hop: 0, sway: 0, hips: 0, shrugL: 0, shrugR: 0, crouch: 0,
  stepOutL: 0, stepUpL: 0, stepOnL: 0, toeL: 0, stepOutR: 0, stepUpR: 0, stepOnR: 0, toeR: 0, knees: 0, ahead: 0, sink: 0, flip: 0, glide: 0, aloft: 0, edge: 0,
  cloud: 0, energy: 0.6, iris: 0, presence: 0, grow: 1, face: 1, inner: 0, mouth: 0,
  trailX: 0, trailY: 0, trailYaw: 0, trailTurn: 0, trailHandX: 0, trailHandY: 0, tossUp: 0, tossTurn: 0, time: 0,
});

export class BuddyEngine {
  /** The live inputs under "More options". Change any field at any time. */
  rig: BuddyRig = { ...DEFAULT_RIG };
  /**
   * How far the person has turned the figure by hand: `x` to the side and `y` up, in radians. It is
   * added to wherever the Buddy is looking, and stays until it is set back to nothing.
   */
  turn: Vec2 = { x: 0, y: 0 };
  /** Turns it slowly round by itself, in radians a second (the studio's turn key); 0 holds it still. */
  spin = 0;
  /** Windows "Animation effects" off, or Lens's reduced motion: poses still change, nothing loops. */
  calm = false;
  /** How the left arm is held while its hand has something in it (src/buddy/wear.ts), or null. */
  hold: Hold | null = null;
  /** How it carries itself (temper.ts). Change it at any time: it eases over. */
  temper: BuddyTemper = "calm";
  /** A brain is connecting: the Buddy shows it loading (states.ts). */
  connecting = false;

  private _level: BuddyLevel = "passive";
  private _asleep = false;
  private _magic: MagicState = "idle";
  private _attention: AttentionSource = "idle";
  private _talk: TalkPhase = "idle";
  private talkAt = 0;
  private wordAt = -Infinity;
  /** How loud its voice is, told ahead of time, and since when. */
  private loud: (Loudness & { at: number }) | null = null;
  private _here = false;
  private _pose = startPose();
  /** The state someone is holding it in (the studio's tester), or null to follow what is going on. */
  private held: BuddyState | null = null;
  private heldAt = 0;
  private _state: BuddyState = "idle";
  private stateAt = 0;
  private enterAt = -Infinity;

  private time = 0;
  private clips: Clip[] = [];
  private target: Vec2 | null = null;
  private targetAt = 0;
  private lastLook: Vec2 = { x: 0, y: 0 };
  private asleepAt = 0;
  private magicAt = 0;
  private magicHeard = 0;
  private heard: PoseDelta | null = null;
  private copied: PoseDelta | null = null;
  private copiesFace = false;
  private asked: PoseDelta | null = null;
  private shared: { pose: Joined; left?: () => void } | null = null;
  /** What it was told to sit on, and until when. How it sits this moment: on what, how far down it is (0…1), and since when it has been there. */
  private _seated: Seat | null = null;
  private sitsTill = Infinity;
  private sitsQuick = 1;
  private readonly seat = { on: "floor" as Seat, k: 0, at: 0 };
  /** What of a high five the last step showed (`offers`, `fives`). */
  private five: { offers: Five | null; fives: boolean } = { offers: null, fives: false };
  /** A hand on its head: when it was last there, since when, and where on it (−1…1 across). */
  private petAt = -Infinity;
  private petSince = 0;
  private petSide = 0;
  private dart: Vec2 = { x: 0, y: 0 };
  private nextBlink = 1.6;
  private nextDart = 0.9;
  private nextWhim = 0;
  private _around: Around = NOTHING_AROUND;
  /** How much longer the party hat stays on, and when it was put on (ms, by `clock`). */
  private partyLeft = 0;
  private partyAt = 0;
  /** Where it is in a breath, in radians: kept, so a breath never jumps when its length changes. */
  private breathing = 0;
  /** What it is holding up, since when, and when what it threw is back in its hand. */
  private _prop = "";
  private propAt = 0;
  private landsAt = -Infinity;
  private readonly rand: () => number;
  private readonly clock: () => number;
  private readonly listeners = new Set<() => void>();
  private _version = 0;

  private readonly s = {
    eyeX: new Spring(), eyeY: new Spring(), yaw: new Spring(), pitch: new Spring(), roll: new Spring(),
    lift: new Spring(), lean: new Spring(), body: new Spring(), smile: new Spring(), squint: new Spring(),
    eyeScale: new Spring(1), glow: new Spring(DEFAULT_RIG.glow), energy: new Spring(0.6), iris: new Spring(),
    presence: new Spring(), turnX: new Spring(), turnY: new Spring(), face: new Spring(1), inner: new Spring(), mouth: new Spring(),
    armL: new Spring(REST_ARM), foreL: new Spring(REST_FORE), armR: new Spring(REST_ARM), foreR: new Spring(REST_FORE),
    armOnL: new Spring(), foreOnL: new Spring(), armOnR: new Spring(), foreOnR: new Spring(), sway: new Spring(), hips: new Spring(), stands: new Spring(), shrugL: new Spring(), shrugR: new Spring(), crouch: new Spring(), lids: new Spring(), pet: new Spring(),
    curlL: new Spring(), curlR: new Spring(), fingerL: new Spring(), fingerR: new Spring(), thumbL: new Spring(), thumbR: new Spring(),
    stepOutL: new Spring(), stepUpL: new Spring(), stepOnL: new Spring(), toeL: new Spring(), stepOutR: new Spring(), stepUpR: new Spring(), stepOnR: new Spring(), toeR: new Spring(),
    knees: new Spring(), ahead: new Spring(), sink: new Spring(), turned: new Spring(), over: new Spring(), glide: new Spring(),
    // Its own breathing, and the air of the breath it takes together with someone.
    own: new Spring(1), air: new Spring(),
    // Where the loose end of what hangs on it is.
    looseX: new Spring(), looseY: new Spring(), looseYaw: new Spring(), looseTurn: new Spring(), looseHandX: new Spring(), looseHandY: new Spring(),
  };
  private readonly body = newBodyRig();
  /** Its hands come after its arms (wrist.ts): which way an arm's two bones point, and where its thumb would be. */
  private readonly wrists = { L: new Wrist(), R: new Wrist() };
  private readonly bones = new Float64Array(6);
  private readonly forearm = this.bones.subarray(3);
  private readonly thumb = new Float64Array(3);
  /** What hangs on it hangs still when it is first seen. */
  private hung = false;
  /** Which foot its weight is on while it stands there (−1 the one on the left of the screen, 1 the other, 0 both), and until when. */
  private stands = 0;
  private standsTill = 7;
  private readonly shifts: () => number;
  /** What it shows of what Lens is doing and of the talk, and what it showed until that changed, and when it did. */
  private doing = { what: "", is: noDelta(), before: noDelta(), at: -Infinity };

  /** `seed` replays the idle life; `clock` (ms) is the wall clock a stuck "thinking" is measured against. */
  constructor(opts: { seed?: number; clock?: () => number } = {}) {
    this.rand = seeded(opts.seed ?? 0x1e45);
    this.shifts = seeded((opts.seed ?? 0x1e45) + 1);
    this.clock = opts.clock ?? (() => Date.now());
    this.nextWhim = this.between(8, 14);
  }

  // ── What the UI reads ────────────────────────────────────────────────────────────────────────

  get pose(): Readonly<BuddyPose> {
    return this._pose;
  }
  get level(): BuddyLevel {
    return this._level;
  }
  get asleep(): boolean {
    return this._asleep;
  }
  /** What Lens is doing, as the Buddy is showing it. */
  get magic(): MagicState {
    return this._magic;
  }
  get attention(): AttentionSource {
    return this._attention;
  }
  /** Where a conversation is, as the Buddy is showing it. */
  get talk(): TalkPhase {
    return this._talk;
  }
  /** What else is going on, for what follows Lens on it. The same object until something changes. */
  get around(): Around {
    return this._around;
  }
  /** What it holds up for a moment (wear.ts `PROPS`), or "". */
  get prop(): string {
    return this._prop;
  }
  /** It is doing something together with the person (`join`). */
  get joined(): boolean {
    return this.shared !== null;
  }
  /** What it sits on, or null: it stands. For something that takes its legs it may be up for a moment all the same. */
  get seated(): Seat | null {
    return this._seated;
  }
  /** How much lower its head is for that right now, in block units. On the way down that is where it has got to. */
  get lower(): number {
    return Math.max(0, Math.min(seatDrop(this.seat.on, this.seat.k), this._pose.sink));
  }
  /** The hand it holds up for the person's to meet, or null. They meet when it is asked for the same again. */
  get offers(): Five | null {
    return (this.waiting?.move as Five | undefined) ?? null;
  }
  /** One of its hands is busy with the person's, from going up until it hangs again. */
  get fives(): boolean {
    return this.clips.some((c) => isFive(idOf(c.move)) && this.time >= c.start);
  }
  /** It is in a move that takes all of it, or about to be. */
  get whole(): boolean {
    return this.clips.some((c) => isWhole(c.move) && c.ends === undefined);
  }
  /** Which state shows now: loading, idle, searching or its entrance (states.ts). */
  get state(): BuddyState {
    return this._state;
  }
  /** The state it is being held in, or null when it follows what is going on. */
  get holding(): BuddyState | null {
    return this.held;
  }
  /** Goes up whenever something the UI shows has changed (asleep, the mood, the level). */
  get version(): number {
    return this._version;
  }
  /** Nothing is going on: it breathes, blinks and looks about. Fewer pictures of that look the same. */
  get resting(): boolean {
    const quiet = this._attention === "idle" && this._talk === "idle" && this._magic === "idle" && !this._prop && !this.petted;
    const left = !this.heard && !this.copied && !this.asked && !this.shared && !this.spin, still = this.seat.k === 0 || this.seat.k === 1;
    return quiet && left && still && this._pose.presence > 0.999 && this.clips.every((c) => isBlink(c.move));
  }
  isPlaying(move: Playable): boolean {
    return this.clips.some((c) => isSame(c.move, move) && this.time >= c.start);
  }

  /** Tells the UI when asleep, the mood or the level changes. Returns the way to stop listening. */
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  // ── What the UI and Lens tell it ─────────────────────────────────────────────────────────────

  set level(next: BuddyLevel) {
    if (next === this._level) return;
    this._level = next;
    const whim = LEVEL_FEEL[next].whim;
    if (whim) this.nextWhim = this.time + this.between(whim[0], whim[1]);
    this.changed();
  }

  /**
   * Plays a move, and any others one after the other behind it. Sleep toggles, and at the end of a row
   * it goes to sleep. Any other move wakes a sleeping Buddy instead of playing over it. One that needs
   * the whole of it ends what it was doing together with the person. It can wave in the middle of that.
   * Sitting down it stays seated, and gets up for a move that needs its legs. A hand it holds up is the
   * person's to meet, which the same move again does.
   */
  perform(move: Playable, ...then: readonly Playable[]): void {
    if (this.shared && [move, ...then].some(takesAll)) this.leaves();
    if (move === "sleep") {
      if (this._asleep) this.wake();
      else this.sleep();
      return;
    }
    if (this._asleep) {
      this.wake();
      return;
    }
    const { waiting } = this;
    if (waiting && waiting.move === move) {
      waiting.hand = { met: this.time };
      this.row(then, AFTER_S - RUNS_ON_S, waiting);
      return;
    }
    // Asking again for a move that is playing starts it over; it never stacks on itself. What was
    // still to come makes way.
    this.clips = this.clips.filter((c) => !isSame(c.move, move) && (c.start <= this.time || c.move === "blinkTwice"));
    // One that needs the whole body takes over from another that does, and one that uses an arm from a
    // gesture. A wave goes with a dance. One that is upside down lands first.
    let after = 0, from: Clip | undefined;
    for (const c of this.clips) {
      if (isWhole(move) && idOf(c.move) === "backflip") after = Math.max(after, c.start + (secondsOf(c.move) - RUNS_ON_S) / c.tempo - this.time);
      else if (isWhole(c.move) ? isWhole(move) : usesArms(move) && usesArms(c.move)) c.ends ??= this.time + STILL_S;
      else continue;
      from = c;
    }
    this.row([move, ...then], after, from);
  }
  /** Plays moves one after the other, from `after` seconds from now on. Only the last of them can wait for a hand. */
  private row(moves: readonly Playable[], after: number, from?: Clip): void {
    let sits = this._seated !== null;
    for (const [i, next] of moves.entries()) {
      if (from && i) after += (secondsOf(from.move) - (next === "sleep" ? 0 : RUNS_ON_S)) / from.tempo;
      if (sits && needsLegs(next)) {
        from = this.play("stand", after, from);
        after += (UP_S * ON_ITS_FEET) / from.tempo;
      }
      const waits = i === moves.length - 1 && typeof next === "string" && isFive(next);
      from = this.play(waits || next === "sit" ? next : byItself(next), after, from);
      if (waits) from.hand = {};
      sits = next === "sit" || (sits && next !== "stand" && !needsLegs(next) && !sitsDown(next));
    }
  }

  /**
   * Sits down, for so long or until it is told to get up (null). What it was doing together with the person is over.
   * `quick`: it is put there, and only has to let go.
   */
  sit(on: Seat | null, seconds = Infinity, quick = false): void {
    this.sitsTill = this.time + seconds;
    if (on === this._seated) return;
    if (on) this.leaves();
    this._seated = on;
    this.sitsQuick = quick ? PUT_DOWN : 1;
    this.changed();
  }

  /** It is about to go somewhere on its own feet: awake, up, and done with what took all of it. A wave goes on. */
  setOff(): void {
    this.leaves();
    if (this._asleep) this.wake();
    this.sit(null);
    this.clips = this.clips.filter((c) => c.start <= this.time || !isWhole(c.move));
    for (const c of this.clips) if (isWhole(c.move) && idOf(c.move) !== "backflip") c.ends ??= this.time + STILL_S;
  }

  /**
   * A move of its own accord, to something that happens: a tap on its head, new clothes, a timer that
   * rings. It never leaves the person for one, in the middle of something they do together, and it
   * doesn't get up for one.
   */
  react(move: Playable): void {
    if (this.shared && takesAll(move)) return;
    this.perform(this._seated && needsLegs(move) ? (move === "jump" ? "cheer" : "smile") : move);
  }

  /** Stops what it is doing: what was still to come is dropped, and the move it is in eases out. One that is upside down lands first. */
  still(): void {
    this.clips = this.clips.filter((c) => c.start <= this.time);
    for (const c of this.clips) if (!isBlink(c.move) && idOf(c.move) !== "backflip") c.ends ??= this.time + STILL_S;
  }

  /**
   * Holds something up for a while (wear.ts `PROPS`), or puts it away with "". A coin or a die is
   * thrown in the air first: returns how long that takes, in ms, as nobody knows how it falls until
   * then. With motion reduced it is simply there.
   */
  holdUp(id: string): number {
    const up = propById(id);
    if (!up && !this._prop) return 0;
    if (up) this.leaves();
    if (up && this._asleep) this.wake();
    this._prop = up?.id ?? "";
    this.propAt = this.time;
    const air = up?.toss && !this.calm ? WIND_UP_S + TOSS_S : 0;
    this.landsAt = this.time + air;
    this.changed();
    return air * 1000;
  }

  /**
   * Its body goes along with the person: breathing together, or stretching (talk/together.ts). `pose` is
   * asked for in every step, and nothing but a small move goes over that. What it holds is put away for
   * as long, and it stays awake. Asked for a move that needs all of it, it is over, and `left` is
   * called. Null: it is on its own again.
   */
  join(pose: Joined | null, left?: () => void): void {
    if (!pose) {
      if (!this.shared) return;
      this.shared = null;
      this.changed();
      return;
    }
    this.leaves();
    if (this._asleep) this.wake();
    this.still();
    this.shared = { pose, left };
    this.changed();
  }
  /** It does something else from here on. */
  private leaves(): void {
    const { shared: was } = this;
    if (!was) return;
    this.shared = null;
    this.changed();
    was.left?.();
  }

  /**
   * Gives the Buddy somewhere to look: −1…1 on both axes around its head, +y up. Pass null to let go.
   * A pointer is ignored while Resting; the look pad never is.
   */
  attend(point: Vec2 | null, source: Exclude<AttentionSource, "idle">): void {
    if (!point) {
      if (source === this._attention) {
        this.target = null;
        this._attention = "idle";
      }
      return;
    }
    if (source === "pointer") {
      if (!LEVEL_FEEL[this._level].followsPointer) return;
      // A hand on the look pad outranks a pointer passing by.
      if (this._attention === "pad") return;
      // A sleeping Buddy doesn't wake because the pointer crossed it; a click or a move does that.
      if (this._asleep) return;
    } else if (this._asleep) {
      this.wake();
    }
    this.target = { x: clamp(point.x, -1.2, 1.2), y: clamp(point.y, -1.2, 1.2) };
    this.targetAt = this.time;
    this._attention = source;
  }

  /**
   * Shows what Lens is doing (src/pets/life/magicLink.ts turns Lens's events into these states).
   * Decorative only: nothing here slows or gates Lens. A Buddy that is asleep wakes when Lens needs you.
   */
  setMagic(state: MagicState): void {
    this.magicHeard = this.clock();
    // Hearing the same state again keeps it alive; it doesn't start the pose over.
    if (state === this._magic && state !== "done" && state !== "error") return;
    this._magic = state;
    this.magicAt = this.time;
    if (state === "waiting" && this._asleep) this.wake();
    this.changed();
  }

  /** Tells it what else is going on (src/buddy/useLensDoing.ts): what follows Lens on it goes by this. */
  notice(news: Partial<Omit<Around, "party">>): void {
    this.know(news);
  }
  private know(news: Partial<Around>): void {
    const next = { ...this._around, ...news };
    if ((Object.keys(next) as (keyof Around)[]).every((k) => next[k] === this._around[k])) return;
    this._around = next;
    this.changed();
  }

  /**
   * Something long has just gone well. The party hat goes on, where the head follows Lens, for a
   * while of being seen in it: asleep, or not on the screen, it waits. Lively, it cheers as well,
   * unless it should be `still`.
   */
  celebrate(still = false): void {
    this.partyLeft = PARTY_S;
    this.partyAt = this.clock();
    this.know({ party: true });
    if (!still && LEVEL_FEEL[this._level].whim && !this.calm && !this._asleep && this._talk === "idle") this.react("cheer");
  }

  /** What the voice asks for right now (src/buddy/voice.ts), or null when nobody is listening. */
  hear(delta: PoseDelta | null): void {
    this.heard = delta;
  }

  /**
   * What the camera sees the person doing (src/buddy/mirror.ts), or null when nobody is being copied.
   * The Buddy copies it under its own moves, so a cheer still plays and the copying picks up after it.
   * With their `face` in it, it keeps up with them and blinks when they do, not by itself.
   */
  mirror(delta: PoseDelta | null, face = false): void {
    if (delta && this._asleep) this.wake();
    this.copied = delta;
    this.copiesFace = delta !== null && face;
  }

  /**
   * What standing on the desktop asks of its body (src/buddy/deskLife.ts): pointing, moving to music,
   * being carried. null when it asks nothing. Over what Lens is doing, under a move asked for.
   */
  desk(delta: PoseDelta | null): void {
    this.asked = delta;
  }

  /**
   * A hand is stroking its head, `side` of its middle (−1…1 across). Told again for as long as it
   * goes on; it ends by itself. A sleeping Buddy sleeps on, and smiles.
   */
  pet(side: number): void {
    if (!this.petted) this.petSince = this.time;
    this.petAt = this.time;
    this.petSide = clamp(side, -1, 1);
  }
  /** Whether a hand is on its head. */
  get petted(): boolean {
    return this.time - this.petAt < PET_LAPSE_S;
  }

  /** Falls asleep, or wakes up. Doing either twice changes nothing. With someone, it stays awake. */
  nap(on: boolean): void {
    if (on === this._asleep || (on && this.shared)) return;
    if (on) this.sleep();
    else this.wake();
  }

  /**
   * Shows where a conversation is: listening, thinking of an answer, or saying it. Decorative, like
   * `setMagic`: the conversation itself runs somewhere else (src/buddy/talk). A sleeping Buddy wakes
   * when it is spoken to.
   */
  setTalk(phase: TalkPhase): void {
    if (phase === this._talk) return;
    this._talk = phase;
    this.talkAt = this.time;
    this.wordAt = -Infinity;
    if (phase !== "speaking") this.loud = null;
    if (phase !== "idle" && this._asleep) this.wake();
    this.changed();
  }

  /** Lens's voice has started another word: the Buddy moves with it. */
  word(): void {
    this.wordAt = this.time;
  }

  /** How loud its voice is from now on (src/voice/loudness.ts). Its mouth opens with it, and not only with each word. */
  sound(sound: Loudness): void {
    this.loud = { ...sound, at: this.time };
  }

  /**
   * Rises into the frame and comes into focus. Arriving from out of sight it makes its entrance:
   * small and low, it grows into place, a touch past it, and settles (states.ts).
   */
  enter(): void {
    if (!this._here && this._pose.presence < 0.5) this.enterAt = this.time;
    this._here = true;
  }
  /** Makes its entrance again from the start, from out of sight. */
  replayEnter(): void {
    this.s.presence.set(0);
    this._pose.presence = 0;
    this._here = true;
    this.enterAt = this.time;
  }
  /**
   * Holds it in a state to look at (the studio's tester), or null to let it follow what is going on
   * again. Holding "enter" plays the entrance, and then it is idle.
   */
  show(state: BuddyState | null): void {
    this.held = state;
    this.heldAt = this.time;
    if (state === "enter") this.replayEnter();
    this.changed();
  }
  /** Sinks back out. */
  leave(): void {
    this._here = false;
  }
  /** In place at once, for a still picture or reduced motion. */
  settle(): void {
    this._here = true;
    this.s.presence.set(1);
    this._pose.presence = 1;
    this.enterAt = -Infinity;
  }

  /** How far its mouth is open while it speaks. */
  private saying(now: number): number {
    const loud = this.loud && loudAt(this.loud, (now - this.loud.at) * 1000);
    return loud === null ? mouthOpen(now - this.wordAt) : mouthFor(loud);
  }

  // ── One frame ────────────────────────────────────────────────────────────────────────────────

  step(rawDt: number): Readonly<BuddyPose> {
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0, 0, MAX_STEP_S);
    this.time += dt;
    const now = this.time;
    const feel = LEVEL_FEEL[this._level];
    const temper = TEMPER_FEEL[this.temper];
    const motion = this.calm ? Math.min(feel.motion, 0.3) : feel.motion;

    // A pointer that went quiet is let go. The look pad holds until the hand lifts.
    if (this._attention === "pointer" && now - this.targetAt > POINTER_LAPSE_S) {
      this.target = null;
      this._attention = "idle";
    }

    // One-shot moods end by themselves, and a "thinking" or "working" nobody has confirmed for a
    // minute is a stuck stream, not a busy Lens. "Needs your OK" never times out: it needs a person.
    const oneShotOver = (this._magic === "done" || this._magic === "error") && now - this.magicAt >= MOOD_SECONDS[this._magic];
    const stuck = (this._magic === "thinking" || this._magic === "acting") && this.clock() - this.magicHeard > MAGIC_STALE_MS;
    if (oneShotOver || stuck) {
      this._magic = "idle";
      this.changed();
    }

    if (this._around.party) {
      if (!this._asleep) this.partyLeft -= dt;
      if (this.partyLeft <= 0 || this.clock() - this.partyAt > PARTY_STALE_MS) this.know({ party: false });
    }

    if (this._prop && now - this.propAt > PROP_S) this.holdUp("");
    const flying = now < this.landsAt;
    const air = flying ? clamp((now - this.propAt - WIND_UP_S) / TOSS_S, 0, 1) : 0;

    this.idleLife(now, feel, temper, motion);

    // Which state shows. An entrance someone asked to see ends in idle.
    const entering = !this.calm && now - this.enterAt < ENTER_SECONDS;
    if (this.held === "enter" && now - this.heldAt >= ENTER_SECONDS) {
      this.held = "idle";
      this.changed();
    }
    // While something it threw is in the air it watches that, and looks for nothing else.
    const { shared: joined } = this;
    const state = this.held ?? (joined ? "idle" : stateFor({ connecting: this.connecting, talk: flying ? "idle" : this._talk, magic: this._magic, entering }));
    if (state !== this._state) {
      this._state = state;
      this.stateAt = now;
      this.changed();
    }

    // A hand on its head shows while nothing else is going on, and makes room for a move. After a
    // long while of it, its temper has an answer.
    const stroking = this.petted && this._talk === "idle" && (this._magic === "idle" || this._magic === "done");
    if (stroking && !this._asleep && !joined && now - this.petSince > PET_LONG_S) {
      this.petSince = now;
      if (temper.petted === "sleep") this.sleep();
      else if (temper.petted) this.play(temper.petted);
    }
    const moving = this.clips.some((c) => !isBlink(c.move));
    // One it was taught is the whole of the person at that moment, so it takes the place of copying them now.
    const taught = this.clips.some((c) => isTaught(c.move) && now >= c.start);
    const petted = this.s.pet.step(stroking ? (moving ? 0.25 : 1) : 0, dt, stroking ? 6 : 2.4);

    // Everything that is asking for something, layered from the quietest up: the voice, what Lens
    // is doing, the talk, a hand on its head, then each move in the order it was asked for. Heads and eyes add up. An
    // arm does not: a layer that uses an arm takes it from the layers under it, so a wave during
    // "thinking" is a wave, and the hand goes back to the chin when the wave is over.
    const into = (c: Clip): number => (now - c.start) * c.tempo;
    if (this.clips.some((c) => c.move === "sleep" && now >= c.start)) this.sleep();
    // Sitting down and getting up are no clips but how it is from then on.
    for (const { move, start, tempo } of this.clips) {
      if (now >= start && move === "stand") this.sit(null);
      else if (now >= start && sitsDown(move)) this.sit("floor", isLong(move) ? (move.seconds - UP_S) / tempo : Infinity);
    }
    if (now >= this.sitsTill) this.sit(null);
    const isOver = (c: Clip): boolean => {
      if (now < c.start) return false;
      if (sitsDown(c.move) || c.move === "stand" || now >= (c.ends ?? Infinity)) return true;
      const { hand } = c;
      // Nobody came.
      if (hand && !hand.met && !hand.over && now - c.start > WAITS_S) hand.over = now;
      return hand ? now - (hand.met ?? now) >= AFTER_S || now - (hand.over ?? now) >= GIVES_UP_S : into(c) >= secondsOf(c.move);
    };
    this.clips = this.clips.filter((c) => !isOver(c));
    const { offers, fives, five } = this;
    if (offers !== five.offers || fives !== five.fives) {
      this.five = { offers, fives };
      this.changed();
    }

    // Down to its seat, and up for as long as it needs its legs. From another seat it gets up first.
    const { seat } = this;
    const wants = joined || (this.asked?.upright ?? 0) > 0.5 ? null : this._seated;
    if (wants && seat.k === 0) Object.assign(seat, { on: wants, at: now });
    seat.k = clamp(seat.k + (wants === seat.on ? this.sitsQuick * temper.tempo * dt / SIT_S : -temper.tempo * dt / UP_S), 0, 1);
    const sat = smooth(0, 0.35, seat.k);
    const d = noDelta();
    const lay = (under: PoseDelta, over: PoseDelta): PoseDelta => {
      yieldArms(under, over);
      return addDelta(under, over);
    };
    const layer = (over: PoseDelta): PoseDelta => lay(d, offItsFeet(over, sat));
    sitting(d, seat.on, seat.k, now - seat.at);
    if (this._asleep) {
      layer(sleeping(now - this.asleepAt));
      layer(stroked(this.petSide, 0.5 * petted));
    } else if (joined) {
      layer(joined.pose(this.calm));
      layer(stroked(this.petSide, 0.5 * petted));
    } else {
      // A Resting Buddy keeps its hands down: its eyes and head still say what is going on.
      const gesture = this._level === "resting" ? 0 : 1;
      if (this.heard) layer(scaled(this.heard, motion, gesture));
      // Copying is asked for by the person, so it is never toned down by how lively the Buddy is.
      if (this.copied && !taught) layer(this.copied);
      // While it thinks of an answer it shows Lens's own thinking, unless Lens is already showing
      // something. Searching, it keeps the thinking in its eyes and leaves its hands down: a hand
      // can't stay on the chin while the head looks around.
      const thinks = this._talk === "thinking" && this._magic === "idle" && !flying;
      const hands = state === "searching" && thinks ? 0 : gesture;
      const doing = scaled(thinks ? mood("thinking", now - this.talkAt) : mood(this._magic, now - this.magicAt), 1, hands);
      if (this._talk === "listening" || this._talk === "speaking") {
        lay(doing, scaled(talking(this._talk, now - this.talkAt, now - this.wordAt), Math.max(motion, 0.5), gesture));
      }
      lay(doing, stateLayer(state, now - this.stateAt, this.calm));
      // What it did before that goes as this comes: the hand at its chin opens as it starts to speak.
      const what = `${state} ${this._magic} ${this._talk}`;
      if (what !== this.doing.what) this.doing = { ...this.doing, what, before: this.doing.is, at: now };
      this.doing.is = { ...doing };
      if (now - this.doing.at < STILL_S) addDelta(doing, eased(this.doing.before, 1 - smooth(0, STILL_S, now - this.doing.at)));
      layer(doing);
      if (this.asked) layer(this.asked);
      layer(stroked(this.petSide, petted));
      if (flying) layer(tossing(air));
    }
    // Moves that run on from one another add up: its arms go straight from one to the next, and not by way of its sides.
    const rows = new Map<Clip, PoseDelta>();
    for (const c of this.clips) {
      const { hand } = c, since = (at?: number): number | null => (at === undefined ? null : now - at);
      const all = hand ? fiving(c.move as Five, into(c), since(hand.met), since(hand.over), this.calm) : sampleOf(c.move, into(c), this.hold !== null), one = c.ends ? eased(all, smooth(0, STILL_S, c.ends - now)) : all, row = c.from && rows.get(c.from);
      rows.set(c, row ? addDelta(row, one) : one);
    }
    for (const row of new Set(rows.values())) layer(row);

    // Where to look: what has its attention, or a slow wander of its own. With someone, at them.
    const wander = this.calm || this._asleep || joined ? { x: 0, y: 0 } : this.wander(now * temper.pace, motion * temper.roam);
    let look = (joined ? null : this.target) ?? wander;
    if (d.look) look = { x: mix(look.x, d.look.x, d.lookWeight), y: mix(look.y, d.look.y, d.lookWeight) };
    if (!this._asleep && !this.copiesFace && Math.hypot(look.x - this.lastLook.x, look.y - this.lastLook.y) > GAZE_JUMP) {
      this.play("blink");
    }
    this.lastLook = look;

    const darting = this.target || d.lookWeight > 0.5 ? 0.3 : 1;
    const eyeX = clamp(0.9 * look.x + this.dart.x * darting, -1, 1);
    const eyeY = clamp(0.9 * look.y + this.dart.y * darting, -1, 1);
    this.breathing += (dt * Math.PI * 2) / (this._asleep ? 5.6 : temper.breath);
    const breath = Math.sin(this.breathing) * (this.calm ? 0 : Math.max(motion, 0.5)) * this.s.own.step(1 - clamp(d.paced, 0, 1), dt, 5);

    // Eyes lead, the head follows, the shoulders trail: one target, three speeds.
    // Its temper makes all of it quicker or slower. What it copies from the person keeps their pace.
    const s = this.s;
    const p = this._pose;
    const beat = 1 + BRISK * clamp(d.brisk, 0, 1);
    const quick = (this.copiesFace ? COPY_QUICK : this.copied || joined ? 1 : temper.quick) * beat;
    /** A part on its way to where it is told to be, or there at once, by as much as it has to be. */
    const sure = clamp(d.sure, 0, 1);
    const goesTo = (part: keyof typeof s, to: number, omega: number): number => {
      const at = s[part].step(to, dt, omega);
      if (sure) s[part].set(mix(at, to, sure));
      return s[part].value;
    };
    p.eyeX = s.eyeX.step(eyeX, dt, 17 * mix(1, quick, 0.5));
    p.eyeY = s.eyeY.step(eyeY, dt, 17 * mix(1, quick, 0.5));
    // A turn by hand is sprung by itself, so the figure follows the drag closely and still lands softly.
    // Across it turns all the way round; up and down only a little.
    if (this.spin) this.turn = { x: this.turn.x + this.spin * dt, y: this.turn.y };
    // A move that has turned it once round has it back where it began, and what hangs on it too.
    // Turning round and going over are left out with motion reduced. A stretch that shows from the side is
    // still seen from there, and so is a fist it holds out.
    const round = this.calm && !joined && !this.fives ? 0 : d.turn, over = this.calm ? 0 : d.flip;
    const whole = wholeTurns(s.turned.value - round);
    if (whole) for (const one of [s.turned, s.looseTurn, s.looseYaw]) one.value -= whole;
    s.over.value -= wholeTurns(s.over.value - over);
    p.flip = s.over.step(over, dt, 30);
    const turnX = s.turnX.step(this.turn.x, dt, 14) + goesTo("turned", round, 14);
    const turnY = s.turnY.step(clamp(this.turn.y, -TURN_UP, TURN_UP), dt, 14);
    p.bodyTurn = turnX;
    p.yaw = s.yaw.step(look.x * GAZE_TURN.yaw + d.yaw, dt, 6 * quick) + turnX;
    p.pitch = s.pitch.step(look.y * GAZE_TURN.pitch + d.pitch, dt, 6 * quick) + turnY;
    // The head rocks a little by itself, slowly. Not under reduced motion: nothing loops there.
    const rock = this.calm || this._asleep || this.copiesFace || joined ? 0 : Math.sin(now * 0.47 * temper.pace) * temper.rock * DEG * motion;
    p.roll = s.roll.step(-look.x * GAZE_TURN.roll + d.roll + rock, dt, 5 * quick);
    p.lift = s.lift.step(d.lift + breath * 0.0055, dt, 7 * quick);
    p.lean = s.lean.step(d.lean, dt, 5.5 * quick);
    p.bodyShift = s.body.step(look.x * 0.02 + d.roll * 0.028, dt, 2.8 * quick) + Math.sin(turnX) * 0.018;

    // Lids are not sprung: a blink has to be as quick as it was written. How low they hang is, and
    // they lift for someone.
    const wanted = this.target !== null || this._talk !== "idle" || this._magic === "waiting" || this.copied !== null || joined !== null;
    const hang = s.lids.step(this._asleep ? 0 : temper.lids * (wanted ? 1 - LIDS_LIFT : 1), dt, 3.2);
    p.blinkL = clamp(d.blinkL + this.rig.leftEye + hang, 0, 1);
    p.blinkR = clamp(d.blinkR + this.rig.rightEye + hang, 0, 1);
    const awake = this._asleep ? 0 : 1;
    p.smile = s.smile.step(clamp(d.smile + this.rig.smile + temper.smile * awake, 0, 1), dt, 12);
    p.squint = s.squint.step(clamp(d.squint, 0, 1), dt, 12);
    p.eyeScale = s.eyeScale.step(1 + d.wide + temper.wide * awake, dt, 15);
    p.glow = s.glow.step(clamp(this.rig.glow + d.glow, 0, 1.6), dt, 8);
    p.glowWidth = this.rig.glowWidth;
    p.energy = s.energy.step(clamp(0.6 + d.energy, 0, 1.6), dt, 3);
    p.iris = s.iris.step(clamp(d.iris, 0, 1), dt, 6);
    p.presence = clamp(s.presence.step(this._here ? 1 : 0, dt, this._here ? 5.5 : 8), 0, 1);
    p.grow = entering ? enterGrow(now - this.enterAt) : 1;
    // Loading closes the eyes to lines first, then the face fades; it comes back as it ends.
    const faceOf = this._asleep ? STATE_FACE.idle : STATE_FACE[state];
    const faceTo = state === "loading" && now - this.stateAt < 0.3 && !this.calm ? 1 : faceOf.face;
    p.face = clamp(s.face.step(faceTo, dt, faceTo < p.face ? 4 : 6), 0, 1);
    p.inner = clamp(s.inner.step(faceOf.inner, dt, 2.6), 0, 1);
    p.mouth = clamp(s.mouth.step(Math.max(d.mouth, this._talk === "speaking" || joined ? this.saying(now) : 0), dt, 28), 0, 1);
    p.breath = breath + s.air.step(FULL * clamp(d.air, 0, 1), dt, 10);

    // The body. Arms rest at the sides, or the left one holds what is in its hand; a slow shift of
    // weight keeps the figure from standing like a post.
    const holding = { L: this.holds("L", d), R: this.holds("R", d) };
    const idle = this.calm || this._asleep ? 0 : Math.min(motion, 1);
    // A slow Buddy is slow in its head. Its arms keep up with the move they are in.
    const limbs = this.copiesFace ? COPY_LIMBS : Math.max(0.85, quick);
    const hands = 14 * beat, feet = 24 * Math.min(beat, 1.5);
    for (const side of ["L", "R"] as const) {
      const { from, joins: k } = holding[side];
      const arm = clamp(from.arm + d[`arm${side}`] * k + breath * 0.012 * idle, ARM_SWING[0], ARM_SWING[1]), armOn = (from.armOn ?? 0) + d[`armOn${side}`] * k;
      const fore = from.fore + d[`fore${side}`] * k, foreOn = (from.foreOn ?? 0) + d[`foreOn${side}`] * k;
      const swung = Math.min(1, ARM_SWING[1] / Math.hypot(arm, armOn)), bent = Math.min(1, ELBOW_BEND / Math.hypot(fore, foreOn));
      // An arm that slows down on its way can go a hair past where it was going.
      const upper = s[`arm${side}`].step(arm * swung, dt, 9 * limbs), upperOn = s[`armOn${side}`].step(armOn * swung, dt, 9 * limbs), up = Math.min(1, ARM_SWING[1] / Math.hypot(upper, upperOn));
      const lower = s[`fore${side}`].step(fore * bent, dt, 10 * limbs), lowerOn = s[`foreOn${side}`].step(foreOn * bent, dt, 10 * limbs), shut = Math.min(1, ELBOW_BEND / Math.hypot(lower, lowerOn));
      p[`arm${side}`] = upper * up;
      p[`armOn${side}`] = upperOn * up;
      p[`fore${side}`] = lower * shut;
      p[`foreOn${side}`] = lowerOn * shut;
    }
    for (const part of ["curlL", "curlR", "fingerL", "fingerR", "thumbL", "thumbR"] as const) p[part] = clamp(s[part].step(clamp(d[part], 0, 1), dt, hands), 0, 1);
    for (const side of ["L", "R"] as const) {
      // A hand that is closed, points or holds something is firm on its arm, and so is every hand with motion reduced.
      const { from, joins: k, firm: grips } = holding[side];
      const firm = Math.max(d.stiff, 0.55 * p[`curl${side}`], 0.8 * p[`finger${side}`], 0.65 * p[`thumb${side}`], grips, this.copied ? 0.4 : 0);
      armWays({ arm: p[`arm${side}`], armOn: p[`armOn${side}`], fore: p[`fore${side}`], foreOn: p[`foreOn${side}`] }, this.bones);
      const held = this.wrists[side].follow(this.forearm, thumbOn(BUILDS.ray, this.bones, this.thumb), { wrist: (from.wrist ?? 0) + d[`wrist${side}`] * k, wristOn: (from.wristOn ?? 0) + d[`wristOn${side}`] * k, twist: (from.twist ?? 0) + d[`twist${side}`] * k }, dt, this.calm ? 0 : 1 - firm, beat);
      p[`wrist${side}`] = held.wrist;
      p[`wristOn${side}`] = held.wristOn;
      p[`twist${side}`] = held.twist;
    }
    for (const part of ["stepOutL", "stepOnL", "stepOutR", "stepOnR"] as const) p[part] = goesTo(part, clamp(d[part], -STEP_MOST, STEP_MOST), feet);
    for (const part of ["stepUpL", "stepUpR"] as const) p[part] = Math.max(0, goesTo(part, clamp(d[part], 0, STEP_MOST), feet));
    for (const part of ["toeL", "toeR"] as const) p[part] = goesTo(part, clamp(d[part], -TOE_BEND, TOE_BEND), feet);
    p.ahead = clamp(goesTo("ahead", clamp(d.ahead, 0, 1), 14), 0, 1);
    p.knees = clamp(s.knees.step(clamp(d.knees, 0, 1), dt, 12), 0, 1);
    p.sink = Math.max(0, s.sink.step(clamp(d.sink, 0, SINK_MOST), dt, 14));
    p.glide = s.glide.step(clamp(d.glide, -GLIDE_MOST, GLIDE_MOST), dt, 10);
    p.sway = s.sway.step(clamp(d.sway + look.x * 0.012 + Math.sin(now * 0.23) * 0.01 * idle, -SWAY_MAX, SWAY_MAX), dt, 5 * beat);
    if (now >= this.standsTill) {
      // To the other foot, or to both, for a while.
      this.stands = this.stands && this.shifts() < 0.4 ? 0 : -(this.stands || (this.shifts() < 0.5 ? 1 : -1));
      this.standsTill = now + 7 + 9 * this.shifts();
    }
    // A nod or a wink leaves it there. What moves its arms or legs starts from both feet.
    const steps = this.asked || this.copied || joined || seat.k > 0 || this.clips.some((c) => isWhole(c.move) || usesArms(c.move));
    const stands = s.stands.step(steps ? 0 : this.stands * idle, dt, 2.4);
    p.hips = s.hips.step(clamp(d.hips, -HIPS_MAX, HIPS_MAX), dt, 12 * beat) + STANDS.hips * stands;
    for (const [part, side] of [["shrugL", -1], ["shrugR", 1]] as const) p[part] = s[part].step(clamp(d[part], SHRUGS[0], SHRUGS[1]), dt, 12 * limbs) - STANDS.shoulder * side * stands;
    p.crouch = clamp(goesTo("crouch", clamp(d.crouch, 0, 1), 16), 0, 1);
    // Feet are not sprung: a hop lands when it was written to.
    p.hop = clamp(d.hop, 0, HOP_MAX);
    p.aloft = clamp(d.aloft, 0, 1);
    p.edge = clamp(d.edge, 0, 1);
    // The billow runs faster while Lens works and slower asleep. Integrated, so changing speed never
    // makes the colours jump (the rule lens-cloud.css keeps for the orb). Still under reduced motion.
    if (!this.calm) p.cloud += dt * clamp(0.4 + p.energy, 0.3, 2);
    this.trail(p, d.gustX, d.gustY, dt);
    p.tossUp = TOSS_HIGH * 4 * air * (1 - air);
    p.tossTurn = Math.PI * 2 * TOSS_ROUND * air;
    p.time = now;
    return p;
  }

  /**
   * What hangs loose on it comes after it, the further behind the quicker it moves, and settles where
   * it hangs. Up and to the side is where the body is, round is where it faces, and what is in its
   * hand goes by the hand. Carried through the air, all of it streams behind.
   */
  private trail(p: BuddyPose, gustX: number, gustY: number, dt: number): void {
    const { s } = this;
    const behind = (loose: Spring, at: number, omega: number, most: number, gust = 0): number => {
      if (!this.hung) loose.set(at);
      const far = loose.step(at - gust * most, dt, omega) - at;
      return this.calm ? 0 : most * Math.tanh(far / most);
    };
    const { x, y, turn } = TRAIL_MOST;
    p.trailX = behind(s.looseX, p.sway + 0.5 * p.bodyShift + p.glide, 7, x, gustX);
    p.trailY = behind(s.looseY, p.hop - CROUCH_DROP * p.crouch - p.sink, 11, y, gustY);
    p.trailYaw = behind(s.looseYaw, p.yaw, 6.5, turn);
    p.trailTurn = behind(s.looseTurn, p.bodyTurn, 5.5, turn);
    const { joints } = bodyRig(p, BUILDS.ray, this.body);
    p.trailHandX = behind(s.looseHandX, joints[J.handL * 2] + p.glide, 6, x, gustX);
    p.trailHandY = behind(s.looseHandY, -joints[J.handL * 2 + 1], 9, y, gustY);
    this.hung = true;
  }

  // ── Inside ───────────────────────────────────────────────────────────────────────────────────

  /** A hand it holds up that the person has yet to meet. */
  private get waiting(): Clip | undefined {
    return this.clips.find((c) => c.hand && !c.hand.met && !c.hand.over && !c.ends && this.time >= c.start);
  }

  /** How the arm on this side is held before any move, and how much of the move it then joins in. */
  private holds(side: "L" | "R", d: PoseDelta): Holding {
    const { hold } = this, both = hold?.both;
    if (!hold || (side === "R" && !both)) return FREE;
    if (!both) return { from: hold.sitting ? between(hold, hold.sitting, this.seat.k) : hold, joins: HOLDING_JOINS, firm: 0.7 };
    // What it holds in both hands goes up and down with them, and tips from one side to the other. They stay as far apart as it is wide.
    const l = Math.hypot(REST_ARM + d.armL, d.armOnL) - REST_ARM, r = Math.hypot(REST_ARM + d.armR, d.armOnR) - REST_ARM;
    const up = clamp((side === "L" ? 0.7 * l + 0.3 * r : 0.3 * l + 0.7 * r) / LIFTS_BOTH, -1, 1);
    return { from: between(hold, up < 0 ? both.down : both.up, Math.abs(up)), joins: 0, firm: 1 };
  }

  /** Starts a move `after` seconds from now, at its temper's pace. */
  private play(move: Playable, after = 0, from?: Clip): Clip {
    const clip: Clip = { move, start: this.time + after, tempo: this.tempoOf(move), from };
    this.clips.push(clip);
    return clip;
  }
  private tempoOf(move: Playable): number {
    return isTaught(move) ? 1 : TEMPER_FEEL[this.temper].tempo;
  }

  private idleLife(now: number, feel: LevelFeel, temper: TemperFeel, motion: number): void {
    if (this._asleep) return;
    // What the person does, now or in a move they taught it, has their own blinks in it.
    if (this.copiesFace || this.clips.some((c) => isTaught(c.move))) this.nextBlink = Math.max(this.nextBlink, now + 1);
    if (now >= this.nextBlink) {
      // Now and then a double blink, and once in a while a wink. A wink tips its head, so not under
      // reduced motion.
      const r = this.rand();
      this.play(this.shared ? "blink" : r < 0.12 ? "blinkTwice" : this.calm || r >= 0.18 ? "blink" : r < 0.15 ? "winkLeft" : "winkRight");
      this.nextBlink = now + this.between(feel.blink[0], feel.blink[1]) * temper.blink;
    }
    if (now >= this.nextDart) {
      // Tiny eye darts. None while Resting or under reduced motion: the eyes stay on you.
      const k = this.calm || this._level === "resting" ? 0 : motion * temper.dart;
      this.dart = { x: (this.rand() - 0.5) * 0.46 * k, y: (this.rand() - 0.5) * 0.32 * k };
      this.nextDart = now + this.between(temper.darts[0], temper.darts[1]);
    }
    const whim = this.calm ? null : feel.whim;
    if (whim && now >= this.nextWhim) {
      const free = this._attention === "idle" && this._magic === "idle" && this.clips.length === 0 && !this.petted && !this.copied && !this.shared;
      if (free) {
        // Sitting, it stays there.
        const pool = (this._level === "showtime" ? temper.show : temper.whims).filter((m) => !this._seated || !needsLegs(m));
        this.play(pool[Math.floor(this.rand() * pool.length)]);
      }
      this.nextWhim = now + this.between(whim[0], whim[1]);
    }
  }

  /** Slow layered sines: reads as alive without a pattern you can catch. */
  private wander(now: number, motion: number): Vec2 {
    if (this._level === "resting") return { x: 0, y: 0 };
    const x = Math.sin(now * 0.29) * 0.6 + Math.sin(now * 0.71 + 1.3) * 0.4;
    const y = Math.sin(now * 0.21 + 0.7) * 0.5 + Math.sin(now * 0.57) * 0.3;
    return { x: x * 0.2 * motion, y: y * 0.2 * motion };
  }

  private sleep(): void {
    this.clips = [];
    this._prop = "";
    this.landsAt = -Infinity;
    this.target = null;
    this._attention = "idle";
    this._asleep = true;
    this.asleepAt = this.time;
    this.changed();
  }

  private wake(): void {
    this._asleep = false;
    this.clips = [];
    this.play("surprised");
    this.play("blinkTwice", 0.12);
    this.nextBlink = this.time + this.between(2, 4);
    this.changed();
  }

  private between(lo: number, hi: number): number {
    return lo + this.rand() * (hi - lo);
  }

  private changed(): void {
    this._version++;
    for (const fn of this.listeners) fn();
  }
}

/**
 * A reaction at part strength: turns and leans shrink by `k` (the level's liveliness) while the eyes
 * still answer in full, and what the arms and legs do is kept (`g` 1) or dropped (`g` 0).
 */
function scaled(d: PoseDelta, k: number, g: number): PoseDelta {
  return {
    ...d, yaw: d.yaw * k, pitch: d.pitch * k, roll: d.roll * k, lift: d.lift * k, lean: d.lean * k,
    armL: d.armL * g, armOnL: d.armOnL * g, foreL: d.foreL * g, foreOnL: d.foreOnL * g, armR: d.armR * g, armOnR: d.armOnR * g, foreR: d.foreR * g, foreOnR: d.foreOnR * g,
    wristL: d.wristL * g, wristOnL: d.wristOnL * g, twistL: d.twistL * g, wristR: d.wristR * g, wristOnR: d.wristOnR * g, twistR: d.twistR * g,
    curlL: d.curlL * g, curlR: d.curlR * g, fingerL: d.fingerL * g, fingerR: d.fingerR * g, thumbL: d.thumbL * g, thumbR: d.thumbR * g,
    hop: d.hop * g, sway: d.sway * g, hips: d.hips * g, shrugL: d.shrugL * g, shrugR: d.shrugR * g, crouch: d.crouch * g, knees: d.knees * g, sink: d.sink * g, turn: d.turn * g, flip: d.flip * g, glide: d.glide * g,
    stepOutL: d.stepOutL * g, stepUpL: d.stepUpL * g, stepOnL: d.stepOnL * g, toeL: d.toeL * g,
    stepOutR: d.stepOutR * g, stepUpR: d.stepUpR * g, stepOnR: d.stepOnR * g, toeR: d.toeR * g,
  };
}

/**
 * Makes room in `under` for what `over` does with each arm. The more `over` moves an arm, the less
 * of what was under it is kept, so one arm is never asked to hold two poses at once. It gives way
 * smoothly, because a move eases in and out.
 */
function yieldArms(under: PoseDelta, over: PoseDelta): void {
  for (const side of ["L", "R"] as const) {
    const took = takes(over, side), keep = 1 - smooth(0, ARM_TAKEN, took);
    if (took > 0) for (const part of ARM_PARTS[side]) under[part] *= keep;
  }
}
const ARM_PARTS = {
  L: ["armL", "armOnL", "foreL", "foreOnL", "wristL", "wristOnL", "twistL", "curlL", "fingerL", "thumbL"],
  R: ["armR", "armOnR", "foreR", "foreOnR", "wristR", "wristOnR", "twistR", "curlR", "fingerR", "thumbR"],
} as const;

/** Every move's id, for menus and tests. */
export const MOVE_IDS: readonly MoveId[] = MOVES.map((m) => m.id);
