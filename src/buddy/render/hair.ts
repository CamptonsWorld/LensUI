// Lens Buddy: hair. Each style is a soft shape around the head (the skin pushed out a little, plus
// a few rounded volumes, cut where the hair ends and opened where the face is), wrapped in a mesh on
// the same grid the head uses, so the two fit each other exactly. Loose parts (a bun, a ponytail, the
// length down the back) are separate small meshes, and the lengths of Waves are three hanging sheets
// with a wall beside each cheek for their thickness. Pure maths, built once per head and style.
//
// The hair is drawn in the body's own material with the hair colour laid over it, so glass hair is
// darker glass and clay hair is clay.
import type { BuddyHair } from "../types";
import { HEAD, HEAD_RINGS, HEAD_SEGMENTS, gridDir, gridIndices, gridRadii, headField, headRadius, normalOf, reachFrom, type HeadForms, type V3 } from "./head";
import { MeshBuilder, smoothPath, type Mesh } from "./mesh";

export interface HairMeshes {
  /** Drawn over the head. */
  front: Mesh[];
  /** Drawn before the body, so the shoulders sit in front of it. */
  back: Mesh[];
}

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const melt = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
/** A rounded volume: negative inside. */
const blob = (p: V3, c: V3, r: V3): number =>
  (Math.hypot((p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]) - 1) * Math.min(r[0], r[1], r[2]);

/** How wide the band is where hair thins out to nothing at a hairline, in head units either side of the line. */
const BAND = 0.032;

/** One style: the shape the hair fills, and where on the skin it grows. */
interface Growth {
  /** Negative inside the hair as it would be if it grew everywhere. */
  volume: (p: V3) => number;
  /** Positive where hair grows from the skin, negative where it does not, in head units from the hairline. */
  grows: (skin: V3) => number;
}

/**
 * Where the hair ends along one direction from the middle of the head, and how much of it there is
 * there (1 full … 0 bare skin). Near a hairline it thins smoothly back down to the skin. `skin` is
 * how far the skin is along that direction, when the caller already knows.
 */
function shellAlong(dir: V3, f: HeadForms, growth: Growth, skin = headRadius(dir, f)): { reach: number; cover: number } {
  const o = HEAD.origin;
  const at: V3 = [o[0] + dir[0] * skin, o[1] + dir[1] * skin, o[2] + dir[2] * skin];
  const cover = smooth(-BAND, BAND, growth.grows(at));
  // The hair is filled from the skin out, so where it ends is found by walking out from the skin.
  return { reach: cover > 0 ? skin + (reachFrom(dir, growth.volume, skin, 0.012) - skin) * cover : skin, cover };
}

/**
 * A shell of hair over a head: one vertex for every vertex of the head, pushed out along the same
 * ray to where the hair ends. Near a hairline it thins smoothly back down to the skin, and `extra`
 * goes from 1 to 0 across the same band: the shader draws the line where it passes a half, so the
 * hairline is smooth however coarse the grid is.
 */
