// Lens Buddy: one talk, run. The runner joins the three parts: the state machine (machine.ts), the
// place the talk runs in (ports.ts) and the Buddy's body, which listens, thinks and speaks as the
// talk moves on. It is plain TypeScript with no React in it, so the whole talk (talking over an
// answer, a late answer, a voice that fails, a microphone that closes itself) is tested as it
// ships. useTalk.ts is the thin hook a window uses.
//
// One thing happens at a time. Saying something new, or opening the microphone, stops whatever was
// going on first, so the Buddy can always be talked over.
import { logFail } from "../../failsafe/calls";
import type { ClipWish } from "../clip";
import { daysAsked } from "../days";
import { NOTHING_AROUND, type Around, type BuddyLevel, type BuddyStyle, type BuddyTemper, type TalkPhase } from "../types";
import type { Joined, Playable } from "../engine";
import type { MoveId } from "../moves";
import type { Five } from "../five";
import type { Seat } from "../seat";
import type { TogetherKind } from "../together";
import { DESK_SIZES, type DeskSize, sizeOf } from "../deskSize";
import { holdsSign } from "../sign";
import { type DeskSwitch, peekFrom } from "../useDesk";
import type { AiTalkPart } from "../../ai/contract";
import { isOver as isWatched, triedOf } from "../../presence/watching";
import type { ShowAnswer, ShowNeed, ShowNews, ShowWord, WatchAnswer, WatchNews, Went } from "../../types/generated";
import type { Loudness } from "../../voice/loudness";
import type { BuddyPitch, BuddySound, BuddySpeed } from "../sounds";
import { TAUGHT_MAX, withTaught } from "../taught";
import { ACTING_BRAINS, type ActPlan, type ActStep } from "./act";
import { talkAsText } from "./asText";
import { KEEPING_BRAINS, brainFor, type BuddyBrain, type ClaudeWhich } from "./brains";
import { CARE, needsCare } from "./care";
import { COPY_SAYS, copyingAsked, movesAsked, untaughtAsked, type CopyAsk, type CopyPort, type TaughtPort } from "./copying";
import { dressAsked, plainAsk, type Dressing, type Itself } from "./dress";
import { FIVE_SAYS, handUp } from "./fives";
import { STAY_HERE, goAsked, goLine, type GoAsk } from "./going";
import { playAsked, type Game, type Played } from "./games";
import { wallpaperAsked } from "./restyle";
import { asksHow, cited, withoutMarks, type GuideFound, type GuideNotes, type HowAsked, type ShowPlace } from "./guide";
import { INITIAL_TALK, MAX_READ, MAX_SAY, forVoice, reduceTalk, tidyReply, poseOf, type LearnedShown, type Offer, type RingShown, type TalkEvent, type TalkState, type TalkTurn, type WalkShown } from "./machine";
import { moreFor, promptFor } from "./persona";
import type { Called, SpeakOptions, TalkPorts, WatchPort } from "./ports";
import { movingAsked, stillAsked } from "./moving";
import { callsOff, clipAsked, clipLineFor, copyAsked, deskAsked, goodNight, keepAsked, peekAsked, quickReply, sizeAsked, withoutName, wordFor } from "./quick";
import { birthdayFrom, calledFrom, memoryFor, rememberAsked } from "./remember";
import { Company, WINDOW_CLOCK, type Clock, type Where } from "./session";
import { SHOW_KEYS, SHOW_SAYS, cantPress, isOver, moreAsked, nextAsked, ringAnswer, ringOf, ringWord, showedLine } from "./showing";
import { signAsked, type SignAnswer } from "./signs";
import { voiceAsked, voiceFor } from "./sounding";
import { tellAsked } from "./tell";
import { TOGETHER_SAYS, couldHelp, togetherAsked, type CompanyWord, type TogetherAsk } from "./together";
import { LEFT_LINE, allLine, didLine, endLine, outOf, stepLine, walkAsked, walkWord, type WalkFound } from "./walk";
import { WATCH_SAYS, asksAbout, watchSays } from "./watching";

/**
 * The switch that puts it on the desktop. `here`: the Buddy that talks is the one standing there, and `once`
 * does something as soon as that is where it was sent.
 */
export type TalkDesk = DeskSwitch & { here?: boolean; once?: (there: () => void) => void };

export interface TalkOptions {
  /** What the Buddy is called. */
  name: string;
  brain: BuddyBrain;
  /** Which Claude answers on a Claude plan. */
  claude?: ClaudeWhich;
  /** Says answers aloud as well as showing them. */
  speak: boolean;
  /** How it sounds (sounds.ts). */
  voice: string;
  speed?: BuddySpeed;
  pitch?: BuddyPitch;
  /** After a spoken answer to something spoken, listens once more by itself. */
  followUp?: boolean;
  /** How it is (temper.ts): the manner it answers in. */
  temper?: BuddyTemper;
  /** How it looks now, and how to change that, so it can be dressed by saying so. `shown` is how it is on the stage this moment. With `saved`, it can also be one of those, be told to be calmer or livelier, and to dress for the weather. */
  dress?: { now: BuddyStyle; saved?: Itself["saved"]; level?: BuddyLevel; weather?: boolean; shown?: () => BuddyStyle; change: (to: Dressing) => void };
  /** What the person asked it to remember, and how to change that. */
  memory?: { now: readonly string[]; change: (to: readonly string[]) => void };
  /** The switch that puts it on the desktop, where there is one. */
  desk?: TalkDesk | null;
  /** Its camera, to copy the person and be taught by them. Left out where there is none to be had. */
  copying?: CopyPort;
  /** The moves they taught it. */
  taught?: TaughtPort;
  /** Opens the panel that makes a clip, a picture or a sticker of it, on what was asked for. Left out where there is no such panel. */
  clip?: ((wish: ClipWish) => void) | null;
  /** May do things on this PC, where the place it runs in can (ports.act). */
  acts?: boolean;
  /**
   * Called with words that were not answered, so they can go back in the box: what had been heard
   * when something other than the person closed the microphone or it failed part-way (`heard`), and
   * what was asked when the brain could not answer.
   */
  onKept?: (text: string, heard?: boolean) => void;
}

/** What a talk moves: the Buddy's body. The engine is one (engine.setTalk, engine.word). */
export interface TalkBody {
  setTalk(phase: TalkPhase): void;
  word(): void;
  /** How loud its voice is from now on. */
  sound?(sound: Loudness): void;
  /** Plays a move it was asked for by name, and any others behind it. */
  perform?(move: Playable, ...then: readonly Playable[]): void;
  /** Stops moving: the move it is in, and any still to come. */
  still?(): void;
  /** Holds something up (wear.ts `PROPS`), or puts it away with "". Returns how long that is in the air first, in ms. */
  holdUp?(id: string): number;
  /** Goes along with the person, breathing or stretching, until null. `left` is called when it does something else instead. Left out, it can't. */
  join?(pose: Joined | null, left?: () => void): void;
  /** What is going on around it, as far as its sign can show that. */
  readonly around?: Pick<Around, "timer">;
  /** What it sits on, and the hand it holds up for the person's, or null. */
  readonly seated?: Seat | null;
  readonly offers?: Five | null;
}

/** One plain line for an answer that never came. */
export function troubleLine(e: unknown): string {
  const said = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  const line = said.replace(/\s+/g, " ").trim();
  return line ? line.slice(0, 220) : "That didn't work. Try again in a moment.";
}

/** The commands of a talk that "remember that as morning" is about. */
const MAX_KEPT = 12;

/** The Undo of something that changed here (its look, its name, what it remembers), not on the PC. */
const HERE = "buddy";

/** Somewhere to look that failed: logged, and the answer is found another way. */
const unread = (e: unknown): null => {
  logFail("Lens Buddy", "look for an answer")(e);
  return null;
};

/** A lesson it is taking someone through. */
interface Walking {
  found: WalkFound;
  at: number;
  /** Under way. Put down for now, "go on" picks it up. */
  on: boolean;
  /** The person has done what this step asks. */
  did: boolean;
  /** They are talking, not typing: the microphone opens again after a line of its own. */
  spoken: boolean;
}

/** A ring that they asked for. It can still be up while the bubble has something else in it. */
interface Up {
  id: number;
  /** They are talking, not typing. */
  spoken: boolean;
  /** It goes from one thing to the next as they point. */
  each?: boolean;
}

/** An ask in which the AI shows them something, one step at a time. */
interface Guided {
  ask: number;
  spoken: boolean;
  aloud: boolean;
  /** What it has shown them. */
  showed: string[];
}

/** A talk with a brain that remembers it by itself. */
interface Thread {
  id: string;
  /** Who is talking, and what they were told at the start. When any of that changes, it is another talk. */
  of: string;
  /** The last line it knows. */
  knows: TalkTurn | null;
}

