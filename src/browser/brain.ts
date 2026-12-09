// Is there an AI ("brain") Lens chat can answer with? When not, the chat tab opens on a few
// full-screen slides that get one connected (Campton, 2026-12-07: "any brain hookup if not hooked
// up, onboarding slides, full screen, minimal, easy information"). Pure; tests in
// src/__tests__/browserLensTabs.test.ts. The engines and their words: hookups.ts.
//
// Every answer shows up right in the chat (ORION, 2026-12-09: "claude chat not working in-line
// … it pastes it into claude"). Claude on your Claude plan answers through your own signed-in
// Claude Code (src-tauri/src/ai/providers/claude_plan.rs); nothing opens in another app.
import type { AiStatus } from "../ai/contract";
import type { KeyedProvider } from "../ai/client";
import { engineOf, isEngine, type EngineId } from "./hookups";

export type Brain =
  | { ready: true; name: string; local: boolean }
  | { ready: false; why: "unknown" | "magic-off" | "local-only" | "no-model" | "needs-key" | "offline-only" | "plan-setup"; engine?: EngineId };

/** Claude Code on this PC, for "Your Claude plan" (claude_plan_status). */
export interface PlanStatus {
  installed: boolean;
  /** Only an old npm `claude.cmd` is there, which Lens won't run. */
  npmOnly: boolean;
  /** Signed in with a Claude plan. */
  signedIn: boolean;
  /** Signed in another way (an API key, a cloud provider): answers still work. */
  otherSignIn: boolean;
}

/** Claude Code can answer: installed and signed in. Pure. */
export const planReady = (s: PlanStatus | null | undefined): boolean => !!s && s.installed && (s.signedIn || s.otherSignIn);

/** Is Lens Magic's own Claude on your Claude plan (the Claude app, Claude Code or the plan route)
 *  rather than an API key? Then the chat answers through your Claude plan too. Pure. */
export function magicOnPlan(st: AiStatus | null | undefined): boolean {
  if (!st || st.active === "off") return false;
  const p = st.providers.find((x) => x.id === st.active);
  return !!p && p.kind === "claude" && !p.needs_key;
}

/** The engine the chat asks with: the browser's own pick, or, when it follows Lens Magic and
 *  Magic's Claude is on your plan, Claude through your plan ("claude-code"), so the answer comes
 *  back to the chat instead of opening the Claude app. "" follows Lens Magic as it is. Pure. */
export function chatEngine(st: AiStatus | null | undefined, engine: string | undefined): string {
  if (isEngine(engine)) return engine;
  return magicOnPlan(st) ? "claude-code" : "";
}

/** `keys`: which keyed engines have a key saved (claude, openai, gemini). Null status = not known
 *  yet. `plan`: Claude Code's state, for Claude on your plan (undefined/null = not checked yet,
 *  which doesn't block: a failed ask says what's missing). */
export function brainOf(
  st: AiStatus | null | undefined,
  engine: string | undefined,
  keys: Partial<Record<KeyedProvider, boolean>>,
  plan?: PlanStatus | null,
): Brain {
  if (!st) return { ready: false, why: "unknown" };
  const localUp = st.providers.some((p) => p.kind === "local" && p.available);
  const pick = chatEngine(st, engine);
  if (isEngine(pick)) {
    // The browser has its own pick (Settings › AI › Use your AI): that one has to work.
    const e = engineOf(pick);
    if (e.key && !keys[e.key]) return { ready: false, why: "needs-key", engine: e.id };
    if (e.provider === "local" && !localUp) return { ready: false, why: "no-model", engine: e.id };
    if (e.plan && plan && !planReady(plan)) return { ready: false, why: "plan-setup", engine: e.id };
    // The ask goes through Lens Magic: off, or Local only for a cloud AI, and it's refused.
    if (st.active === "off") return { ready: false, why: "magic-off", engine: e.id };
    if (e.provider !== "local" && st.privacy === "local_only") return { ready: false, why: "local-only", engine: e.id };
    return { ready: true, name: e.plan ? "Claude" : e.name, local: e.provider === "local" };
  }
  if (st.active === "off") return { ready: false, why: "magic-off" };
  const p = st.providers.find((x) => x.id === st.active);
  // Offline commands run set actions; they can't answer a question about a page.
  if (!p || p.kind === "script" || p.kind === "off") return { ready: false, why: "offline-only" };
  if (p.needs_key && !p.has_key) return { ready: false, why: "needs-key" };
  if (!p.available) return { ready: false, why: "no-model" };
  return { ready: true, name: p.kind === "local" ? "Lens" : p.label, local: p.is_local };
}
