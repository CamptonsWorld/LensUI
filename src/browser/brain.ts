// Is there an AI ("brain") Lens chat can answer with? When not, the chat tab opens on a few
// full-screen slides that get one connected (Campton, 2026-12-07: "any brain hookup if not hooked
// up, onboarding slides, full screen, minimal, easy information"). Pure; tests in
// src/__tests__/browserLensTabs.test.ts. The engines and their words: hookups.ts.
import type { AiStatus } from "../ai/contract";
import type { KeyedProvider } from "../ai/client";
import { engineOf, isEngine, type EngineId } from "./hookups";

export type Brain =
  | { ready: true; name: string; local: boolean; handoff?: boolean }
  | { ready: false; why: "unknown" | "magic-off" | "local-only" | "no-model" | "needs-key" | "offline-only"; engine?: EngineId };

/** `keys`: which keyed engines have a key saved (claude, openai, gemini). Null status = not known yet. */
export function brainOf(st: AiStatus | null | undefined, engine: string | undefined, keys: Partial<Record<KeyedProvider, boolean>>): Brain {
  if (!st) return { ready: false, why: "unknown" };
  const localUp = st.providers.some((p) => p.kind === "local" && p.available);
  if (isEngine(engine)) {
    // The browser has its own pick (Settings › AI › Use your AI): that one has to work.
    const e = engineOf(engine);
    if (e.key && !keys[e.key]) return { ready: false, why: "needs-key", engine: e.id };
    if (e.provider === "local" && !localUp) return { ready: false, why: "no-model", engine: e.id };
    // The ask goes through Lens Magic: off, or Local only for a cloud AI, and it's refused.
    if (st.active === "off") return { ready: false, why: "magic-off", engine: e.id };
    // Claude Code: Lens only opens it with the question typed, so Local only doesn't block it.
    if (e.handoff) return { ready: true, name: e.name, local: false, handoff: true };
    if (e.provider !== "local" && st.privacy === "local_only") return { ready: false, why: "local-only", engine: e.id };
    return { ready: true, name: e.name, local: e.provider === "local" };
  }
  if (st.active === "off") return { ready: false, why: "magic-off" };
  const p = st.providers.find((x) => x.id === st.active);
  // Offline commands run set actions; they can't answer a question about a page.
  if (!p || p.kind === "script" || p.kind === "off") return { ready: false, why: "offline-only" };
  if (p.needs_key && !p.has_key) return { ready: false, why: "needs-key" };
  if (!p.available) return { ready: false, why: "no-model" };
  // Lens Magic through the Claude app or Claude Code: asks open there, answers stay there.
  const away = answersIn(st, engine);
  if (away) return { ready: true, name: away === "code" ? "Claude Code" : "Claude app", local: false, handoff: true };
  return { ready: true, name: p.kind === "local" ? "Lens" : p.label, local: p.is_local };
}

/** Where answers to the browser's chat live when it isn't in Lens: "code" (Claude Code) or "app"
 *  (the Claude app), from the browser's own pick or, when it follows Lens Magic, from Lens
 *  Magic's Claude through your Claude plan. Null when Lens answers right in the chat. Pure. */
export function answersIn(st: AiStatus | null | undefined, engine: string | undefined): "app" | "code" | null {
  if (isEngine(engine)) return engineOf(engine).handoff ?? null;
  if (!st || st.active === "off") return null;
  const p = st.providers.find((x) => x.id === st.active);
  // Claude without a key is the Claude app (context.ts isHandoff); its model says which app.
  if (!p || p.kind !== "claude" || p.needs_key) return null;
  return p.model === "claude-code" ? "code" : "app";
}