/** One thing said, and what is needed to answer it. */
interface Question {
  say: string;
  /** It came through the microphone. */
  spoken: boolean;
  /** Their pointer may be where they typed it. */
  typed: boolean;
  /** The ring that is up, if the last answer was about that. */
  ring: RingShown | null;
  word: ReturnType<typeof wordFor>;
  /** A word about the lesson under way. */
  step: ReturnType<typeof walkWord>;
  /** Asked, in the middle of something they do together, to stop or how long it still takes. */
  during: "stop" | "left" | null;
  /** To do the last one of those again. */
  anew: TogetherAsk | null;
  /** What Lens has read in an app, when they ask a brain about that. */
  about?: string;
  /** The answer is said aloud. */
  aloud: boolean;
  /** The answer before this one. */
  was: TalkState;
  before: readonly TalkTurn[];
  live: () => boolean;
  onStep: (step: ActStep) => void;
  onText: (soFar: string) => void;
  signal: AbortSignal;
}

/** Something said to it, and how things stood then. */
interface Heard {
  typed: string;
  /** Without its name in front. */
  asked: string;
  spoken: boolean;
  /** It is answered aloud, whatever is chosen for answers. */
  loud: boolean;
  was: TalkState;
  /** Nothing was going on. */
  quietly: boolean;
}

/** One answer, and what goes with it. */
interface Answer {
  text: string;
  /** What stays in the talk in its place. */
  noted?: string;
  /** What the person said is private: it leaves the talk. */
  hush?: boolean;
  show?: ShowPlace | null;
  offer?: Offer | null;
  /** Things to say next, a key for each. */
  choices?: readonly string[];
  /** Puts back what it changed here, and says so. */
  back?: () => string;
  /** Whether it is said aloud, and how, where the answer has just changed that. */
  speak?: boolean;
  sound?: Partial<BuddySound>;
  /** Done once the answer has been said. */
  after?: () => void;
  /** The step of a lesson this is, or null when the lesson is over. */
  walk?: WalkShown | null;
  /** The brain that said this remembers the talk, and knows it up to here. */
  thread?: Thread | null;
  /** Up until the person puts it away. */
  stays?: boolean;
  /** The ring this is about, and what was said to get it. */
  ring?: RingShown | null;
  sought?: string;
  /** Asks about something it learned. */
  learned?: LearnedShown | null;
}

/** What of a change is heard in the answer that makes it. */
const soundIn = ({ speak, voice, speed, pitch }: Dressing): Pick<Answer, "sound" | "speak"> => ({
  sound: { ...(voice === undefined ? {} : { voice }), ...(speed ? { speed } : {}), ...(pitch ? { pitch } : {}) },
  ...(speak === undefined ? {} : { speak }),
});

/** What it does once it is where it was sent, and what it says when it is there already. */
interface Next {
  line: string;
  does: () => void;
}
function onceThere(desk: TalkDesk, went: Went | null, { does }: Next): void {
  if (went === "here" || ((went === "goes" || went === "waits") && !desk.once)) does();
  else if (went === "goes" || went === "waits") desk.once?.(does);
}

/** What it does with its last line, at the end of something they did together. */
const WELL_DONE: Record<TogetherKind, MoveId> = { breathe: "smile", stretch: "thumbsUp", eyes: "winkRight" };

/** A brain that was asked to be ready is not asked again for this long, however much is typed. */
const READY_AGAIN_MS = 60_000;
/** The keys under a step are the same as under the one before it, for whoever has heard them this long ago. */
const KEYS_KNOWN_MS = 60_000;
/** An answer to something else stays in the bubble this long before the step that waits is back in it. */
const STEP_BACK_MS = 6_000;
/** How it went on with this many rings is kept until it is known whose they are. */
const EARLY = 6;

export class TalkRunner {
  private state: TalkState = INITIAL_TALK;
  /** A fresh number for each thing asked or stopped, so a late answer is never taken for a new one. */
  private tickets = 0;
  /** The ask or the spoken line under way. Aborting it stops it. */
  private running: AbortController | null = null;
  private mic: { stop: () => void; drop: () => void } | null = null;
  /** Which opening of the microphone is the current one. An earlier one's late words are ignored. */
  private micTurn: object | null = null;
  /** The plain commands done in this talk, as they were said, for "remember that as morning". */
  private did: string[] = [];
  /** The talk as it was when the microphone opened. */
  private held: TalkState = INITIAL_TALK;
  /** Puts back what the last answer changed here. */
  private back: (() => string) | null = null;
  /** The line remembered last in this talk. "Forget that" means it, or, with none, never mind. */
  private latest = "";
  private walk: Walking | null = null;
  /** The game under way, or the last one, to play again. Anything else that is said ends it. */
  private game: Game | null = null;
  private thread: Thread | null = null;
  /** When its brain was last asked to be ready. */
  private readied = -READY_AGAIN_MS;
  /** Takes away the ring of the step it is at, and stops waiting for that to be done. */
  private unmark: (() => void) | null = null;
  /** The line it is saying in the middle of something they do together, or for a step that an AI shows. */
  private cue: AbortController | null = null;
  private up: Up | null = null;
  /** What was said to get the ring of the last answer, to look for it again. */
  private sought = "";
  /** How it went on with a ring that nobody here has asked for, or whose answer isn't here yet. */
  private early: readonly ShowNews[] = [];
  private guided: Guided | null = null;
  /** A step that another AI of Lens's own shows them, while this is the Buddy that stands there and points. */
  private theirs: ShowNews | null = null;
  /** What Lens watches them do, or has learned by that and waits to hear about. "Done" and "keep it" are about this. */
  private watched: WatchNews | null = null;
  /** It is over, and they were in the middle of something: they are asked about it after that. */
  private unasked: WatchNews | null = null;
  /** This many sentences are with Lens Core, which reads them for that. What comes of one is its answer. */
  private reading = 0;
  /** When the last step was over. */
  private stepOver = -KEYS_KNOWN_MS;
  /** Calls off that it is back in the bubble in a moment. */
  private unwait: () => void = () => undefined;
  private readonly company: Company;
  private readonly watchers = new Set<() => void>();

  /**
   * `ports` and `options` may be swapped at any time (a voice that arrives late, a new name): the
   * talk carries on, and the next thing said uses the new ones.
   */
  constructor(
    private readonly body: TalkBody,
    public ports: TalkPorts,
    public options: TalkOptions,
    private readonly clock: Clock = WINDOW_CLOCK,
  ) {
    this.company = new Company(
      {
        join: (pose, left) => this.body.join?.(pose, left),
        say: this.cued,
        hush: () => this.cue?.abort(),
        shown: (now) => this.dispatch({ kind: "together", now }),
        ended: (kind, text, aloud) => {
          this.tell(text, false, { aloud, choices: [TOGETHER_SAYS.again] });
          this.body.perform?.(WELL_DONE[kind]);
        },
      },
      clock,
    );
  }

  /** The talk as it stands. The same object until something changes. */
  readonly now = (): TalkState => this.state;

  /** Calls `fn` after every change. Returns how to stop being called. */
  readonly watch = (fn: () => void): (() => void) => {
    this.watchers.add(fn);
    return () => {
      this.watchers.delete(fn);
    };
  };

  /** Says something to the Buddy, as typed. */
  readonly send = (text: string): void => this.take(text, false);

  /** Called by name somewhere else in Lens. "Make Buddy blue" leaves out a word, "make Buddy dance" doesn't. */
  readonly called = ({ say, make, aloud }: Called): void => {
    const { dress } = this.options;
    this.take(make && dress && dressAsked(`be ${say}`, dress.now, this.itself()) ? `be ${say}` : say, false, aloud);
  };

  /** What it is and has, for a sentence that changes that. */
  private itself(): Itself | undefined {
    const { name, brain, speak, temper = "calm", dress } = this.options;
    return dress?.saved && { name, ...this.sound(), speak, brain, temper, level: dress.level ?? "passive", weather: dress.weather ?? false, saved: dress.saved };
  }

  /** `spoken`: it came through its own microphone. */
  private take(text: string, spoken: boolean, loud = false): void {
    const typed = text.replace(/\s+/g, " ").trim();
    if (!typed) return;
    const asked = withoutName(typed, this.options.name);
    const was = this.last();
    const heard = { typed, asked, spoken, loud, was, quietly: was.phase === "idle" };
    // While an AI takes them through something, "next" and "do it for me" are to the step. Anything else is said to the Buddy.
    const toStep = this.guiding() ? ringWord(asked) : null;
    const callOff = callsOff(asked) ? this.ports.act?.callOff : undefined;
    const watches = this.watched && !toStep ? this.ports.watches : null;
    if (!callOff && !watches) {
      if (toStep) this.hears(toStep);
      else this.reply(heard);
      return;
    }
    // "Stop" is to what Lens is about to do before it is to anything of the Buddy's own. Its voice stops either way.
    if (toStep) this.cue?.abort();
    else this.quit();
    const turn = this.tickets;
    void (async () => {
      const off = (await callOff?.(asked).catch(unread)) ?? null;
      const about = watches && !off ? await this.reads(watches, asked) : null;
      if (turn !== this.tickets) return;
      if (toStep && !off) this.hears(toStep);
      else this.reply(heard, off, about);
    })();
  }

