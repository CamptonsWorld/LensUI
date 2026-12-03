// "Surprise me, but keep it cute" (docs/plans/pets.md §6.1). rollPet(seed) picks a body, a harmonious palette
// and a few parts within taste rules: the body's natural ears and tail most of the time, at most two extras
// (head piece, back piece, accessory, marking) so a pet never wears everything at once. Pure and seeded.

import type { Accessory, BackExtra, BodyPlan, EarKind, EyeKind, HeadExtra, Marking, PetSpec, TailKind } from "../types";
import { petRng } from "./generate";
import { rotate } from "./palette";

/** Each body's natural parts (what a no-AI maker starts from). */
export const BODY_DEFAULTS: Record<BodyPlan, { ears: EarKind; tail: TailKind; head: HeadExtra; back: BackExtra; eyes: EyeKind; earsAlt: EarKind[]; tailsAlt: TailKind[] }> = {
  blob: { ears: "none", tail: "none", head: "none", back: "none", eyes: "round", earsAlt: ["round", "pointy", "none"], tailsAlt: ["none", "thin", "leaf"] },
  slime: { ears: "none", tail: "none", head: "none", back: "none", eyes: "round", earsAlt: ["none"], tailsAlt: ["none"] },
  ghost: { ears: "none", tail: "none", head: "none", back: "none", eyes: "dot", earsAlt: ["none"], tailsAlt: ["none"] },
  cat: { ears: "pointy", tail: "thin", head: "none", back: "none", eyes: "round", earsAlt: ["pointy", "round"], tailsAlt: ["thin", "curl", "fluffy"] },
  fox: { ears: "pointy", tail: "fluffy", head: "none", back: "none", eyes: "round", earsAlt: ["pointy"], tailsAlt: ["fluffy"] },
  pup: { ears: "floppy", tail: "curl", head: "none", back: "none", eyes: "round", earsAlt: ["floppy", "pointy", "round"], tailsAlt: ["curl", "thin", "fluffy"] },
  bunny: { ears: "long", tail: "fluffy", head: "none", back: "none", eyes: "round", earsAlt: ["long"], tailsAlt: ["fluffy"] },
  bird: { ears: "none", tail: "none", head: "crest", back: "none", eyes: "round", earsAlt: ["none"], tailsAlt: ["none"] },
  owl: { ears: "tuft", tail: "none", head: "none", back: "none", eyes: "round", earsAlt: ["tuft", "none"], tailsAlt: ["none"] },
  dragon: { ears: "none", tail: "spade", head: "horns", back: "wings", eyes: "round", earsAlt: ["none", "pointy"], tailsAlt: ["spade", "flame", "thin"] },
  robot: { ears: "none", tail: "none", head: "antennae", back: "none", eyes: "visor", earsAlt: ["none", "round"], tailsAlt: ["none"] },
  axolotl: { ears: "none", tail: "fluffy", head: "none", back: "none", eyes: "dot", earsAlt: ["none"], tailsAlt: ["fluffy", "leaf"] },
  moth: { ears: "none", tail: "none", head: "none", back: "wings", eyes: "round", earsAlt: ["none"], tailsAlt: ["none"] },
  frog: { ears: "none", tail: "none", head: "none", back: "none", eyes: "round", earsAlt: ["none"], tailsAlt: ["none"] },
};

