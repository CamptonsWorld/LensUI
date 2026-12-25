// Lens Buddy: its life on the desktop. What happens on the PC goes in (music, a timer that rings, a
// notification, you stepping away, a hand picking it up) and what its body does comes out. How much
// of it shows is the person's own choice of how lively it is, and Do Not Disturb, a meeting or
// Battery saver keeps it still. Pure: no window, no events, so all of it is tested as it ships.
//
// Everything here is decoration. It never opens or changes anything by itself. The only lines it shows
// are for a timer the person set, for what they asked to be told ("tell me when the download is
// done"), and for something long that is done (around.ts).
import { DONE_LINE, type JobKind } from "./around";
import { LAND_S, REST_S, goingFor, landing, sitsAt, type Going } from "./gait";
import { grooving } from "./groove";
import { arm, reach, type MoveId } from "./moves";
import { Pointer } from "./pointing";
import { AHEAD } from "./render/body";
import type { Seat } from "./seat";
import { DEG, clamp, smooth, swell } from "./spring";
import { addDelta, eased, noDelta, type BuddyLevel, type PoseDelta, type TalkPhase, type Vec2 } from "./types";
import { longOf, type Way } from "./way";

/** What deskLife moves: the Buddy's engine. */
export interface DeskBody {
  readonly level: BuddyLevel;
  readonly calm: boolean;
  readonly asleep: boolean;
  readonly seated: Seat | null;
  sit(on: Seat | null): void;
  /** Up, awake and done with what took all of it. */
  setOff(): void;
  react(id: MoveId): void;
  nap(on: boolean): void;
  desk(delta: PoseDelta | null): void;
}

/** An edge of the screen it stands behind (src-tauri/src/buddy/edge.rs). The bottom one can be the Dock's. */
export type DeskSide = "left" | "right" | "bottom";

/** How the PC is (src-tauri/src/buddy/desk.rs DeskPc). */
export interface DeskPc {
  shown: boolean;
  away: boolean;
  /** Untouched for a shorter while than `away`: they have left it, and it is still awake. */
  idle?: boolean;
  quiet: boolean;
  /** The edge it peeks out from, or the Dock while it sits on that. */
  side?: DeskSide | "dock" | null;
  /** How big its window has room for (deskSize.ts). */
  big?: number;
  /** Its window is about to be another size: it is out of sight until then. */
  sizing?: boolean;
  /** What it says goes under its feet: over its head there is no room, or something it shows. */
  under?: boolean;
}

/** A Lens Timer, as far as the Buddy cares. */
export interface DeskTimer {
  id: number;
  label: string;
  done: boolean;
}

/** How much it moves to music at each step of the ladder. */
export const GROOVE: Record<BuddyLevel, number> = { resting: 0, passive: 0.45, lively: 0.8, showtime: 1 };
const EASE_S = 0.7;
const GLANCE_S = 1.5;
/** Dragged and then held in the air this long without moving, it settles as if put down. */
const HELD_S = 1.6;
/** One way goes over into the next in this long, and into whatever takes it off its way. */
const OVER_MS = 150;
/** Lens Core's clock and the page's are the same one. Further apart than this, something is wrong with one of them. */
const APART_MS = 2000;
/** A wave for someone who has been away at least this long. */
const MISSED_S = 10 * 60;

