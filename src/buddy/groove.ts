// Lens Buddy: how it moves to music on the desktop. Its weight goes from foot to foot and its head nods
// on the beat. When it is lively enough its arms join in, a few bars one way and a few bars another with
// a rest in between, so a long song isn't one thing over and over. Pure, like the moves.
import { arm, between, reach, tilt, type ArmTo } from "./arms";
import { foot, turnOver } from "./bigMoves";
import { AHEAD, REST_ARM, REST_FORE } from "./render/body";
import { DEG, mix, smooth } from "./spring";
import { noDelta, type PoseDelta } from "./types";

/** Beats a second. Lens can't hear the music, so this is a pace that suits most of it. */
export const BEAT = 1.6;
/** How long its arms keep to one way: eight beats. */
const BARS_S = 8 / BEAT;
/** Its arms hang and swing up to the first of these, and dance from the second on. */
const ARMS = [0.5, 0.75] as const;
/** From here on they no longer rest between one way and the next: that is for showtime. */
const NO_REST = [0.82, 0.98] as const;

/** Fists in front of the chest, one down as the other is up; elbows at the sides and forearms from one side to the other; and hands up beside the shoulders. */
const LOW = reach(0.22, 0.52, AHEAD, "in"), HIGH = reach(0.16, 0.3, 0.27, "in");
const OUT = reach(0.52, 0.5, 0.14, [0.4, 1, -0.4]), IN = reach(0.2, 0.52, 0.28, [0.6, 1, -0.2]);
const UP: ArmTo = { arm: 0.92, fore: 1.42 };

/** Moving to music, `t` seconds in and `k` (0…1) of the way. */
export function grooving(t: number, k: number): PoseDelta {
  const d = noDelta();
  if (k <= 0) return d;
  const beat = Math.PI * 2 * BEAT * t, sway = Math.sin(beat / 2), bob = 0.5 - 0.5 * Math.cos(beat);
  d.pitch = -5 * DEG * (0.5 + 0.5 * Math.sin(beat)) * k;
  d.roll = -5 * DEG * sway * k;
  // The hips go first, and the shoulder over them comes down.
  d.hips = 0.05 * Math.sin(beat / 2 + 0.4) * k;
  d.sway = 0.03 * sway * k;
  tilt(d, -0.014 * sway * k);
  d.crouch = 0.2 * bob * k;
  d.smile = 0.4 * k;
  d.energy = 0.3 * k;

  const [n, over] = turnOver(t, BARS_S, 0.3), rests = 1 - smooth(NO_REST[0], NO_REST[1], k), joins = smooth(ARMS[0], ARMS[1], k);
  const danced = (i: number): number => (i % 2 ? 1 : 1 - rests), dances = joins * mix(danced(n + 1), danced(n), over);
  // Which way they go in these eight beats: each is had twice, and the first time is where they rest.
  const kind = (i: number): number => Math.floor(i / 2) % 3, taps = joins * (over * (kind(n) === 1 ? danced(n) : 0) + (1 - over) * (kind(n + 5) === 1 ? danced(n + 5) : 0));
  for (const [side, way] of [["L", -1], ["R", 1]] as const) {
    // The side its weight is on, 0 to 1, a little behind the hips.
    const on = 0.5 + 0.5 * way * Math.sin(beat / 2 - 0.5);
    const ways: readonly ArmTo[] = [between(LOW, HIGH, on), between(IN, OUT, on), { ...UP, arm: UP.arm + 0.16 * (on - 0.5), fore: UP.fore + 0.3 * bob }];
    const hangs = { arm: REST_ARM + 0.06 + 0.1 * on, armOn: 0.16 * (on - 0.5), fore: REST_FORE + 0.12, foreOn: 0.22 };
    const held = (i: number): ArmTo => between(hangs, ways[kind(i)], joins * danced(i));
    arm(d, side, between(held(n + 5), held(n), over), mix(k, 1, dances));
    d[`curl${side}`] = 0.75 * dances;
    // The heel of the foot that carries nothing comes up, or that foot taps out to its side.
    const free = smooth(0.15, 0.9, -way * sway) * k;
    foot(d, side, 0.09 * free * taps, 0.05 * free, 0, -0.55 * free * (1 - taps));
  }
  return d;
}
