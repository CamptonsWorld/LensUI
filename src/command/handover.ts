// A run that already happened somewhere else (Lens Magic's flyout), shown in Lens Command as it
// was: the question, the steps, the answer. Nothing is asked or done again.
import type { AgentRun } from "../lensmagic/agent/harness";
import { destinationOf } from "./parse";
import { newKey, type ThreadItem } from "./thread";

export interface HandedOver {
  goal: string;
  answer: string;
  error?: string;
  stopped: boolean;
  by?: string;
  steps: { label: string; detail?: string; ok: boolean }[];
}

export function handOver(run: AgentRun, goal = run.goal): HandedOver {
  return {
    goal,
    answer: run.answer,
    error: run.error,
    stopped: run.phase === "stopped",
    by: run.by,
    steps: run.steps.map((s) => ({ label: s.label, detail: s.detail, ok: s.state === "ok" })),
  };
}

/** The thread cards for it, in the order it happened. */
export function handedCards(h: HandedOver, now: number): ThreadItem[] {
  const [provider, model] = (h.by ?? "").split(" · ");
  const cards: ThreadItem[] = [{ kind: "user", key: newKey("u"), text: h.goal, chips: [], dest: destinationOf(provider), ts: now }];
  for (const s of h.steps) {
    cards.push({ kind: "action", key: newKey("act"), title: s.label, detail: s.detail, ok: s.ok, ts: now });
  }
  if (h.answer || h.error || h.stopped) {
    cards.push({
      kind: "answer",
      key: newKey("a"),
      reqId: null,
      text: h.answer,
      status: h.error ? "error" : h.stopped ? "cancelled" : "done",
      provider: provider || undefined,
      model: model || undefined,
      error: h.error,
      ts: now,
    });
  }
  return cards;
}
