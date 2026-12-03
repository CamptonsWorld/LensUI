/**
 * Zen scene generator: scene file → plain arrays (no Three.js, no DOM), so it is fast to test and
 * the same seed always builds the same world. The renderer turns these arrays into meshes.
 *
 * Colours here are sRGB 0..1; the renderer converts them to linear light.
 */
import type { ZenIsland, ZenScene, TreeStyle } from "./spec";

export type RGB = [number, number, number];

/** Small, fast, seeded PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const shade = (c: RGB, k: number): RGB => [clamp01(c[0] * k), clamp01(c[1] * k), clamp01(c[2] * k)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const WHITE: RGB = [0.96, 0.97, 1];

export interface Instance {
  x: number;
  y: number;
  z: number;
  scale: number;
  /** Turn around the vertical axis, radians. */
  turn: number;
  /** Lean, radians (rocks and palms). */
  tilt: number;
  color: RGB;
  /** Second colour (tree trunks). */
  color2: RGB;
}

export interface IslandPlan {
  /** World position of the island's centre. */
  x: number;
  y: number;
  z: number;
  /** Non-indexed triangles, island-local; normals are computed flat by the renderer. */
  positions: Float32Array;
  colors: Float32Array;
  trees: { style: TreeStyle; items: Instance[] };
  rocks: Instance[];
  waterfall: null | { x: number; y: number; z: number; angle: number; width: number; length: number; color: RGB };
  pond: null | { x: number; y: number; z: number; radius: number; color: RGB };
  /** Bobbing: amplitude in units and phase in radians. */
  bob: { amp: number; phase: number; speed: number };
}

export interface CloudPuff {
  cluster: number;
  /** Offset from the cluster's centre. */
  dx: number;
  dy: number;
  dz: number;
  scale: number;
}

export interface CloudCluster {
  /** Around the scene's target: angle (radians) and distance. */
  angle: number;
  dist: number;
  y: number;
  /** Drift speed along x, units per second at motion speed 1. */
  drift: number;
}

export interface ScenePlan {
  islands: IslandPlan[];
  clouds: { clusters: CloudCluster[]; puffs: CloudPuff[]; color: RGB; spread: number };
  particles: { positions: Float32Array; phases: Float32Array; box: [number, number, number, number, number, number] };
  /** Where the camera looks. */
  target: [number, number, number];
  triangles: number;
}

const SEGMENTS = 40;
const TOP_RINGS = 5;
const UNDER_RINGS = 6;

/** Rim shape: a periodic wobble so the island isn't a perfect disc. */
function rimFn(r: () => number, lumpy: number) {
  const waves = [2, 3, 4, 5, 7].map((k) => ({ k, a: (0.16 / Math.pow(k, 0.7)) * (0.4 + r() * 0.6), p: r() * Math.PI * 2 }));
  return (th: number) => 1 + lumpy * waves.reduce((s, w) => s + w.a * Math.sin(w.k * th + w.p), 0);
}

/** Gentle hills on the top (0 at the rim). */
function topFn(r: () => number, isl: ZenIsland) {
  const p1 = r() * 6.28;
  const p2 = r() * 6.28;
  const R = isl.radius;
  return (f: number, th: number) => {
    const dome = R * 0.06 * (1 - f * f);
    const bumps = isl.lumpy * R * 0.05 * Math.sin(f * 5.3 + p1) * Math.cos(th * 3 + p2) * (1 - f);
    return dome + bumps;
  };
}

