/**
 * Zen scene format v1 (`lens-scene/1`): a small JSON file that describes a calm 3D scene of
 * floating islands. The stable, human-written description lives in docs/ZEN_SCENE_FORMAT.md and is
 * what AI makers read; this file is the single source of truth for limits and defaults.
 *
 * `normaliseScene` never trusts input: unknown fields are dropped, numbers are clamped, colours must
 * be #rrggbb, lists are capped. Every scene that reaches the renderer has been through it.
 */

export const SCENE_FORMAT = "lens-scene/1";
/** Biggest scene text accepted (the wallpaper's scene options are capped at 32 KB in total). */
export const MAX_SCENE_BYTES = 16 * 1024;

export type TreeStyle = "pine" | "round" | "blossom" | "palm";
export type ParticleKind = "none" | "fireflies" | "petals" | "snow" | "dust";
export const TREE_STYLES: TreeStyle[] = ["pine", "round", "blossom", "palm"];
export const PARTICLE_KINDS: ParticleKind[] = ["none", "fireflies", "petals", "snow", "dust"];

export interface ZenIsland {
  /** Centre of the grassy top, in scene units (1 unit is roughly a tree's height). */
  x: number;
  y: number;
  z: number;
  /** Radius of the top, 1-20. */
  radius: number;
  /** How far the rocky underside hangs, as a multiple of the radius, 0.4-3. */
  depth: number;
  /** How uneven the rim and the top are, 0-1. */
  lumpy: number;
  grass: string;
  soil: string;
  rock: string;
  /** Snow on the top instead of grass, 0-1 (a white blend). */
  snow: number;
  trees: { count: number; style: TreeStyle; color: string; trunk: string; size: number };
  rocks: number;
  /** A thin waterfall off the rim. */
  waterfall: boolean;
  water: string;
  /** A small pond on the top. */
  pond: boolean;
}

export interface ZenScene {
  format: typeof SCENE_FORMAT;
  name: string;
  /** Picks every random detail (rim shape, where trees stand, cloud puffs). Same seed, same scene. */
  seed: number;
  sky: {
    top: string;
    horizon: string;
    bottom: string;
    /** Stars in the upper sky, 0-1 (for night scenes). */
    stars: number;
  };
  /** The key light: the sun by day, the moon by night. Degrees. */
  sun: { elevation: number; azimuth: number; color: string; intensity: number; size: number; glow: number; visible: boolean };
  /** Fill light from the sky and the ground, 0-2. */
  ambient: number;
  /** Haze towards the horizon, 0-1. Its colour is the sky's horizon colour. */
  fog: number;
  camera: {
    distance: number;
    height: number;
    fov: number;
    /** Slow turn around the scene, -1 to 1 (0 holds still, negative turns the other way). */
    orbit: number;
    /** Gentle up and down drift, 0-1. */
    sway: number;
    /** Starting angle around the scene, degrees. */
    angle: number;
  };
  /** A sea of water or cloud far below the islands. */
  sea: { visible: boolean; color: string; level: number };
  clouds: { count: number; color: string; size: number; speed: number; spread: number; low: number; high: number };
  islands: ZenIsland[];
  particles: { kind: ParticleKind; count: number; color: string };
  /** Overall motion speed, 0-2 (0 is a still scene). Islands bob by `bob`, 0-2. */
  motion: { speed: number; bob: number };
}

export const LIMITS = {
  islands: 12,
  trees: 40,
  rocks: 20,
  clouds: 40,
  particles: 200,
  nameLength: 60,
} as const;

const HEX = /^#[0-9a-fA-F]{6}$/;

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const num = (v: unknown, d: number, min: number, max: number) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : d;
  return Math.min(max, Math.max(min, n));
};
const int = (v: unknown, d: number, min: number, max: number) => Math.round(num(v, d, min, max));
const hex = (v: unknown, d: string) => (typeof v === "string" && HEX.test(v.trim()) ? v.trim().toLowerCase() : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : d);
const text = (v: unknown, d: string, max: number) => {
  if (typeof v !== "string") return d;
  // Plain words only: no control characters, no markup.
  const t = v.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, max);
  return t || d;
};

export const DEFAULT_ISLAND: ZenIsland = {
  x: 0,
  y: 0,
  z: 0,
  radius: 6,
  depth: 1.1,
  lumpy: 0.5,
  grass: "#79b35c",
  soil: "#8c6a4a",
  rock: "#7d6b60",
  snow: 0,
  trees: { count: 8, style: "pine", color: "#3f7d4c", trunk: "#6b4a33", size: 1 },
  rocks: 3,
  waterfall: false,
  water: "#9fd6ff",
  pond: false,
};

export const DEFAULT_SCENE: ZenScene = {
  format: SCENE_FORMAT,
  name: "Floating isles",
  seed: 7,
  sky: { top: "#5d8fd6", horizon: "#f3d9b8", bottom: "#a9c3e0", stars: 0 },
  sun: { elevation: 24, azimuth: 220, color: "#fff1d6", intensity: 1.6, size: 1, glow: 0.5, visible: true },
  ambient: 0.9,
  fog: 0.35,
  camera: { distance: 34, height: 7, fov: 40, orbit: 0.25, sway: 0.4, angle: 20 },
  sea: { visible: true, color: "#e8eef7", level: -24 },
  clouds: { count: 14, color: "#ffffff", size: 1, speed: 0.4, spread: 40, low: -14, high: 6 },
  islands: [DEFAULT_ISLAND],
  particles: { kind: "none", count: 0, color: "#ffffff" },
  motion: { speed: 1, bob: 1 },
};

