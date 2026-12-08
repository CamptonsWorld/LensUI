// Calm sound cues, placed by scene and frame inside it. Sounds are drawn by scripts/sfx.py.
// Music comes later: add it as one more track in Hero.tsx.
import type { SceneId } from "./storyboard";

export type Sfx = "chime" | "whoosh" | "tap" | "pop" | "swell";

export const CUES: { scene: SceneId; at: number; sfx: Sfx; volume?: number }[] = [
  { scene: "open", at: 2, sfx: "chime", volume: 0.8 },
  { scene: "open", at: 16, sfx: "whoosh" },
  { scene: "docks", at: 0, sfx: "pop" },
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ scene: "docks" as const, at: 24 + i * 13, sfx: "tap" as const, volume: 0.55 })),
  { scene: "docks", at: 128, sfx: "pop", volume: 0.7 },
  { scene: "settings", at: 0, sfx: "whoosh", volume: 0.7 },
  { scene: "settings", at: 50, sfx: "pop" },
  ...[0, 1, 2, 3].map((i) => ({ scene: "themes" as const, at: 10 + i * 6, sfx: "pop" as const, volume: 0.5 })),
  { scene: "themes", at: 78, sfx: "whoosh", volume: 0.6 },
  ...[0, 1, 2, 3].map((i) => ({ scene: "themes" as const, at: 82 + i * 5, sfx: "pop" as const, volume: 0.45 })),
  { scene: "browser", at: 0, sfx: "whoosh", volume: 0.7 },
  ...[1, 2, 3, 4].map((i) => ({ scene: "browser" as const, at: i * 30, sfx: "tap" as const, volume: 0.5 })),
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ scene: "browser" as const, at: 138 + i * 3, sfx: "tap" as const, volume: 0.45 })),
  ...[0, 1, 2, 3, 4, 5].map((i) => ({ scene: "store" as const, at: 12 + i * 5, sfx: "pop" as const, volume: 0.55 })),
  { scene: "magic", at: 0, sfx: "swell" },
  { scene: "magic", at: 40, sfx: "pop", volume: 0.6 },
  { scene: "wallpapers", at: 0, sfx: "whoosh", volume: 0.6 },
  { scene: "wallpapers", at: 100, sfx: "whoosh" },
  { scene: "end", at: 0, sfx: "chime" },
];
