// Lens Buddy: the Claude plan brain's setup. Claude answers inside Lens on the person's own Claude
// plan, headless: Lens Core runs their own signed-in Claude Code in print mode, with none of Claude
// Code's own tools, keeps it open for the length of a talk and shows what it writes
// (src-tauri/src/ai/providers/claude_talk.rs, docs/plans/claude-plan-chat.md). Lens never sees a
// sign-in or a token, and the Buddy only ever asks through that one route.
//
// That needs two things on the PC: Claude Code, and a sign-in. This file says which of the two is
// missing and what to show for it, with no React in it, so it is tested as it ships. The words
// follow Lens chat's own setup for the same route (src/browser/ChatPage.tsx, PlanSetup), so the
// two say one thing.

/** Claude Code on this PC, as Lens Core reports it (`claude_plan_status`). */
export interface PlanState {
  /** `claude` is there and Lens can start it. */
  installed: boolean;
  /** Only an older copy from npm is there, which Lens won't start. */
  npmOnly: boolean;
  /** Signed in with a Claude plan. */
  signedIn: boolean;
  /** Signed in another way (a key, a cloud account): answers still come, billed there. */
  otherSignIn: boolean;
}

/** What the place the Buddy runs in can do about the Claude plan brain. */
export interface PlanPort {
  /** Asks Claude Code whether it is there and signed in. */
  status: () => Promise<PlanState | null>;
  /** Opens Claude Code's own sign-in, in a window of its own. */
  signIn: () => Promise<void>;
  /** Puts the install command on the clipboard. */
  copy: (text: string) => Promise<void>;
}

/** The command that puts Claude Code on a Windows PC (code.claude.com/docs/en/setup, WinGet). */
export const CLAUDE_CODE_INSTALL = "winget install Anthropic.ClaudeCode";

export type PlanStep =
  /** Not known yet. */
  | "checking"
  /** Claude Code isn't on this PC. */
  | "get"
  /** It is there, and not signed in. */
  | "sign-in"
  /** It can answer. */
  | "ready"
  /** Lens couldn't find out. Asking still works: a failed answer says what is missing. */
  | "unknown";

/** Something Lens Core might hand back, read as a state. Anything else is "couldn't find out". */
export function readPlan(got: unknown): PlanState | null {
  if (!got || typeof got !== "object") return null;
  const g = got as Record<string, unknown>;
  if (typeof g.installed !== "boolean") return null;
  return { installed: g.installed, npmOnly: g.npmOnly === true, signedIn: g.signedIn === true, otherSignIn: g.otherSignIn === true };
}

/** Claude Code can answer: it is there and signed in. The same rule as Lens chat's (src/browser/brain.ts). */
export const planReady = (s: PlanState | null | undefined): boolean => !!s && s.installed && (s.signedIn || s.otherSignIn);

/** `asked`: has Claude Code been asked yet. `state`: what it said, or null when Lens couldn't find out. */
export function planStep(asked: boolean, state: PlanState | null): PlanStep {
  if (!asked) return "checking";
  if (!state) return "unknown";
  if (!state.installed) return "get";
  return planReady(state) ? "ready" : "sign-in";
}

/** What the setup shows at one moment. The same object until something changes. */
export interface PlanView {
  step: PlanStep;
  /** What Claude Code last said, or null when it hasn't been asked or Lens couldn't find out. */
  state: PlanState | null;
  /** A check is on its way. */
  checking: boolean;
}

/**
 * Keeps what is known about Claude Code and asks again when told to. Plain TypeScript, like the
 * talk's runner, so the setup is tested as it ships; PlanSteps.tsx is the thin view of it.
 *
 * One check runs at a time: each has Lens Core start `claude auth status`, so a second ask while
 * one is on its way (the window coming to the front twice, a second press) waits for that answer.
 */
export class PlanWatch {
  private view: PlanView = { step: "checking", state: null, checking: false };
  private flight: Promise<void> | null = null;
  private readonly watchers = new Set<() => void>();

  /** `onFail` is told when the check itself fails, so it can be logged. The setup then shows "unknown". */
  constructor(
    private readonly port: Pick<PlanPort, "status">,
    private readonly onFail: (e: unknown) => void = () => undefined,
  ) {}

  readonly now = (): PlanView => this.view;

  /** Calls `fn` after every change. Returns how to stop being called. */
  readonly watch = (fn: () => void): (() => void) => {
    this.watchers.add(fn);
    return () => {
      this.watchers.delete(fn);
    };
  };

  /** Asks Claude Code, through Lens Core, where things stand. Never rejects. */
  readonly check = (): Promise<void> => {
    if (this.flight) return this.flight;
    this.set({ ...this.view, checking: true });
    let asked: Promise<PlanState | null>;
    try {
      asked = this.port.status();
    } catch (e) {
      asked = Promise.reject(e);
    }
    const run = asked
      .catch((e: unknown) => {
        this.onFail(e);
        return null;
      })
      .then((state) => {
        this.flight = null;
        this.set({ step: planStep(true, state), state, checking: false });
      });
    this.flight = run;
    return run;
  };

  private set(next: PlanView): void {
    this.view = next;
    for (const fn of [...this.watchers]) fn();
  }
}

export const PLAN_COPY = {
  /** Said once, whatever the step: what this brain is, and what it works with. */
  what: "Lens runs your own Claude Code for this, with Lens's tools in place of its own. Lens never sees your sign-in.",
  which: "Which Claude answers",
  checking: "Checking for Claude Code on this PC.",
  unknown: "Lens couldn't check for Claude Code. You can still ask: if something is missing, the answer says what.",
  get: "Get Claude Code",
  got: "Claude Code is on this PC",
  getLine: "Paste this in Terminal, press Enter, then come back.",
  npm: "Lens found Claude Code from npm, which it can't start. Install it with the command above.",
  signIn: "Sign in with your Claude plan",
  signedIn: "Signed in with your Claude plan",
  signedInOther: "Signed in",
  signInLine: "A Claude Code window opens. Sign in there in your browser, then come back.",
  needs: "Claude Code needs Claude Pro or higher.",
  counts: "Answers count toward your Claude plan's usage.",
  countsOther: "It is signed in with a key or a cloud account, so answers are billed there.",
  copy: "Copy",
  copied: "Copied",
  copyFailed: "Couldn't copy. Select the command and copy it.",
  signInKey: "Sign in",
  signInFailed: "Couldn't open Claude Code's sign-in. Open Claude Code and sign in there.",
  again: "Check again",
} as const;
