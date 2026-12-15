// Lens Buddy: the things worn on the head and the face, as small meshes that turn with the head.
// Each is built against the head that wears it (Ray's or Iris's) and the hair on it, so a hat sits
// on top of the hair, not inside it, and glasses sit on the face whichever head it is. Pure maths,
// built the first time a thing is worn.
//
// Head space: +y up, +z towards the viewer, +x to the viewer's right; the crown is near y = +0.5.
import type { BuddyHair } from "../types";
import { hairCover } from "./hair";
import { HEAD, headField, headRadius, type HeadForms, type V3 } from "./head";
import { MeshBuilder, SLOT, type Mesh } from "./mesh";

const unit = (a: V3): V3 => {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

/** Ids of everything this file can build. */
export const HEAD_WEAR = ["cap", "beanie", "tophat", "crown", "party", "halo", "headphones", "bow", "antenna", "flower"] as const;
export const FACE_WEAR = ["glasses", "shades", "monocle"] as const;

/** Hats that cover the crown. Under one a bun is tucked away and the lift of Waves is pressed flat (render/hair.ts). */
export const COVERS_CROWN: readonly string[] = ["cap", "beanie", "tophat"];
/** The radius of the crown's band, in head units. */
const CROWN_R = 0.25;
/** How far a halo floats above whatever is highest on the head, in head units. */
const HALO_GAP = 0.13;

/**
 * What is worn on the head or the face, as a mesh, or null when the id is not one of them. Things
 * on the head are made to fit over `hair`; things on the face sit on the skin, and hair falls over them.
 */
export function buildWear(id: string, f: HeadForms, hair: BuddyHair = "none"): Mesh | null {
  const onHead = (HEAD_WEAR as readonly string[]).includes(id);
  if (!onHead && !(FACE_WEAR as readonly string[]).includes(id)) return null;
  // Only what is on the head is fitted to the hair. Built once for a head, a thing and the hair
  // under it, and shared by every view of it: not to be written to.
  const over: BuddyHair = onHead ? hair : "none";
  let known = WORN.get(f);
  if (!known) WORN.set(f, (known = new Map()));
  const key = `${id}:${over}`;
  let mesh = known.get(key);
  if (!mesh) known.set(key, (mesh = makeWear(id, f, over)));
  return mesh;
}

const WORN = new WeakMap<HeadForms, Map<string, Mesh>>();

function makeWear(id: string, f: HeadForms, hair: BuddyHair): Mesh {
  const b = new MeshBuilder();
  const o = HEAD.origin;
  const cover = hairCover(hair, f, COVERS_CROWN.includes(id));
  /** A point on the outside of the head (its hair, or its skin where there is none) along a direction from its middle, lifted off by `lift`. */
  const skin = (dir: V3, lift = 0): V3 => {
    const d = unit(dir);
    const r = cover.reach(d) + lift;
    return [o[0] + d[0] * r, o[1] + d[1] * r, o[2] + d[2] * r];
  };
  /** The same on the bare skin, under any hair. */
  const bare = (dir: V3, lift = 0): V3 => {
    const d = unit(dir);
    const r = headRadius(d, f) + lift;
    return [o[0] + d[0] * r, o[1] + d[1] * r, o[2] + d[2] * r];
  };
  /** How far a hat is lifted by the hair under it. */
  const up = cover.crown;
  /** How far forward the face is at a place on it. */
  const faceZ = (x: number, y: number): number => {
    let lo = 0, hi = 0.7;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (headField([x, y, mid], f) < 0) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  const skull = f.skull;
  /** The skull, a little larger: what a hat's dome follows. It is larger again by the hair under it. */
  const dome = (grow: number, to: number, slot: number): void => {
    const g = grow + up;
    b.ball(skull.centre, [skull.radii[0] + g, skull.radii[1] + g, skull.radii[2] + g], slot, { rings: 16, segments: 36, to });
  };
  /** The rim of that dome: its height, and its radii there. */
  const rim = (grow: number, to: number): { y: number; rx: number; rz: number } => {
    const theta = Math.PI * to;
    const g = grow + up;
    return {
      y: skull.centre[1] + Math.cos(theta) * (skull.radii[1] + g),
      rx: Math.sin(theta) * (skull.radii[0] + g),
      rz: Math.sin(theta) * (skull.radii[2] + g),
    };
  };

  switch (id) {
    case "cap": {
      dome(0.026, 0.46, SLOT.main);
      const r = rim(0.026, 0.46);
      // The peak: out over the brow and tipped down, so its top shows from the front.
      b.place([0, r.y + 0.006, skull.centre[2] + r.rz * 0.74], [0.2, 0, 0], () => b.ball([0, 0, 0.13], [r.rx * 0.74, 0.016, 0.2], SLOT.main, { rings: 8, segments: 24 }));
      b.ball([0, skull.centre[1] + skull.radii[1] + up + 0.03, skull.centre[2]], [0.035, 0.02, 0.035], SLOT.metal, { rings: 6, segments: 12 });
      break;
    }

    case "beanie": {
      dome(0.034, 0.44, SLOT.main);
      const r = rim(0.034, 0.44);
      b.place([0, r.y + 0.02, skull.centre[2]], [0, 0, 0], () => b.ring([0, 0, 0], [r.rx + 0.004, r.rz + 0.004], 0.05, SLOT.dark, { steps: 40, segments: 10 }));
      b.ball([0, skull.centre[1] + skull.radii[1] + up + 0.09, skull.centre[2]], [0.085, 0.08, 0.085], SLOT.glow);
      break;
    }

    case "tophat":
      b.place([0.02, 0.36 + up, skull.centre[2]], [-0.06, 0, -0.1], () => {
        b.turned([[0.4, 0.0], [0.41, 0.012], [0.27, 0.03], [0.265, 0.03], [0.262, 0.42], [0.24, 0.435], [0, 0.435]], SLOT.dark, { segments: 36 });
        b.turned([[0.268, 0.04], [0.268, 0.115]], SLOT.glow, { segments: 36 });
        b.turned([[0, -0.002], [0.4, -0.002]], SLOT.dark, { segments: 36 });
      });
      break;

    case "crown": {
      // It rests on the hair. Where the hair is fuller on one side (the lift of Waves) the crown sits
      // higher there and tips the other way, so its band shows all the way round and is never sunk in.
      const under = (x: number): number => {
        const d = unit([x - o[0], 0.43 - o[1], skull.centre[2] - o[2]]);
        return cover.reach(d) - headRadius(d, f);
      };
      const left = under(-CROWN_R), right = under(CROWN_R);
      const level = Math.abs(left - right) < 0.01;
      const lift = level ? up : (left + right) / 2;
      const tip = level ? 0 : -Math.atan2(left - right, CROWN_R * 2);
      b.place([0, 0.43 + lift, skull.centre[2]], [-0.1, 0, tip], () => {
        b.zigzag(CROWN_R, 0, 0.11, 0.25, 7, SLOT.metal);
        b.ring([0, 0.012, 0], [CROWN_R + 0.002, CROWN_R + 0.002], 0.018, SLOT.metal, { steps: 36, segments: 8 });
        for (let i = 0; i < 7; i++) {
          // A point faces the viewer.
          const a = (Math.PI * 2 * i) / 7 + Math.PI / 2;
          b.ball([Math.cos(a) * CROWN_R, 0.256, Math.sin(a) * CROWN_R], [0.026, 0.026, 0.026], SLOT.glow, { rings: 6, segments: 10 });
        }
      });
      break;
    }

    case "party":
      b.place([0.06, 0.39 + up, skull.centre[2]], [-0.05, 0, -0.2], () => {
        b.turned([[0.19, 0], [0.0, 0.44]], SLOT.main, { segments: 28 });
        b.turned([[0.196, 0.0], [0.196, 0.03]], SLOT.glow, { segments: 28 });
        b.ball([0, 0.46, 0], [0.048, 0.048, 0.048], SLOT.glow, { rings: 8, segments: 12 });
      });
      break;

    case "halo":
      // It floats clear of whatever is highest: the crown, the hair on it, or a bun.
      b.place([0, Math.max(0.69, cover.top + HALO_GAP), skull.centre[2]], [0.3, 0, 0.06], () => b.ring([0, 0, 0], [0.24, 0.24], 0.021, SLOT.glow, { steps: 40, segments: 10 }));
      break;

    case "headphones": {
      // The band follows the skull from ear to ear; a cup sits over each.
      const band: V3[] = [];
      for (let i = 0; i <= 24; i++) {
        const a = -1.42 + (2.84 * i) / 24;
        band.push(skin([Math.sin(a), Math.cos(a), -0.04], 0.03));
      }
      b.tube(band, 0.024, SLOT.dark, { segments: 10 });
      for (const side of [-1, 1]) {
        const at = skin([side, -0.1, -0.04], 0.03);
        b.place(at, [0, 0, 0], () => {
          b.ball([0, 0, 0], [0.062, 0.13, 0.11], SLOT.main, { rings: 12, segments: 20 });
          b.ball([side * 0.045, 0, 0], [0.03, 0.075, 0.064], SLOT.glow, { rings: 8, segments: 16 });
        });
      }
      break;
    }

    case "bow": {
      const at = skin([0.5, 0.82, 0.22], 0.045);
      b.place(at, [-0.2, 0.25, -0.52], () => {
        for (const side of [-1, 1]) {
          b.place([side * 0.105, 0, 0], [0, 0, side * 0.18], () => b.ball([0, 0, 0], [0.11, 0.078, 0.042], SLOT.main, { rings: 10, segments: 18 }));
        }
        b.ball([0, 0, 0.012], [0.04, 0.046, 0.042], SLOT.dark, { rings: 8, segments: 12 });
      });
      break;
    }

    case "antenna": {
      const foot = skin([0.08, 1, -0.06], -0.01);
      const tip: V3 = [foot[0] + 0.07, foot[1] + 0.25, foot[2]];
      b.tube([foot, [foot[0] + 0.012, foot[1] + 0.1, foot[2]], [foot[0] + 0.04, foot[1] + 0.19, foot[2]], tip], 0.011, SLOT.metal, { segments: 8 });
      b.ball(tip, [0.05, 0.05, 0.05], SLOT.glow, { rings: 10, segments: 14 });
      break;
    }

    case "flower": {
      const dir = unit([-0.66, 0.5, 0.56]);
      const at = skin(dir, 0.05);
      // Turned to face out from the head.
      b.place(at, [-Math.asin(dir[1]) * 0.8, Math.atan2(dir[0], dir[2]), 0], () => {
        for (let i = 0; i < 5; i++) {
          const a = (Math.PI * 2 * i) / 5 + 0.3;
          b.place([Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0], [0, 0, a], () => b.ball([0, 0, 0], [0.07, 0.046, 0.02], SLOT.main, { rings: 8, segments: 14 }));
        }
        b.ball([0, 0, 0.016], [0.04, 0.04, 0.028], SLOT.glow, { rings: 8, segments: 12 });
      });
      break;
    }

    case "glasses":
    case "shades":
    case "monocle": {
      const y = HEAD.eyeY - 0.004;
      const eyes = id === "monocle" ? [1] : [-1, 1];
      const round = id === "shades" ? 0.112 : 0.104;
      const tall = id === "shades" ? 0.086 : 0.104;
      const z = faceZ(HEAD.eyeX, y) + 0.045;
      const frame = id === "monocle" ? SLOT.metal : SLOT.dark;
      const rimOf = (side: number): V3[] => {
        const path: V3[] = [];
        for (let i = 0; i < 28; i++) {
          const a = (Math.PI * 2 * i) / 28;
          path.push([side * (HEAD.eyeX + 0.006) + Math.cos(a) * round, y + Math.sin(a) * tall, z - 0.03 * Math.abs(Math.cos(a) * 0.5 + side * 0.5)]);
        }
        return path;
      };
      for (const side of eyes) b.tube(rimOf(side), id === "shades" ? 0.013 : 0.0115, frame, { segments: 8, closed: true });
      if (id !== "monocle") {
        // The bridge, and an arm back to each ear.
        const inner = HEAD.eyeX + 0.006 - round;
        b.tube([[-inner, y + 0.03, z], [0, y + 0.05, z + 0.012], [inner, y + 0.03, z]], 0.011, frame, { segments: 8 });
        for (const side of [-1, 1]) {
          const ear = bare([side, 0.02, 0.02], 0.012);
          b.tube([[side * (HEAD.eyeX + 0.006 + round), y + 0.02, z - 0.03], [side * (Math.abs(ear[0]) + 0.004), y + 0.03, (z + ear[2]) / 2], ear], 0.0095, frame, { segments: 8 });
        }
      } else {
        // A fine chain from the rim down to the jaw.
        const x = HEAD.eyeX + 0.006 + round;
        b.tube([[x, y - 0.03, z - 0.03], [x + 0.05, y - 0.2, z - 0.08], [x + 0.02, y - 0.34, z - 0.12], bare([0.62, -0.72, 0.3], 0.004)], 0.006, SLOT.metal, { segments: 6 });
      }
      // The glass goes on last, so what is behind it is already drawn.
      for (const side of eyes) {
        b.place([side * (HEAD.eyeX + 0.006), y, z - 0.012], [Math.PI / 2, 0, 0], () =>
          b.turned([[0, 0], [round, 0]], id === "shades" ? SLOT.darkGlass : SLOT.clearGlass, { segments: 28, squash: tall / round }),
        );
      }
      break;
    }

  }
  return b.build();
}

const RISES = new WeakMap<HeadForms, Map<string, number>>();

/**
 * How far above the bare crown the head reaches with this hair and this thing on it, in head units:
 * the view leaves that much room over the head (render/layout.ts). Worked out once for each.
 */
export function riseOver(f: HeadForms, hair: BuddyHair, id: string): number {
  let known = RISES.get(f);
  if (!known) RISES.set(f, (known = new Map()));
  const key = `${hair}:${id}`;
  let rise = known.get(key);
  if (rise === undefined) {
    rise = hairCover(hair, f, COVERS_CROWN.includes(id)).top - HEAD.top;
    const mesh = buildWear(id, f, hair);
    if (mesh) for (let i = 1; i < mesh.positions.length; i += 3) rise = Math.max(rise, mesh.positions[i] - HEAD.top);
    rise = Math.max(0, rise);
    known.set(key, rise);
  }
  return rise;
}
