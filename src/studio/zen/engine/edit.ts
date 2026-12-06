/**
 * The Basic controls' edits: time of day, how many islands, how many trees, Shuffle. Pure
 * functions on a scene, so the Studio, Lens Magic and tests all make the same change.
 */
import { rng } from "./generate";
import { LIMITS, normaliseScene, type ZenIsland, type ZenScene } from "./spec";

export type TimeOfDay = "dawn" | "day" | "dusk" | "night";
export const TIMES: { id: TimeOfDay; label: string }[] = [
  { id: "dawn", label: "Dawn" },
  { id: "day", label: "Day" },
  { id: "dusk", label: "Dusk" },
  { id: "night", label: "Night" },
];

const LIGHT: Record<TimeOfDay, { sky: ZenScene["sky"]; sun: Omit<ZenScene["sun"], "azimuth">; ambient: number; sea: string; clouds: string }> = {
  dawn: { sky: { top: "#5a6fa8", horizon: "#ffc9a8", bottom: "#d9b3c4", stars: 0.05 }, sun: { elevation: 8, color: "#ffd0a8", intensity: 1.4, size: 1.3, glow: 0.8, visible: true }, ambient: 0.8, sea: "#f1d4d4", clouds: "#ffe4d8" },
  day: { sky: { top: "#5d8fd6", horizon: "#f3d9b8", bottom: "#a9c3e0", stars: 0 }, sun: { elevation: 30, color: "#fff1d6", intensity: 1.6, size: 1, glow: 0.5, visible: true }, ambient: 0.95, sea: "#e8eef7", clouds: "#ffffff" },
  dusk: { sky: { top: "#2b3463", horizon: "#f59a6b", bottom: "#c96f78", stars: 0.15 }, sun: { elevation: 6, color: "#ffb27a", intensity: 1.8, size: 1.4, glow: 0.9, visible: true }, ambient: 0.7, sea: "#f2b7a6", clouds: "#ffd2c2" },
  night: { sky: { top: "#070b1d", horizon: "#24315c", bottom: "#121a35", stars: 0.9 }, sun: { elevation: 38, color: "#bcd0ff", intensity: 0.9, size: 0.8, glow: 0.6, visible: true }, ambient: 0.65, sea: "#1b2547", clouds: "#5d6c9a" },
};

/** Closest time of day for a scene, from its key light (for the segmented control). */
export function timeOf(s: ZenScene): TimeOfDay {
  if (s.sky.stars >= 0.5) return "night";
  if (s.sun.elevation < 12) return s.sun.azimuth > 180 ? "dusk" : "dawn";
  return "day";
}

export function withTime(s: ZenScene, t: TimeOfDay): ZenScene {
  const l = LIGHT[t];
  const az = t === "dawn" ? 110 : t === "dusk" ? 250 : t === "night" ? 140 : 220;
  return normaliseScene({
    ...s,
    sky: { ...l.sky },
    sun: { ...l.sun, azimuth: az },
    ambient: l.ambient,
    sea: { ...s.sea, color: l.sea },
    clouds: { ...s.clouds, color: l.clouds },
  });
}

/** Keeps the first island; adds or removes smaller ones around it, dressed like it. */
export function withIslandCount(s: ZenScene, n: number): ZenScene {
  const count = Math.max(1, Math.min(LIMITS.islands, Math.round(n)));
  const first = s.islands[0];
  if (!first) return s;
  const islands = s.islands.slice(0, count);
  const r = rng(s.seed * 17 + islands.length);
  while (islands.length < count) {
    const k = islands.length;
    const a = k * 2.4 + r() * 0.8;
    const d = first.radius + 6 + k * 2.2 + r() * 4;
    const radius = Math.max(1.6, first.radius * (0.25 + r() * 0.3));
    const next: ZenIsland = {
      ...first,
      x: first.x + Math.cos(a) * d,
      y: first.y + (r() - 0.4) * 8,
      z: first.z + Math.sin(a) * d - 4,
      radius,
      depth: Math.min(3, first.depth * (1 + r() * 0.5)),
      waterfall: false,
      pond: false,
      rocks: Math.round(r() * 2),
      trees: { ...first.trees, count: Math.max(0, Math.round(first.trees.count * (radius / first.radius) ** 2 * 1.5)) },
    };
    islands.push(next);
  }
  return normaliseScene({ ...s, islands });
}

/** Scales every island's trees by `k` (0 bare, 1 as made, 2 twice as many). */
export function withTreeAmount(s: ZenScene, base: ZenScene, k: number): ZenScene {
  return normaliseScene({
    ...s,
    islands: s.islands.map((i, n) => ({ ...i, trees: { ...i.trees, count: Math.round((base.islands[n]?.trees.count ?? i.trees.count) * k) } })),
  });
}

/** A new arrangement of the same scene: new seed, islands moved a little, same colours. */
export function shuffle(s: ZenScene, seed = Math.floor(Math.random() * 2 ** 31)): ZenScene {
  const r = rng(seed);
  const islands = s.islands.map((i, n) =>
    n === 0
      ? { ...i, lumpy: Math.min(1, Math.max(0.2, i.lumpy + (r() - 0.5) * 0.3)) }
      : { ...i, x: i.x + (r() - 0.5) * 6, y: i.y + (r() - 0.5) * 4, z: i.z + (r() - 0.5) * 6 }
  );
  return normaliseScene({ ...s, seed, islands, camera: { ...s.camera, angle: s.camera.angle + (r() - 0.5) * 60 } });
}