export function hairShell(f: HeadForms, growth: Growth, rings = HEAD_RINGS, segments = HEAD_SEGMENTS): Mesh {
  const cols = segments + 1;
  const count = (rings + 1) * cols;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const extra = new Float32Array(count);
  const o = HEAD.origin;
  const dirs: V3[] = [];
  // The skin under every vertex is already known: the head is built on the same grid.
  const skin = gridRadii(f, rings, segments);
  let v = 0;
  for (let r = 0; r <= rings; r++) {
    for (let s = 0; s <= segments; s++) {
      const dir = gridDir(r, s, rings, segments);
      dirs.push(dir);
      const { reach, cover } = shellAlong(dir, f, growth, skin[v]);
      positions.set([o[0] + dir[0] * reach, o[1] + dir[1] * reach, o[2] + dir[2] * reach], v * 3);
      extra[v] = cover;
      v++;
    }
  }
  // Normals from the shell itself: across each vertex's neighbours on the grid.
  const at = (r: number, s: number): V3 => {
    const i = (Math.min(rings, Math.max(0, r)) * cols + ((s % segments) + segments) % segments) * 3;
    return [positions[i], positions[i + 1], positions[i + 2]];
  };
  v = 0;
  for (let r = 0; r <= rings; r++) {
    for (let s = 0; s <= segments; s++) {
      const dir = dirs[v];
      let n: V3 = dir;
      if (r > 0 && r < rings) {
        const a = at(r, s + 1), b = at(r, s - 1), c = at(r + 1, s), d = at(r - 1, s);
        const u: V3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], w: V3 = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
        const x: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const len = Math.hypot(x[0], x[1], x[2]);
        if (len > 1e-9) {
          const sign = x[0] * dir[0] + x[1] * dir[1] + x[2] * dir[2] < 0 ? -1 : 1;
          n = [(x[0] / len) * sign, (x[1] / len) * sign, (x[2] / len) * sign];
        }
      }
      normals.set(n, v * 3);
      v++;
    }
  }
  const indices = gridIndices(rings, segments, (a, b, c, d) => extra[a] + extra[b] + extra[c] + extra[d] > 0);
  return { positions, normals, extra, indices };
}

/** Loose parts are whole: every vertex is hair. */
function loose(make: (b: MeshBuilder) => void): Mesh {
  const b = new MeshBuilder();
  make(b);
  return b.build();
}

/**
 * The shell of one style: the shape its hair fills over the head, and where on the skin it grows.
 * null for no hair. `pressed` is the same hair under a hat that covers the crown, for the styles
 * a hat presses flat (PRESSED).
 */
function growthOf(style: BuddyHair, f: HeadForms, pressed = false): Growth | null {
  /** The skin pushed out by `out`. */
  const skin = (p: V3, out: number): number => headField(p, f) - out;
  /** Positive above a hairline that runs from `front` (its height on the forehead) down to `back` at the nape. */
  const above = (p: V3, front: number, back: number): number => p[1] - (back + (front - back) * smooth(-0.1, 0.3, p[2]));
  /**
   * Positive outside the opening the hair leaves for the face: an arch `half` wide that tops out at
   * `top`, with straight sides below, so hair hangs down beside the cheeks and never wraps under the chin.
   */
  const aroundFace = (p: V3, top: number, half: number): number => {
    const mid = top - half * 1.5;
    const arch = p[1] > mid ? (Math.hypot(p[0] / half, (p[1] - mid) / (top - mid)) - 1) * half : Math.abs(p[0]) - half;
    // Behind the cheeks there is no opening at all.
    return Math.max(arch, 0.02 - p[2]);
  };

  switch (style) {
    case "none":
      return null;
    case "crop":
      // Short all over: close to the skull, a soft line across the forehead, down to the nape behind.
      return { volume: (p) => skin(p, 0.036), grows: (p) => above(p, 0.275 - 0.6 * p[0] * p[0], -0.3) };
    case "bob":
      // Cut level with the chin, full at the sides, a fringe over the forehead.
      return {
        volume: (p) => melt(skin(p, 0.042), blob(p, [0, -0.08, -0.07], [0.385, 0.42, 0.39]), 0.07),
        grows: (p) => Math.min(p[1] + 0.38, aroundFace(p, 0.2, 0.25)),
      };
    case "pony":
      // Swept back off the face.
      return { volume: (p) => skin(p, 0.036), grows: (p) => above(p, 0.29 - 0.9 * p[0] * p[0], -0.2) };
    case "bun":
      return { volume: (p) => skin(p, 0.036), grows: (p) => above(p, 0.29 - 0.9 * p[0] * p[0], -0.24) };
    case "long":
      // Parted in the middle. What is over the head stops at the jaw: below it the hair is the
      // length behind the shoulders.
      return {
        volume: (p) => melt(skin(p, 0.04), blob(p, [0, -0.18, -0.09], [0.368, 0.5, 0.37]), 0.07),
        grows: (p) => Math.min(p[1] + 0.34, aroundFace(p, 0.27, 0.24)),
      };
    case "waves": {
      // Shoulder length, in loose waves, parted to one side. Over the head it is full at the sides,
      // widening towards the ears, and lifted beside the parting on the side the hair sweeps to.
      // It ends below the ears, where the lengths take over (waveLengths).
      const P = WAVES.part;
      /**
       * Positive outside the opening for the face. From the parting the hairline falls away
       * steeply on the short side and sweeps across the forehead on the long one; below the brow
       * the sides are straight, as the other styles have them.
       */
      const sweptFace = (p: V3): number => {
        const half = WAVES.face, top = 0.31;
        const wide = p[0] > P ? half - P : half + P;
        const arch = p[1] > 0 ? (Math.hypot((p[0] - P) / wide, p[1] / top) - 1) * Math.min(wide, top) : Math.abs(p[0]) - half;
        return Math.max(arch, 0.02 - p[2]);
      };
      return {
        volume: (p) => {
          const full = melt(skin(p, 0.044), blob(p, [0, -0.25, WAVES.axis], [0.43, 0.62, 0.44]), 0.07);
          // Under a hat the lift is pressed flat, and the hair lies close over the crown.
          const lifted = pressed ? full : melt(full, blob(p, [-0.15, 0.35, 0.04], [0.26, 0.225, 0.34]), 0.09);
          // The parting: a shallow groove that runs back over the crown from the hairline.
          const groove = 0.02 * Math.exp(-(((p[0] - P) / 0.035) ** 2)) * smooth(0.22, 0.4, p[1]) * smooth(-0.28, 0.02, p[2]);
          // Nothing of it reaches below the jaw: from there down the hair is the lengths.
          return Math.max(lifted + groove, WAVES.ends - 0.14 - p[1]);
        },
        grows: (p) => Math.min(p[1] - WAVES.ends, sweptFace(p)),
      };
    }
  }
}