/** Curated body colours (mid values that read on dark and light desktops), with how far to turn for an accent. */
export const PALETTES: { body: string; accent: string; belly?: string }[] = [
  { body: "#f2b8a0", accent: "#e8857a" },
  { body: "#6aa9e0", accent: "#f2a144" },
  { body: "#e07a3c", accent: "#3a2b36" },
  { body: "#8792a6", accent: "#5c6478" },
  { body: "#d1a26b", accent: "#8a5a3c" },
  { body: "#e9e2d6", accent: "#f0a3b5" },
  { body: "#7cb85c", accent: "#4a8a3f" },
  { body: "#a993d6", accent: "#f2c46b" },
  { body: "#9fb3c6", accent: "#3c4a5e" },
  { body: "#4fae9c", accent: "#2f6f86" },
  { body: "#f2a9c0", accent: "#d9577f" },
  { body: "#c98b6b", accent: "#6e4a3a" },
  { body: "#7fb5c9", accent: "#f08a7a" },
  { body: "#e8c26a", accent: "#b2643a" },
  { body: "#b8a2e0", accent: "#6a5aa8" },
  { body: "#9a7458", accent: "#e8d2a8" },
  { body: "#5f8fd6", accent: "#f2d06b" },
  { body: "#d6826b", accent: "#5a8a8a" },
];

const ACCESSORY_COLORS = ["#d65a4f", "#e6b23c", "#7fa86a", "#5f8fd6", "#b06ad6", "#f08a9a", "#3c4a5e"];

const BODIES: BodyPlan[] = ["blob", "slime", "ghost", "cat", "fox", "pup", "bunny", "bird", "owl", "dragon", "robot", "axolotl", "moth", "frog"];

export function rollPet(seed: number): PetSpec {
  const r = petRng(seed * 2654435761);
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length];
  const body = pick(BODIES);
  const d = BODY_DEFAULTS[body];
  const pal = pick(PALETTES);
  // nudge the hue a little so two rolls of one palette still differ
  const turn = (r() - 0.5) * 24;
  const colors: PetSpec["colors"] = { body: rotate(pal.body, turn), accent: rotate(pal.accent, turn * 0.5) };
  const extras = Math.floor(r() * 3); // 0..2 extras
  const pool = ["head", "back", "accessory", "marking"].sort(() => r() - 0.5).slice(0, extras);
  let head: HeadExtra = d.head;
  let back: BackExtra = d.back;
  let accessory: Accessory = "none";
  let marking: Marking = "none";
  // taste: tall ears already fill the top of the head, so they only get a halo or a sprout
  const busyTop = d.ears === "long" || d.ears === "tuft" || body === "moth";
  if (pool.includes("head") && d.head === "none") head = busyTop ? pick(["sprout", "halo"] as const) : pick(["horns", "antennae", "sprout", "crest", "halo"] as const);
  if (pool.includes("back") && d.back === "none" && body !== "slime") back = pick(["wings", "fins", "cape"] as const);
  if (pool.includes("accessory")) {
    accessory = busyTop || head !== "none" ? pick(["scarf", "bow", "glasses", "bell"] as const) : pick(["scarf", "bow", "hat", "glasses", "bell", "headphones", "leaf"] as const);
    colors.accessory = pick(ACCESSORY_COLORS);
  }
  if ((head === "sprout" || accessory === "leaf") && !colors.accessory) colors.accessory = "#7fb069";
  if (pool.includes("marking")) marking = pick(["spots", "stripes", "belly", "mask", "socks", "freckles"] as const);
  const eyes: EyeKind = r() < 0.7 ? d.eyes : pick(["round", "sparkle", "dot", "sleepy"] as const);
  const p = () => Math.round(r() * 100) / 100;
  const names = ["Pebble", "Miso", "Tofu", "Fig", "Nori", "Bean", "Puddle", "Sorrel", "Kiwi", "Hazel", "Quill", "Dot", "Maple", "Rue", "Sable", "Wren"];
  return {
    v: 1,
    id: `roll-${seed >>> 0}`,
    name: pick(names),
    body,
    size: 32,
    colors,
    ears: r() < 0.75 ? d.ears : pick(d.earsAlt),
    tail: r() < 0.75 ? d.tail : pick(d.tailsAlt),
    head,
    back,
    marking,
    eyes,
    accessory,
    shape: { round: 0.9 + Math.round(r() * 20) / 100, tall: 0.92 + Math.round(r() * 16) / 100 },
    personality: { energy: p(), curiosity: p(), shyness: p(), playfulness: p(), sleepiness: p() },
    seed: seed >>> 0,
  };
}
