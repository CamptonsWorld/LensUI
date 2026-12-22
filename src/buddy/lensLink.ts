// Lens Buddy: what Lens is doing, shown on the Buddy. There is one reading of Lens's events for
// every body Lens has (the pet, the orb, the Buddy): src/pets/life/magicLink.ts. This file only names
// the events to listen to and hands the state to the engine, so the Buddy can never disagree with
// the pet about what Lens is up to (DESIGN.md P9, CAMPTON_PHILOSOPHY §2.8).
//
// Decorative only. Nothing here gates, slows or approves anything Lens does, and the Buddy is not a
// door to Lens Magic (DESIGN.md §3.8): it shows the state, the approval card still decides.
import { AI_EVENT, presenceFromEvent } from "../pets/life/magicLink";
import type { MagicState } from "./types";

/** The events the Buddy listens to. */
export const LENS_EVENTS: readonly string[] = Object.values(AI_EVENT);

/** The state an event puts Lens in, or null when the event changes nothing the Buddy shows. */
export function stateFromEvent(event: string, payload: unknown, now: number): MagicState | null {
  return presenceFromEvent(event, payload, now)?.state ?? null;
}