/** Hanging from the pointer: arms out for balance, eyes wide, its feet dangling and trailing behind the way it is moved. */
export function carried(t: number, pull: Vec2, k: number): PoseDelta {
  const d = noDelta();
  if (k <= 0) return d;
  d.upright = 1;
  // It paddles, elbows and all, and the forearms come after. The arm it is pulled away from is flung higher.
  for (const [side, way] of [["L", -1], ["R", 1]] as const) {
    const paddle = way * Math.sin(t * 9), after = way * Math.sin(t * 9 - 1);
    arm(d, side, { arm: 1.02 + 0.2 * paddle - 0.4 * way * pull.x, armOn: 0.42, fore: 0.62 + 0.3 * after, foreOn: 0.4 }, k);
  }
  d.hop = 0.055 * k;
  d.aloft = k;
  // One foot and then the other, in no hurry, toes down.
  const kick = Math.sin(t * 6.5);
  d.stepOnL = 0.1 * kick * k;
  d.stepOnR = -0.1 * kick * k;
  d.stepUpL = (0.05 + 0.05 * Math.max(0, kick)) * k;
  d.stepUpR = (0.05 + 0.05 * Math.max(0, -kick)) * k;
  d.stepOutL = 0.17 * pull.x * k;
  d.stepOutR = -0.17 * pull.x * k;
  d.toeL = d.toeR = -0.8 * k;
  d.wide = 0.2 * k;
  d.sway = -0.07 * pull.x * k;
  d.roll = 9 * DEG * pull.x * k;
  // Down on the screen is a positive px. What hangs on it streams behind.
  d.gustX = pull.x * k;
  d.gustY = -pull.y * k;
  d.look = { x: 0.7 * pull.x, y: -0.35 };
  d.lookWeight = k;
  return d;
}

/** Seconds from one duck out of sight to the next, and how long one takes. */
const DUCK_EVERY_S = 14, DUCK_S = 1.5;
/** Its hands on the rim it looks over, either side of its chin. */
const RIM = reach(0.27, 0.045, AHEAD, "in");

/**
 * Peeking out from an edge, `t` seconds in and `k` (0…1) of the way: over the Dock with both hands on
 * its rim, or from the side with its head round the corner. Now and then it ducks and comes back up.
 */
export function peeking(side: DeskSide, t: number, k: number): PoseDelta {
  const d = noDelta();
  if (k <= 0) return d;
  d.upright = 1;
  const duck = swell((t % DUCK_EVERY_S) - (DUCK_EVERY_S - DUCK_S), DUCK_S, 0.3, 0.45);
  d.smile = 0.35 * k;
  d.wide = 0.1 * k;
  d.crouch = duck * k;
  if (side === "bottom") {
    arm(d, "L", RIM, k);
    arm(d, "R", RIM, k);
    d.look = { x: 0, y: 0.25 };
    d.lookWeight = 0.3 * k;
    return d;
  }
  // It looks and leans into the screen: to the right from the left edge.
  const way = side === "left" ? 1 : -1;
  d.roll = -7 * DEG * way * k;
  d.sway = 0.03 * way * (1 - 2 * duck) * k;
  d.look = { x: 0.6 * way, y: 0 };
  d.lookWeight = 0.6 * k;
  return d;
}

/** Eyes and head to one side for a moment, the way someone looks up at a sound. */
export function glancing(way: Vec2, t: number): PoseDelta {
  const d = noDelta();
  const far = Math.hypot(way.x, way.y);
  const e = swell(t, GLANCE_S, 0.16, 0.45);
  if (far < 1e-6 || e <= 0) return d;
  d.look = { x: (way.x / far) * 0.9, y: (-way.y / far) * 0.7 };
  d.lookWeight = e;
  d.wide = 0.06 * e;
  return d;
}

/** What Desk Buddy shows of Lens Voice listening, thinking or speaking somewhere else in Lens. */
export function voicePhase(v: { phase?: string; armed?: boolean; speaking?: boolean }): TalkPhase {
  if (v.speaking) return "speaking";
  if (v.phase === "thinking") return "thinking";
  return v.phase === "listening" && v.armed ? "listening" : "idle";
}

/** One line for a timer that has just ended. */
export const timerLine = (label: string): string => {
  const name = label.replace(/\s+/g, " ").trim().slice(0, 40);
  return name && !/^timer$/i.test(name) ? `${name[0].toUpperCase()}${name.slice(1)}: time's up.` : "Time's up.";
};

/** Its sign said that they were away, and they are back. */
export const SIGN_DOWN_LINE = "Welcome back. I put the sign down.";

/** The most of it that goes into the bubble. */
const TOLD_LONG = 160;