  /** What they want of what Lens watches, or has learned. Null: it is about something else. What goes wrong with it is an answer too. */
  private async reads(port: WatchPort, say: string): Promise<WatchAnswer | null> {
    this.reading++;
    try {
      return await port.watch(say);
    } catch (e) {
      logFail("Lens Buddy", "read what was said about what it watches")(e);
      return { came: "said", text: troubleLine(e), learned: this.watched && isWatched(this.watched) ? this.watched : null };
    } finally {
      this.reading--;
    }
  }

  /** `off`: what to say about something that Lens won't do after all. `about`: what came of it for something that Lens watches. */
  private reply({ typed, asked, spoken, loud, was, quietly }: Heard, off: string | null = null, about: WatchAnswer | null = null): void {
    this.halt();
    this.cut();
    const given = off !== null || about !== null;
    let word = given ? null : wordFor(asked);
    // Said while a ring is up that they asked for, it can be to that.
    const ring = !given && was.ring && was.ring.id === this.up?.id ? was.ring : null;
    const other = !!ring?.more && nextAsked(asked);
    // As they point, the next one is theirs to point at.
    const toRing = ring && !other ? (ring.each && nextAsked(asked) ? "ok" : ringWord(asked)) : null;
    if (toRing === "stop" || toRing === "done" || (toRing === "ok" && !(word === "do" && was.offer))) {
      this.quit();
      if (toRing !== "ok") this.unring(toRing);
      if (toRing !== "stop") this.body.perform?.("nod");
      return;
    }
    if (toRing === "thanks") this.unring("done");
    let during = given ? null : this.company.hears(asked);
    // "Yes" can be to what it has just offered.
    if (during === "go" && word === "do" && was.offer) during = null;
    if (during && during !== "stop" && during !== "left") {
      // A word about what they do together is no part of the talk, and nothing is said about it.
      this.quit();
      this.company.does(during);
      return;
    }
    let step = !given && !during && this.walk && this.ports.walk ? walkWord(asked, this.walk.on) : null;
    // "Yes" is to what it has just offered, and "stop" while it talks is to its voice. With neither, they are to the lesson.
    if (step === "next" && word === "do" && was.offer) step = null;
    if (this.walk?.on && word === "stop" && quietly) step = "end";
    // "Stop" in a game ends that, and says how it stood.
    const ends = quietly && word === "stop" && this.game !== null && this.game.kind !== "again";
    // While it copies the person, "stop" is to that.
    const { copying } = this.options;
    const lets = quietly && word === "stop" && !during && !ends && !step && typeof copying === "object" && copying.on;
    if (!during && !step && !ends && !lets && (word === "stop" || (word === "forget" && !this.latest))) {
      this.quit();
      if (word === "stop") this.stands();
      return;
    }
    if (word === "clear") {
      this.clear();
      this.dispatch({ kind: "undone", line: "Forgotten." });
      return;
    }
    // "Do it" is what it has just offered to do, read again like anything else that is said. So is "press it", and "what is
    // it for" when there is more to tell.
    const { label } = was.offer ?? {};
    const offered = (word === "do" && !step) || (toRing === "doIt" && label === SHOW_KEYS.press) || (label === SHOW_KEYS.more && (asked === was.offer?.say || moreAsked(asked))) ? was.offer : null;
    if (offered) word = null;
    // Lens presses it now, so nobody has to be shown where it is.
    if (offered && label === SHOW_KEYS.press) this.unring("done");
    // Anything else is a question of its own: it goes over things only for as long as all they do is point.
    if (this.up?.each && !toRing && word !== "again" && word !== "show") this.unring();
    const cant = toRing === "doIt" && !offered && ring ? { text: cantPress(ring, this.mayAct()), ring, choices: was.choices } : null;
    const say = ends && !step ? "stop" : lets ? "stop copying me" : other ? SHOW_KEYS.next : offered?.say ?? asked;
    const ask = ++this.tickets;
    const { turns: before } = this.state;
    this.dispatch({ kind: "say", text: offered?.say ?? typed, ask });
    const stopper = new AbortController();
    this.running = stopper;
    const ports = this.ports;
    const { name } = this.options;
    const sound = this.sound();
    const live = () => this.running === stopper && !stopper.signal.aborted;
    let steps = 0;
    const says = (speak: boolean = loud || this.options.speak): boolean => speak && ports.speak !== null;
    // An Undo is kept even when the person has just pressed Stop: that step has run.
    const onStep = (step: ActStep) => {
      if (step.undo) this.dispatch({ kind: "undoable", ask: this.state.ask, id: step.undo });
      if (!live()) return;
      if (step.shows && this.guided?.ask !== ask) this.guided = { ask, spoken, aloud: says(), showed: [] };
      if (step.line || step.shows) steps++;
      this.dispatch({ kind: "step", ask, line: step.line, waits: step.waits });
    };
    const onText = (soFar: string) => live() && this.dispatch({ kind: "delta", ask, text: tidyReply(soFar, name) });
    const anew = word === "again" ? this.company.before(was.reply) : null;
    const question: Question = { say, about: offered?.about, spoken, typed: !spoken && !loud, ring, word, step, during, anew, aloud: says(), was, before, live, onStep, onText, signal: stopper.signal };
    const answered: Promise<Answer> = off ? Promise.resolve({ text: off }) : cant ? Promise.resolve(cant) : about ? this.learnt(about, question) : this.answer(question);
    answered
      .then(async (a) => {
        if (!live()) {
          // Nobody waits for what it is about any more.
          if (a.ring && a.ring.id !== this.up?.id) ports.shows?.word(a.ring.id, "stop");
          return;
        }
        // A brain may do as it was asked and add nothing.
        const reply = tidyReply(a.text, name, a.noted ? MAX_READ : MAX_SAY) || (steps ? "Done." : "");
        // With the microphone open for a word about the last step, nothing talks into it.
        const aloud = says(a.speak) && reply !== "" && this.state.beside === null;
        const showed = this.guided?.ask === ask ? showedLine(this.guided.showed) : "";
        this.guided = null;
        this.back = a.back ?? null;
        // An answer that keeps the ring is about the same thing as the one before it.
        this.sought = a.sought ?? (a.ring ? this.sought : "");
        if (a.back) this.dispatch({ kind: "undoable", ask, id: HERE });
        this.dispatch({ kind: "answered", ask, text: reply, aloud, noted: a.noted ?? (showed ? `${showed} ${reply}` : undefined), hush: a.hush, show: a.show, offer: a.offer, choices: a.choices, known: a.choices?.join() === was.choices.join(), walk: a.walk, stays: a.stays, learned: a.learned, ring: a.ring });
        if (a.learned) this.unasked = null;
        if (a.thread) a.thread.knows = this.state.turns[this.state.turns.length - 1] ?? null;
        // What has left the talk leaves the brain that remembers it too.
        if (a.hush) this.forgotten();
        if (a.ring) this.raised(a.ring, spoken);
        if (!live()) return;
        if (!aloud || !ports.speak) {
          a.after?.();
          return;
        }
        try {
          await ports.speak(forVoice(reply), { ...sound, ...a.sound, signal: stopper.signal, ...this.follow(live) });
        } catch (e) {
          // A voice that fails is logged. The answer is not lost: it stays on screen, in full.
          logFail("Lens Buddy", "say the answer")(e);
        } finally {
          if (live()) {
            this.dispatch({ kind: "spoken" });
            if (a.after) a.after();
            else if (spoken && this.options.followUp && !this.company.on && !this.state.served) this.open(true);
          }
        }
      })
      .catch((e: unknown) => {
        if (!live()) return;
        const unanswered = this.state.phase === "thinking" && this.state.ask === ask;
        this.cut();
        this.dispatch({ kind: "failed", ask, line: troubleLine(e) });
        // The question got no answer: it goes back to the person, ready to be asked again.
        if (unanswered) this.options.onKept?.(offered?.say ?? typed);
      })
      .finally(() => {
        if (this.running === stopper) this.running = null;
      });
  }

