// Lens Buddy: the clock of what it does together with the person (together.ts). It knows which step they
// are in and how far into it, and everything asks it: the words in the bubble and the bar under them, the
// voice and the body. So none of them can drift from the others, and a test can run ten minutes in no time.
//
// `Session` is the clock alone. `Company` is the part of a talk (runner.ts) that has one: its body comes
// along, each part is said as it begins, and all of it waits while something else is said.
import type { Joined } from "../engine";
import { LAND_S, airNow, lengthOf, togetherPose, type Moment, type Plan, type Step, type TogetherKind } from "../together";
import type { TalkPhase } from "../types";
import { wordMs, wordsOf, type TalkState, type TogetherShown } from "./machine";
import { PACES, TOGETHER_SAYS, breathsOf, companyWord, leftLine, pacedBy, planFor, type CompanyWord, type Pace, type TogetherAsk } from "./together";

export interface Clock {
  /** In ms. */
  now: () => number;
  /** Calls `fn` in `ms`. Returns how to call that off. */
  later: (fn: () => void, ms: number) => () => void;
}
export const WINDOW_CLOCK: Clock = {
  now: () => performance.now(),
  later: (fn, ms) => {
    const t = setTimeout(fn, ms);
    return () => clearTimeout(t);
  },
};

/** How far they are, for the bar under the words. */
export interface Where {
  /** How full it is, 0…1. It fills on the way in and empties on the way out, and for anything else it fills as that goes by. */
  fill: number;
  /** The second of this breath, from 1. For anything else, how many seconds are left of it. */
  count: number;
  /** Seconds left of all of it. */
  left: number;
}

/** A step that ends this much too late has slept with the PC. The next one begins then, in full. */
const LATE_MS = 3000;

interface Follows {
  /** Step `n` is about to begin: its words are due. */
  cue: (n: number) => void;
  /** How long before it begins they are, in ms: as long as a voice takes to start. */
  lead: () => number;
  /** Another step has begun. */
  step: () => void;
  /** The last one is over. */
  done: () => void;
}

export class Session {
  /** The step it is in, or −1 before the first. */
  at = -1;
  /** After a wait, the one it goes on with, until it is in that. */
  private ahead: number | null = null;
  private readonly began: number;
  private stepAt = 0;
  /** How far into the step it stopped, in ms, while it does. */
  private stood = 0;
  private waitsAt: number | null;
  private overAt: number | null = null;
  private from: number | null = null;
  private timers: readonly (() => void)[] = [];

  constructor(
    public steps: readonly Step[],
    private readonly clock: Clock,
    private readonly on: Follows,
  ) {
    this.began = this.waitsAt = clock.now();
  }

  /** It goes on, and nothing waits. */
  get runs(): boolean {
    return this.waitsAt === null && this.overAt === null;
  }

  /** The step to show. */
  get step(): number {
    return this.ahead ?? this.at;
  }

  /** It will go on with step `n`. */
  heads(n: number): void {
    if (this.at >= 0 && !this.runs) this.ahead = n;
  }

  /** Goes on with step `n`, from its beginning. What is said there is asked for first, so both begin together. `ran`: on from the one it is in. */
  go(n: number, ran = false): void {
    this.clear();
    this.heads(n);
    this.on.cue(n);
    this.timers = [this.clock.later(() => this.enter(n, this.clock.now(), ran), this.on.lead())];
  }

  /** Stops where it is, until `go`. */
  wait(): void {
    this.clear();
    this.ahead = null;
    if (this.runs) this.stands("waitsAt");
  }

  /** It is over. From here on only its body comes to rest. */
  finish(): void {
    this.clear();
    if (this.runs) this.stands("overAt");
    else this.overAt ??= this.clock.now();
  }

  /** Nothing of it is still to come. */
  clear(): void {
    for (const off of this.timers) off();
    this.timers = [];
  }

  /** Where it is, for its body. */
  moment(): Moment {
    const now = this.clock.now(), since = (at: number | null): number | null => (at === null ? null : (now - at) / 1000);
    return { step: this.at, t: this.at < 0 ? 0 : (this.runs ? now - this.stepAt : this.stood) / 1000, since: (now - this.began) / 1000, waits: since(this.waitsAt), over: since(this.overAt), from: this.from };
  }

  /** Where it is, for a person. While it waits, that stands still. */
  where(): Where {
    const now = this.moment(), n = Math.max(0, this.step), step = this.steps[n], t = this.ahead === null ? Math.min(now.t, step.seconds) : 0;
    const left = lengthOf(this.steps.slice(n + 1)) + step.seconds - t;
    if (step.air === undefined) return { fill: t / step.seconds, count: Math.max(1, Math.ceil(step.seconds - t)), left };
    return { fill: this.at < 0 ? 0 : airNow(this.steps, this.ahead === null ? { ...now, waits: null, over: null } : now), count: Math.min(step.seconds, Math.floor(t) + 1), left };
  }

  private stands(as: "waitsAt" | "overAt"): void {
    const now = this.clock.now();
    this.stood = now - this.stepAt;
    this[as] = now;
  }

