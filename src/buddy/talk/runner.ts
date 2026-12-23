// Lens Buddy: one talk, run. The runner joins the three parts: the state machine (machine.ts), the
// place the talk runs in (ports.ts) and the Buddy's body, which listens, thinks and speaks as the
// talk moves on. It is plain TypeScript with no React in it, so the whole talk (talking over an
// answer, a late answer, a voice that fails, a microphone that closes itself) is tested as it
// ships. useTalk.ts is the thin hook a window uses.
//
// One thing happens at a time. Saying something new, or opening the microphone, stops whatever was
// going on first, so the Buddy can always be talked over.
import { logFail } from "../../failsafe/calls";
import type { TalkPhase } from "../types";
import type { MoveId } from "../moves";
import { ACTING_BRAINS, type ActStep } from "./act";
import { brainFor, type BuddyBrain } from "./brains";
import { INITIAL_TALK, reduceTalk, tidyReply, type TalkEvent, type TalkState } from "./machine";
import { promptFor } from "./persona";
import type { TalkPorts } from "./ports";
import { moveAsked, quickReply } from "./quick";

export interface TalkOptions {
  /** What the Buddy is called. */
  name: string;
  brain: BuddyBrain;
  /** Says answers aloud as well as showing them. */
  speak: boolean;
  voice: string;
  /** May do things on this PC, where the place it runs in can (ports.act). */
  acts?: boolean;
  /**
   * Called with words that were not answered, so they can go back in the box: what had been heard
   * when something other than the person closed the microphone or it failed part-way, and what was
   * asked when the brain could not answer.
   */
  onKept?: (text: string) => void;
}

/** What a talk moves: the Buddy's body. The engine is one (engine.setTalk, engine.word). */
export interface TalkBody {
  setTalk(phase: TalkPhase): void;
  word(): void;
  /** Plays a move it was asked for by name. */
  perform?(id: MoveId): void;
}

/** One plain line for an answer that never came. */
export function troubleLine(e: unknown): string {
  const said = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  const line = said.replace(/\s+/g, " ").trim();
  return line ? line.slice(0, 220) : "That didn't work. Try again in a moment.";
}

export class TalkRunner {
  private state: TalkState = INITIAL_TALK;
  /** A fresh number for each thing asked or stopped, so a late answer is never taken for a new one. */
  private tickets = 0;
  /** The ask or the spoken line under way. Aborting it stops it. */
  private running: AbortController | null = null;
  private mic: { stop: () => void; drop: () => void } | null = null;
  /** Which opening of the microphone is the current one. An earlier one's late words are ignored. */
  private micTurn: object | null = null;
  private readonly watchers = new Set<() => void>();

  /**
   * `ports` and `options` may be swapped at any time (a voice that arrives late, a new name): the
   * talk carries on, and the next thing said uses the new ones.
   */
  constructor(
    private readonly body: TalkBody,
    public ports: TalkPorts,
    public options: TalkOptions,
  ) {}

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
  readonly send = (text: string): void => {
    const say = text.replace(/\s+/g, " ").trim();
    if (!say) return;
    this.halt();
    const ask = ++this.tickets;
    const before = this.state.turns;
    this.dispatch({ kind: "say", text: say, ask });
    const stopper = new AbortController();
    this.running = stopper;
    const ports = this.ports;
    const { name, speak, voice } = this.options;
    const brain = brainFor(this.options.brain, ports.brains);
    const live = () => this.running === stopper && !stopper.signal.aborted;
    const onWord = (index: number) => {
      if (!live()) return;
      this.dispatch({ kind: "word", index });
      this.body.word();
    };
    const acts = this.options.acts === true && !!ports.act;
    let steps = 0;
    // An Undo is kept even when the person has just pressed Stop: that step has run.
    const onStep = (step: ActStep) => {
      if (step.undo) this.dispatch({ kind: "undoable", ask: this.state.ask, id: step.undo });
      if (!live()) return;
      if (step.line) steps++;
      this.dispatch({ kind: "step", ask, line: step.line, waits: step.waits });
    };
    const askBrain = () =>
      ports.ask(
        { prompt: promptFor({ name, brain, turns: before, say, acts }), say, name, brain, ...(acts && ACTING_BRAINS.includes(brain) ? { acts, onStep } : {}) },
        (soFar) => live() && this.dispatch({ kind: "delta", ask, text: tidyReply(soFar, name) }),
        stopper.signal,
      );
    let asked: Promise<string>;
    try {
      const move = moveAsked(say);
      if (move && this.body.perform) {
        // One of its own moves: no brain is needed for that.
        this.body.perform(move.move);
        asked = Promise.resolve(move.line);
      } else if (ports.act) {
        // A plain command runs at once, with no model, whichever brain is chosen.
        asked = ports.act
          .read(say, acts)
          .catch((e: unknown) => {
            logFail("Lens Buddy", "read a command")(e);
            return null;
          })
          .then((plan) => {
            if (!live()) throw new Error("Stopped.");
            if (plan) return plan.run(onStep, stopper.signal);
            return brain === "lens" ? quickReply(say, name, acts) : askBrain();
          });
      } else asked = askBrain();
    } catch (e) {
      asked = Promise.reject(e);
    }
    asked
      .then(async (whole) => {
        if (!live()) return;
        // A brain may do as it was asked and add nothing.
        const reply = tidyReply(whole, name) || (steps ? "Done." : "");
        const aloud = speak && ports.speak !== null && reply !== "";
        this.dispatch({ kind: "answered", ask, text: reply, aloud });
        if (!aloud || !ports.speak) return;
        try {
          await ports.speak(reply, { voice, signal: stopper.signal, onWord });
        } catch (e) {
          // A voice that fails is logged. The answer is not lost: it stays on screen, in full.
          logFail("Lens Buddy", "say the answer")(e);
        } finally {
          if (live()) this.dispatch({ kind: "spoken" });
        }
      })
      .catch((e: unknown) => {
        if (!live()) return;
        const unanswered = this.state.phase === "thinking" && this.state.ask === ask;
        this.dispatch({ kind: "failed", ask, line: troubleLine(e) });
        // The question got no answer: it goes back to the person, ready to be asked again.
        if (unanswered) this.options.onKept?.(say);
      })
      .finally(() => {
        if (this.running === stopper) this.running = null;
      });
  };