// ── Waves: the lengths ────────────────────────────────────────────────────────────────────────
//
// Below the ears the hair is a curtain round the head, open in front, that carries on down from the
// shell and falls to the shoulders. It is three sheets: one over each shoulder, drawn with the head
// and so in front of the body, and one down the back, drawn before the body and so behind it. The
// three meet behind the ears, on the same line, so nothing shows between them.
//
// A place on the curtain is an angle round the head (0 in front, a quarter turn at the viewer's
// right) and a height. The curtain comes out from under the shell at the temples and lies on it
// from there down to the ears, in the shell's own shape and lit as the shell is, so where one
// becomes the other cannot be seen, and the shell's own lower edge never shows. Going down it
// flares, swings in and out in slow waves whose crests run a little aslant, and is grooved into
// locks that sway from side to side. Each lock ends in its own rounded tip, some longer, some shorter.

const TURN = Math.PI * 2;

/** The numbers of Waves. Heights and widths are in head units. */
export const WAVES = {
  /** The parting: this far to the viewer's right of the middle. */
  part: 0.09,
  /** Half the width of the opening for the face. */
  face: 0.25,
  /** Where the shell over the head ends and the lengths begin: just below the ears. */
  ends: -0.24,
  /** The line the lengths hang round: a little behind the middle of the head. */
  axis: -0.05,
  /** Where the lengths come out from under the shell: at the temples. */
  rise: 0.06,
  /** How many locks there are round the whole head. */
  locks: 16,
  /** One wave, from crest to crest, down the hair. */
  wave: 0.44,
  /** How far a wave swings in and out. */
  swing: 0.045,
  /** Where a lock of middling length ends: on the shoulders. */
  length: -0.98,
  /** Where the sheets stop, below the longest lock. */
  foot: -1.12,
  /** Where the three sheets meet: this far round from the front, on each side. */
  seam: (105 * Math.PI) / 180,
  /** Where the sheets over the shoulders start, in front: nearer the middle than any hair comes. */
  front: (10 * Math.PI) / 180,
} as const;

