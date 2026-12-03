// What Lens Magic is doing right now, as one small event other windows can follow (a desktop pet,
// the Top Bar orb, the Workroom skin) without importing the Agent Space. Plain data, no React.
// Event name and shape are a contract with src/pets (docs/plans/agent-space.md › Presence).

export type MagicPresenceState = "idle" | "thinking" | "acting" | "waiting" | "done" | "error";

export interface MagicPresence {
  state: MagicPresenceState;
  /** The step Magic is on, in plain words ("Snapping Edge to the left"). */
  step?: string;
  /** ms since epoch when this state began. */
  at: number;
}

export const PRESENCE_EVENT = "lens-magic:presence";

/** Two presences are the same moment when state and step match (used to skip duplicate emits). */
export function samePresence(a: MagicPresence | null, b: MagicPresence): boolean {
  return !!a && a.state === b.state && (a.step ?? "") === (b.step ?? "");
}

let last: MagicPresence | null = null;

/** Broadcasts a presence change to every Lens window. Duplicates are dropped; failures are quiet. */
export async function emitPresence(p: MagicPresence): Promise<void> {
  if (samePresence(last, p)) return;
  last = p;
  try {
    const { emit } = await import("@tauri-apps/api/event");
    await emit(PRESENCE_EVENT, p);
  } catch {
    /* outside Tauri (tests, parity rigs) there is nobody to tell */
  }
}
