// Lens Buddy: what it holds up to show how a game went (talk/games.ts): a coin with the side it landed
// on, dice, and a rock, a sheet of paper or scissors. Small meshes like the rest of what is in its hand
// (bodyWear.ts), with their origin at the middle of the hand. They are nothing to wear: the Outfit
// panel never lists them (wear.ts `PROPS`).
import { TURN } from "./fit";
import type { V3 } from "./head";
import { MeshBuilder, SLOT, boxOutline, type Outline } from "./mesh";

const HALF = Math.PI / 2;
/** About how high over the hand the middle of a coin or a die is: what one that is thrown turns about (arrange.ts). */
export const TOSS_MIDDLE = 0.15;

/** One side of the coin, facing +z: the Buddy's own face for heads, the Lens ring for tails. */
function face(b: MeshBuilder, side: "heads" | "tails"): void {
  b.place([0, 0, 0.011], [HALF, 0, 0], () => b.ring([0, 0, 0], [0.074, 0.074], 0.0052, SLOT.shine, { steps: 44, segments: 8 }));
  if (side === "tails") {
    b.place([0, 0, 0.012], [HALF, 0, 0], () => b.ring([0, 0, 0], [0.037, 0.037], 0.0078, SLOT.dark, { steps: 36, segments: 8 }));
    return;
  }
  b.place([0, 0.002, 0.0105], [0, 0, 0], () => b.slab(Array.from({ length: 36 }, (_, i) => [Math.cos((TURN * i) / 36) * 0.043, Math.sin((TURN * i) / 36) * 0.05] as const), 0.009, SLOT.dark, { round: 0.004 }));
  for (const x of [-0.0165, 0.0165]) b.ball([x, 0.008, 0.0155], [0.0068, 0.0145, 0.003], SLOT.glow, { rings: 8, segments: 14 });
}

function coin(b: MeshBuilder, up: "heads" | "tails"): void {
  b.place([0, 0.112, 0], [0, 0.16, 0], () => {
    b.place([0, 0, 0], [HALF, 0, 0], () => b.turned([[0, -0.01], [0.076, -0.01], [0.082, -0.0065], [0.082, 0.0065], [0.076, 0.01], [0, 0.01]], SLOT.shine, { segments: 48 }));
    face(b, up);
    b.place([0, 0, 0], [Math.PI, 0, 0], () => face(b, up === "heads" ? "tails" : "heads"));
  });
}

/** Where the pips are on a side, −1…1 across and up. */
const PIPS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  1: [[0, 0]],
  2: [[-1, 1], [1, -1]],
  3: [[-1, 1], [0, 0], [1, -1]],
  4: [[-1, 1], [1, 1], [-1, -1], [1, -1]],
  5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]],
  6: [[-1, 1], [-1, 0], [-1, -1], [1, 1], [1, 0], [1, -1]],
};
/** The numbers above, to the right of and behind each number on a die. Two sides across from each other add up to 7. */
const ROUND: Readonly<Record<number, readonly [number, number]>> = { 1: [2, 3], 2: [6, 3], 3: [2, 6], 4: [2, 1], 5: [1, 3], 6: [5, 3] };

/** A die with `n` facing +z, `half` as wide as that. */
function die(b: MeshBuilder, n: number, half: number): void {
  b.slab(boxOutline(half, half, half * 0.26, 5), half * 2, SLOT.snow, { round: half * 0.2 });
  const [top, right] = ROUND[n];
  const sides: [number, V3][] = [[n, [0, 0, 0]], [7 - n, [0, Math.PI, 0]], [top, [-HALF, 0, 0]], [7 - top, [HALF, 0, 0]], [right, [0, HALF, 0]], [7 - right, [0, -HALF, 0]]];
  for (const [side, rot] of sides) {
    b.place([0, 0, 0], rot, () => {
      const r = half * (side === 1 ? 0.24 : 0.185);
      for (const [x, y] of PIPS[side]) b.ball([x * half * 0.5, y * half * 0.5, half], [r, r, half * 0.045], SLOT.dark, { rings: 6, segments: 14 });
    });
  }
}

