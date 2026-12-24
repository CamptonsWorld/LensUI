// Lens Buddy: what it wears on its head, each a small mesh built over the hair it has (render/fit.ts).
//
// Head space: +y up, +z towards the viewer, +x to the viewer's right; the crown is near y = +0.5.
import { headRadius, HEAD, type V3 } from "./head";
import { TURN, flower, unit, type Fit } from "./fit";
import { SLOT, smoothPath, starOutline, type Outline } from "./mesh";

/** Things on the head that go round the neck as well: the far side of them is behind the neck. */
export const ROUND_NECK: readonly string[] = ["helmet"];

/** The radius of the crown's band, in head units. */
const CROWN_R = 0.25;
/** How far a halo floats above whatever is highest on the head, in head units. */
const HALO_GAP = 0.13;
const SIDES = [-1, 1] as const;

/** A band over the head from ear to ear, as headphones have, and where each ear is. */
function overBand(t: Fit, thick: number, slot: number): (side: number, make: () => void) => void {
  const band: V3[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = -1.42 + (2.84 * i) / 24;
    band.push(t.skin([Math.sin(a), Math.cos(a), -0.04], 0.03));
  }
  t.b.tube(band, thick, slot, { segments: 10 });
  return (side, make) => void t.b.place(t.skin([side, -0.1, -0.04], 0.03), [0, 0, 0], make);
}

/** A soft pointed hat that falls to one side, with a ball on its end. `slots` colour it in bands, from the head to the tip. */
function floppy({ b, up, z }: Fit, slots: number | readonly number[], ball: number): void {
  const fall = smoothPath(
    ([[0, 0.34, 0], [0.025, 0.49, 0], [0.12, 0.6, 0.01], [0.265, 0.62, 0.03], [0.39, 0.52, 0.06], [0.452, 0.36, 0.09]] as V3[]).map((p): V3 => [p[0], p[1] + up, z + p[2]]),
    [0.3, 0.228, 0.152, 0.104, 0.073, 0.05],
    8,
  );
  b.tube(fall.path, fall.radii, slots, { segments: 24 });
  b.ball([0.462, 0.3 + up, z + 0.1], [0.078, 0.078, 0.078], ball);
}

const BOARD: Outline = [[0.46, 0], [0, 0.46], [-0.46, 0], [0, -0.46]];

/** Hats that cover the crown. Under one a bun is tucked away and the lift of Waves is pressed flat (render/hair.ts). */
export const COVERS_CROWN: readonly string[] = [
  "cap", "beanie", "tophat", "santa", "nightcap", "wizard", "cowboy", "straw", "beret", "chef", "hardhat", "graduate", "propeller",
];

