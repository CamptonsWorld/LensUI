// Lens Buddy: the brain. When the person talks to the Buddy, one AI answers, and the person picks
// which. Five of the choices are the ones Lens Chat gives an agent (src/chat/model.ts, AgentAi),
// reached the same way (src/chat/agents.ts, PROVIDER). The sixth is Claude on the person's own Claude
// plan, reached the way Lens chat reaches it (src/browser/hookups.ts, "Claude plan"): headless, through
// their own signed-in Claude Code, with all of its own tools off (docs/plans/claude-plan-chat.md). So
// Lens has one way to pick an AI, one set of keys and one way onto a Claude plan.
//
// A brain is asked with Lens's tools off unless the person lets the Buddy do things on this PC
// (act.ts). What it does then goes through Lens Magic: the same rules, the same approval card, the
// same Stop. Claude on a Claude plan also stays open for the length of a talk, so it answers sooner
// and is told only what is new ("A talk that stays open, and that can act" in that plan).
import type { AiTalkPart } from "../../ai/contract";
import type { AgentAi } from "../../chat/model";

export type BuddyBrain = AgentAi | "claude-plan";

/** In the order the picker shows them. */
export const BUDDY_BRAINS: readonly BuddyBrain[] = ["lens", "claude-plan", "claude", "chatgpt", "gemini", "local"];

export const BRAIN_COPY: Record<BuddyBrain, { label: string; line: string }> = {
  lens: { label: "Lens", line: "Built in. Quick answers with no setup." },
  "claude-plan": { label: "Claude plan", line: "Answers inside Lens, on your Claude plan, through your own Claude Code." },
  claude: { label: "Claude", line: "Answers inside Lens, with your Claude key." },
  chatgpt: { label: "ChatGPT", line: "With your OpenAI key." },
  gemini: { label: "Gemini", line: "With your Gemini key." },
  local: { label: "On this PC", line: "A model on this PC. Nothing leaves it." },
};

/** Which Claude answers on a Claude plan. Lens Core turns it into Claude Code's own words for it. */
export type ClaudeWhich = AiTalkPart["which"];
export const CLAUDE_WHICH: readonly ClaudeWhich[] = ["quick", "balanced", "careful", "own"];
export const CLAUDE_COPY: Record<ClaudeWhich, { label: string; line: string }> = {
  quick: { label: "Quick", line: "Claude Haiku. The fastest, for small talk and simple jobs." },
  balanced: { label: "Balanced", line: "Claude Sonnet. Quick, and good at getting things done." },
  careful: { label: "Careful", line: "Claude Opus. Slower, for harder questions and longer jobs." },
  own: { label: "Yours", line: "The model you picked in Claude Code." },
};

/** The brains that remember a talk by themselves, for as long as it lasts. */
export const KEEPING_BRAINS: readonly BuddyBrain[] = ["claude-plan"];

/** The AI a brain talks through, by its own name: both ways to Claude are Claude. */
export const brainAi = (brain: BuddyBrain): string => (brain === "claude-plan" ? BRAIN_COPY.claude.label : BRAIN_COPY[brain].label);

/** The line a Buddy says when another AI takes over its answers. */
export const brainAnswers = (brain: BuddyBrain): string => (brain === "local" ? "A model on this PC answers for me." : `${brainAi(brain)} answers for me.`);

export interface BrainRoute {
  provider: string;
  cloud_preset?: string;
  /**
   * Claude answers in place, and never hands the talk to another app: with the person's key, or on
   * their Claude plan through their own Claude Code (src-tauri/src/ai/providers/claude_plan.rs).
   */
  claude_via?: "key" | "plan";
}

/** How each brain maps onto Lens Magic's providers. A test keeps this equal to Lens Chat's map and Lens chat's. */
export const BRAIN_ROUTE: Record<BuddyBrain, BrainRoute> = {
  chatgpt: { provider: "cloud", cloud_preset: "openai" },
  claude: { provider: "claude", claude_via: "key" },
  "claude-plan": { provider: "claude", claude_via: "plan" },
  gemini: { provider: "cloud", cloud_preset: "gemini" },
  local: { provider: "local" },
  lens: { provider: "script" },
};

/** The brain to use where only some can answer (a preview offers fewer than Lens does). */
export function brainFor(wanted: BuddyBrain, offered: readonly BuddyBrain[]): BuddyBrain {
  return offered.includes(wanted) ? wanted : offered[0] ?? "lens";
}