export function normaliseIsland(raw: unknown, d: ZenIsland = DEFAULT_ISLAND): ZenIsland {
  const r = obj(raw);
  const t = obj(r.trees);
  return {
    x: num(r.x, d.x, -60, 60),
    y: num(r.y, d.y, -30, 30),
    z: num(r.z, d.z, -60, 60),
    radius: num(r.radius, d.radius, 1, 20),
    depth: num(r.depth, d.depth, 0.4, 3),
    lumpy: num(r.lumpy, d.lumpy, 0, 1),
    grass: hex(r.grass, d.grass),
    soil: hex(r.soil, d.soil),
    rock: hex(r.rock, d.rock),
    snow: num(r.snow, d.snow, 0, 1),
    trees: {
      count: int(t.count, d.trees.count, 0, LIMITS.trees),
      style: pick(t.style, TREE_STYLES, d.trees.style),
      color: hex(t.color, d.trees.color),
      trunk: hex(t.trunk, d.trees.trunk),
      size: num(t.size, d.trees.size, 0.3, 3),
    },
    rocks: int(r.rocks, d.rocks, 0, LIMITS.rocks),
    waterfall: bool(r.waterfall, d.waterfall),
    water: hex(r.water, d.water),
    pond: bool(r.pond, d.pond),
  };
}

export function normaliseScene(raw: unknown): ZenScene {
  const r = obj(raw);
  const d = DEFAULT_SCENE;
  const sky = obj(r.sky);
  const sun = obj(r.sun);
  const cam = obj(r.camera);
  const sea = obj(r.sea);
  const cl = obj(r.clouds);
  const pa = obj(r.particles);
  const mo = obj(r.motion);
  const islands = Array.isArray(r.islands) ? r.islands.slice(0, LIMITS.islands).map((i) => normaliseIsland(i)) : d.islands.map((i) => ({ ...i, trees: { ...i.trees } }));
  const low = num(cl.low, d.clouds.low, -40, 40);
  const kind = pick(pa.kind, PARTICLE_KINDS, d.particles.kind);
  return {
    format: SCENE_FORMAT,
    name: text(r.name, d.name, LIMITS.nameLength),
    seed: int(r.seed, d.seed, 0, 2 ** 31 - 1),
    sky: {
      top: hex(sky.top, d.sky.top),
      horizon: hex(sky.horizon, d.sky.horizon),
      bottom: hex(sky.bottom, d.sky.bottom),
      stars: num(sky.stars, d.sky.stars, 0, 1),
    },
    sun: {
      elevation: num(sun.elevation, d.sun.elevation, -30, 90),
      azimuth: ((num(sun.azimuth, d.sun.azimuth, -720, 720) % 360) + 360) % 360,
      color: hex(sun.color, d.sun.color),
      intensity: num(sun.intensity, d.sun.intensity, 0, 4),
      size: num(sun.size, d.sun.size, 0, 3),
      glow: num(sun.glow, d.sun.glow, 0, 1),
      visible: bool(sun.visible, d.sun.visible),
    },
    ambient: num(r.ambient, d.ambient, 0, 2),
    fog: num(r.fog, d.fog, 0, 1),
    camera: {
      distance: num(cam.distance, d.camera.distance, 8, 120),
      height: num(cam.height, d.camera.height, -30, 60),
      fov: num(cam.fov, d.camera.fov, 20, 75),
      orbit: num(cam.orbit, d.camera.orbit, -1, 1),
      sway: num(cam.sway, d.camera.sway, 0, 1),
      angle: num(cam.angle, d.camera.angle, -360, 360),
    },
    sea: { visible: bool(sea.visible, d.sea.visible), color: hex(sea.color, d.sea.color), level: num(sea.level, d.sea.level, -80, 0) },
    clouds: {
      count: int(cl.count, d.clouds.count, 0, LIMITS.clouds),
      color: hex(cl.color, d.clouds.color),
      size: num(cl.size, d.clouds.size, 0.2, 3),
      speed: num(cl.speed, d.clouds.speed, 0, 2),
      spread: num(cl.spread, d.clouds.spread, 5, 100),
      low,
      high: Math.max(low, num(cl.high, d.clouds.high, -40, 40)),
    },
    islands,
    particles: { kind, count: kind === "none" ? 0 : int(pa.count, 60, 0, LIMITS.particles), color: hex(pa.color, d.particles.color) },
    motion: { speed: num(mo.speed, d.motion.speed, 0, 2), bob: num(mo.bob, d.motion.bob, 0, 2) },
  };
}

/** Scene → compact text (what is stored in the wallpaper settings and copied to share). */
export function encodeScene(s: ZenScene): string {
  return JSON.stringify(normaliseScene(s));
}

/** Text → scene, or null when it isn't a Lens scene. Accepts a bare object or `{ "scene": {...} }`. */
export function decodeScene(text: string): ZenScene | null {
  if (typeof text !== "string" || !text.trim() || text.length > MAX_SCENE_BYTES) return null;
  // Allow a scene pasted inside a Markdown code fence.
  const body = text.trim().replace(/^```[a-z]*\s*/i, "").replace(/```\s*$/, "");
  try {
    let raw = JSON.parse(body) as unknown;
    const o = obj(raw);
    if (o.scene && typeof o.scene === "object") raw = o.scene;
    const f = obj(raw).format;
    if (f !== undefined && f !== SCENE_FORMAT) return null;
    if (!Array.isArray(obj(raw).islands) && !obj(raw).sky) return null;
    return normaliseScene(raw);
  } catch {
    return null;
  }
}