  /**
   * Finds the answer: in the Buddy itself, then on this PC and in Lens's Guide, and only then from the
   * brain. With none of those to look in, the brain is asked before this returns.
   */
  private async answer(q: Question): Promise<Answer> {
    const { say, word, was } = q;
    const ports = this.ports;
    const { act, guide } = ports;
    const { name, dress, memory, desk } = this.options;
    const acts = this.options.acts === true && !!act;
    const brain = brainFor(this.options.brain, ports.brains);

    if (q.step) return this.stepped(q.step, q.spoken);
    if (q.during) return { text: this.company.answer(q.during), ...(q.during === "stop" ? { choices: [TOGETHER_SAYS.again] } : {}) };
    // About something in an app, only a brain knows more.
    if (q.about && brain !== "lens") return { ...(await this.asks(q, brain)), ...(was.ring?.each ? { choices: [SHOW_KEYS.point] } : {}) };

    // The built-in brain is no one to talk to about that, and nothing else in here is to take it for an order.
    if (brain === "lens" && needsCare(say)) {
      this.company.end();
      return { text: CARE.text, offer: acts ? CARE.offer : null, stays: true };
    }

    const played = q.anew ? null : playAsked(say, this.game, ports.chance, brain === "lens");
    this.game = played?.game ?? null;
    if (played) {
      this.company.end();
      return this.play(played, q);
    }
    this.body.holdUp?.("");

    // Its sign, before anything else: what is on it can be any words, and none of them are an order.
    const sign = dress ? signAsked(say, { now: dress.now, around: this.body.around ?? NOTHING_AROUND, name, person: calledFrom(memory?.now ?? []) }) : null;
    if (sign) return this.signed(sign, acts, q);

    // Something to do together. A lesson under way waits for "go on".
    const together = this.body.join ? (q.anew ?? togetherAsked(say)) : null;
    if (together === "legs") return { text: TOGETHER_SAYS.legs };
    if (together) {
      this.unmark?.();
      if (this.walk) this.walk.on = false;
      // It can't copy someone meanwhile, so the camera goes off.
      const { copying } = this.options;
      if (typeof copying === "object" && copying.on) copying.copy(false);
      return { text: this.company.begin(together, q.aloud), walk: null };
    }

    // Somewhere to go on the desktop, and what to do once it is there.
    const go = desk ? goAsked(say, desk) : null, next = desk && go?.then ? this.next(desk, go.then) : null;
    if (desk && go && (next || !go.then)) return this.goes(desk, go, next);
    // Called over for something else, it comes, and answers that.
    if (desk?.here && go?.then && go.to === "pointer") {
      const rest = say.slice(Math.max(0, say.toLowerCase().lastIndexOf(go.then)));
      void desk.go(go.to);
      return this.answer({ ...q, say: rest, word: wordFor(rest) });
    }

    // Its moves, one or a row of them. A name the person has given to one of theirs is that one.
    const { copying: camera, taught } = this.options;
    const { seated = null, offers = null } = this.body;
    const moving = this.body.perform ? movingAsked(say, taught?.now, ports.chance, seated !== null) : null;
    if (moving) {
      const [first, ...then] = moving.moves, five = handUp(moving.moves);
      if (first === "sleep") return this.bed(moving.line);
      if (!then.length && first === "sit" && seated) return { text: "I'm sitting already." };
      if (!then.length && first === "stand" && !seated) return { text: "I'm on my feet already." };
      this.body.perform?.(first, ...then);
      // Its hand was up, and that was theirs.
      if (offers && first === offers && !then.length) return { text: FIVE_SAYS[offers].met, offer: FIVE_SAYS[offers].next };
      return { text: moving.line, ...(moving.quiet ? { speak: false } : {}), ...(five ? { offer: FIVE_SAYS[five].key } : {}) };
    }
    if (this.body.still && stillAsked(say)) {
      this.stands();
      return { text: "There." };
    }
    const lost = taught ? untaughtAsked(say, taught.now) : null;
    if (taught && lost) {
      taught.change(taught.now.filter((m) => m.id !== lost.id));
      return { text: COPY_SAYS.forgot(lost.name), back: () => (this.options.taught?.change(withTaught(this.options.taught.now, lost)), COPY_SAYS.back(lost.name)) };
    }
    if (movesAsked(say)) return { text: COPY_SAYS.list(taught?.now.map((m) => m.name) ?? []) };
    const sees = typeof camera === "object" && camera.on, mimic = copyingAsked(say, sees);
    // "Watch me" is about what they do on this PC, where Lens can see that. While it copies them, it is about them.
    const learning = acts && ports.watches && !sees ? await this.reads(ports.watches, say) : null;
    if (learning) return this.learnt(learning, q, mimic !== null && camera !== undefined);
    if (mimic) {
      if (mimic.ask !== "sees") this.unwatch();
      return this.mimics(mimic, camera, acts);
    }
    const stand = desk ? deskAsked(say) : null;
    if (desk && stand) return this.stand(desk, stand);
    const peek = desk ? peekAsked(say) : null;
    if (desk && peek) return this.peeks(desk, peek);
    const size = desk?.on ? sizeAsked(say, desk.big) : null;
    if (desk && size) return this.sized(desk, size);
    if (word === "again" && was.reply) return { text: was.reply, noted: "I said that again.", show: was.show, offer: was.offer, sought: this.sought, ...(was.walk?.here ? { walk: was.walk } : {}), ...(q.ring ? { ring: q.ring, choices: was.choices } : {}) };
    if (word === "undo") return { text: was.undo.length ? await this.putBack(was.undo) : "There's nothing to put back." };
    const copying = ports.copy ? copyAsked(say) : null;
    if (ports.copy && copying) return { text: await this.copied(ports.copy, copying, was.reply, q.before) };
    const clip = clipAsked(say);
    if (clip) {
      this.options.clip?.(clip);
      return { text: clipLineFor(clip, !!dress?.saved?.some((b) => b.name.toLowerCase() !== name.toLowerCase()), !!this.options.clip) };
    }
    if (word === "show" && was.walk?.here && this.walk) {
      const { found, at } = this.walk;
      if (!found.walk.steps[at].place) return { text: "There's nothing to show for this one.", walk: was.walk };
      await ports.walk?.show(found.walk.steps[at]);
      return { text: "Here it is.", walk: was.walk };
    }
    if (word === "show" && q.ring) return { text: SHOW_SAYS.round, offer: was.offer, choices: was.choices, ring: q.ring };
    if (word === "show" && !was.show && this.sought) {
      const again = await this.looks({ ...q, say: this.sought }, "any");
      if (again?.news) return this.rung(again.news, this.sought, q);
    }
    if (guide && was.show && (word === "show" || (word === "do" && brain === "lens"))) {
      await guide.show(was.show);
      return { text: word === "show" ? "Here it is." : "I can only show you that one. Here it is.", show: was.show, offer: was.offer };
    }

    const around = ports.walk ? walkAsked(say) : null;
    if (ports.walk && around === "all") return { text: allLine(await ports.walk.names()), noted: "What I can teach you." };
    const lesson = ports.walk && around && around !== "all" ? await ports.walk.find(around.about).catch(unread) : null;
    if (lesson) return this.begin(lesson, q.spoken);

    if (dress && ports.wallpaper && wallpaperAsked(say)) {
      const own = await ports.wallpaper();
      if (!own) return { text: "I couldn't read your wallpaper." };
      const style = dress.now;
      dress.change({ style: { ...style, palette: "own", own } });
      return { text: "Now we match.", back: () => (this.options.dress?.change({ style }), "Back to how I was.") };
    }
    const me = this.itself();
    const dressing = dress ? dressAsked(say, dress.now, me, new Date(), dress.shown?.()) : null;
    if (dress && dressing) {
      const { to, line } = dressing;
      const was: Dressing = { ...me, style: dress.now, name };
      const old = Object.fromEntries(Object.keys(to).map((k) => [k, was[k as keyof Dressing]])) as Dressing;
      if (!Object.keys(to).length) return { text: line };
      dress.change(to);
      return { text: line, ...soundIn(to), back: () => (this.options.dress?.change(old), to.saved ? "That one isn't kept any more." : "Back to how I was.") };
    }
    const voices = me && ports.speak ? voiceAsked(plainAsk(say).toLowerCase()) : null;
    if (me && dress && voices) {
      const other = voiceFor(voices, [{ id: "", label: "Lens Voice" }, ...((await ports.findVoices?.().catch(unread)) ?? ports.voices)], me);
      if (other) {
        const { voice } = me;
        if (Object.keys(other.to).length) dress.change(other.to);
        return { text: other.line, ...soundIn(other.to), ...(other.to.voice === undefined ? {} : { back: () => (this.options.dress?.change({ voice }), "Back to the voice I had.") }) };
      }
    }

    const keep = acts ? keepAsked(say) : null;
    if (keep && act && this.did.length) {
      const line = await act.keep(keep.name, keep.last ? this.did.slice(-1) : this.did);
      this.did = [];
      return { text: line };
    }
    if (keep && /^(?:please )?(?:remember|save)\b/i.test(say)) return { text: "There's nothing to keep yet. Tell me what to do first, then say that again." };

    const told = memory ? rememberAsked(say, memory.now, this.latest) : null;
    if (memory && told) {
      const old = memory.now;
      if (told.glad) this.body.perform?.("cheer");
      if (told.memory === old) return { text: told.line, hush: told.hush };
      this.latest = told.memory.find((line) => !old.includes(line)) ?? "";
      memory.change(told.memory);
      return { text: told.line, hush: told.hush, noted: told.hush ? "Forgotten." : undefined, back: () => (this.options.memory?.change(old), "Put back.") };
    }

    const days = daysAsked(say, birthdayFrom(memory?.now ?? []), new Date());
    if (days) return { text: days };

    const what = ports.tell ? tellAsked(say) : null;
    if (what && ports.tell) {
      const { line, noted, offer, show } = await ports.tell(what);
      return { text: line, noted, show, offer: acts ? offer : null };
    }

    // Something in an app: what is under their pointer, or where a button is, when there is one of that very name.
    const seen = ports.shows ? await this.looks(q, "exact") : null;
    if (seen?.news) return this.rung(seen.news, say, q);

    // "What's 12 times 8" is a question a command answers. "How do I hide the Dock" is never an order.
    // Asked to teach something there is no lesson on, the Guide may still know what it is.
    const about = around && around !== "all" ? around.about : "";
    const how: HowAsked | null = guide ? asksHow(say) ?? (about ? { kind: "what", about, show: true } : null) : null;
    const plan: ActPlan | null = act && (!how || (how.kind === "what" && !how.show)) ? await act.read(say, acts).catch(unread) : null;
    if (plan && (!plan.guess || brain === "lens")) {
      if (!q.live()) throw new Error("Stopped.");
      // Looked up while it runs: the first time, the Guide has to be loaded.
      const place = plan.place && guide ? guide.place(plan.place).catch(unread) : null;
      const line = await plan.run(q.onStep, q.signal);
      if (plan.repeats) this.did = [...this.did, say].slice(-MAX_KEPT);
      return { text: line, noted: plan.noted, show: await place };
    }
    if (this.body.perform && goodNight(say)) return this.bed("Good night.");
    const got = guide && how ? await guide.look(how, acts).catch(unread) : null;
    if (how && got?.found?.sure) return this.fromGuide(how, got.found, acts);
    // Lens doesn't know it, so it may be in their app under another name, or in a menu that is closed.
    const near = seen ? await this.looks(q, "likely") : null;
    if (near?.news) return this.rung(near.news, say, q);
    const help = brain === "lens" && this.body.join ? couldHelp(say) : null;
    if (help) return help;
    if (brain === "lens" && act) {
      if (got?.found) return { text: got.found.text, show: got.found.show };
      // With no brain to look for it, they hear that it isn't there.
      const none = seen && !seen.loose ? await this.looks(q, "any") : null;
      return none?.news ? this.rung(none.news, say, q) : { text: quickReply(say, name, acts, calledFrom(memory?.now ?? [])) };
    }

    if (!q.live()) throw new Error("Stopped.");
    return this.asks(q, brain, got?.notes ?? null, how);
  }