/** What the person asked to be told, and what Lens did then, in whole sentences. */
export const toldLine = (said: string): string => {
  const all = said.replace(/\s+/g, " ").trim();
  const line = !all || /[.!?…]$/.test(all) ? all : `${all}.`;
  if (line.length <= TOLD_LONG) return line;
  const end = Math.max(...[". ", "? ", "! "].map((e) => line.lastIndexOf(e, TOLD_LONG)));
  return end > 0 ? line.slice(0, end + 1) : line;
};

/** What it can do along with you, so a stretch isn't yours alone. */
const ALONG: readonly (readonly [RegExp, MoveId])[] = [
  [/\b(?:stretch|stand|get up|move|walk|exercise|posture|sit up|straight|break)\b/i, "stretch"],
  [/\b(?:look away|look up|look out|eyes?|blink|screen)\b/i, "lookAround"],
];
/** The move that goes with a reminder ("Time to stretch."), or null. */
export const alongWith = (line: string): MoveId | null => (/^time to /i.test(line) ? (ALONG.find(([says]) => says.test(line))?.[1] ?? null) : null);

/** Nobody is there to see it: no touch for a moment at least, or the screen is locked, or full of something else. */
const left = (pc: DeskPc): boolean => !!pc.idle || pc.away || !pc.shown;

/** A way it is on, or has just been on. All in ms of the clock. */
interface OnWay {
  does: Going;
  at: number;
  /** When it is there, and when it has come to rest there. */
  till: number;
  over: number;
  /** When it sits down at the end of it. */
  sits: number;
  /** It goes on its own feet, and doesn't only get up from its seat. */
  walks: boolean;
  /** When it came out of another one, and when something else took it off this one. */
  came: number;
  left: number;
}

/** How many of those it keeps for someone who is away. The rest are behind the bell. */
const TOLD_KEPT = 3;

export class DeskLife {
  private now: DeskPc = { shown: true, away: false, quiet: false };
  /** As of the last `pc`, the person has just come back. */
  back = false;
  private time = 0;
  private awayAt = 0;
  private playing = false;
  /** What was done while the person was away. */
  private missedLine: string | null = null;
  /** What they asked to be told, and happened while they were away. */
  private missedTold: string[] = [];
  private groove = 0;
  private readonly pointer = new Pointer();
  private glance: { way: Vec2; at: number } | null = null;
  private hand: { at: number; movedAt: number; pull: Vec2 } | null = null;
  private lift = 0;
  private landedAt = -Infinity;
  private ways: OnWay[] = [];
  /** How much of it is on its way, 0…1: what it does for its own sake comes back after that. */
  private afoot = 0;
  private edge: { side: DeskSide; at: number; out: boolean } | null = null;
  private behind = 0;
  /** The timers that have rung already, or null before the first list: those rang before it was looking. */
  private rung: Set<number> | null = null;
  private seen: Set<string> | null = null;

  /** `clock` (ms) is the one that Lens Core says by when a way began. */
  constructor(private readonly body: DeskBody, private readonly clock: () => number = Date.now) {}

  /** Quiet hours, or nobody there: nothing moves for its own sake. */
  get hushed(): boolean {
    return this.now.quiet || this.now.away;
  }

  /** How the PC is now. Gives back a line that waited for the person to come back, or null. */
  pc(next: DeskPc): string | null {
    const was = this.now;
    this.now = next;
    this.back = left(was) && !left(next);
    if (next.away === was.away) return null;
    if (next.away) {
      this.awayAt = this.time;
      this.body.nap(true);
      return null;
    }
    this.body.nap(false);
    // What was asked for is said in quiet hours too, and stands before anything else.
    const line = this.missedTold.join(" ") || (next.quiet ? null : this.missedLine);
    this.missedLine = null;
    this.missedTold = [];
    const missed = this.time - this.awayAt >= MISSED_S;
    if (missed && !next.quiet && this.body.level !== "resting") this.body.react("hello");
    return line;
  }

  /** Something long is done. Gives back the line to say now, or null: in quiet hours it says nothing, and while you are away it keeps the last one for you. */
  done(kind: JobKind): string | null {
    if (this.now.quiet) return null;
    if (!this.now.away) return DONE_LINE[kind];
    this.missedLine = DONE_LINE[kind];
    return null;
  }

