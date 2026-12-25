// Follows one of Lens Core's requests from start to end, for the windows that don't draw its steps and cards themselves: a talk
// with Lens Buddy (src/buddy/talk/lensPorts.ts) and the bar that is up while Lens watches (src/presence/WatchBar.tsx).
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { logFail, quiet } from "../failsafe/calls";
import { AI_EVENTS, aiCancel, type AiDeltaEvent, type AiDoneEvent, type AiToolProposalEvent, type AiToolResultEvent } from "./client";

/** One step, as it starts, waits or ends. */
export interface RunStep {
  /** What it does, in Lens's words: `Click "Save" in Notepad`. Empty when a step has just ended. */
  line: string;
  /** It waits for the person on the approval card. */
  waits: boolean;
  /** Takes the step back. Only once it has run, and only when there is something to put back. */
  undo?: string;
  /** It shows the person something in an app and waits for them. What it says about that comes with the ring. */
  shows?: boolean;
}

/**
 * The words of the request as they come, and its steps when `onStep` is given. `start` asks for it and gives back its id.
 * Stopping it cancels the request in Lens Core. `who`: whose name a failure has in the log.
 */
export function follow(who: string, start: () => Promise<string>, onText: (soFar: string) => void, signal: AbortSignal, onStep?: (step: RunStep) => void): Promise<string> {
  let text = "";
  let id = "";
  // What arrives before Lens Core has said which request is this one. Other windows' requests are
  // in here too, so all of it is kept until this one's id is known. The end is told last.
  const early: { id: string; last: boolean; tell: () => void }[] = [];
  return new Promise<string>((resolve, reject) => {
    const offs: (() => void)[] = [];
    let over = false;
    // Stopped by the person. Once the answer is whole there is nothing left to stop, so a later
    // stop (of the voice saying it, say) asks Lens Core for nothing.
    const stopped = () => {
      if (over) return;
      if (id) aiCancel(id).catch(logFail(who, "stop the answer"));
      end(() => reject(new Error("Stopped.")));
    };
    const end = (how: () => void) => {
      if (over) return;
      over = true;
      signal.removeEventListener("abort", stopped);
      offs.splice(0).forEach((off) => off());
      how();
    };
    if (signal.aborted) {
      end(() => reject(new Error("Stopped.")));
      return;
    }
    signal.addEventListener("abort", stopped, { once: true });
    const hear = <T extends { id: string }>(event: string, tell: (payload: T) => void, last = false) =>
      listen<T>(event, ({ payload }) => {
        if (!id) early.push({ id: payload.id, last, tell: () => tell(payload) });
        else if (payload.id === id && !over) tell(payload);
      }).then((un) => {
        if (over) un();
        else offs.push(un);
      });
    const heard = [
      hear<AiDeltaEvent>(AI_EVENTS.delta, (d) => {
        text += d.text;
        onText(text);
      }),
      hear<AiDoneEvent>(AI_EVENTS.done, (d) => end(() => (d.error ? reject(new Error(d.error)) : resolve(text))), true),
    ];
    if (onStep) {
      heard.push(
        hear<AiToolProposalEvent>(AI_EVENTS.toolProposal, (p) => {
          const waits = p.risk === "confirm";
          // Nobody who follows a request here draws the card itself.
          if (waits) invoke<void>("approval_show").catch(logFail(who, "bring up Needs your OK"));
          // What an AI shows somebody comes with the ring, in its own words.
          const shows = p.tool === "lens_pc_show";
          onStep({ line: shows && !waits ? "" : p.summary, waits, ...(shows ? { shows } : {}) });
        }),
        hear<AiToolResultEvent>(AI_EVENTS.toolResult, (r) => onStep({ line: "", waits: false, undo: r.undo_id })),
      );
    }
    Promise.all(heard)
      .then(() => (over ? null : start()))
      .then((rid) => {
        if (rid === null) return;
        id = rid;
        if (over) {
          aiCancel(id).catch(quiet);
          return;
        }
        const mine = early.splice(0).filter((e) => e.id === id);
        for (const last of [false, true]) for (const e of mine) if (e.last === last && !over) e.tell();
      })
      .catch((err: unknown) => end(() => reject(err instanceof Error ? err : new Error(String(err)))));
  });
}

/** The same for a row of steps. When none of them worked, why is in its text (`stepsIn`), so that comes back all the same. */
export async function followSteps(who: string, start: () => Promise<string>, signal: AbortSignal, onStep?: (step: RunStep) => void, onText?: (soFar: string) => void): Promise<string> {
  let text = "";
  const heard = (soFar: string) => {
    text = soFar;
    onText?.(soFar);
  };
  try {
    return await follow(who, start, heard, signal, onStep);
  } catch (e) {
    if (signal.aborted || !stepsIn(text).length) throw e;
    return text;
  }
}

/** The steps of a routine that Lens Core has reported so far, a line for each: "✓ Dark mode is on", "✗ Nothing called …". */
export function stepsIn(text: string): { line: string; worked: boolean }[] {
  return text.split("\n").filter((l) => /^[✓✗] /.test(l)).map((l) => ({ line: l.slice(2).trim(), worked: l.startsWith("✓") }));
}

/** What a routine came to, in one line for a bubble, a bar and a voice. */
export function routineLine(name: string, text: string): string {
  const of = stepsIn(text), missed = of.filter((s) => !s.worked).map((s) => s.line), did = of.length - missed.length;
  if (!missed.length) return `${name} is done.`;
  return `${name} ${did ? `did ${did} of ${of.length} steps` : of.length === 1 ? "didn't work" : `did none of its ${of.length} steps`}. ${missed.join(" ")}`;
}

/** The same for an answer that may be a routine's list, which begins with its name, or any other text. */
export function ranLine(text: string): string {
  const name = /^Running (.+)\.\n/.exec(text)?.[1];
  return name ? routineLine(name, text) : text;
}