  /** The brain answers. `notes`: what the Guide has on it. */
  private async asks(q: Question, brain: BuddyBrain, notes: GuideNotes | null = null, how: HowAsked | null = null): Promise<Answer> {
    const { say, about } = q;
    const { ports } = this, { guide } = ports;
    const { name, memory, temper = "calm" } = this.options;
    const acts = this.mayAct(), now = ports.now?.();
    const prompt = promptFor({ name, brain, turns: q.before, say, acts, temper, now, memory: memoryFor(memory?.now ?? []), guide: notes?.text });
    const thread = this.threadFor(brain);
    const turns = thread?.knows ? q.before.slice(q.before.lastIndexOf(thread.knows) + 1) : q.before;
    const talk = thread && this.part(thread, moreFor({ name, turns, say, now, guide: notes?.text }));
    const whole = await ports.ask(
      { prompt, say, name, brain, onStep: q.onStep, ...(about ? { about } : {}), ...(talk ? { talk } : {}), ...(acts && ACTING_BRAINS.includes(brain) ? { acts } : {}) },
      notes ? (soFar) => q.onText(withoutMarks(soFar)) : q.onText,
      q.signal,
    );
    if (!notes) return { text: whole, thread };
    const { text, show } = cited(whole, notes);
    if (show && how?.show && q.live()) await guide?.show(show);
    return { text, show, thread };
  }

  /** Has Lens look for what they asked about in their apps. */
  private async looks({ say, typed }: Question, need: ShowNeed): Promise<ShowAnswer | null> {
    return (await this.ports.shows?.show(say, typed, need)) ?? null;
  }

  /** It is shown, or there is only something to say about it. */
  private rung(news: ShowNews, sought: string, q: Question): Answer {
    // Only words leave the ring alone that is up.
    return { ...ringAnswer(news, this.mayAct(), brainFor(this.options.brain, this.ports.brains)), ring: ringOf(news) ?? (news.id ? null : q.ring), sought };
  }

  /** The ring of the last answer is up. What was heard about it before that comes now. */
  private raised({ id, each }: RingShown, spoken: boolean): void {
    this.up = { id, spoken, each };
    const early = this.early.filter((news) => news.id === id);
    this.early = [];
    for (const news of early) this.shown(news);
  }

  /** How it goes on with something that Lens shows them. Every window of Lens hears this, also about what was asked elsewhere. */
  readonly shown = (news: ShowNews): void => {
    if (news.steps) {
      this.step(news);
      return;
    }
    if (this.up?.id !== news.id) {
      this.early = [...this.early, news].slice(-EARLY);
      return;
    }
    const { spoken } = this.up, here = this.state.ring?.id === news.id, over = isOver(news.how), used = news.how === "used";
    if (over) this.up = null;
    if (used) this.body.perform?.("nod");
    if (!here) return;
    const { phase, heard } = this.state;
    // They are asking something else already.
    const busy = phase === "thinking" || (phase === "listening" && heard !== "");
    if (!news.words || busy) {
      if (over) this.dispatch({ kind: "ring", now: null, served: true, used: used || news.how === "gone" });
      return;
    }
    // The microphone that opened by itself makes way for the line, and opens again after it.
    if (phase === "listening") {
      this.shut();
      this.dispatch({ kind: "unheard" });
    }
    const { text, ...more } = ringAnswer(news, this.mayAct(), brainFor(this.options.brain, this.ports.brains));
    this.tell(text, spoken, { ...more, ring: ringOf(news) });
  };

  /** The ring they asked for goes: they have had enough of it, or don't need it any more. */
  readonly unring = (word: ShowWord = "stop"): void => {
    const { up } = this;
    if (!up) return;
    this.up = null;
    this.ports.shows?.word(up.id, word);
    if (this.state.ring?.id === up.id) this.dispatch({ kind: "ring", now: null, served: true, used: word === "done" });
  };

  /** What came of something they said about what Lens watches or has learned. `move`: they may have meant one of its own moves. */
  private async learnt(a: WatchAnswer, q: Question, move = false): Promise<Answer> {
    if (a.came === "watches") {
      // One thing at a time: what they did together is over, and a lesson waits for "go on".
      this.company.end();
      this.unmark?.();
      if (this.walk) this.walk.on = false;
      return { ...watchSays(a, move), walk: null };
    }
    const { learned: news } = a, { watches } = this.ports;
    if (a.came !== "try" || !news || !watches) return watchSays(a);
    try {
      return asksAbout(news, triedOf(await watches.run(q.onStep, q.signal), news.steps.length));
    } catch (e) {
      // Stopped on the way, or it couldn't be done: what it learned is still there to keep, unless that is over by now.
      if (this.watched?.id === news.id) this.unasked = this.watched;
      this.askAgain();
      throw e;
    }
  }

  /** How it goes with what Lens watches them do. Every window of Lens hears this. */
  readonly learns = (news: WatchNews): void => {
    const { phase, heard, learned } = this.state;
    const over = isWatched(news), waits = over && news.steps.length > 0 && news.how !== "kept";
    this.watched = !over || waits ? news : null;
    this.unasked = null;
    const mine = learned?.id === news.id;
    // The Buddy that stands there says it. In the studio, that is the other one, or the bar at the top of the screen.
    if ((!mine && !this.options.desk?.here) || this.reading) return;
    if (phase === "thinking" || (phase === "listening" && heard !== "")) {
      this.unasked = waits ? news : null;
      return;
    }
    if (!over && news.how !== "not") return;
    if (news.how === "dropped" && !mine) return;
    if (phase === "listening") {
      this.shut();
      this.dispatch({ kind: "unheard" });
    }
    if (news.how === "dropped") this.dispatch({ kind: "undone", line: WATCH_SAYS.forgotten });
    else if (waits) this.asksToKeep(news);
    else this.tell(news.line || WATCH_SAYS.nothing, false, news.how === "changed" ? { noted: WATCH_SAYS.nothing } : {});
  };

  /** Asks whether to keep what it learned. */
  private asksToKeep(news: WatchNews): void {
    this.unasked = null;
    const { text, ...more } = asksAbout(news);
    this.tell(text, false, more);
  }

  /** They want something else of it than to watch. What it has noted by then waits for them. */
  private unwatch(): void {
    const { watched } = this;
    if (watched && !isWatched(watched)) void this.ports.watches?.watch(watched.steps.length ? "stop" : "never mind").catch(unread);
  }

  /** An AI takes them through something: a step waits for them, or it looks for the next one. */
  private readonly guiding = (): boolean => !!this.state.ring?.step || (this.state.phase === "thinking" && this.guided?.ask === this.state.ask);

