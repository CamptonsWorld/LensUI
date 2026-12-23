// Save this run (docs/plans/conduct-lens.md §5): which steps of a finished run a routine could keep.
// Lens Core has the last word on each one (src-tauri/src/ai/saved_run.rs). Pure, so it is tested.
import { CONSENT_TOOL } from "../../ai/contract";
import type { AiToolCard } from "../../ai/surfaceApi";
import type { SavedStep } from "../magicApi";
import type { AgentRun } from "./harness";

/** The steps that worked and still stand, in order. Lens's own "send this to the cloud?" isn't one. */
export function stepsToSave(tools: AiToolCard[], run: AgentRun): SavedStep[] {
  const takenBack = new Set(run.steps.filter((s) => s.undone === "undone" || s.undone === "busy").map((s) => s.id));
  return tools
    .filter((t) => t.result?.ok && t.tool !== CONSENT_TOOL && !takenBack.has(t.call_id))
    .map((t) => ({ tool: t.tool, args: t.args ?? {} }));
}

/** A name to start from: the ask itself, cut at a word. */
export function nameFrom(goal: string): string {
  const line = goal.split("\n")[0].trim().replace(/[.?!]+$/, "");
  const short = line.length <= 40 ? line : line.slice(0, 41).replace(/\s+\S*$/, "");
  return short.charAt(0).toUpperCase() + short.slice(1);
}