export function planIsland(isl: ZenIsland, seed: number, index: number): IslandPlan {
  const r = rng(seed * 7919 + index * 104729 + 13);
  const R = isl.radius;
  const rim = rimFn(r, isl.lumpy);
  const top = topFn(r, isl);
  const grass = mix(hexToRgb(isl.grass), WHITE, isl.snow);
  const soil = hexToRgb(isl.soil);
  const rock = hexToRgb(isl.rock);
  const lip = Math.max(0.35, R * 0.07);
  const depth = R * isl.depth;
  const tipX = (r() - 0.5) * R * 0.25;
  const tipZ = (r() - 0.5) * R * 0.25;

  // Ring of points: ring index → [x, y, z] per segment.
  const point = (ring: number, s: number): [number, number, number] => {
    const th = (s / SEGMENTS) * Math.PI * 2;
    const rr = R * rim(th);
    if (ring <= TOP_RINGS) {
      const f = ring / TOP_RINGS;
      return [Math.cos(th) * rr * f, top(f, th), Math.sin(th) * rr * f];
    }
    if (ring === TOP_RINGS + 1) return [Math.cos(th) * rr * 0.985, -lip, Math.sin(th) * rr * 0.985];
    const k = ring - TOP_RINGS - 1; // 1..UNDER_RINGS
    const t = k / UNDER_RINGS;
    if (k === UNDER_RINGS) return [tipX, -lip - depth, tipZ];
    const jitter = 1 + Math.sin(th * 5 + k * 1.7 + index) * 0.08 * isl.lumpy;
    const shrink = Math.pow(1 - t, 0.85) * jitter;
    return [Math.cos(th) * rr * shrink + tipX * t, -lip - depth * Math.pow(t, 1.15), Math.sin(th) * rr * shrink + tipZ * t];
  };

  const pos: number[] = [];
  const col: number[] = [];
  const tri = (a: number[], b: number[], c: number[], color: RGB) => {
    pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) col.push(color[0], color[1], color[2]);
  };
  const lastRing = TOP_RINGS + 1 + UNDER_RINGS;
  for (let ring = 0; ring < lastRing; ring++) {
    for (let s = 0; s < SEGMENTS; s++) {
      const a = point(ring, s);
      const b = point(ring, (s + 1) % SEGMENTS);
      const c = point(ring + 1, s);
      const d = point(ring + 1, (s + 1) % SEGMENTS);
      let color: RGB;
      if (ring < TOP_RINGS) color = shade(grass, 0.93 + r() * 0.12);
      else if (ring === TOP_RINGS) color = shade(soil, 0.95 + r() * 0.1);
      else {
        const t = (ring - TOP_RINGS - 1) / UNDER_RINGS;
        color = shade(rock, (1 - t * 0.3) * (0.92 + r() * 0.14));
      }
      // Centre ring collapses to a point: one triangle per segment. Keep a consistent winding
      // (counter-clockwise seen from outside) so normals face out.
      if (ring === 0) tri(a, d, c, color);
      else if (ring === lastRing - 1) tri(a, b, c, color);
      else {
        tri(a, b, c, color);
        tri(b, d, c, color);
      }
    }
  }

  // A pond and a waterfall stand on opposite sides so neither crowds the other.
  const wfAngle = r() * Math.PI * 2;
  const pond = isl.pond
    ? (() => {
        const th = wfAngle + Math.PI * (0.8 + r() * 0.4);
        const f = 0.35;
        const rr = R * rim(th) * f;
        return { x: Math.cos(th) * rr, y: top(f, th) + 0.04, z: Math.sin(th) * rr, radius: R * 0.22, color: hexToRgb(isl.water) };
      })()
    : null;
  const waterfall = isl.waterfall
    ? { x: Math.cos(wfAngle) * R * rim(wfAngle) * 0.99, y: 0.02, z: Math.sin(wfAngle) * R * rim(wfAngle) * 0.99, angle: wfAngle, width: Math.max(0.5, R * 0.12), length: lip + depth * 1.6 + 6, color: hexToRgb(isl.water) }
    : null;

  // Trees: on the top, clear of the pond and the waterfall's edge.
  const treeColor = mix(hexToRgb(isl.trees.color), WHITE, isl.snow * 0.5);
  const trunk = hexToRgb(isl.trees.trunk);
  const trees: Instance[] = [];
  let tries = 0;
  while (trees.length < isl.trees.count && tries++ < isl.trees.count * 20) {
    const th = r() * Math.PI * 2;
    const f = Math.sqrt(r()) * 0.82;
    const rr = R * rim(th) * f;
    const x = Math.cos(th) * rr;
    const z = Math.sin(th) * rr;
    if (pond && Math.hypot(x - pond.x, z - pond.z) < pond.radius + 0.6) continue;
    if (waterfall && Math.hypot(x - waterfall.x, z - waterfall.z) < waterfall.width * 2) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 0.9 * isl.trees.size)) continue;
    trees.push({ x, y: top(f, th), z, scale: isl.trees.size * (0.7 + r() * 0.6), turn: r() * Math.PI * 2, tilt: isl.trees.style === "palm" ? 0.15 + r() * 0.2 : 0, color: shade(treeColor, 0.88 + r() * 0.24), color2: trunk });
  }

  const rocks: Instance[] = [];
  for (let i = 0; i < isl.rocks; i++) {
    const th = r() * Math.PI * 2;
    const f = 0.55 + r() * 0.37;
    const rr = R * rim(th) * f;
    rocks.push({ x: Math.cos(th) * rr, y: top(f, th) - 0.05, z: Math.sin(th) * rr, scale: 0.25 + r() * 0.45, turn: r() * 6.28, tilt: r() * 0.5, color: shade(rock, 0.9 + r() * 0.25), color2: rock });
  }

  return {
    x: isl.x,
    y: isl.y,
    z: isl.z,
    positions: new Float32Array(pos),
    colors: new Float32Array(col),
    trees: { style: isl.trees.style, items: trees },
    rocks,
    waterfall,
    pond,
    bob: { amp: 0.35 * Math.pow(6 / R, 0.4), phase: r() * Math.PI * 2, speed: 0.35 + r() * 0.25 },
  };
}