  /** A step that an AI of Lens's own shows them: the one they talk to here, or any other while it is this Buddy that points at it. */
  private step(news: ShowNews): void {
    const { ring, phase, ask, beside } = this.state;
    const { desk, speak, followUp } = this.options;
    if (isOver(news.how)) {
      if (this.theirs?.id === news.id) this.theirs = null;
      if (ring?.id !== news.id) return;
      if (news.how === "used") this.body.perform?.("nod");
      this.stepGone();
      return;
    }
    const own = phase === "thinking" && this.guided?.ask === ask ? this.guided : null;
    if ((!own && !desk?.here) || !news.words) return;
    this.theirs = own ? null : news;
    // In the middle of a talk of its own, that comes first (`dispatch`).
    if (!own && phase !== "idle") return;
    if (own) own.showed.push(news.words);
    else this.company.end();
    // Nobody has said a word to the last one yet.
    if (beside === "") this.shut();
    // The Buddy that stands there says it. In the studio, that is the other one.
    const aloud = (own ? own.aloud && (!!desk?.here || !desk?.on) : speak && this.ports.speak !== null) && !beside;
    this.dispatch({ kind: "ring", now: { id: news.id, step: news.words, known: this.clock.now() - this.stepOver < KEYS_KNOWN_MS, aloud, never: news.never, more: false } });
    if (aloud) this.cued(news.words, () => undefined, () => undefined, () => own?.spoken && followUp && this.open(true));
  }

  /** That step is over, or the AI goes on with it. */
  private stepGone(): void {
    this.cue?.abort();
    this.stepOver = this.clock.now();
    this.dispatch({ kind: "ring", now: null });
  }

  /** What they say to a step. "Wait" and "OK" ask for nothing, so that is a nod. */
  private hears(word: NonNullable<ReturnType<typeof ringWord>>): void {
    if (word !== "ok" && word !== "thanks") this.toStep(word);
    if (word !== "stop") this.body.perform?.("nod");
  }

  /** "Next", "Do it for me" or "Stop", to the step that waits for them. */
  readonly toStep = (word: ShowWord): void => {
    const { ring, phase } = this.state;
    this.cue?.abort();
    // The AI that shows it stops too.
    if (word === "stop" && phase === "thinking") {
      this.quit();
      return;
    }
    if (!ring?.step) return;
    this.theirs = null;
    this.ports.shows?.word(ring.id, word);
    this.stepGone();
  };

  /** An AI was in the middle of showing them something. How far they came stays in the talk, for whatever they ask next. */
  private cut(): void {
    const { guided } = this, showed = guided ? showedLine(guided.showed) : "";
    this.guided = null;
    if (guided) this.stepOver = this.clock.now();
    if (showed && guided?.ask === this.state.ask) this.dispatch({ kind: "cut", text: showed });
  }

  /** Its sign goes up, has other words on it, or comes down. One with a new timer on it starts that first. */
  private async signed({ line, style, timer, away }: SignAnswer, acts: boolean, q: Question): Promise<Answer> {
    const { act } = this.ports;
    if (timer) {
      const plan = act && acts ? await act.read(`timer ${timer} seconds`, acts).catch(unread) : null;
      if (!plan) return { text: 'I can hold up a timer, but not start one yet. Turn on "Do things on this PC" in the Voice panel, and I can do both.' };
      if (!q.live()) throw new Error("Stopped.");
      await plan.run(q.onStep, q.signal);
    }
    const { dress, desk } = this.options;
    if (!dress || !style) return { text: line };
    // It takes both hands.
    if (holdsSign(style)) this.company.end();
    const was = dress.now;
    dress.change({ style });
    // Only on the desktop can others read that nobody is there.
    const offer = away && desk && !desk.on ? { say: "come out on my desktop", line: "Stand on your desktop with it", label: "Come out" } : null;
    return { text: offer ? `${line} On your desktop, others can read it.` : line, offer, back: () => (this.options.dress?.change({ style: was }), "Back to how I was.") };
  }

  /** The talk a brain that remembers is in, or null for one that doesn't. */
  private threadFor(brain: BuddyBrain): Thread | null {
    if (!this.ports.keep || !KEEPING_BRAINS.includes(brain)) return null;
    const { name, temper, claude, memory } = this.options;
    const of = JSON.stringify([brain, claude, name, temper, this.mayAct(), memory?.now]);
    if (this.thread?.of !== of) {
      this.forgotten();
      this.thread = { id: crypto.randomUUID(), of, knows: null };
    }
    return this.thread;
  }

  private readonly part = ({ id }: Thread, more: string): AiTalkPart => ({ id, more, which: this.options.claude ?? "balanced" });
  private readonly mayAct = (): boolean => this.options.acts === true && !!this.ports.act;

  /** Something is about to be said: a brain that takes a moment to start is started now. */
  readonly ready = (): void => {
    const thread = this.state.phase === "thinking" ? null : this.threadFor(brainFor(this.options.brain, this.ports.brains));
    const now = performance.now();
    if (!thread || now - this.readied < READY_AGAIN_MS) return;
    this.readied = now;
    this.ports.keep?.ready(this.part(thread, ""), this.mayAct());
  };

  /** A brain that remembers the talk forgets it. */
  private forgotten(): void {
    if (this.thread) this.ports.keep?.over(this.thread.id);
    this.thread = null;
    this.readied = -READY_AGAIN_MS;
  }

  /** A turn of a game. Nobody knows how a coin or a die falls before it has landed. */
  private async play({ text, prop = "", doing = "", moves, late, choices }: Played, q: Question): Promise<Answer> {
    const air = this.body.holdUp?.(prop) ?? 0;
    if (air) {
      q.onStep({ line: doing, waits: false });
      await new Promise((landed) => setTimeout(landed, air));
      if (!q.live()) throw new Error("Stopped.");
    }
    const move = () => moves && this.body.perform?.(...moves);
    if (!late) move();
    return { text, choices, after: late && move };
  }

  /** Puts its last answer, or the whole talk, on the clipboard. What it says about it. */
  private async copied(copy: NonNullable<TalkPorts["copy"]>, what: "talk" | "answer" | "save", reply: string, turns: readonly TalkTurn[]): Promise<string> {
    if (what === "save") return 'Save as text is in my Voice panel, under the talk. Or say "copy this talk".';
    const text = what === "answer" ? reply : turns.length ? talkAsText(this.options.name, turns, new Date()) : "";
    if (!text) return "There's nothing to copy yet.";
    if (!(await copy(text))) return "I couldn't reach the clipboard from here. My Voice panel has a Copy key under the talk.";
    return what === "answer" ? "Copied. Paste it where you like." : "The whole talk is copied. Paste it where you like.";
  }

  /** Starts a lesson, where the person left it. */
  private begin(found: WalkFound, spoken: boolean): Answer {
    if (found.blocked) return { text: found.blocked };
    this.company.end();
    this.walk = { found, at: found.at, on: true, did: false, spoken };
    return this.stepTo(found.at, true);
  }

  /** On to a step: it says it, the Guide marks it, and where that can be told it notices when it is done. */
  private stepTo(at: number, first = false): Answer {
    const { walk: port } = this.ports;
    const going = this.walk;
    if (!port || !going) return { text: LEFT_LINE, walk: null };
    const { walk } = going.found;
    const step = walk.steps[at];
    this.unmark?.();
    Object.assign(going, { at, on: true, did: false });
    const off = port.mark(walk, at, (key) => this.take({ next: "Next", back: "Back", end: outOf(walk) }[key], going.spoken));
    const stop = step.check ? port.until(step.check, () => this.didIt(going, at)) : null;
    this.unmark = () => {
      this.unmark = null;
      stop?.();
      off();
    };
    const text = stepLine(walk, at, first);
    // The whole of a long step is said, and all of it stays in the talk.
    return { text, noted: text, show: step.opens ? null : step.place, walk: { at, of: walk.steps.length, out: outOf(walk), here: true } };
  }

  /** Next, back, or that's enough. */
  private stepped(word: NonNullable<Question["step"]>, spoken: boolean): Answer {
    const going = this.walk;
    const port = this.ports.walk;
    if (!port || !going) return { text: LEFT_LINE, walk: null };
    going.spoken = spoken;
    const { found, at, did } = going;
    const { steps, tour } = found.walk;
    if (word === "resume") return this.stepTo(at, true);
    if (word === "back") return this.stepTo(Math.max(0, at - 1));
    if (word === "end") {
      this.unmark?.();
      going.on = false;
      // A tour that was skipped was seen: the Guide doesn't offer it again.
      if (tour) port.record(found.walk, at, false);
      return { text: LEFT_LINE, walk: null };
    }
    // With no way to tell, going on is saying that it is done.
    port.record(found.walk, at, did || !steps[at].check);
    if (at + 1 < steps.length) return this.stepTo(at + 1);
    this.unmark?.();
    this.walk = null;
    // Its hand goes up for theirs.
    if (!tour) this.body.perform?.("highFive");
    return { ...endLine(found), walk: null };
  }

  /** The person has done what the step asks. */
  private didIt(going: Walking, at: number): void {
    if (this.walk !== going || !going.on || going.at !== at) return;
    going.did = true;
    // In the middle of something else, Next still knows.
    if (this.state.phase === "thinking" || this.state.phase === "listening" || !this.state.walk?.here) return;
    this.body.perform?.("nod");
    this.tell(didLine(going.found.walk.steps[at]), going.spoken);
  }

  /** A line of its own for a day like a birthday. It waits for nothing, and is shown, not said aloud. */
  readonly greet = (text: string): void => {
    if (this.state.phase === "idle" && !this.company.on && !this.state.ring && !this.state.learned) this.dispatch({ kind: "told", ask: ++this.tickets, text, aloud: false });
  };

