// Keys for the characters' AIs, entered right in the character sheet (docs/plans/chat-forum-0.7.5.md).
// A key belongs to the AI, not the character: one Claude key works for every Claude character, and
// it is the same key Lens Magic uses. Lens Core keeps it in the Windows key store and never gives it
// back; this side only learns whether one is saved.
import type { AgentAi } from "./model";

export interface ChatKeys {
  /** Whether a key for this AI is saved on this PC. */
  has: (ai: AgentAi) => Promise<boolean>;
  /** Saves a key for this AI. Rejects with a sentence for people when Lens Core refuses it. */
  save: (ai: AgentAi, key: string) => Promise<void>;
  /** Opens the page where the key is made. */
  open: (url: string) => void;
}

/** The AIs that take a pasted key. ChatGPT signs in instead, and the others need nothing. */
export function takesKey(ai: AgentAi | undefined): ai is "claude" | "gemini" {
  return ai === "claude" || ai === "gemini";
}

/** What a pasted key looks like, so an obvious mistake is caught before it is saved. */
export function keyProblem(ai: "claude" | "gemini", key: string): string | null {
  const k = key.trim();
  if (!k) return "Paste the key first.";
  if (/\s/.test(k)) return "That has a space in it. Copy the key again.";
  if (ai === "claude" && !k.startsWith("sk-ant-")) return "A Claude key starts with sk-ant-.";
  if (ai === "gemini" && k.length < 30) return "That's too short for a Gemini key.";
  return null;
}
