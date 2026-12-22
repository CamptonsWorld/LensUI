// Lens Pets and AI apps (docs/plans/pets.md §16): what the connected AI apps say they are doing, shown through
// the pet. Rust keeps the list (src-tauri/src/pets/agents.rs) and sends it on `pet://agents`; this turns it into
// the same presence Lens Magic uses, so the pet needs no new poses. Pure.
//
// Rules: Lens Magic's own state wins while it is busy. Among apps the most urgent shows (needs you, error, done,
// working). Each status is a lease that lapses by itself. The app's name comes from its connection, and its few
// words went through Lens's cleaner; scrubLine checks them again here before anything reaches a bubble.
import type { MagicPresence, MagicState } from "../types";
import { magicPose, scrubLine } from "./magicLink";

export const AGENTS_EVENT = "pet://agents";

/** One app's status, as Rust sends it (AgentStatus in src/types/generated.ts). */
export interface AgentStatus {
  id: string;
  name: string;
  state: string;
  detail: string;
  progress: number | null;
  at: number;
  until: number;
}

const AS_MAGIC: Record<string, MagicState> = {
  thinking: "thinking", reading: "acting", working: "acting", editing: "acting", testing: "acting",
  waiting: "waiting", done: "done", error: "error",
};
const URGENCY: Record<string, number> = { waiting: 4, error: 3, done: 2, idle: 0 };
const urgency = (state: string) => URGENCY[state] ?? 1;

const WORDS: Record<string, string> = {
  thinking: "thinking", reading: "reading", working: "working", editing: "editing", testing: "testing",
  waiting: "needs you", done: "done", error: "hit a snag",
};

/** Reads the event's payload loosely: anything that isn't a well-formed status is dropped. */
export function agentsFromEvent(payload: unknown): AgentStatus[] {
  if (!Array.isArray(payload)) return [];
  const out: AgentStatus[] = [];
  for (const p of payload.slice(0, 8)) {
    if (!p || typeof p !== "object") continue;
    const o = p as Record<string, unknown>;
    if (typeof o.id !== "string" || typeof o.name !== "string" || typeof o.state !== "string") continue;
    const at = Number(o.at), until = Number(o.until);
    if (!Number.isFinite(at) || !Number.isFinite(until)) continue;
    const progress = typeof o.progress === "number" && Number.isFinite(o.progress) ? Math.min(1, Math.max(0, o.progress)) : null;
    out.push({ id: o.id, name: o.name, state: o.state, detail: typeof o.detail === "string" ? o.detail : "", progress, at, until });
  }
  return out;
}

/** The apps whose lease still stands, most urgent first, newest first within the same urgency. */
export function liveAgents(list: readonly AgentStatus[], now: number): AgentStatus[] {
  return list.filter((a) => a.until > now && a.state in AS_MAGIC).sort((a, b) => urgency(b.state) - urgency(a.state) || b.at - a.at);
}

/** The app the pet shows right now, or null. */
export function leadAgent(list: readonly AgentStatus[], now: number): AgentStatus | null {
  return liveAgents(list, now)[0] ?? null;
}

/** The lead app as presence. Its step is "Claude Code: tidying the tests", cleaned again, or just what it is doing. */
export function agentPresence(list: readonly AgentStatus[], now: number): MagicPresence | null {
  const a = leadAgent(list, now);
  if (!a) return null;
  const name = scrubLine(a.name) ?? "An AI app";
  const others = liveAgents(list, now).length - 1;
  const what = scrubLine(a.detail) ?? WORDS[a.state];
  const step = scrubLine(`${name}: ${what}`) ?? scrubLine(`${name} ${WORDS[a.state]}`) ?? undefined;
  return { state: AS_MAGIC[a.state], step: others > 0 && a.state !== "waiting" ? scrubLine(`${step} +${others}`) ?? step : step, at: a.at };
}

/**
 * What the pet acts out: Lens Magic while it is busy (and the pet is its body), else the lead AI app (when the
 * person lets AI apps show on the pet), else nothing.
 */
export function pickPresence(magic: MagicPresence | null, agents: readonly AgentStatus[], now: number, opts: { magicBody: boolean; agentPets: boolean }): MagicPresence | null {
  const own = opts.magicBody ? magic : null;
  if (own && magicPose(own, now)) return own;
  const app = opts.agentPets ? agentPresence(agents, now) : null;
  return app ?? own;
}

/** When the list next changes by itself (a lease lapses), ms from now; null when nothing is live. */
export function nextLapse(list: readonly AgentStatus[], now: number): number | null {
  const live = list.filter((a) => a.until > now);
  return live.length ? Math.max(0, Math.min(...live.map((a) => a.until)) - now) : null;
}

/** The line Settings shows under the switch: who is on the pet right now. */
export function agentsLine(list: readonly AgentStatus[], now: number): string {
  const live = liveAgents(list, now);
  if (!live.length) return "No AI app is showing on your pet right now.";
  return live.map((a) => `${scrubLine(a.name) ?? "An AI app"} (${WORDS[a.state]})`).join(", ");
}