export function planScene(s: ZenScene): ScenePlan {
  const islands = s.islands.map((isl, i) => planIsland(isl, s.seed, i));
  const r = rng(s.seed * 31 + 5);

  const clusters: CloudCluster[] = [];
  const puffs: CloudPuff[] = [];
  const target = targetOf(s);
  // Keep clouds off the camera's path and out of the islands: near the islands they float below
  // them, a sea of cloud; far out they keep their height.
  const extent = s.islands.reduce((m, i) => Math.max(m, Math.hypot(i.x - target[0], i.z - target[2]) + i.radius), 0);
  const lowest = s.islands.reduce((m, i) => Math.min(m, i.y - Math.max(0.35, i.radius * 0.07) - i.radius * i.depth), 0);
  const cam = s.camera.distance;
  for (let c = 0; c < s.clouds.count; c++) {
    const a = r() * Math.PI * 2;
    let d = 4 + Math.sqrt(r()) * s.clouds.spread;
    let y = s.clouds.low + r() * (s.clouds.high - s.clouds.low);
    // Inside the camera's circle a cloud would pass in front of the lens, so those float below
    // the islands; the rest stay well beyond the camera.
    if (d < cam + 12) {
      if (d > cam - 12) d = cam + 12 + r() * 10;
      else y = Math.min(y, lowest - 2 - r() * 6);
    }
    if (d < extent + 5) y = Math.min(y, lowest - 2 - r() * 6);
    clusters.push({ angle: a, dist: Math.max(2, d), y, drift: 0.4 + r() * 0.6 });
    const n = 3 + Math.floor(r() * 4);
    for (let p = 0; p < n; p++) {
      const sc = s.clouds.size * (1.2 + r() * 1.6) * (p === 0 ? 1.3 : 1);
      puffs.push({ cluster: c, dx: (p - n / 2) * sc * 0.9 + (r() - 0.5), dy: (r() - 0.3) * sc * 0.4, dz: (r() - 0.5) * sc * 1.2, scale: sc });
    }
  }

  const triangles = islands.reduce((t, i) => t + i.positions.length / 9, 0);
  const half = Math.max(12, s.clouds.spread * 0.6);
  const box: ScenePlan["particles"]["box"] = [target[0] - half, target[1] - 12, target[2] - half, target[0] + half, target[1] + 16, target[2] + half];
  const n = s.particles.count;
  const ppos = new Float32Array(n * 3);
  const phase = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    ppos[i * 3] = box[0] + r() * (box[3] - box[0]);
    ppos[i * 3 + 1] = box[1] + r() * (box[4] - box[1]);
    ppos[i * 3 + 2] = box[2] + r() * (box[5] - box[2]);
    phase[i] = r() * Math.PI * 2;
  }
  return { islands, clouds: { clusters, puffs, color: hexToRgb(s.clouds.color), spread: s.clouds.spread }, particles: { positions: ppos, phases: phase, box }, target, triangles };
}

/** Where the camera looks: the middle of the islands, a little below their tops. */
export function targetOf(s: ZenScene): [number, number, number] {
  let tx = 0;
  let ty = 0;
  let tz = 0;
  let w = 0;
  for (const i of s.islands) {
    tx += i.x * i.radius;
    ty += (i.y - i.radius * 0.3) * i.radius;
    tz += i.z * i.radius;
    w += i.radius;
  }
  return w ? [tx / w, ty / w, tz / w] : [0, 0, 0];
}

/** Sun direction (unit vector, y up) from elevation and azimuth in degrees. */
export function sunDirection(elevation: number, azimuth: number): [number, number, number] {
  const e = (elevation * Math.PI) / 180;
  const a = (azimuth * Math.PI) / 180;
  return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
}

/** Camera position at time `t` (seconds of scene time) plus the viewer's own drag offsets. */
export function cameraAt(s: ZenScene, target: [number, number, number], t: number, yawOffset = 0, pitchOffset = 0, zoom = 1): [number, number, number] {
  const yaw = (s.camera.angle * Math.PI) / 180 + t * s.camera.orbit * 0.04 + yawOffset;
  const dist = s.camera.distance * zoom;
  const h = s.camera.height + Math.sin(t * 0.17) * s.camera.sway * 1.5 + pitchOffset * dist;
  return [target[0] + Math.sin(yaw) * dist, target[1] + h, target[2] + Math.cos(yaw) * dist];
}