export const HATS: Record<string, (t: Fit) => void> = {
  cap(t) {
    const { b, f, up, z } = t;
    t.dome(0.026, 0.46, SLOT.main);
    const r = t.rim(0.026, 0.46);
    // The peak: out over the brow and tipped down, so its top shows from the front.
    b.place([0, r.y + 0.006, z + r.rz * 0.74], [0.2, 0, 0], () => b.ball([0, 0, 0.13], [r.rx * 0.74, 0.016, 0.2], SLOT.main, { rings: 8, segments: 24 }));
    b.ball([0, f.skull.centre[1] + f.skull.radii[1] + up + 0.03, z], [0.035, 0.02, 0.035], SLOT.metal, { rings: 6, segments: 12 });
  },

  beanie(t) {
    const { b, f, up, z } = t;
    t.dome(0.034, 0.44, SLOT.main);
    const r = t.rim(0.034, 0.44);
    b.place([0, r.y + 0.02, z], [0, 0, 0], () => b.ring([0, 0, 0], [r.rx + 0.004, r.rz + 0.004], 0.05, SLOT.dark, { steps: 40, segments: 10 }));
    b.ball([0, f.skull.centre[1] + f.skull.radii[1] + up + 0.09, z], [0.085, 0.08, 0.085], SLOT.glow);
  },

  tophat({ b, up, z }) {
    b.place([0.02, 0.36 + up, z], [-0.06, 0, -0.1], () => {
      b.turned([[0.4, 0.0], [0.41, 0.012], [0.27, 0.03], [0.265, 0.03], [0.262, 0.42], [0.24, 0.435], [0, 0.435]], SLOT.dark, { segments: 36 });
      b.turned([[0.268, 0.04], [0.268, 0.115]], SLOT.glow, { segments: 36 });
      b.turned([[0, -0.002], [0.4, -0.002]], SLOT.dark, { segments: 36 });
    });
  },

  crown({ b, f, cover, up, z }) {
    // It rests on the hair. Where the hair is fuller on one side (the lift of Waves) the crown sits
    // higher there and tips the other way, so its band shows all the way round and is never sunk in.
    const o = HEAD.origin;
    const under = (x: number): number => {
      const d = unit([x - o[0], 0.43 - o[1], z - o[2]]);
      return cover.reach(d) - headRadius(d, f);
    };
    const left = under(-CROWN_R), right = under(CROWN_R);
    const level = Math.abs(left - right) < 0.01;
    const lift = level ? up : (left + right) / 2;
    const tip = level ? 0 : -Math.atan2(left - right, CROWN_R * 2);
    b.place([0, 0.43 + lift, z], [-0.1, 0, tip], () => {
      b.zigzag(CROWN_R, 0, 0.11, 0.25, 7, SLOT.metal);
      b.ring([0, 0.012, 0], [CROWN_R + 0.002, CROWN_R + 0.002], 0.018, SLOT.metal, { steps: 36, segments: 8 });
      for (let i = 0; i < 7; i++) {
        // A point faces the viewer.
        const a = (TURN * i) / 7 + Math.PI / 2;
        b.ball([Math.cos(a) * CROWN_R, 0.256, Math.sin(a) * CROWN_R], [0.026, 0.026, 0.026], SLOT.glow, { rings: 6, segments: 10 });
      }
    });
  },

  party({ b, up, z }) {
    b.place([0.06, 0.39 + up, z], [-0.05, 0, -0.2], () => {
      b.turned([[0.19, 0], [0.0, 0.44]], SLOT.main, { segments: 28 });
      b.turned([[0.196, 0.0], [0.196, 0.03]], SLOT.glow, { segments: 28 });
      b.ball([0, 0.46, 0], [0.048, 0.048, 0.048], SLOT.glow, { rings: 8, segments: 12 });
    });
  },

  halo({ b, cover, z }) {
    // It floats clear of whatever is highest: the crown, the hair on it, or a bun.
    b.place([0, Math.max(0.69, cover.top + HALO_GAP), z], [0.3, 0, 0.06], () => b.ring([0, 0, 0], [0.24, 0.24], 0.021, SLOT.glow, { steps: 40, segments: 10 }));
  },

  headphones(t) {
    // The band follows the skull from ear to ear; a cup sits over each.
    const ear = overBand(t, 0.024, SLOT.dark);
    for (const side of SIDES) {
      ear(side, () => {
        t.b.ball([0, 0, 0], [0.062, 0.13, 0.11], SLOT.main, { rings: 12, segments: 20 });
        t.b.ball([side * 0.045, 0, 0], [0.03, 0.075, 0.064], SLOT.glow, { rings: 8, segments: 16 });
      });
    }
  },

  bow({ b, skin }) {
    b.place(skin([0.5, 0.82, 0.22], 0.045), [-0.2, 0.25, -0.52], () => {
      for (const side of SIDES) {
        b.place([side * 0.105, 0, 0], [0, 0, side * 0.18], () => b.ball([0, 0, 0], [0.11, 0.078, 0.042], SLOT.main, { rings: 10, segments: 18 }));
      }
      b.ball([0, 0, 0.012], [0.04, 0.046, 0.042], SLOT.dark, { rings: 8, segments: 12 });
    });
  },

  antenna({ b, skin }) {
    const foot = skin([0.08, 1, -0.06], -0.01);
    const tip: V3 = [foot[0] + 0.07, foot[1] + 0.25, foot[2]];
    b.tube([foot, [foot[0] + 0.012, foot[1] + 0.1, foot[2]], [foot[0] + 0.04, foot[1] + 0.19, foot[2]], tip], 0.011, SLOT.metal, { segments: 8 });
    b.ball(tip, [0.05, 0.05, 0.05], SLOT.glow, { rings: 10, segments: 14 });
  },

  flower({ b, skin }) {
    const dir = unit([-0.66, 0.5, 0.56]);
    // Turned to face out from the head.
    b.place(skin(dir, 0.05), [-Math.asin(dir[1]) * 0.8, Math.atan2(dir[0], dir[2]), 0], () => {
      for (let i = 0; i < 5; i++) {
        const a = (TURN * i) / 5 + 0.3;
        b.place([Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0], [0, 0, a], () => b.ball([0, 0, 0], [0.07, 0.046, 0.02], SLOT.main, { rings: 8, segments: 14 }));
      }
      b.ball([0, 0, 0.016], [0.04, 0.04, 0.028], SLOT.glow, { rings: 8, segments: 12 });
    });
  },

  // ── Wave 5 ──

  santa(t) {
    t.dome(0.03, 0.4, SLOT.main);
    const r = t.rim(0.03, 0.4);
    t.b.ring([0, r.y, t.z], [r.rx + 0.012, r.rz + 0.012], 0.06, SLOT.snow, { steps: 44, segments: 12 });
    floppy(t, [SLOT.main], SLOT.snow);
  },

  nightcap(t) {
    t.dome(0.03, 0.4, SLOT.main);
    const r = t.rim(0.03, 0.4);
    t.b.ring([0, r.y, t.z], [r.rx + 0.004, r.rz + 0.004], 0.032, SLOT.deep, { steps: 44, segments: 10 });
    floppy(t, [SLOT.main, SLOT.snow, SLOT.main, SLOT.snow, SLOT.main], SLOT.snow);
  },

  wizard(t) {
    const { b, up, z } = t;
    b.place([0, 0.29 + up, z], [-0.08, 0, 0.05], () => {
      b.turned([[0.29, -0.012], [0.52, 0], [0.527, 0.012], [0.42, 0.028], [0.335, 0.05]], SLOT.main, { segments: 44, squash: 1.08 });
      const tall = smoothPath([[0, 0.02, 0], [0, 0.16, 0], [0.01, 0.34, 0], [0.06, 0.5, 0], [0.19, 0.6, 0.01]], [0.345, 0.262, 0.158, 0.082, 0.012]);
      b.tube(tall.path, tall.radii, SLOT.main, { segments: 32 });
      b.turned([[0.353, 0.042], [0.322, 0.108]], SLOT.glow, { segments: 40, squash: 1.02 });
      // Stars all round it, leaning back with the cone.
      const stars: [number, number, number][] = [[-0.42, 0.2, 0.058], [0.5, 0.25, 0.042], [0.02, 0.33, 0.034], [1.9, 0.22, 0.05], [3.2, 0.21, 0.056], [3.9, 0.32, 0.036], [-1.5, 0.29, 0.04]];
      for (const [round, y, size] of stars) {
        const r = 0.352 - 0.585 * y + 0.012;
        b.place([Math.sin(round) * r + y * 0.02, y, Math.cos(round) * r], [0, 0, 0], () =>
          b.place([0, 0, 0], [-0.5, round, 0], () => b.slab(starOutline(size, 0.5), 0.012, SLOT.glow, { round: 0.003 })));
      }
    });
  },

  cowboy(t) {
    const { b, up, z } = t;
    t.dome(0.012, 0.36, SLOT.main);
    b.place([0, 0.27 + up, z], [-0.1, 0, 0], () => {
      // The brim turns up at the sides and dips in front.
      b.sheet(8, 48, (u, v) => {
        const c = Math.cos(TURN * v), s = Math.sin(TURN * v), r = 0.31 + 0.22 * u;
        return [c * r, 0.03 + u * u * (0.17 * c * c - 0.06 * s * s), s * r * 1.02];
      }, SLOT.main);
      // The top has a crease along its middle.
      b.sheet(18, 40, (u, v) => {
        const c = Math.cos(TURN * v), s = Math.sin(TURN * v);
        const side = Math.min(1, u / 0.6), over = Math.max(0, (u - 0.6) / 0.4);
        const r = (0.325 - 0.085 * side) * Math.cos((over * Math.PI) / 2);
        const x = c * r, crease = 0.075 * Math.exp(-(x * x) / 0.0042) * Math.min(1, over * 2.2);
        return [x, 0.03 + 0.3 * side + 0.035 * Math.sin((over * Math.PI) / 2) - crease, s * r * 1.12];
      }, SLOT.main);
      b.turned([[0.332, 0.035], [0.319, 0.09]], SLOT.deep, { segments: 40, squash: 1.12 });
      b.place([0, 0.066, 0.374], [-0.2, 0, 0], () => b.slab(starOutline(0.036), 0.012, SLOT.metal));
    });
  },

  straw(t) {
    const { b, up, z } = t;
    t.dome(0.012, 0.36, SLOT.main);
    b.place([0, 0.28 + up, z], [-0.1, 0, 0.06], () => {
      b.turned([[0.55, -0.02], [0.556, -0.008], [0.42, 0.018], [0.32, 0.03]], SLOT.main, { segments: 44, squash: 1.04 });
      b.turned([[0.32, 0.02], [0.305, 0.18], [0.275, 0.225], [0.2, 0.245], [0, 0.25]], SLOT.main, { segments: 40, squash: 1.1 });
      b.turned([[0.327, 0.035], [0.32, 0.105]], SLOT.dark, { segments: 40, squash: 1.1 });
    });
  },

  beret(t) {
    const { b, up, z } = t;
    t.dome(0.018, 0.385, SLOT.main);
    const r = t.rim(0.018, 0.385);
    b.ring([0, r.y, z], [r.rx + 0.002, r.rz + 0.002], 0.018, SLOT.deep, { steps: 40, segments: 8 });
    // Soft and full, pulled down over one side.
    b.place([-0.055, 0.395 + up, z - 0.02], [-0.16, 0, 0.24], () => {
      b.ball([0, 0, 0], [0.405, 0.142, 0.43], SLOT.main, { rings: 18, segments: 40 });
      b.tube([[0.02, 0.12, 0], [0.024, 0.155, 0], [0.036, 0.188, 0]], [0.016, 0.013, 0.01], SLOT.main, { segments: 8 });
    });
  },

  chef({ b, up, z }) {
    b.place([0, 0.27 + up, z], [-0.05, 0, 0.03], () => {
      b.turned([[0.325, 0], [0.33, 0.02], [0.325, 0.18]], SLOT.main, { segments: 40, squash: 1.16 });
      for (let i = 0; i < 9; i++) {
        const a = (TURN * i) / 9 + 0.2;
        b.ball([Math.cos(a) * 0.23, 0.26 + 0.02 * (i % 2), Math.sin(a) * 0.26], [0.155, 0.13, 0.155], SLOT.main, { rings: 10, segments: 16 });
      }
      b.ball([0, 0.34, 0], [0.26, 0.13, 0.28], SLOT.main, { rings: 12, segments: 24 });
    });
  },

  hardhat(t) {
    const { b, f, up, z } = t;
    const grow = 0.045;
    t.dome(grow, 0.43, SLOT.main);
    const r = t.rim(grow, 0.43);
    b.ring([0, r.y, z], [r.rx + 0.022, r.rz + 0.022], 0.02, SLOT.main, { steps: 44, segments: 8 });
    b.place([0, r.y - 0.004, z + r.rz * 0.8], [0.12, 0, 0], () => b.ball([0, 0, 0.09], [r.rx * 0.78, 0.018, 0.17], SLOT.main, { rings: 8, segments: 24 }));
    // Three ribs over the top, front to back.
    const { centre, radii } = f.skull;
    const g = grow + up;
    for (const x of [-0.11, 0, 0.11]) {
      const k = Math.sqrt(1 - (x / (radii[0] + g)) ** 2);
      const rib = Array.from({ length: 17 }, (_, i): V3 => {
        const a = -1.24 + (2.48 * i) / 16;
        return [x, centre[1] + Math.cos(a) * (radii[1] + g) * k, centre[2] + Math.sin(a) * (radii[2] + g) * k];
      });
      b.tube(rib, x ? 0.022 : 0.03, SLOT.main, { segments: 8 });
    }
    // A lamp on the front of it.
    b.place([0, r.y + 0.12, z + r.rz * 0.97], [-0.35, 0, 0], () => {
      b.place([0, 0, 0], [Math.PI / 2, 0, 0], () => b.turned([[0.062, -0.01], [0.062, 0.03], [0.05, 0.036]], SLOT.dark, { segments: 20 }));
      b.ball([0, 0, 0.026], [0.05, 0.05, 0.022], SLOT.glow, { rings: 8, segments: 16 });
    });
  },

  graduate(t) {
    const { b, up, z } = t;
    t.dome(0.022, 0.39, SLOT.dark);
    const y = 0.53 + up;
    b.place([0, y, z], [-Math.PI / 2 + 0.2, 0, 0.06], () => b.slab(BOARD, 0.026, SLOT.dark));
    b.ball([0, y + 0.022, z + 0.004], [0.032, 0.02, 0.032], SLOT.main, { rings: 6, segments: 12 });
    // The tassel: from the button to the edge, and down.
    b.tube(smoothPath([[0, y + 0.03, z], [0.14, y + 0.02, z + 0.12], [0.25, y - 0.015, z + 0.215], [0.275, y - 0.1, z + 0.24], [0.275, y - 0.17, z + 0.24]], [0.011, 0.011, 0.011, 0.011, 0.011], 4).path, 0.011, SLOT.main, { segments: 8 });
    b.tube([[0.275, y - 0.16, z + 0.24], [0.275, y - 0.19, z + 0.24], [0.275, y - 0.29, z + 0.24]], [0.02, 0.026, 0.034], SLOT.main, { segments: 12 });
  },

  propeller(t) {
    const { b, f, up } = t;
    const { centre, radii } = f.skull;
    const g = 0.03 + up;
    // Six panels, in turn. One faces the viewer.
    const panels = [SLOT.main, SLOT.glow, SLOT.deep];
    const r = t.rim(0.03, 0.42);
    b.ring([0, r.y, t.z], [r.rx + 0.002, r.rz + 0.002], 0.016, SLOT.main, { steps: 44, segments: 8 });
    b.place([0, r.y + 0.002, t.z + r.rz * 0.8], [0.2, 0, 0], () => b.ball([0, 0, 0.09], [r.rx * 0.66, 0.015, 0.16], SLOT.main, { rings: 8, segments: 24 }));
    for (let i = 0; i < 6; i++) {
      b.sheet(12, 8, (u, v) => {
        const a = Math.PI * 0.42 * u, p = (TURN * (i + v - 0.5)) / 6 + Math.PI / 2;
        return [centre[0] + Math.sin(a) * Math.cos(p) * (radii[0] + g), centre[1] + Math.cos(a) * (radii[1] + g), centre[2] + Math.sin(a) * Math.sin(p) * (radii[2] + g)];
      }, panels[i % 3]);
    }
    const top = centre[1] + radii[1] + g;
    b.tube([[0, top - 0.01, centre[2]], [0, top + 0.09, centre[2]]], 0.012, SLOT.metal, { segments: 8 });
    for (const side of SIDES) b.place([side * 0.1, top + 0.085, centre[2]], [side * 0.55, side * 0.35, 0], () => b.ball([0, 0, 0], [0.105, 0.008, 0.038], SLOT.main, { rings: 6, segments: 20 }));
    b.ball([0, top + 0.09, centre[2]], [0.022, 0.022, 0.022], SLOT.metal, { rings: 6, segments: 10 });
  },

  antlers({ b, skin }) {
    for (const side of SIDES) {
      const foot = skin([side * 0.42, 0.9, 0.04], -0.02);
      const at = (x: number, y: number, z: number): V3 => [foot[0] + side * x, foot[1] + y, foot[2] + z];
      const beam = smoothPath([at(0, 0, 0), at(0.07, 0.13, -0.01), at(0.19, 0.22, 0), at(0.24, 0.37, 0.03)], [0.034, 0.029, 0.025, 0.012]);
      b.tube(beam.path, beam.radii, SLOT.wood, { segments: 10 });
      const inner = smoothPath([at(0.06, 0.11, -0.01), at(0.045, 0.19, 0), at(0.06, 0.28, 0.02)], [0.024, 0.02, 0.01]);
      b.tube(inner.path, inner.radii, SLOT.wood, { segments: 10 });
      const outer = smoothPath([at(0.17, 0.21, 0), at(0.27, 0.23, 0.01), at(0.33, 0.29, 0.03)], [0.022, 0.018, 0.01]);
      b.tube(outer.path, outer.radii, SLOT.wood, { segments: 10 });
    }
  },

  cat({ b, skin }) {
    for (const side of SIDES) {
      b.place(skin([side * 0.5, 0.86, 0.16], -0.05), [-0.1, side * 0.16, -side * 0.3], () => {
        b.turned([[0.142, 0], [0.124, 0.085], [0.072, 0.18], [0.014, 0.258], [0, 0.262]], SLOT.main, { segments: 24, squash: 0.42 });
        b.place([0, 0.02, 0.032], [0, 0, 0], () => b.turned([[0.094, 0], [0.08, 0.07], [0.042, 0.142], [0, 0.194]], SLOT.glow, { segments: 20, squash: 0.42 }));
      });
    }
  },

  bunny({ b, skin }) {
    for (const side of SIDES) {
      // One ear stands up, the other leans out.
      b.place(skin([side * 0.36, 0.93, 0], -0.05), [-0.06, side * 0.12, side > 0 ? -0.34 : 0.1], () => {
        b.ball([0, 0.19, 0], [0.07, 0.21, 0.036], SLOT.main, { rings: 16, segments: 18 });
        b.ball([0, 0.185, 0.018], [0.04, 0.165, 0.026], SLOT.glow, { rings: 14, segments: 16 });
      });
    }
  },

  sprout({ b, skin }) {
    const foot = skin([0, 1, -0.05], -0.015);
    const stalk = smoothPath([foot, [foot[0] + 0.012, foot[1] + 0.07, foot[2]], [foot[0], foot[1] + 0.15, foot[2]]], [0.018, 0.014, 0.012]);
    b.tube(stalk.path, stalk.radii, SLOT.main, { segments: 8 });
    for (const side of SIDES) {
      b.place([foot[0], foot[1] + 0.145, foot[2]], [0.55, 0, side * (side > 0 ? 0.42 : 0.6)], () => {
        // A leaf: widest near the stalk, folded a little along its middle.
        b.sheet(14, 8, (u, v) => {
          const across = (v - 0.5) * 2, wide = 0.066 * Math.sin(Math.PI * u ** 0.75) + 0.002;
          return [side * 0.17 * u, 0.055 * u * u + 0.022 * Math.abs(across) * Math.sin(Math.PI * u), across * wide];
        }, SLOT.main);
      });
    }
  },

  earmuffs(t) {
    const ear = overBand(t, 0.017, SLOT.metal);
    for (const side of SIDES) {
      ear(side, () => {
        t.b.ball([side * 0.02, 0, 0], [0.092, 0.15, 0.142], SLOT.main, { rings: 14, segments: 24 });
        // Fluff: lumps that break up its edge, two rows of them.
        for (let i = 0; i < 18; i++) {
          const a = (TURN * i) / 9 + (i > 8 ? 0.35 : 0), out = i > 8 ? 0.055 : 0.012, r = i > 8 ? 0.084 : 0.12;
          t.b.ball([side * out, Math.sin(a) * r, Math.cos(a) * r * 0.95], [0.047, 0.047, 0.047], SLOT.main, { rings: 7, segments: 10 });
        }
      });
    }
  },

  blossoms({ b, skin }) {
    const petals = [SLOT.main, SLOT.snow, SLOT.glow];
    for (let i = 0; i < 15; i++) {
      const a = (TURN * i) / 15;
      const dir = unit([Math.sin(a), 0.72, Math.cos(a)]);
      const face: V3 = [-Math.asin(dir[1]) * 0.75, Math.atan2(dir[0], dir[2]), 0];
      b.place(skin(dir, 0.022), face, () => flower(b, i % 3 === 0 ? 0.088 : 0.066, petals[i % 3], i % 3 === 2 ? SLOT.main : SLOT.metal));
      const half = a + TURN / 30, leaf = unit([Math.sin(half), 0.7, Math.cos(half)]);
      b.place(skin(leaf, 0.008), [-Math.asin(leaf[1]) * 0.75, Math.atan2(leaf[0], leaf[2]), 0.7 * (i % 2 ? 1 : -1)], () => b.ball([0, 0, 0], [0.028, 0.062, 0.01], SLOT.leaf, { rings: 6, segments: 10 }));
    }
  },

  helmet({ b, z }) {
    b.ring([0, -0.45, z], [0.35, 0.35], 0.055, SLOT.main, { steps: 44, segments: 12 });
    b.ring([0, -0.37, z], [0.41, 0.41], 0.02, SLOT.metal, { steps: 44, segments: 8 });
    b.ball([0.33, -0.4, z + 0.26], [0.03, 0.03, 0.03], SLOT.glow, { rings: 6, segments: 10 });
    // The glass goes on last, so what is behind it is already drawn.
    b.ball([0, 0.05, z], [0.6, 0.6, 0.6], SLOT.clearGlass, { rings: 26, segments: 44, to: 0.76 });
  },

  horns({ b, skin }) {
    for (const side of SIDES) {
      const foot = skin([side * 0.48, 0.84, 0.24], -0.02);
      const horn = smoothPath([foot, [foot[0] + side * 0.05, foot[1] + 0.09, foot[2] + 0.01], [foot[0] + side * 0.045, foot[1] + 0.18, foot[2] + 0.03], [foot[0] + side * 0.005, foot[1] + 0.25, foot[2] + 0.05]], [0.055, 0.044, 0.026, 0.004]);
      b.tube(horn.path, horn.radii, SLOT.main, { segments: 14 });
    }
  },

  cloud({ b, cover, z }) {
    const y = Math.max(0.7, cover.top + 0.15);
    const puffs: [number, number, number, number][] = [[0, 0, 0, 0.12], [-0.14, -0.03, 0.01, 0.092], [0.14, -0.025, 0, 0.1], [0.055, 0.062, -0.02, 0.1], [-0.065, 0.05, 0, 0.09], [0.24, -0.055, 0, 0.062], [-0.235, -0.06, 0, 0.06]];
    for (const [px, py, pz, r] of puffs) b.ball([px, y + py, z + pz], [r, r * 0.86, r], SLOT.main, { rings: 12, segments: 18 });
  },

  headband({ b, skin }) {
    b.sheet(4, 56, (u, v) => {
      const p = TURN * v;
      // A little higher at the front than behind.
      const a = Math.PI * (0.37 + 0.062 * u - 0.012 * Math.sin(p));
      return skin([Math.sin(a) * Math.cos(p), Math.cos(a), Math.sin(a) * Math.sin(p)], 0.008 + 0.014 * Math.sin(Math.PI * u));
    }, SLOT.main);
  },
};
