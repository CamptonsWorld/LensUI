// The twelve starter pets in the Pet studio (docs/plans/pets.md §6). Cosy originals; every palette is picked to
// read on a dark (#09090b) and a light (#fafafa) desktop: mid-value bodies, an outline that is a deep shade of the
// body, and an accent that differs in hue as well as lightness.

import type { PetPersonality, PetSpec } from "../types";

const P = (energy: number, curiosity: number, shyness: number, playfulness: number, sleepiness: number): PetPersonality => ({
  energy, curiosity, shyness, playfulness, sleepiness,
});

type Starter = Omit<PetSpec, "v" | "size" | "sheet"> & { size?: PetSpec["size"] };

const S: Starter[] = [
  {
    id: "mochi", name: "Mochi", body: "blob", colors: { body: "#f2b8a0", accent: "#e8857a", belly: "#fbe3d0", accessory: "#7fb069" },
    ears: "round", tail: "none", head: "sprout", back: "none", marking: "none", eyes: "round", accessory: "none",
    personality: P(0.4, 0.5, 0.6, 0.6, 0.5), seed: 101, about: "A soft peach dumpling with a sprout.",
  },
  {
    id: "pip", name: "Pip", body: "bird", colors: { body: "#6aa9e0", accent: "#f2a144", belly: "#f6ecd8" },
    ears: "none", tail: "none", head: "crest", back: "none", marking: "none", eyes: "sparkle", accessory: "none",
    personality: P(0.8, 0.8, 0.3, 0.7, 0.2), seed: 202, about: "A chirpy sky-blue bird.",
  },
  {
    id: "ember", name: "Ember", body: "fox", colors: { body: "#e07a3c", accent: "#3a2b36", belly: "#f7ecdc", accessory: "#3f8f8a" },
    ears: "pointy", tail: "fluffy", head: "none", back: "none", marking: "none", eyes: "round", accessory: "scarf",
    personality: P(0.7, 0.7, 0.3, 0.6, 0.3), seed: 303, about: "A little fox in a scarf.",
  },
  {
    id: "juniper", name: "Juniper", body: "cat", colors: { body: "#8792a6", accent: "#5c6478", belly: "#eceef3", eye: "#3f7f5a", accessory: "#e6b23c" },
    ears: "pointy", tail: "thin", head: "none", back: "none", marking: "stripes", eyes: "round", accessory: "bell",
    personality: P(0.5, 0.8, 0.4, 0.6, 0.5), seed: 404, about: "A grey tabby with a gold bell.",
  },
  {
    id: "biscuit", name: "Biscuit", body: "pup", colors: { body: "#d1a26b", accent: "#8a5a3c", belly: "#f6e7d0", accessory: "#d65a4f" },
    ears: "floppy", tail: "curl", head: "none", back: "none", marking: "none", eyes: "round", accessory: "none",
    personality: P(0.8, 0.6, 0.2, 0.9, 0.3), seed: 505, about: "A happy tan pup.",
  },
  {
    id: "clover", name: "Clover", body: "bunny", colors: { body: "#e9e2d6", accent: "#f0a3b5", belly: "#fbf8f2", accessory: "#7fa86a" },
    ears: "long", tail: "fluffy", head: "none", back: "none", marking: "none", eyes: "round", accessory: "bow",
    personality: P(0.5, 0.5, 0.7, 0.5, 0.5), seed: 606, about: "A cream bunny with a green bow.",
  },
  {
    id: "fennel", name: "Fennel", body: "frog", colors: { body: "#7cb85c", accent: "#4a8a3f", belly: "#eae6a8", accessory: "#d95c5c" },
    ears: "none", tail: "none", head: "none", back: "none", marking: "spots", eyes: "round", accessory: "none",
    personality: P(0.4, 0.6, 0.4, 0.5, 0.6), seed: 707, about: "A calm pond frog.",
  },
  {
    id: "luna", name: "Luna", body: "moth", colors: { body: "#ece0c6", accent: "#a993d6", belly: "#fbf5e8", eye: "#3a2f5a" },
    ears: "none", tail: "none", head: "none", back: "wings", marking: "none", eyes: "round", accessory: "none",
    personality: P(0.3, 0.6, 0.6, 0.4, 0.8), seed: 808, about: "A fluffy night moth with lilac wings.",
  },
  {
    id: "bolt", name: "Bolt", body: "robot", colors: { body: "#9fb3c6", accent: "#3c4a5e", accessory: "#ffb547" },
    ears: "none", tail: "none", head: "antennae", back: "none", marking: "none", eyes: "visor", accessory: "headphones",
    personality: P(0.6, 0.9, 0.2, 0.5, 0.2), seed: 909, about: "A tidy little helper robot.",
  },
  {
    id: "wisp", name: "Wisp", body: "ghost", colors: { body: "#dfe4f4", accent: "#e8c45c", belly: "#f6f7fc" },
    ears: "none", tail: "none", head: "halo", back: "none", marking: "none", eyes: "dot", accessory: "none",
    personality: P(0.4, 0.5, 0.8, 0.5, 0.6), seed: 1010, about: "A shy friendly ghost.",
  },
  {
    id: "tide", name: "Tide", body: "dragon", colors: { body: "#4fae9c", accent: "#2f6f86", belly: "#f1dfae" },
    ears: "none", tail: "spade", head: "horns", back: "wings", marking: "none", eyes: "round", accessory: "none",
    personality: P(0.7, 0.7, 0.3, 0.8, 0.3), seed: 1111, about: "A small sea-green dragon.",
  },
  {
    id: "peony", name: "Peony", body: "axolotl", colors: { body: "#f2a9c0", accent: "#d9577f", belly: "#fbe2ea" },
    ears: "none", tail: "fluffy", head: "none", back: "none", marking: "freckles", eyes: "dot", accessory: "none",
    personality: P(0.5, 0.6, 0.5, 0.7, 0.5), seed: 1212, about: "A smiley pink axolotl.",
  },
];

export const STARTER_PETS: PetSpec[] = S.map((s) => ({ v: 1, size: 32, ...s }) as PetSpec);

export function starterById(id: string): PetSpec | undefined {
  return STARTER_PETS.find((p) => p.id === id);
}
