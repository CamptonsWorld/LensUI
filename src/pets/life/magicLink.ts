// Lens Pets: Lens Magic's state, shown through the pet (docs/plans/pets.md §5). Decorative only: nothing here
// gates or slows Magic, and bubbles follow the OpenPets rule (one line, never code, paths, addresses or secrets).
import type { MagicPresence, MagicState, PetPose } from "../types";

/** A "thinking" or "acting" with no update for this long is a stuck stream, not a busy Magic. */
export const MAGIC_STALE_MS = 60_000;
/** How long the done / error reactions play. */
export const ONE_SHOT_MS = { done: 1200, error: 1000 } as const;
export const BUBBLE_MAX = 48;

const POSE: Record<MagicState, PetPose | null> = {
  idle: null, thinking: "think", acting: "work", waiting: "ask", done: "happy", error: "oops",
};

/** The pose Magic asks for at `now`, or null to let the pet be itself. "waiting" never decays: it needs a person. */
export function magicPose(presence: MagicPresence | null, now: number): PetPose | null {
  if (!presence) return null;
  const age = now - presence.at;
  const s = presence.state;
  if ((s === "thinking" || s === "acting") && age > MAGIC_STALE_MS) return null;
  if ((s === "done" || s === "error") && (age < 0 || age > ONE_SHOT_MS[s])) return null;
  return POSE[s];
}

/** The step in which an AI shows the person something in an app and waits for them (src-tauri/src/pc/showing.rs). */
const SHOWS_THEM = "lens_pc_show";

export const AI_EVENT = {
  delta: "lens://ai/delta",
  done: "lens://ai/done",
  toolProposal: "lens://ai/tool-proposal",
  toolResult: "lens://ai/tool-result",
} as const;

/**
 * Today's AI events (src/ai/contract.ts) as presence, until the Agent Space harness emits it directly.
 * Payloads are read loosely because the pet only needs a state and, at most, a step label.
 * Returns null for events that don't change what the pet shows.
 */
export function presenceFromEvent(event: string, payload: unknown, now: number): MagicPresence | null {
  const p = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  switch (event) {
    case AI_EVENT.delta:
      return { state: "thinking", at: now };
    case AI_EVENT.toolProposal:
      // Showing somebody what to press is no work of Lens's: it is their turn, and the ring says so.
      if (p.tool === SHOWS_THEM) return { state: "idle", at: now };
      // Lens Core says which steps wait for the person. The rest run at once, so they are work, not a question.
      return { state: p.risk === "low" ? "acting" : "waiting", step: str(p.summary), at: now };
    case AI_EVENT.toolResult:
      return p.ok === false ? { state: "error", at: now } : { state: "acting", at: now };
    case AI_EVENT.done: {
      const err = str(p.error);
      if (err === "Cancelled.") return { state: "idle", at: now };
      return { state: err ? "error" : "done", at: now };
    }
    default:
      return null;
  }
}

const GENERIC: Record<MagicState, string | null> = {
  idle: null,
  thinking: "Thinking",
  acting: "Working on it",
  waiting: "Needs your OK",
  done: "Done",
  error: "Hit a snag",
};

// Anything that could be a path, a web address, an email, code or a key. Strict on purpose: a generic line is fine.
const UNSAFE = [
  /[\\/]/, // paths (C:\, /home), also URLs
  /\b[a-z][a-z0-9+.-]*:\/\//i, // scheme://
  /\bwww\./i,
  /\b[\w-]+\.(com|net|org|io|dev|ai|app|co|exe|dll|ps1|bat|json|ts|js|rs|py|md|txt)\b/i,
  /\S@\S/, // emails, @handles inside text
  /[`{}\[\];<>$=|]/, // code
  /=>|\(\)|::/,
  /\b(sk|pk|ghp|xox[abp])[-_][A-Za-z0-9]/, // token prefixes
  /[A-Za-z0-9_-]{24,}/, // long opaque strings
  /\d{6,}/, // card, phone and account numbers
];

/** One clean line, or null if it can't be shown safely. */
export function scrubLine(text: string | undefined): string | null {
  if (!text) return null;
  if (/[\r\n]/.test(text.trim())) return null; // multi-line means logs or code
  const line = text.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  if (!line || line.length > BUBBLE_MAX) return null;
  if (UNSAFE.some((re) => re.test(line))) return null;
  return line;
}

/**
 * The one-line bubble for Magic's state: Lens's own words plus the step label when both are clean, else the
 * clean one, else a generic line. Idle shows nothing.
 */
export function bubbleText(presence: MagicPresence | null, words?: string): string | null {
  if (!presence) return null;
  const generic = GENERIC[presence.state];
  if (!generic) return null;
  const w = scrubLine(words);
  const step = scrubLine(presence.step);
  return (w && step ? scrubLine(`${w}: ${step}`) : null) ?? step ?? w ?? generic;
}
