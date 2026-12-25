// Lens Buddy: doing things on the PC. The Buddy is one more place to say something to Lens Magic: it
// has no way of its own to click or change anything. What the person says goes to Lens Core, which
// runs it through the same tools, rules, approval cards, Pause and Undo as everything Lens Magic
// does (docs/plans/lens-buddy.md, "It does things"). A step that needs the person's OK shows on
// Lens's own approval card; the Buddy only says that it is waiting.
import type { BuddyBrain } from "./brains";

/** One step, as it starts, waits or ends. */
export interface ActStep {
  /** What it does, in Lens's words: `Click "Save" in Notepad`. Empty when a step has just ended. */
  line: string;
  /** It waits for the person on the approval card. */
  waits: boolean;
  /** Takes the step back. Only once it has run, and only when there is something to put back. */
  undo?: string;
  /** It shows the person something in an app and waits for them. What it says about that comes with the ring (`ShowPort.heard`). */
  shows?: boolean;
}

/** Something Lens understood with no model. */
export interface ActPlan {
  /** What it will do, in words. */
  summary: string;
  /** Does it, and resolves with one line that says how it went. Rejects with why not. */
  run: (onStep: (step: ActStep) => void, signal: AbortSignal) => Promise<string>;
  /** It reads something out: the whole of it is said, and only `noted` stays in the talk, so no brain is sent it later. */
  noted?: string;
  /** A command that can be a step of a routine. */
  repeats?: boolean;
  /** What it changes, as the Guide's entry for it, so the answer can show where that is set (src/guide/settingPlaces.ts). */
  place?: string;
  /** It names something this PC hasn't got. Worth trying only with no brain to ask, because Lens then says what is missing. */
  guess?: boolean;
}

export interface ActPort {
  /**
   * What was said, as something Lens can do at once. `null` when it isn't a command Lens knows, or
   * when only sums and conversions are allowed (`acts` false) and it isn't one.
   */
  read: (say: string, acts: boolean) => Promise<ActPlan | null>;
  /** "Stop", to what Lens is about to do ("Closing Notepad in a minute"). What to say then, or `null` when nothing was up. */
  callOff?: (say: string) => Promise<string | null>;
  /** Puts back what the last answer did. Resolves with one plain line. */
  undo: (ids: readonly string[]) => Promise<string>;
  /** Keeps what was just done as one of the person's Lens Magic routines. Resolves with one plain line. */
  keep: (name: string, steps: readonly string[]) => Promise<string>;
}

/** The brains that can use Lens's tools. "lens" is no AI: it does the plain commands. */
export const ACTING_BRAINS: readonly BuddyBrain[] = ["claude-plan", "claude", "chatgpt", "gemini", "local"];