  /**
   * Says a line by itself, aloud: something the person asked to be told has happened. False when it is in
   * the middle of something, or doesn't speak: the line has to be shown another way. `offer`: what it
   * can do about that.
   */
  readonly announce = (text: string, offer: Offer | null = null): boolean => {
    if (this.state.phase !== "idle" || this.state.walk?.here || this.state.ring || this.state.learned || this.company.on || !this.options.speak || !this.ports.speak) return false;
    this.tell(text, false, { offer });
    return true;
  };

  /** Says something by itself. */
  private tell(text: string, spoken: boolean, { aloud = this.options.speak, ...more }: { aloud?: boolean; noted?: string; offer?: Offer | null; choices?: readonly string[]; ring?: RingShown | null; learned?: LearnedShown | null } = {}): void {
    this.halt();
    aloud &&= this.ports.speak !== null;
    this.dispatch({ kind: "told", ask: ++this.tickets, text, aloud, ...more });
    if (aloud) this.voice(text, () => spoken && this.options.followUp && !this.state.served && this.open(true));
  }

  /** Falls asleep once it has said so: a Buddy that is talking is awake. */
  private readonly bed = (text: string): Answer => ({ text, after: () => this.body.perform?.("sleep") });

  /** The Guide's own answer: shown at once when that was asked for, and offered where a command does it. */
  private async fromGuide(how: HowAsked, found: GuideFound, acts: boolean): Promise<Answer> {
    const { act, guide } = this.ports;
    // Asked how to do something that is a command as it stands: "how do I turn on dark mode".
    const read = acts && act && how.kind === "how" ? await act.read(how.about, true).catch(unread) : null;
    const plan = read?.guess ? null : read;
    // A lesson is gone through together.
    const lesson = this.ports.walk && found.show?.target.lesson ? found.show.title : null;
    if (lesson) return { text: found.text, offer: { say: `teach me ${lesson}`, line: `Go through ${lesson} together`, label: "Go through it" } };
    if (how.show && found.show) await guide?.show(found.show);
    return {
      text: plan && found.command ? `Say "${how.about}" and I'll do it.` : found.text,
      show: found.show,
      offer: plan ? { say: how.about, line: plan.summary } : null,
    };
  }

  /** Puts back what an answer did: on the PC through Lens Core, or here, in the Buddy's own choices. */
  private async putBack(ids: readonly string[]): Promise<string> {
    const onPc = ids.filter((id) => id !== HERE);
    const line = onPc.length && this.ports.act ? await this.ports.act.undo(onPc) : null;
    const back = ids.includes(HERE) ? this.back : null;
    if (back) this.back = null;
    return back?.() ?? line ?? "There's nothing to put back.";
  }

  /** The last answer, and what can still be done with it. Opening the microphone clears the bubble, not this. */
  private last(): TalkState {
    return this.state.phase === "listening" ? this.held : this.state;
  }

  /** Opens the microphone. Call it straight from a click or a key press. */
  readonly listen = (): void => this.open(false);

  private open(follow: boolean): void {
    const open = this.ports.listen;
    if (!open) return;
    // A word to a step doesn't end what the AI is in the middle of.
    const beside = this.guiding();
    if (beside) {
      this.cue?.abort();
      this.shut();
      this.dispatch({ kind: "beside", heard: "" });
    } else {
      this.halt();
      this.tickets++;
      // A half answer that was talked over is nothing to come back to.
      this.held = this.state.phase === "thinking" ? INITIAL_TALK : this.last();
      this.dispatch({ kind: "listen", follow });
      this.ready();
    }
    const unheard = (trouble?: string) => this.dispatch(beside ? { kind: "beside", heard: null, trouble } : { kind: "unheard", trouble });
    const turn = {};
    this.micTurn = turn;
    const mine = () => this.micTurn === turn;
    const closed = () => {
      this.micTurn = null;
      this.mic = null;
    };
    const opened = open({
      partial: (text) => {
        if (mine()) this.dispatch(beside ? { kind: "beside", heard: text } : { kind: "heard", text });
      },
      final: (text) => {
        if (!mine()) return;
        closed();
        const said = text.trim();
        if (beside || !said) unheard();
        // "Next", when that step was over before they had said so.
        const late = beside && !this.guiding() && ringWord(withoutName(said, this.options.name));
        if (said && !late) this.take(said, true);
      },
      kept: (text) => {
        if (!mine()) return;
        closed();
        unheard();
        if (text.trim()) this.options.onKept?.(text.trim(), true);
      },
      trouble: (line, heard) => {
        if (!mine()) return;
        closed();
        unheard(line);
        if (heard?.trim()) this.options.onKept?.(heard.trim(), true);
      },
    }, { follow });
    // A microphone that could not open says so at once, and is not kept.
    if (mine()) this.mic = opened;
  }

  /** Closes the microphone and sends what was heard. */
  readonly listenDone = (): void => {
    this.mic?.stop();
  };

  /** Says the last answer aloud again. Call it straight from a click or a key press. */
  readonly again = (): void => {
    const speak = this.ports.speak;
    const { reply, phase, trouble } = this.state;
    if (!speak || !reply || phase !== "idle" || trouble) return;
    this.halt();
    this.tickets++;
    this.dispatch({ kind: "again" });
    this.voice(reply);
  };

  /** Says a line in another voice, to hear it before anything is asked. It is no part of the talk. */
  readonly sample = (line: string, sound: BuddySound): void => {
    if (!this.ports.speak) return;
    this.quit();
    this.dispatch({ kind: "undone", line });
    this.dispatch({ kind: "again" });
    this.voice(line, undefined, sound);
  };

  /** How it sounds now. */
  private sound(): BuddySound {
    const { voice, speed = "usual", pitch = "usual" } = this.options;
    return { voice, speed, pitch };
  }

  /** What moves with a voice: the words on screen, and the body. */
  private follow(live: () => boolean): Pick<SpeakOptions, "onWord" | "onSound"> {
    return {
      onWord: (index) => {
        if (!live()) return;
        this.dispatch({ kind: "word", index });
        this.body.word();
      },
      onSound: (sound) => {
        if (live()) this.body.sound?.(sound);
      },
    };
  }

  /** One line in its voice, with its words and its body along with that. */
  private async speaks(text: string, signal: AbortSignal, live: () => boolean, sound?: BuddySound, begun?: () => void): Promise<void> {
    const { onWord, onSound } = this.follow(live);
    await this.ports.speak?.(forVoice(text), {
      ...this.sound(),
      ...sound,
      signal,
      onWord: (index) => (begun?.(), onWord(index)),
      onSound: (loud) => (begun?.(), onSound?.(loud)),
    });
  }

  /** Says a line in the middle of something they do together, or that an AI shows. It is no part of the talk. `then` runs when it has been said to the end. */
  private readonly cued = (text: string, begun: () => void, failed: () => void, then?: () => void): void => {
    this.cue?.abort();
    if (!this.ports.speak) {
      failed();
      return;
    }
    const stopper = new AbortController();
    this.cue = stopper;
    const live = () => this.cue === stopper && !stopper.signal.aborted;
    this.speaks(text, stopper.signal, live, undefined, () => live() && begun())
      .catch((e: unknown) => {
        logFail("Lens Buddy", "say it aloud")(e);
        if (live()) failed();
      })
      .finally(() => {
        const mine = live();
        if (this.cue === stopper) this.cue = null;
        if (mine) then?.();
      });
  };

  /** Says a line that is on screen already aloud. `then` runs when it has been said to the end. */
  private voice(text: string, then?: () => void, sound?: BuddySound): void {
    if (!this.ports.speak) return;
    const stopper = new AbortController();
    this.running = stopper;
    const live = () => this.running === stopper && !stopper.signal.aborted;
    this.speaks(text, stopper.signal, live, sound)
      // A voice that fails is logged; the words are still on screen, in full.
      .catch(logFail("Lens Buddy", "say it aloud"))
      .finally(() => {
        const mine = live();
        if (this.running === stopper) this.running = null;
        if (!mine) return;
        this.dispatch({ kind: "spoken" });
        then?.();
      });
  }

  /** Stops whatever it is doing: listening, thinking or speaking. With none of those, what it points at, or what they do together. */
  readonly stop = (): void => {
    const { beside, ring, phase } = this.state;
    if (beside !== null) {
      this.shut();
      return;
    }
    if (ring?.step) {
      this.toStep("stop");
      return;
    }
    if (ring && phase === "idle") {
      this.unring();
      return;
    }
    const ends = this.company.on && (this.state.phase === "idle" || this.company.opening);
    this.quit();
    if (!ends) return;
    this.company.end();
    this.dispatch({ kind: "told", ask: ++this.tickets, text: TOGETHER_SAYS.left, aloud: false, choices: [TOGETHER_SAYS.again] });
  };

  /** Ends what they do together, without a word: nobody can see it any more. */
  readonly over = (): void => {
    if (this.company.opening) this.quit();
    this.company.end();
  };

  /** How far they are with that, for the bar in the bubble. Null where there is nothing. */
  readonly where = (): Where | null => this.company.where();