  /** Opens the microphone. Call it straight from a click or a key press. */
  readonly listen = (): void => {
    const open = this.ports.listen;
    if (!open) return;
    this.halt();
    this.tickets++;
    this.dispatch({ kind: "listen" });
    const turn = {};
    this.micTurn = turn;
    const mine = () => this.micTurn === turn;
    const closed = () => {
      this.micTurn = null;
      this.mic = null;
    };
    const opened = open({
      partial: (text) => {
        if (mine()) this.dispatch({ kind: "heard", text });
      },
      final: (text) => {
        if (!mine()) return;
        closed();
        if (text.trim()) this.send(text);
        else this.dispatch({ kind: "unheard" });
      },
      kept: (text) => {
        if (!mine()) return;
        closed();
        this.dispatch({ kind: "unheard" });
        if (text.trim()) this.options.onKept?.(text.trim());
      },
      trouble: (line, heard) => {
        if (!mine()) return;
        closed();
        this.dispatch({ kind: "unheard", trouble: line });
        if (heard?.trim()) this.options.onKept?.(heard.trim());
      },
    });
    // A microphone that could not open says so at once, and is not kept.
    if (mine()) this.mic = opened;
  };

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
    const stopper = new AbortController();
    this.running = stopper;
    const live = () => this.running === stopper && !stopper.signal.aborted;
    let said: Promise<void>;
    try {
      said = speak(reply, {
        voice: this.options.voice,
        signal: stopper.signal,
        onWord: (index) => {
          if (!live()) return;
          this.dispatch({ kind: "word", index });
          this.body.word();
        },
      });
    } catch (e) {
      said = Promise.reject(e);
    }
    said
      // A voice that fails is logged; the answer is still on screen, in full.
      .catch(logFail("Lens Buddy", "say the answer again"))
      .finally(() => {
        if (live()) this.dispatch({ kind: "spoken" });
        if (this.running === stopper) this.running = null;
      });
  };

  /** Stops whatever it is doing: listening, thinking or speaking. */
  readonly stop = (): void => {
    this.halt();
    this.tickets++;
    this.dispatch({ kind: "stop" });
  };

  /** Puts back what the last answer did. */
  readonly undo = (): void => {
    const act = this.ports.act;
    const { undo: ids, phase } = this.state;
    if (!act || !ids.length || phase !== "idle") return;
    act.undo(ids).then(
      (line) => this.dispatch({ kind: "undone", line }),
      (e: unknown) => this.dispatch({ kind: "undone", line: troubleLine(e) }),
    );
  };

  /** Forgets the talk. */
  readonly clear = (): void => {
    this.halt();
    this.tickets++;
    this.dispatch({ kind: "clear" });
  };

  /** The window is going: whatever is under way ends and the body rests. What was said is kept. */
  readonly close = (): void => {
    this.stop();
    this.body.setTalk("idle");
  };

  private dispatch(e: TalkEvent): void {
    const before = this.state;
    const next = reduceTalk(before, e);
    if (next === before) return;
    this.state = next;
    // The body follows the talk.
    if (next.phase !== before.phase) this.body.setTalk(next.phase);
    for (const tell of [...this.watchers]) tell();
  }

  /** Ends an ask or a spoken answer that is under way, and closes the microphone without sending. */
  private halt(): void {
    this.running?.abort();
    this.running = null;
    const mic = this.mic;
    this.mic = null;
    this.micTurn = null;
    mic?.drop();
  }
}