/** The heights between which the curtain's light goes from its own (below the first) to the shell's (above the second). */
const WAVE_OWN = [-0.34, -0.12] as const;

/** How far out the shell's own shape is from the hanging line, level, at an angle and a height. */
function outTo(alpha: number, y: number, volume: (p: V3) => number): number {
  const sx = Math.sin(alpha), cz = Math.cos(alpha);
  const at = (r: number): V3 => [sx * r, y, WAVES.axis + cz * r];
  for (let r = 0.9; r > 0.04; r -= 0.02) {
    if (volume(at(r)) < 0) {
      let lo = r, hi = r + 0.02;
      for (let i = 0; i < 18; i++) {
        const mid = (lo + hi) / 2;
        if (volume(at(mid)) < 0) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    }
  }
  return 0.3;
}

/**
 * Which lock a place is in, and how far across it (−1 at one edge … 1 at the other). Locks sway as
 * they fall, and near the shoulders every one of them turns outwards, so the ends flick.
 */
export function lockAt(alpha: number, y: number): { id: number; across: number } {
  const sway = 0.2 * Math.sin((TURN * y) / 0.5 + 1);
  const turned = -0.5 * Math.sin(alpha) * smooth(-0.78, -1.06, y) ** 2;
  const q = (alpha / TURN) * WAVES.locks + sway + turned;
  const id = Math.floor(q);
  return { id, across: 2 * (q - id) - 1 };
}

/** Where a lock ends: the height of its tip. No two neighbours are the same length. */
export function lockTip(id: number): number {
  return WAVES.length + 0.055 * Math.sin(id * 2.4 + 0.7);
}

/** Which way a lock's end turns: out (1) or in (−1), turn and turn about. */
const lockFlick = (id: number): number => (((id % 2) + 2) % 2 === 0 ? 1 : -1);

/**
 * One place on the curtain, and how much hair there is there (1 … 0). `out` is how far out the
 * shell is at this angle where the lengths leave it.
 */
function waveAt(alpha: number, y: number, out: number): { p: V3; cover: number; whole: number } {
  const side = Math.sin(alpha), front = Math.cos(alpha);
  const { id, across } = lockAt(alpha, y);
  const edge = Math.abs(across);
  // 0 at the ears … 1 by the jaw: waves and locks come in as the hair leaves the head.
  const fall = smooth(-0.2, -0.6, y);
  // Just inside the shell above the temples, a hair's breadth outside it below.
  const tuck = 0.003 - 0.016 * smooth(WAVES.rise - 0.03, WAVES.rise + 0.02, y);
  // It widens as it falls, more at the sides than in front or behind, and turns in again at the ends.
  const flare = (0.13 * smooth(-0.25, -0.85, y) - 0.05 * smooth(-0.9, -1.1, y)) * (0.5 + 0.5 * side * side);
  const wave = WAVES.swing * fall * (1 + 0.3 * smooth(-0.7, -1, y)) * Math.sin((TURN * y) / WAVES.wave + 1.1 * alpha);
  const groove = -0.022 * fall * edge ** 4;
  // In front the locks nearest the neck are the shortest, as the hair is cut in layers.
  const tip = lockTip(id) + 0.09 * Math.max(front, 0) ** 2;
  // The last of each lock turns out or in, most in the middle of the lock, so the ends flick.
  const flick = 0.045 * lockFlick(id) * smooth(tip + 0.2, tip, y) * (1 - edge * edge);
  const r = out + tuck + flare + wave + groove + flick;
  const p: V3 = [side * r, y, WAVES.axis + front * r];
  // In front it comes back towards the body as it falls, to lie on the shoulders.
  p[2] -= 0.2 * smooth(-0.3, -0.95, y) * Math.max(front, 0);
  // It ends at each lock's tip, which is rounded, with a notch between one lock and the next.
  let hair = y - (tip + 0.055 * edge ** 2.6);
  // It begins under the shell.
  hair = Math.min(hair, WAVES.rise - y);
  const cover = (h: number): number => Math.min(1, Math.max(0, 0.5 + h / (2 * BAND)));
  // In front it stops at its edge beside the face.
  return { p, cover: cover(front > 0 ? Math.min(hair, Math.abs(p[0]) - waveEdge(y, side)) : hair), whole: cover(hair) };
}

/**
 * How far from the middle the hair's edge beside the face is, at a height, on the viewer's right
 * (`side` > 0) or left. It comes forward from the temple and across the side of the cheek, turns in
 * under the jaw, and opens again towards the ends. At the temple it starts out where the shell is as
 * thick as it gets, so it comes out of the shell and not out of thin air.
 */
export function waveEdge(y: number, side: number): number {
  return (
    WAVES.face + 0.096 * smooth(-0.2, WAVES.rise, y) - 0.06 * Math.exp(-(((y + 0.62) / 0.22) ** 2)) + 0.03 * smooth(-0.75, -1, y) +
    0.012 * smooth(-0.2, -0.6, y) * Math.sin((TURN * y) / WAVES.wave + (side < 0 ? 2 : 0.5))
  );
}

/** A sheet of the curtain between two angles: a grid of `cols` by `rows` cells. */
function waveSheet(from: number, to: number, cols: number, rows: number, volume: (p: V3) => number): Mesh {
  const top = WAVES.rise + 0.07;
  const count = (rows + 1) * (cols + 1);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const extra = new Float32Array(count);
  const angle = (c: number): number => from + ((to - from) * c) / cols;
  const height = (r: number): number => top + ((WAVES.foot - top) * r) / rows;
  // Below where the shell ends the curtain keeps the width the shell had there.
  const hold = WAVES.ends - 0.08;
  const held = Array.from({ length: cols + 1 }, (_, c) => outTo(angle(c), hold, volume));
  // Where the curtain lies on the shell it is lit as the shell is: its normals are the shell's.
  const lit = new Float32Array(count * 3);
  let v = 0;
  for (let r = 0; r <= rows; r++) {
    const y = height(r);
    for (let c = 0; c <= cols; c++) {
      const a = angle(c);
      const out = y > hold ? outTo(a, y, volume) : held[c];
      const { p, cover } = waveAt(a, y, out);
      positions.set(p, v * 3);
      extra[v] = cover;
      if (y > WAVE_OWN[0]) lit.set(normalOf([Math.sin(a) * out, y, WAVES.axis + Math.cos(a) * out], volume), v * 3);
      v++;
    }
  }
  // Further down the normals are the sheet's own, turned to face away from the hanging line.
  const at = (r: number, c: number): V3 => {
    const i = (Math.min(rows, Math.max(0, r)) * (cols + 1) + Math.min(cols, Math.max(0, c))) * 3;
    return [positions[i], positions[i + 1], positions[i + 2]];
  };
  v = 0;
  for (let r = 0; r <= rows; r++) {
    // 1 where the sheet is on the shell … 0 where it hangs free.
    const shells = smooth(WAVE_OWN[0], WAVE_OWN[1], height(r));
    for (let c = 0; c <= cols; c++) {
      const a = at(r, c + 1), b = at(r, c - 1), d = at(r + 1, c), e = at(r - 1, c);
      const u: V3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], w: V3 = [d[0] - e[0], d[1] - e[1], d[2] - e[2]];
      const x: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const len = Math.hypot(x[0], x[1], x[2]);
      const away: V3 = [Math.sin(angle(c)), 0, Math.cos(angle(c))];
      let n: V3 = away;
      if (len > 1e-9) {
        const sign = x[0] * away[0] + x[2] * away[2] < 0 ? -1 : 1;
        n = [(x[0] / len) * sign, (x[1] / len) * sign, (x[2] / len) * sign];
      }
      if (shells > 0) {
        const m: V3 = [n[0] + (lit[v * 3] - n[0]) * shells, n[1] + (lit[v * 3 + 1] - n[1]) * shells, n[2] + (lit[v * 3 + 2] - n[2]) * shells];
        const size = Math.hypot(m[0], m[1], m[2]);
        if (size > 1e-9) n = [m[0] / size, m[1] / size, m[2] / size];
      }
      normals.set(n, v * 3);
      v++;
    }
  }
  // Rows run down and angles run on round the head, which is counter-clockwise seen from outside,
  // as gridIndices lays its cells.
  const indices = gridIndices(rows, cols, (a, b, c, d) => extra[a] + extra[b] + extra[c] + extra[d] > 0);
  return { positions, normals, extra, indices };
}

