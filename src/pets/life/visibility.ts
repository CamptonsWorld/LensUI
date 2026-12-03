// Lens Pets: how much of the pet you see (docs/plans/pets.md §3). Pure, so every calm-down rule is a test.
import type { CalmReason, PetEnv, PetLevel } from "../types";

/** Idle this long and the pet falls asleep, at any level. */
export const AWAY_MS = 5 * 60 * 1000;

export type EffectiveLevel = PetLevel | "hidden";

export interface Visibility {
  level: EffectiveLevel;
  /** Only the reasons that actually changed something, quietest-making first. */
  reasons: CalmReason[];
  /** The person is away: sleep whatever the level. */
  asleep: boolean;
  /** Lens Magic needs an OK: show the "ask" pose even at Resting or in DND. Never while hidden. */
  ask: boolean;
}

export interface LevelBudget {
  fpsMoving: number;
  fpsStill: number;
  walk: boolean;
  climb: boolean;
  /** May visit other displays (still subject to the "displays" setting). */
  roam: boolean;
  /** Speech bubbles, which only ever carry Lens Magic's state. */
  speech: boolean;
}

const NONE: LevelBudget = { fpsMoving: 0, fpsStill: 0, walk: false, climb: false, roam: false, speech: false };

export const LEVEL_BUDGET: Record<EffectiveLevel, LevelBudget> = {
  off: NONE,
  hidden: NONE,
  // Resting still speaks: "Needs your OK" is the one nudge, and Resting is where people park a pet in DND.
  resting: { fpsMoving: 2, fpsStill: 2, walk: false, climb: false, roam: false, speech: true },
  passive: { fpsMoving: 8, fpsStill: 4, walk: true, climb: false, roam: false, speech: true },
  lively: { fpsMoving: 15, fpsStill: 6, walk: true, climb: false, roam: false, speech: true },
  showtime: { fpsMoving: 30, fpsStill: 8, walk: true, climb: true, roam: true, speech: true },
};

const RANK: Record<PetLevel, number> = { off: 0, resting: 1, passive: 2, lively: 3, showtime: 4 };

const HIDE: CalmReason[] = ["locked", "fullscreen", "game", "presenting"];
const REST: CalmReason[] = ["dnd", "meeting", "focus", "reducedMotion"];

export function effectiveLevel(
  chosen: PetLevel,
  env: PetEnv,
  opts: { pauseOnBattery: boolean; magicWaiting: boolean },
): Visibility {
  if (chosen === "off") return { level: "off", reasons: [], asleep: false, ask: false };

  const on: Record<CalmReason, boolean> = {
    locked: env.locked, fullscreen: env.fullscreen, game: env.game, presenting: env.presenting,
    dnd: env.dnd, meeting: env.meeting, focus: env.focus, reducedMotion: env.reducedMotion,
    battery: env.batterySaver || (env.onBattery && opts.pauseOnBattery),
    away: env.idleMs > AWAY_MS,
  };

  const hiding = HIDE.filter((r) => on[r]);
  // Hidden beats everything, including a waiting Magic: a nudge in a game or a presentation is exactly the wrong time.
  if (hiding.length) return { level: "hidden", reasons: hiding, asleep: false, ask: false };

  let level: PetLevel = chosen;
  const reasons: CalmReason[] = [];
  const cap = (max: PetLevel, r: CalmReason) => {
    if (!on[r] || RANK[chosen] <= RANK[max]) return;
    reasons.push(r);
    if (RANK[max] < RANK[level]) level = max;
  };
  for (const r of REST) cap("resting", r);
  cap("passive", "battery");

  const ask = opts.magicWaiting;
  // Being needed wakes it: an "ask" pose on a sleeping pet would be invisible.
  const asleep = on.away && !ask;
  if (asleep) reasons.push("away");
  return { level, reasons, asleep, ask };
}

const PHRASE: Record<CalmReason, string> = {
  locked: "the screen is locked",
  fullscreen: "an app is full screen",
  game: "a game is running",
  presenting: "you are presenting",
  dnd: "Do Not Disturb is on",
  meeting: "you are in a meeting",
  focus: "a Focus session is on",
  battery: "the PC is saving battery",
  reducedMotion: "animation effects are off",
  away: "you have been away",
};

/** One plain sentence for Settings, e.g. "Resting because Do Not Disturb is on." */
export function calmLine(reasons: readonly CalmReason[]): string {
  if (!reasons.length) return "Your pet is at the level you chose.";
  const has = (rs: CalmReason[]) => reasons.some((r) => rs.includes(r));
  const state = has(HIDE) ? "Hidden" : has(["away"]) ? "Asleep" : has(REST) ? "Resting" : "Passive";
  const parts = [...new Set(reasons)].map((r) => PHRASE[r]);
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `${state} because ${list}.`;
}