  private enter(n: number, at: number, ran: boolean): void {
    this.clear();
    this.from = ran ? null : airNow(this.steps, this.moment());
    this.ahead = null;
    this.at = n;
    this.stepAt = at;
    this.waitsAt = null;
    const due = at + this.steps[n].seconds * 1000, left = due - this.clock.now();
    this.timers = [
      this.clock.later(() => n + 1 < this.steps.length && this.on.cue(n + 1), Math.max(0, left - this.on.lead())),
      this.clock.later(() => {
        const now = this.clock.now();
        // Each begins when the one before it was due to end, so nothing adds up over ten minutes.
        if (n + 1 < this.steps.length) this.enter(n + 1, now - due > LATE_MS ? now : due, true);
        else this.on.done();
      }, left),
    ];
    this.on.step();
  }
}

/** What it needs of the talk it is in. */
export interface CompanyTalk {
  /** Its body goes along, or is on its own again (engine.ts). */
  join: (pose: Joined | null, left?: () => void) => void;
  /** Says a line aloud, over whatever it was saying. `begun`: its voice has started. `failed`: it has none, or that broke. */
  say: (line: string, begun: () => void, failed: () => void) => void;
  hush: () => void;
  /** What of it is in the bubble now. */
  shown: (now: TogetherShown | null) => void;
  /** They have come to the end of it, and this is the last line. */
  ended: (kind: TogetherKind, line: string, aloud: boolean) => void;
}

/** Until it has heard how long a voice takes to start, in ms, and the most that it goes by. */
const LEAD_MS = 250, LEAD_MOST_MS = 1500;
/** After something else was said, it goes on this long after a voice, after nothing was heard, and after words to read. */
const SPOKEN_MS = 500, NOTHING_MS = 300, READ_MS = 3000;
/** With something to press under those words. */
const KEYS_MS = 6000;
/** Asked to wait, it is over after this long: nobody is coming back to it. */
const PAUSED_MS = 5 * 60_000;
const readMs = (line: string): number => wordsOf(line).reduce((all, w) => all + wordMs(w), 0);

interface Now {
  ask: TogetherAsk;
  plan: Plan;
  session: Session;
  /** How it breathes. */
  pace: Pace | null;
  aloud: boolean;
  paused: boolean;
  aside: boolean;
}

export class Company {
  private now: Now | null = null;
  /** The last one, and the line it ended with, to do again. */
  private last: { ask: TogetherAsk; line: string } | null = null;
  private lead = LEAD_MS;
  private going: (() => void) | null = null;
  private landing: (() => void) | null = null;

  constructor(
    private readonly talk: CompanyTalk,
    private readonly clock: Clock,
  ) {}

  /** They are in the middle of something. */
  get on(): boolean {
    return this.now !== null;
  }
  /** They haven't begun: it is saying how it goes. */
  get opening(): boolean {
    return this.now !== null && this.now.session.at < 0;
  }

  /** Begins. What it says first; it takes its place meanwhile, and the first step follows by itself (`phase`). */
  begin(ask: TogetherAsk, aloud: boolean): string {
    this.drop();
    this.landing?.();
    this.landing = null;
    const plan = planFor(ask, aloud);
    const session = new Session(plan.steps, this.clock, {
      cue: (n) => this.cue(n),
      lead: () => (this.now?.aloud ? this.lead : 0),
      step: () => this.show(),
      done: () => this.finish(),
    });
    this.now = { ask, plan, session, pace: ask.kind === "breathe" ? PACES[ask.pace] : null, aloud, paused: false, aside: false };
    // Asked for something that takes all of it, its body leaves, and so do the words.
    this.talk.join(
      (calm) => togetherPose(plan.kind, session.steps, session.moment(), calm),
      () => this.now?.session === session && this.drop(),
    );
    this.show();
    return plan.open;
  }

  /** The last one, where `line` is what it ended with. */
  before(line: string): TogetherAsk | null {
    return this.last?.line === line ? this.last.ask : null;
  }

  /** The talk is in another phase: this waits while something else is said, and goes on once that has been heard or read. */
  phase(is: TalkPhase, was: TalkPhase, { trouble, reply, offer, show, undo }: TalkState): void {
    const { now } = this;
    if (!now) return;
    this.stay();
    if (is !== "idle") {
      this.talk.hush();
      now.session.wait();
      if (!now.aside) this.change({ aside: true });
      return;
    }
    const line = trouble ?? (was === "thinking" ? reply : "");
    // With nothing to hear or read, what to do is back in the bubble at once.
    if (!line && was !== "speaking") {
      if (!now.paused) now.session.heads(this.breath(now));
      this.change({ aside: false });
    }
    const ms = line ? Math.max(offer || show || undo.length ? KEYS_MS : READ_MS, readMs(line)) : was === "speaking" ? SPOKEN_MS : NOTHING_MS;
    this.going = this.clock.later(() => this.goOn(), ms);
  }