  /** Ends what is being heard, thought of or said. What they do together goes on after it. */
  private quit(): void {
    this.halt();
    this.cut();
    this.tickets++;
    this.dispatch({ kind: "stop" });
  }

  /** Onto the desktop, or off it, or in recordings. The way back is always there: said again, by Undo, or in Settings. */
  private async stand(desk: DeskSwitch, where: NonNullable<ReturnType<typeof deskAsked>>): Promise<Answer> {
    if (where === "filmed" || where === "unfilmed") {
      const filmed = where === "filmed";
      const line = (on: boolean) => (on ? "Recordings and screenshots show me on your desktop now." : "Recordings and screenshots leave me out now.");
      if (desk.filmed === filmed) return { text: filmed ? "Recordings and screenshots show me already." : "Recordings and screenshots leave me out already." };
      desk.film(filmed);
      return { text: line(filmed), back: () => (this.options.desk?.film(!filmed), line(!filmed)) };
    }
    const back = (on: boolean, line: string) => () => (this.options.desk?.set(on), line);
    if (where === "out" && desk.on) return { text: (await desk.peek(null)) ? "Here I am." : "I'm on your desktop already." };
    if (where !== "out" && !desk.on) return { text: "I'm not on your desktop. Say \"come out\" and I will be." };
    if (where === "hour") {
      desk.rest();
      return { text: "See you in an hour.", back: back(true, "Back already.") };
    }
    desk.set(where === "out");
    return where === "out"
      ? { text: "I'm on your desktop now. Click me there to talk.", back: back(false, "I'm off your desktop.") }
      : { text: "I'm off your desktop. Say \"come out\" to have me back.", back: back(true, "Here I am.") };
  }

  /** It stops moving, and stays where it is on the desktop. */
  private stands(): void {
    const { desk } = this.options;
    this.body.still?.();
    if (desk?.on) void desk.go("stay");
  }

  /** The rest of "go left, then wave" for when it is there: its moves, or the next place to go. Null when it is neither. */
  private next(desk: TalkDesk, say: string): Next | null {
    const moving = movingAsked(say, this.options.taught?.now, this.ports.chance);
    if (moving) {
      const [first, ...then] = moving.moves;
      return { line: moving.line, does: () => this.body.perform?.(first, ...then) };
    }
    // Only the one on the desktop knows when it is there.
    const go = desk.once ? goAsked(say, { ...desk, on: true }) : null, after = go?.then ? this.next(desk, go.then) : null;
    if (!go || (go.then && !after)) return null;
    return { line: goLine(go.to, "goes"), does: () => void desk.go(go.to, go.x, go.y).then((went) => after && onceThere(desk, went, after)) };
  }

  /** Somewhere else on the desktop, on its own feet, and then what it does there. */
  private async goes(desk: TalkDesk, { to, x, y }: GoAsk, next: Next | null): Promise<Answer> {
    const { on } = desk;
    if (to === "stay") this.body.still?.();
    const went = await desk.go(to, x, y), comes = went === "goes" || went === "waits";
    if (next) onceThere(desk, went, next);
    return {
      text: went === "here" && next ? next.line : goLine(to, went),
      offer: to === "follow" && (comes || went === "here") ? STAY_HERE : null,
      // Put away, it came out for this.
      ...(!on && comes ? { back: () => (this.options.desk?.set(false), "I'm off your desktop.") } : {}),
    };
  }

  /** Copies the person or stops, or is taught a move by them. The camera is the studio's, so elsewhere it says so. */
  private mimics(what: CopyAsk, port: CopyPort | undefined, acts: boolean): Answer {
    if (!port) return { text: COPY_SAYS.none };
    if (what.ask === "sees") return { text: port === "studio" ? COPY_SAYS.elsewhere : !port.on ? COPY_SAYS.blind : port.sees ? COPY_SAYS.sees : COPY_SAYS.looks };
    if (what.ask === "stop") {
      const on = port !== "studio" && port.on;
      if (on) port.copy(false);
      return { text: on ? COPY_SAYS.stop : COPY_SAYS.off };
    }
    if (port === "studio") return { text: COPY_SAYS.studio, offer: acts ? { say: "open Lens Buddy", line: COPY_SAYS.studioKey, label: COPY_SAYS.studioKey } : null };
    if (what.ask === "copy") {
      if (port.on) return { text: COPY_SAYS.already };
      this.company.end();
      port.copy(true);
      return { text: COPY_SAYS.copy };
    }
    const kept = this.options.taught?.now ?? [];
    if (kept.length >= TAUGHT_MAX) return { text: COPY_SAYS.full(kept[kept.length - 1].name) };
    if (!what.sure) return { text: COPY_SAYS.maybe, offer: { say: `let me teach you a move${what.name && ` called ${what.name}`}`, line: COPY_SAYS.maybeLine, label: COPY_SAYS.maybeKey } };
    this.company.end();
    port.teach(what.name);
    return { text: COPY_SAYS.teach };
  }

  /** Bigger or smaller on the desktop. */
  private sized(desk: DeskSwitch, to: DeskSize): Answer {
    const { big } = desk;
    if (to === sizeOf(big)) return { text: to === DESK_SIZES[0] ? "This is as small as I get." : to === DESK_SIZES.at(-1) ? "This is as big as I get." : "I'm that size already." };
    desk.grow(to.big);
    return { text: to.id === "usual" ? "Back to my usual size." : `I'm ${to.label.toLowerCase()} now.`, back: () => (this.options.desk?.grow(big), "Back to the size I was.") };
  }

  /** Behind an edge of the screen to peek out from there, or back out into the open. */
  private async peeks(desk: DeskSwitch, sides: Parameters<typeof peekFrom>[1]): Promise<Answer> {
    if (!sides.length) return { text: !desk.on ? "I'm not on your desktop. Say \"come out\" and I will be." : (await desk.peek(null)) ? "Here I am." : "I'm out in the open already." };
    const was = desk.on;
    if (!(await peekFrom(desk, sides))) return { text: sides[0] === "bottom" ? "The Dock doesn't hide me there. Try \"peek from the left\"." : "There's nothing on that side to hide behind." };
    return { text: "Peekaboo. Say \"come out\" and I will.", back: () => (was ? void this.options.desk?.peek(null) : this.options.desk?.set(false), was ? "Here I am." : "I'm off your desktop.") };
  }

  /** Puts back what the last answer did. */
  readonly undo = (): void => {
    const { undo: ids, phase } = this.state;
    if (!ids.length || phase !== "idle") return;
    this.putBack(ids).then(
      (line) => this.dispatch({ kind: "undone", line }),
      (e: unknown) => this.dispatch({ kind: "undone", line: troubleLine(e) }),
    );
  };

  /** Opens the place the last answer is about, and marks it. */
  readonly show = (): void => {
    const { show } = this.state;
    if (show) this.ports.guide?.show(show).catch(logFail("Lens Buddy", "show where it is"));
  };

  /** Does what the last answer offered. */
  readonly doIt = (): void => {
    const { offer } = this.state;
    if (offer) this.take(offer.say, false);
  };

  /** Forgets the talk. */
  readonly clear = (): void => {
    this.company.end();
    this.halt();
    this.unring();
    this.guided = null;
    this.sought = "";
    this.did = [];
    this.back = null;
    this.latest = "";
    this.unmark?.();
    this.walk = null;
    this.game = null;
    this.forgotten();
    this.tickets++;
    this.dispatch({ kind: "clear" });
  };

  /** The window is going: whatever is under way ends and the body rests. What was said is kept. */
  readonly close = (): void => {
    this.company.close();
    this.quit();
    this.unring();
    this.theirs = null;
    this.watched = null;
    this.unasked = null;
    this.unwait();
    this.unmark?.();
    this.forgotten();
    this.body.setTalk("idle");
  };

  private dispatch(e: TalkEvent): void {
    const before = this.state;
    const next = reduceTalk(before, e);
    if (next === before) return;
    this.state = next;
    // The body follows the talk, and what they do together waits for it.
    const pose = poseOf(next);
    if (pose !== poseOf(before)) this.body.setTalk(pose);
    if (next.phase !== before.phase) this.company.phase(next.phase, before.phase, next);
    for (const tell of [...this.watchers]) tell();
    this.askAgain();
  }

  /** A step that waits is back in the bubble once what was said in between has been read. So is what it learned. */
  private askAgain(): void {
    this.unwait();
    if (this.state.phase !== "idle" || this.state.ring || this.state.learned) return;
    if (this.theirs) this.unwait = this.clock.later(() => this.theirs && this.step(this.theirs), STEP_BACK_MS);
    else if (this.unasked) this.unwait = this.clock.later(() => this.unasked && this.asksToKeep(this.unasked), STEP_BACK_MS);
  }

  /** Ends an ask or a spoken answer that is under way, and closes the microphone without sending. */
  private halt(): void {
    this.running?.abort();
    this.running = null;
    this.shut();
  }

  /** Closes the microphone. What it has heard goes nowhere. */
  private shut(): void {
    const mic = this.mic;
    this.mic = null;
    this.micTurn = null;
    mic?.drop();
    if (this.state.beside !== null) this.dispatch({ kind: "beside", heard: null });
  }
}