  music(playing: boolean): void {
    this.playing = playing;
  }

  /** The timers as they are now. Gives back the line for one that has just ended, or null. */
  timers(all: readonly DeskTimer[]): string | null {
    const done = all.filter((t) => t.done);
    const fresh = this.rung ? done.filter((t) => !this.rung!.has(t.id)) : [];
    this.rung = new Set(done.map((t) => t.id));
    if (!fresh.length) return null;
    this.body.nap(false);
    this.up();
    return timerLine(fresh[0].label);
  }

  /**
   * Something they asked to be told has happened. Gives back the line to say now, or null: while you
   * are away it keeps it for you, but for a minute's notice (`soon`), which is over by then.
   */
  told(said: string, soon = false): string | null {
    const line = toldLine(said);
    if (!line) return null;
    if (this.now.away) {
      if (!soon) this.missedTold = [...this.missedTold, line].slice(-TOLD_KEPT);
      return null;
    }
    this.up(alongWith(line) ?? "jump");
    return line;
  }

  /** Look here: a jump, or two blinks when it is to keep still. */
  private up(move: MoveId = "jump"): void {
    this.body.react(this.body.level === "resting" || this.now.quiet ? "blinkTwice" : move);
  }

  /** The notifications as they are now, by id. A new one gets a glance towards where they show. */
  notices(ids: readonly string[], way: Vec2): void {
    const fresh = this.seen !== null && ids.some((id) => !this.seen!.has(id));
    this.seen = new Set(ids);
    if (fresh) this.looks(way);
  }

  /** Something that way is worth a look, and nothing more. */
  looks(way: Vec2): void {
    if (!this.now.quiet && this.body.level !== "resting") this.glance = { way, at: this.time };
  }

  /** Something to point at is that way: a control Lens is on, or a place it was asked to show, for `hold` seconds. */
  at(way: Vec2, hold?: number): void {
    this.pointer.at(way, hold);
  }

  /** There is nothing to point at any more. */
  letDown(): void {
    this.pointer.down();
  }

  /** It stands behind that edge now, or `out` in front of it for a moment. Null: nowhere near one. */
  peek(side: DeskSide | null, out = false): void {
    if (side) this.edge = { side, out, at: this.edge?.side === side ? this.edge.at : this.time };
    else if (this.edge) this.edge.out = true;
  }

  /** It is on its own feet between two places. */
  get onItsWay(): boolean {
    const way = this.ways.at(-1);
    return !!way?.walks && this.clock() < Math.min(way.till, way.left);
  }
  /** The same, or it is just coming to rest: every picture counts. */
  get moves(): boolean {
    return this.ways.length > 0;
  }

  /**
   * Lens Core takes its window along these legs, and no longer when it is null. Its body does what goes with them.
   * `unit` is how many px of the screen a block unit is where it sets off.
   */
  goes(way: Way | null, unit: number): void {
    const now = this.clock(), last = this.ways.at(-1);
    // Once it is there it comes to rest by itself.
    const cut = last !== undefined && now < Math.min(last.left, way ? last.over : last.till - 80);
    if (cut) last.left = now;
    if (!way?.legs.length) return;
    const { legs } = way, at = Math.abs(now - way.at) < APART_MS ? way.at : now, till = at + longOf(legs) * 1000, sits = sitsAt(legs);
    const walks = legs.some((l) => l.kind === "feet" || l.kind === "leap");
    this.ways.push({ does: goingFor(legs, unit), at, till, over: till + Math.max(REST_S, LAND_S) * 1000, sits: sits === null ? Infinity : at + sits * 1000, walks, came: cut ? now : -Infinity, left: Infinity });
    if (walks) this.body.setOff();
    else if (sits === null) this.body.sit(null);
  }