/**
 * The thickness of the hair at its edge beside the face: a wall that runs straight back from that
 * edge to the ears, on the viewer's right (`side` 1) or left (−1). From in front it is edge on and
 * unseen. As the head turns it is what shows between the far cheek and the hair, so the hair is a
 * mass there and not a sheet with nothing behind it.
 */
function waveWall(side: 1 | -1, rows: number, volume: (p: V3) => number): Mesh {
  const cols = 4;
  const top = WAVES.rise + 0.07;
  const count = (rows + 1) * (cols + 1);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const extra = new Float32Array(count);
  // The wall faces the middle of the face, and a little forward.
  const facing: V3 = [-side * 0.96, 0, 0.28];
  const hold = WAVES.ends - 0.08;
  let v = 0;
  for (let r = 0; r <= rows; r++) {
    const y = top + ((WAVES.foot - top) * r) / rows;
    // Where on the curtain the edge is at this height: the angle at which it is that far from the middle.
    const at = (alpha: number) => waveAt(side > 0 ? alpha : TURN - alpha, y, outTo(side > 0 ? alpha : TURN - alpha, Math.max(y, hold), volume));
    const want = waveEdge(y, side);
    let lo = WAVES.front, hi = Math.PI / 2;
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) / 2;
      if (Math.abs(at(mid).p[0]) < want) lo = mid;
      else hi = mid;
    }
    const edge = at((lo + hi) / 2);
    for (let c = 0; c <= cols; c++) {
      const t = c / cols;
      positions.set([edge.p[0], y, edge.p[2] + (0.02 - edge.p[2]) * t], v * 3);
      normals.set(facing, v * 3);
      extra[v] = edge.whole;
      v++;
    }
  }
  // Counter-clockwise seen from the face: on the viewer's right the columns run back, away from the viewer, which is to the left seen from there.
  const indices = gridIndices(rows, cols, (a, b, c, d) => extra[a] + extra[b] + extra[c] + extra[d] > 0);
  if (side > 0) for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  return { positions, normals, extra, indices };
}