/** A stone: a ball cut flat on many sides. */
function rock(b: MeshBuilder): void {
  const cuts: [V3, number][] = [
    [[0.2, 0.1, 1], 0.8], [[-0.75, 0.25, 0.7], 0.86], [[0.9, 0.35, 0.35], 0.92], [[0.1, 1, 0.3], 0.66], [[-0.55, 0.85, -0.1], 0.78], [[0.6, -0.5, 0.7], 0.85], [[-0.4, -0.6, 0.75], 0.82],
    [[0, -1, 0], 0.66], [[-1, -0.2, -0.1], 0.96], [[1, -0.35, -0.3], 0.95], [[0.55, 0.8, -0.4], 0.8], [[0.2, 0.1, -1], 0.85], [[-0.6, 0, -0.8], 0.88], [[0.7, -0.1, -0.75], 0.9],
  ].map(([n, far]) => {
    const [x, y, z] = n as V3, long = Math.hypot(x, y, z);
    return [[x / long, y / long, z / long], far as number];
  });
  b.place([0, 0.1, 0], [0, 0, 0.08], () =>
    b.sheet(34, 52, (u, v) => {
      const a = Math.PI * Math.min(0.9995, Math.max(0.0005, u)), c = TURN * v;
      const d: V3 = [Math.sin(a) * Math.sin(c), Math.cos(a), Math.sin(a) * Math.cos(c)];
      // As far out as the nearest cut lets it be, the corners between them worn a little round.
      const far = cuts.reduce((sum, [n, at]) => sum + Math.exp(-26 * Math.min(4, at / Math.max(0.05, d[0] * n[0] + d[1] * n[1] + d[2] * n[2]))), 0);
      const r = 0.098 * Math.min(1.1, -Math.log(far) / 26);
      return [d[0] * r, d[1] * r * 0.92, d[2] * r];
    }, SLOT.main),
  );
}

/** A sheet with some writing on it, bent a little by the hand that holds it. */
function paper(b: MeshBuilder): void {
  const wide = 0.158, high = 0.212;
  const at = (x: number, y: number, lift = 0): V3 => [x * wide, y * high, 0.03 * (x + 0.1) ** 2 - 0.05 * Math.max(0, y - 0.18) ** 2 * 4 + lift];
  b.place([0.012, 0.136, 0.012], [-0.06, 0.14, -0.1], () => {
    b.sheet(10, 8, (u, v) => at(v - 0.5, 0.5 - u), SLOT.snow);
    // The writing is on the front: a heading, then lines, the last one short.
    [[0.32, 0.06, 0.0056], [0.16, 0.36, 0.0036], [0.04, 0.36, 0.0036], [-0.08, 0.36, 0.0036], [-0.2, 0.36, 0.0036], [-0.32, 0.1, 0.0036]].forEach(([y, to, thick], i) =>
      b.tube(Array.from({ length: 6 }, (_, k): V3 => at(-0.36 + ((to + 0.36) * k) / 5, y, 0.002)), thick, i ? SLOT.dark : SLOT.main, { segments: 6 }),
    );
  });
}

/** Two blades that cross at a screw, open, each with its ring across from it. */
function scissors(b: MeshBuilder): void {
  const blade: Outline = [[-0.0135, -0.1], [0.0135, -0.1], [0.0145, -0.03], [0.009, 0.066], [0.001, 0.1], [-0.006, 0.09], [-0.0125, -0.02]];
  b.place([0, 0.14, 0.004], [0, 0.12, -0.05], () => {
    for (const way of [-1, 1]) {
      b.place([0, 0, way * 0.0052], [0, 0, way * 0.27], () => {
        b.place([0, 0.088, 0], [0, way > 0 ? 0 : Math.PI, 0], () => b.slab(blade, 0.0085, SLOT.metal, { round: 0.003 }));
        b.tube([[0, -0.004, 0], [way * 0.002, -0.05, 0]], [0.011, 0.0095], SLOT.main, { segments: 12 });
        b.place([way * 0.008, -0.083, 0], [HALF, 0, 0], () => b.ring([0, 0, 0], [0.026, 0.034], 0.0098, SLOT.main, { steps: 30, segments: 10 }));
      });
    }
    b.ball([0, 0, 0.011], [0.0085, 0.0085, 0.004], SLOT.dark, { rings: 6, segments: 14 });
  });
}

/** The dice for what was rolled: one, or two of them, "dice4" and "dice25". */
const DICE: Record<string, (b: MeshBuilder) => void> = {};
for (let one = 1; one <= 6; one++) {
  DICE[`dice${one}`] = (b) => b.place([0, 0.1, 0.006], [0.16, -0.24, 0.05], () => die(b, one, 0.062));
  for (let two = one; two <= 6; two++) {
    DICE[`dice${one}${two}`] = (b) => {
      b.place([-0.062, 0.091, 0], [0.16, -0.2, 0.09], () => die(b, one, 0.05));
      b.place([0.062, 0.088, 0.016], [0.16, -0.3, -0.07], () => die(b, two, 0.05));
    };
  }
}

export const HELD_UP: Readonly<Record<string, (b: MeshBuilder) => void>> = {
  heads: (b) => coin(b, "heads"),
  tails: (b) => coin(b, "tails"),
  ...DICE,
  rock, paper, scissors,
};
/** How much larger than it was made each is held (bodyWear.ts `heldSize`): it is there to be read. */
export const HELD_UP_SIZE = 1.42;
