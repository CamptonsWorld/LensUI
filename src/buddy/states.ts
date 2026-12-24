// Lens Buddy: its states. Four ways the Buddy can be, each shown by its whole figure:
//
//   loading    its face is gone and soft light drifts inside its head, like light moving in glass:
//              a brain is connecting.
//   idle       its face is back: blinks, small glances, a wink now and then, a slight sway.
//   searching  it looks around, its head tilting and rolling on its neck: the brain is thinking.
//   enter      it arrives: small, low and out of focus, it grows into place, a touch past it, and
//              settles. Once, when it first appears, then idle.
//
// The first three loop; enter plays once. Which one shows follows what is going on (stateFor), and
// the studio's tester can hold any of them to look at it (engine.show). With motion reduced each
// still shows, held still: no swirl, no roll.
import { DEG } from "./spring";
import { noDelta, type MagicState, type PoseDelta, type TalkPhase } from "./types";

export type BuddyState = "loading" | "idle" | "searching" | "enter";
/** In the order the tester's auto cycle plays them. */
export const BUDDY_STATES: readonly BuddyState[] = ["loading", "idle", "searching", "enter"];
/** Which loop, and which play once. */
export const STATE_LOOPS: Record<BuddyState, boolean> = { loading: true, idle: true, searching: true, enter: false };
export const STATE_COPY: Record<BuddyState, string> = { loading: "Loading", idle: "Idle", searching: "Searching", enter: "Enter" };

/** How long the entrance takes, seconds. */
export const ENTER_SECONDS = 1.6;
/** How small it starts its entrance, against its size in place. */
export const ENTER_FROM = 0.42;

/** What decides the state, when nobody is holding one. */
export interface StateCause {
  /** A brain is connecting (src/buddy/studio: the Claude plan brain before its first word). */
  connecting: boolean;
  talk: TalkPhase;
  magic: MagicState;
  /** The entrance is playing. */
  entering: boolean;
}

/** The state that shows for what is going on. The entrance wins, then a brain connecting, then thinking. */
export function stateFor(c: StateCause): BuddyState {
  if (c.entering) return "enter";
  if (c.connecting) return "loading";
  if (c.talk === "thinking") return "searching";
  return "idle";
}

/** What each state wants of the face and the light inside the head (0…1 each). */
export const STATE_FACE: Record<BuddyState, { face: number; inner: number }> = {
  loading: { face: 0, inner: 1 },
  idle: { face: 1, inner: 0 },
  searching: { face: 1, inner: 0 },
  enter: { face: 1, inner: 0 },
};

/**
 * What a state adds to the pose, `t` seconds into it. Loading closes the eyes to lines before the
 * face fades; searching looks around, up to about 30° of tilt, the eyes leading. `calm` (reduced
 * motion): the same poses, held still.
 */
export function stateLayer(state: BuddyState, t: number, calm: boolean): PoseDelta {
  const d = noDelta();
  if (state === "loading") {
    // The eyes close to lines first, then the face fades (the engine fades it after them).
    const shut = calm ? 1 : Math.min(1, t / 0.35);
    d.blinkL = d.blinkR = shut;
    d.pitch = -2 * DEG;
    d.glow = 0.2;
  } else if (state === "searching") {
    if (calm) {
      d.yaw = 14 * DEG;
      d.pitch = 10 * DEG;
      d.roll = -8 * DEG;
      d.look = { x: 0.7, y: 0.45 };
      d.lookWeight = 0.85;
      return d;
    }
    // Turning left, right and up, the head rolling with each turn; never quite the same twice.
    const a = t * 1.05;
    d.yaw = 24 * DEG * Math.sin(a);
    d.pitch = 10 * DEG + 12 * DEG * Math.sin(t * 0.77 + 1.2);
    d.roll = -26 * DEG * Math.sin(a + 0.7);
    d.sway = 0.03 * Math.sin(a + 0.4);
    // The eyes lead the turn and dart.
    d.look = { x: Math.sin(a + 0.55) + 0.15 * Math.sin(t * 5.3), y: 0.35 + 0.4 * Math.sin(t * 0.77 + 1.6) + 0.1 * Math.sin(t * 4.1) };
    d.lookWeight = 0.9;
    d.wide = 0.06;
  }
  return d;
}

/** How big the figure is, `t` seconds into its entrance: small, then past its size, then settled. */
export function enterGrow(t: number): number {
  if (t <= 0) return ENTER_FROM;
  if (t >= ENTER_SECONDS) return 1;
  // A spring let go from ENTER_FROM: it reaches its size at about 0.55 s, goes a touch past, settles.
  const w = 7.2, z = 0.55;
  const wd = w * Math.sqrt(1 - z * z);
  const e = Math.exp(-z * w * t);
  const x = (1 - ENTER_FROM) * e * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
  return 1 - x;
}

/** How far the mouth opens for a voice this loud (both 0…1). What is hardly heard is said with it shut. */
export const mouthFor = (loud: number): number => (loud <= 0.12 ? 0 : 0.96 * ((Math.min(1, loud) - 0.12) / 0.88) ** 0.75);

/** How much the mouth opens while it speaks, `since` seconds after a word began (0…1), where nobody says how loud it is. */
export function mouthOpen(since: number): number {
  if (!(since >= 0) || since > 0.5) return 0.12;
  // Opens quickly on the word, closes over the rest of it.
  return 0.12 + 0.88 * Math.sin(Math.min(1, since / 0.32) * Math.PI) ** 0.8;
}