/** The lengths of Waves: over each shoulder, and down the back. */
function waveLengths(volume: (p: V3) => number): { front: Mesh[]; back: Mesh[] } {
  const rows = 58;
  return {
    front: [
      waveSheet(WAVES.front, WAVES.seam, 36, rows, volume),
      waveSheet(TURN - WAVES.seam, TURN - WAVES.front, 36, rows, volume),
      waveWall(1, rows, volume),
      waveWall(-1, rows, volume),
    ],
    back: [waveSheet(WAVES.seam, TURN - WAVES.seam, 56, rows, volume)],
  };
}

/**
 * Styles with a part that stands up from the crown. A hat that covers the crown has that part
 * tucked away under it: a bun is left out, and the lift of Waves is pressed flat.
 */
export const STANDS_UP: readonly BuddyHair[] = ["bun", "waves"];
/** Of those, the styles whose shell over the head is another shape under a hat. The rest only lose a loose part. */
export const PRESSED: readonly BuddyHair[] = ["waves"];

const HAIR = new WeakMap<HeadForms, Map<string, HairMeshes>>();
const SHELLS = new WeakMap<HeadForms, Map<string, Mesh>>();
const LENGTHS = new WeakMap<HeadForms, Map<string, { front: Mesh[]; back: Mesh[] }>>();
const COVERS = new WeakMap<HeadForms, Map<string, HairCover>>();