  /** What that is about what they are doing, or null for anything else. */
  hears(say: string): CompanyWord | null {
    return this.now && companyWord(say, this.now.plan.kind);
  }

  /** Does what a word about it asks. False for one that needs an answer (`answer`). */
  does(word: CompanyWord): boolean {
    const { now } = this;
    if (!now || word === "stop" || word === "left") return false;
    const { session } = now;
    if (word === "slower" || word === "faster") this.breathes(now, word === "slower" ? 1 : -1);
    else if (word === "aloud" || word === "quiet") {
      this.talk.hush();
      this.change({ aloud: word === "aloud" });
    } else if (word === "pause") {
      this.stay();
      this.talk.hush();
      session.wait();
      this.change({ paused: true, aside: false });
      this.waits();
    } else if (word === "next" && session.at === session.steps.length - 1) this.finish();
    else if (word !== "go" || !session.runs) {
      this.stay();
      session.go(session.at < 0 ? 0 : word === "next" ? session.at + 1 : word === "back" ? Math.max(0, session.at - 1) : this.breath(now), word === "next");
      this.change({ paused: false, aside: false });
    }
    return true;
  }

  /** What it says to the other two: that they leave it there, or how long it still takes. */
  answer(word: "stop" | "left"): string {
    const { now } = this;
    if (!now || word === "stop") {
      this.end();
      return TOGETHER_SAYS.left;
    }
    return leftLine(now.plan.kind, now.session.where().left, now.session.at, now.session.steps.length);
  }

  /** How far they are, or null where there is nothing. */
  where(): Where | null {
    return this.now?.session.where() ?? null;
  }

  /** It is over before its time, without a word. */
  end(): void {
    if (!this.now) return;
    this.last = { ask: this.now.ask, line: TOGETHER_SAYS.left };
    this.land();
  }

  /** The window is going. */
  close(): void {
    this.drop();
    this.landing?.();
    this.landing = null;
    this.talk.join(null);
  }

  private finish(): void {
    const { now } = this;
    if (!now) return;
    this.last = { ask: now.ask, line: now.plan.close };
    this.land();
    this.talk.ended(now.plan.kind, now.plan.close, now.aloud);
  }

  /** Its body comes down and stands, and then it is on its own again. */
  private land(): void {
    this.now?.session.finish();
    this.drop();
    this.landing = this.clock.later(() => {
      this.landing = null;
      this.talk.join(null);
    }, LAND_S * 1000);
  }

  /** No more of it. */
  private drop(): void {
    const { now } = this;
    if (!now) return;
    this.stay();
    this.now = null;
    now.session.clear();
    this.talk.hush();
    this.talk.shown(null);
  }

  /** It doesn't go on, or end, by itself after all. */
  private stay(): void {
    this.going?.();
    this.going = null;
  }

  private goOn(): void {
    const { now } = this;
    this.going = null;
    if (!now) return;
    if (now.paused) this.waits();
    else now.session.go(this.breath(now));
    this.change({ aside: false });
  }

  /** It waits for the person, though not for ever. */
  private waits(): void {
    this.going = this.clock.later(() => this.end(), PAUSED_MS);
  }

  /** Where it goes on from after a wait: the beginning of the breath they were in, or of the stretch. */
  private breath({ session, pace }: Now): number {
    return Math.max(0, session.at - (pace && session.at > 0 ? session.at % pace.filter(Boolean).length : 0));
  }

  /** Slower or quicker, from the next breath in. It goes on for about as long as it would have. */
  private breathes(now: Now, by: 1 | -1): void {
    const { session, pace } = now;
    if (!pace) return;
    const next = pacedBy(pace, by), from = session.at < 0 ? 0 : this.breath(now) + pace.filter(Boolean).length;
    const left = lengthOf(session.steps.slice(from));
    if (!left) return;
    now.pace = next;
    session.steps = [...session.steps.slice(0, from), ...breathsOf(next, Math.max(1, Math.round(left / next.reduce((all, s) => all + s, 0))), true)];
  }

  private cue(n: number): void {
    const { now } = this, line = now?.session.steps[n].aloud;
    if (!now?.aloud || !line) return;
    const asked = this.clock.now();
    let waits = true;
    this.talk.say(
      line,
      () => {
        if (waits) this.lead = Math.min(LEAD_MOST_MS, (this.lead + this.clock.now() - asked) / 2);
        waits = false;
      },
      // The words are in the bubble, and a screen reader reads them out from here on.
      () => this.now === now && this.change({ aloud: false }),
    );
  }

  private change(to: Partial<Pick<Now, "aloud" | "paused" | "aside">>): void {
    if (!this.now) return;
    Object.assign(this.now, to);
    this.show();
  }

  private show(): void {
    const { now } = this;
    if (!now) return;
    const { plan, session, paused, aside, aloud } = now, { say, how } = paused ? TOGETHER_SAYS.paused : session.steps[Math.max(0, session.step)];
    this.talk.shown({ kind: plan.kind, at: session.step, of: session.steps.length, say, how, paused, aside, aloud });
  }
}
