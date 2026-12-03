// The Pet maker (docs/plans/pets.md §10.1): the pure parts. Six steps, one idea each; what the stage shows for a
// personality; and the full-set file names. No React and no Tauri, so it is all unit-tested
// (src/__tests__/petsMaker.test.ts).

import type { PetPersonality, PetPose, PetSpec } from "../types";

export type MakerStep = "start" | "shape" | "colours" | "details" | "personality" | "meet";

export const MAKER_STEPS: readonly { id: MakerStep; label: string; title: string; lede: string }[] = [
  { id: "start", label: "Start", title: "Start with a pet", lede: "Pick one to begin from, roll a new one, or describe the pet you'd like." },
  { id: "shape", label: "Shape", title: "Pick a shape", lede: "The body sets the outline. Parts come next." },
  { id: "colours", label: "Colours", title: "Pick its colours", lede: "Two colours carry it. Lens shades the rest." },
  { id: "details", label: "Details", title: "Add the details", lede: "Ears, a tail, a hat. One or two is plenty." },
  { id: "personality", label: "Personality", title: "Give it a personality", lede: "This decides what it likes to do on your desktop." },
  { id: "meet", label: "Meet", title: "Meet your pet", lede: "Here's every pose Lens draws for it." },
];

export function stepIndex(step: MakerStep): number {
  return Math.max(0, MAKER_STEPS.findIndex((s) => s.id === step));
}

export function nextStep(step: MakerStep): MakerStep {
  return MAKER_STEPS[Math.min(MAKER_STEPS.length - 1, stepIndex(step) + 1)].id;
}

export function prevStep(step: MakerStep): MakerStep {
  return MAKER_STEPS[Math.max(0, stepIndex(step) - 1)].id;
}

/** The poses the stage cycles through for a personality: what this pet would mostly do, most likely first. Calm
 *  pets mostly idle and sit; lively ones walk and hop. Always starts on idle so a change reads at once. */
export function stagePoses(p: PetPersonality): PetPose[] {
  const weights: [PetPose, number][] = [
    ["walk", p.energy * 1.2],
    ["happy", p.playfulness * 0.9],
    ["look", p.curiosity],
    ["sit", p.shyness * 0.8 + (1 - p.energy) * 0.4],
    ["sleep", p.sleepiness * 1.1],
    ["wave", p.playfulness * p.curiosity * 0.8],
  ];
  const picked = weights
    .filter(([, w]) => w >= 0.35)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([pose]) => pose);
  return ["idle", ...picked];
}

/** One plain line about what the stage shows, under the sliders. */
export function personalityLine(name: string, p: PetPersonality): string {
  const bits: string[] = [];
  if (p.energy >= 0.65) bits.push("walks about a lot");
  else if (p.energy <= 0.3) bits.push("likes to stay put");
  if (p.sleepiness >= 0.65) bits.push("naps often");
  if (p.curiosity >= 0.65) bits.push("watches your pointer");
  if (p.shyness >= 0.65) bits.push("steps aside quickly");
  if (p.playfulness >= 0.65) bits.push("does little tricks");
  if (!bits.length) return `${name} is easy-going: a bit of everything.`;
  const list = bits.length === 1 ? bits[0] : `${bits.slice(0, -1).join(", ")} and ${bits[bits.length - 1]}`;
  return `${name} ${list}.`;
}

/** File names for Save the full set (docs/pet.md §4): the sheet and the pet. */
export function setFileNames(spec: PetSpec): { png: string; pet: string } {
  const slug = spec.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || spec.id || "pet";
  return { png: `${slug}-set.png`, pet: `${slug}.lenspet` };
}
