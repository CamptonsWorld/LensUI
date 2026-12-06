/** Built-in Zen scenes. Written for Lens; every one goes through normaliseScene like any file. */
import { DEFAULT_ISLAND, DEFAULT_SCENE, normaliseScene, type ZenIsland, type ZenScene } from "./spec";

const isl = (p: Omit<Partial<ZenIsland>, "trees"> & { trees?: Partial<ZenIsland["trees"]> }): ZenIsland => ({
  ...DEFAULT_ISLAND,
  ...p,
  trees: { ...DEFAULT_ISLAND.trees, ...(p.trees ?? {}) },
});

export interface ZenPreset {
  id: string;
  name: string;
  /** One line for the list. */
  blurb: string;
  scene: ZenScene;
}

const raw: { id: string; blurb: string; scene: Partial<ZenScene> & { name: string } }[] = [
  {
    id: "floating-isles",
    blurb: "Three green islands and a waterfall on a clear afternoon",
    scene: {
      name: "Floating isles",
      seed: 7,
      islands: [
        isl({ x: 0, y: 0, z: 0, radius: 7, depth: 1.2, waterfall: true, pond: true, trees: { count: 12, style: "pine" }, rocks: 4 }),
        isl({ x: -15, y: 4, z: -8, radius: 3.4, depth: 1.3, trees: { count: 4, style: "round", color: "#4f9a52" }, rocks: 1 }),
        isl({ x: 13, y: -3, z: -12, radius: 2.6, depth: 1.5, trees: { count: 2, style: "pine" }, rocks: 2 }),
      ],
    },
  },
  {
    id: "dusk-isles",
    blurb: "Warm light, long shadows and a few fireflies coming out",
    scene: {
      name: "Dusk isles",
      seed: 21,
      sky: { top: "#2b3463", horizon: "#f59a6b", bottom: "#c96f78", stars: 0.15 },
      sun: { elevation: 6, azimuth: 250, color: "#ffb27a", intensity: 1.8, size: 1.4, glow: 0.9, visible: true },
      ambient: 0.7,
      fog: 0.5,
      sea: { visible: true, color: "#f2b7a6", level: -22 },
      clouds: { ...DEFAULT_SCENE.clouds, color: "#ffd2c2", count: 12 },
      particles: { kind: "fireflies", count: 50, color: "#ffd98a" },
      islands: [
        isl({ x: 0, y: 0, z: 0, radius: 6.5, grass: "#8fae5a", trees: { count: 9, style: "round", color: "#5f8f45" }, waterfall: true, rocks: 3 }),
        isl({ x: 14, y: 3, z: -6, radius: 3, grass: "#8fae5a", trees: { count: 3, style: "round", color: "#6c9a4a" }, rocks: 1 }),
      ],
    },
  },
  {
    id: "night-isle",
    blurb: "One island under the stars, lit by the moon",
    scene: {
      name: "Night isle",
      seed: 3,
      sky: { top: "#070b1d", horizon: "#24315c", bottom: "#121a35", stars: 0.9 },
      sun: { elevation: 38, azimuth: 140, color: "#bcd0ff", intensity: 0.9, size: 0.8, glow: 0.6, visible: true },
      ambient: 0.65,
      fog: 0.4,
      sea: { visible: true, color: "#1b2547", level: -24 },
      clouds: { ...DEFAULT_SCENE.clouds, color: "#5d6c9a", count: 10, speed: 0.25 },
      particles: { kind: "fireflies", count: 70, color: "#b8f0a0" },
      motion: { speed: 0.7, bob: 0.8 },
      islands: [isl({ x: 0, y: 0, z: 0, radius: 7.5, grass: "#3f6b4f", trees: { count: 10, style: "pine", color: "#2d5440" }, pond: true, water: "#9fb8ff", rocks: 4 })],
    },
  },
  {
    id: "blossom-garden",
    blurb: "Pink blossom trees and petals drifting on a soft breeze",
    scene: {
      name: "Blossom garden",
      seed: 44,
      sky: { top: "#9fb7e8", horizon: "#fbe3e8", bottom: "#e9d3e6", stars: 0 },
      sun: { elevation: 32, azimuth: 200, color: "#fff4ea", intensity: 1.5, size: 1, glow: 0.4, visible: true },
      ambient: 1,
      fog: 0.3,
      sea: { visible: true, color: "#f6eaf2", level: -22 },
      clouds: { ...DEFAULT_SCENE.clouds, count: 16 },
      particles: { kind: "petals", count: 80, color: "#ffc4d6" },
      islands: [
        isl({ x: 0, y: 0, z: 0, radius: 6.5, grass: "#8cc27a", trees: { count: 7, style: "blossom", color: "#f6a9c4", trunk: "#6e4b3e" }, pond: true, rocks: 2 }),
        isl({ x: -12, y: 2, z: 6, radius: 3, grass: "#8cc27a", trees: { count: 2, style: "blossom", color: "#fbc2d4", trunk: "#6e4b3e" }, rocks: 1 }),
        isl({ x: 11, y: 5, z: -9, radius: 2.2, grass: "#8cc27a", trees: { count: 1, style: "blossom", color: "#f6a9c4", trunk: "#6e4b3e" }, rocks: 0 }),
      ],
    },
  },
  {
    id: "snow-peaks",
    blurb: "Snowy islands, dark pines and a slow snowfall",
    scene: {
      name: "Snow peaks",
      seed: 12,
      sky: { top: "#6f8fb8", horizon: "#dfe8f2", bottom: "#c8d5e4", stars: 0 },
      sun: { elevation: 18, azimuth: 160, color: "#f4f8ff", intensity: 1.3, size: 0.9, glow: 0.3, visible: true },
      ambient: 1.1,
      fog: 0.5,
      sea: { visible: true, color: "#eef3f8", level: -24 },
      particles: { kind: "snow", count: 140, color: "#ffffff" },
      islands: [
        isl({ x: 0, y: 0, z: 0, radius: 6.5, depth: 1.6, snow: 0.85, rock: "#6d7280", trees: { count: 11, style: "pine", color: "#2f5a48" }, rocks: 3 }),
        isl({ x: 12, y: 4, z: -7, radius: 3.2, depth: 1.8, snow: 0.9, rock: "#6d7280", trees: { count: 3, style: "pine", color: "#2f5a48" }, rocks: 1 }),
      ],
    },
  },
  {
    id: "lagoon",
    blurb: "Sandy islands with palms over a turquoise sea",
    scene: {
      name: "Lagoon",
      seed: 9,
      sky: { top: "#3f8fd8", horizon: "#d6f1f7", bottom: "#7fd3d8", stars: 0 },
      sun: { elevation: 40, azimuth: 230, color: "#fff6e0", intensity: 1.7, size: 1, glow: 0.4, visible: true },
      ambient: 1,
      fog: 0.25,
      camera: { ...DEFAULT_SCENE.camera, height: 9 },
      sea: { visible: true, color: "#3cc2c6", level: -12 },
      clouds: { ...DEFAULT_SCENE.clouds, count: 10, low: 2, high: 12 },
      islands: [
        isl({ x: 0, y: 0, z: 0, radius: 6, depth: 0.9, grass: "#e3cf96", soil: "#c9a56b", rock: "#a68b6a", trees: { count: 6, style: "palm", color: "#3f9a55", trunk: "#8b6a45", size: 1.2 }, pond: true, water: "#56d6d6", rocks: 2 }),
        isl({ x: -13, y: -2, z: -5, radius: 2.8, depth: 0.9, grass: "#e3cf96", soil: "#c9a56b", rock: "#a68b6a", trees: { count: 2, style: "palm", color: "#3f9a55", trunk: "#8b6a45", size: 1.1 }, rocks: 1 }),
      ],
    },
  },
];

export const ZEN_PRESETS: ZenPreset[] = raw.map((p) => {
  const scene = normaliseScene({ ...DEFAULT_SCENE, ...p.scene });
  return { id: p.id, name: scene.name, blurb: p.blurb, scene };
});

export const DEFAULT_ZEN_PRESET = "floating-isles";

export function zenPresetById(id: string | null | undefined): ZenPreset | null {
  return ZEN_PRESETS.find((p) => p.id === id) ?? null;
}