function kept<T>(store: WeakMap<HeadForms, Map<string, T>>, f: HeadForms, key: string, make: () => T): T {
  let known = store.get(f);
  if (!known) store.set(f, (known = new Map()));
  let got = known.get(key);
  if (got === undefined) known.set(key, (got = make()));
  return got;
}

/**
 * The hair of one style on one head, or nothing for "none". `underHat` is for a hat that covers
 * the crown: what would stand up through it (a bun, the lift of Waves) is tucked away under it.
 * Built once for a head and a style and shared by every view of it: not to be written to.
 */
export function buildHair(style: BuddyHair, f: HeadForms, underHat = false): HairMeshes {
  const tucked = underHat && STANDS_UP.includes(style);
  return kept(HAIR, f, `${style}:${tucked ? "tucked" : "out"}`, () => makeHair(style, f, tucked));
}

function makeHair(style: BuddyHair, f: HeadForms, underHat: boolean): HairMeshes {
  const growth = growthOf(style, f, underHat);
  if (!growth) return { front: [], back: [] };
  // The shell is the costly part, and the same whether or not a bun is tucked away.
  const shell = kept(SHELLS, f, underHat && PRESSED.includes(style) ? `${style}:pressed` : style, () => hairShell(f, growth));
  switch (style) {
    case "pony": {
      // A tail that falls to one side.
      const tail = loose((b) => {
        b.ball([0.08, 0.36, -0.37], [0.095, 0.08, 0.08], 1);
        const swept = smoothPath(
          [[0.06, 0.35, -0.38], [0.26, 0.43, -0.42], [0.45, 0.3, -0.4], [0.53, 0.04, -0.36], [0.52, -0.24, -0.32], [0.46, -0.44, -0.3]],
          [0.075, 0.11, 0.12, 0.105, 0.075, 0.02],
        );
        b.tube(swept.path, swept.radii, 1, { segments: 16 });
      });
      return { front: [shell], back: [tail] };
    }
    case "bun": {
      if (underHat) return { front: [shell], back: [] };
      const bun = loose((b) => b.ball([0, 0.5, -0.24], [0.165, 0.15, 0.165], 1, { rings: 16, segments: 24 }));
      return { front: [shell, bun], back: [] };
    }
    case "long": {
      // Past the shoulders behind.
      const length = loose((b) => b.ball([0, -0.62, -0.2], [0.345, 0.56, 0.17], 1, { rings: 18, segments: 26 }));
      return { front: [shell], back: [length] };
    }
    case "waves": {
      // The lengths begin below where a hat presses, so they are the same under one: built once.
      const lengths = kept(LENGTHS, f, style, () => waveLengths(growthOf(style, f)!.volume));
      return { front: [shell, ...lengths.front], back: lengths.back };
    }
    default:
      return { front: [shell], back: [] };
  }
}

/** What a hat needs to know about the hair it sits on. */
export interface HairCover {
  /** How far from the middle of the head the outside is along a direction: the hair where it grows, the skin elsewhere. */
  reach: (dir: V3) => number;
  /** How thick the hair is on the very top of the head, in head units. 0 with no hair. */
  crown: number;
  /** The highest point of the head with this hair on it, loose parts and all. */
  top: number;
}

export function hairCover(style: BuddyHair, f: HeadForms, underHat = false): HairCover {
  const tucked = underHat && STANDS_UP.includes(style);
  return kept(COVERS, f, `${style}:${tucked ? "tucked" : "out"}`, () => {
    const growth = growthOf(style, f, tucked);
    const up: V3 = [0, 1, 0];
    const bare = headRadius(up, f);
    const reach = (dir: V3): number => (growth ? shellAlong(dir, f, growth).reach : headRadius(dir, f));
    let top = HEAD.origin[1] + reach(up);
    // The shell comes first and its top is already known: only the loose parts over the head are measured.
    for (const m of buildHair(style, f, tucked).front.slice(1)) {
      for (let i = 1; i < m.positions.length; i += 3) top = Math.max(top, m.positions[i]);
    }
    return { reach, crown: reach(up) - bare, top };
  });
}