  /** What its body does on the way it is on. Out of one and into the next it is some of both. */
  private going(): PoseDelta | null {
    const now = this.clock();
    this.ways = this.ways.filter((w) => now < Math.min(w.over, w.left + OVER_MS));
    const all = noDelta();
    let any = false;
    // Its feet are where they are said to be all the while, and it needs them.
    let sure = 0, upright = 0;
    for (const w of this.ways) {
      if (now >= w.sits && now < w.left) {
        w.sits = Infinity;
        this.body.sit("edge");
      }
      const does = w.does(Math.max(0, now - w.at) / 1000);
      if (!does) continue;
      addDelta(all, eased(does, smooth(w.came, w.came + OVER_MS, now) * (1 - smooth(w.left, w.left + OVER_MS, now))));
      [any, sure, upright] = [true, Math.max(sure, does.sure), Math.max(upright, does.upright)];
    }
    return any ? { ...all, sure, upright } : null;
  }

  /** Picked up. */
  pickUp(): void {
    const way = this.ways.at(-1);
    if (way) way.left = Math.min(way.left, this.clock());
    if (this.body.seated === "edge") this.body.sit(null);
    this.hand = { at: this.time, movedAt: this.time, pull: { x: 0, y: 0 } };
  }

  /** Moved by this many px since the last call. */
  moved(dx: number, dy: number): void {
    if (!this.hand) return;
    this.hand.movedAt = this.time;
    this.hand.pull = { x: clamp(this.hand.pull.x * 0.7 + dx / 60, -1, 1), y: clamp(this.hand.pull.y * 0.7 + dy / 60, -1, 1) };
  }

  /** Put down. */
  drop(): void {
    if (!this.hand) return;
    this.hand = null;
    this.landedAt = this.time;
  }

  /** One frame: works out what its body does now and hands it to the engine. */
  frame(dt: number): void {
    this.time += dt;
    const { calm, level, asleep } = this.body;
    const amount = this.playing && !this.now.quiet && !calm && !asleep ? GROOVE[level] : 0;
    const step = dt / EASE_S;
    this.groove = amount > this.groove ? Math.min(amount, this.groove + step) : Math.max(amount, this.groove - step);
    if (this.hand) {
      if (this.time - this.hand.movedAt > HELD_S) this.drop();
      else {
        const slow = Math.exp(-dt * 5);
        this.hand.pull = { x: this.hand.pull.x * slow, y: this.hand.pull.y * slow };
      }
    }
    this.lift = clamp(this.lift + (this.hand ? dt / 0.16 : -dt / 0.14), 0, 1);
    const hidden = this.edge !== null && !this.edge.out;
    this.behind = clamp(this.behind + (hidden ? dt / 0.35 : -dt / 0.2), 0, 1);
    const point = this.pointer.sample(dt, calm || this.hushed);
    if (this.glance && this.time - this.glance.at > GLANCE_S) this.glance = null;

    const goes = this.going();
    this.afoot = clamp(this.afoot + (goes ? dt / 0.15 : -dt / 0.6), 0, 1);
    const free = 1 - smooth(0, 1, this.afoot);

    const d = noDelta();
    let any = false;
    const add = (one: PoseDelta) => {
      addDelta(d, one);
      any = true;
    };
    // One thing for its body at a time: in the air, then on its way, then pointing, then the music.
    if (this.lift > 0) add(carried(this.time, this.hand?.pull ?? { x: 0, y: 0 }, smooth(0, 1, this.lift)));
    else if (goes) add(goes);
    else {
      const looks = smooth(0, 1, this.behind) * (1 - (point?.lookWeight ?? 0));
      if (looks > 0 && this.edge && !asleep) add(peeking(this.edge.side, calm || this.hushed ? 0 : this.time - this.edge.at, looks));
      if (point) add(free < 1 ? eased(point, free) : point);
      if (this.groove > 0 && free > 0) add(grooving(this.time, (point ? this.groove * 0.4 : this.groove) * free));
      if (this.glance && !point) add(glancing(this.glance.way, this.time - this.glance.at));
    }
    if (!calm && this.time - this.landedAt < LAND_S) add(landing(this.time - this.landedAt));
    this.body.desk(any ? d : null);
  }
}
