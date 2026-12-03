// The gate every pet passes through (docs/plans/pets.md §6): AI output, MCP lens_pet_create, .lenspet imports and
// Codex imports. sanitizePetSpec clamps every number, swaps unknown enum values for the body's defaults, accepts
// colours only as #rrggbb, and accepts a painted sheet only as an inline data:image/png (never a web address).

import type { Accessory, BackExtra, BodyPlan, EarKind, EyeKind, HeadExtra, Marking, PetPose, PetSpec, TailKind } from "../types";
import { PET_POSES } from "../types";
import { BODY_DEFAULTS } from "./roll";

export const BODY_PLANS: readonly BodyPlan[] = ["blob", "cat", "fox", "bunny", "bird", "dragon", "robot", "ghost", "slime", "axolotl", "moth", "frog", "owl", "pup"];
export const EAR_KINDS: readonly EarKind[] = ["none", "pointy", "round", "floppy", "long", "tuft"];
export const TAIL_KINDS: readonly TailKind[] = ["none", "thin", "fluffy", "curl", "flame", "leaf", "spade"];
export const HEAD_EXTRAS: readonly HeadExtra[] = ["none", "horns", "antennae", "sprout", "crest", "halo"];
export const BACK_EXTRAS: readonly BackExtra[] = ["none", "wings", "fins", "shell", "cape"];
export const MARKINGS: readonly Marking[] = ["none", "spots", "stripes", "belly", "mask", "socks", "freckles"];
export const EYE_KINDS: readonly EyeKind[] = ["round", "sleepy", "sparkle", "dot", "visor"];
export const ACCESSORIES: readonly Accessory[] = ["none", "scarf", "bow", "hat", "glasses", "bell", "headphones", "leaf"];

export const LIMITS = { name: 24, about: 200, id: 40, sheetBytes: 2 * 1024 * 1024 } as const;

type Result = { spec: PetSpec } | { error: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const HEX = /^#[0-9a-fA-F]{6}$/;

function oneOf<T extends string>(v: unknown, list: readonly T[], fallback: T): T {
  return typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : fallback;
}

function num(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}

/** Plain one-line text: no control characters, collapsed whitespace, clamped. */
function text(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim();
  return [...t].slice(0, max).join("");
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function color(v: unknown): string | undefined {
  return typeof v === "string" && HEX.test(v.trim()) ? v.trim().toLowerCase() : undefined;
}

/** Validate and clamp anything claiming to be a PetSpec. */
export function sanitizePetSpec(input: unknown): Result {
  let raw = input;
  if (typeof raw === "string") {
    if (raw.length > LIMITS.sheetBytes * 1.5) return { error: "Too big to be a pet." };
    try {
      raw = JSON.parse(raw);
    } catch {
      return { error: "Not valid JSON." };
    }
  }
  if (!isObj(raw)) return { error: "A pet must be a JSON object." };
  if (raw.v !== undefined && raw.v !== 1) return { error: "Unknown pet format version." };

  const c = isObj(raw.colors) ? raw.colors : {};
  const body = color(c.body);
  if (!body) return { error: "colors.body must be a #rrggbb colour." };
  const accent = color(c.accent);
  if (c.accent !== undefined && !accent) return { error: "colors.accent must be a #rrggbb colour." };
  for (const k of ["belly", "eye", "accessory"] as const) {
    if (c[k] !== undefined && !color(c[k])) return { error: `colors.${k} must be a #rrggbb colour.` };
  }
  const colors: PetSpec["colors"] = { body, accent: accent ?? body };
  for (const k of ["belly", "eye", "accessory"] as const) {
    const v = color(c[k]);
    if (v) colors[k] = v;
  }

  const plan = oneOf(raw.body, BODY_PLANS, "blob");
  const d = BODY_DEFAULTS[plan];
  const name = text(raw.name, LIMITS.name) || "Pet";
  const about = text(raw.about, LIMITS.about);
  const idRaw = typeof raw.id === "string" ? raw.id.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") : "";
  const seed = typeof raw.seed === "number" && Number.isFinite(raw.seed) ? Math.abs(Math.floor(raw.seed)) >>> 0 : hash(name + body);
  const id = idRaw.slice(0, LIMITS.id) || `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "pet"}-${(seed % 100000).toString(36)}`;
  const pers = isObj(raw.personality) ? raw.personality : {};
  const shape = isObj(raw.shape) ? raw.shape : null;

  const spec: PetSpec = {
    v: 1,
    id,
    name,
    body: plan,
    size: raw.size === 48 || raw.size === "48" ? 48 : 32,
    colors,
    ears: oneOf(raw.ears, EAR_KINDS, d.ears),
    tail: oneOf(raw.tail, TAIL_KINDS, d.tail),
    head: oneOf(raw.head, HEAD_EXTRAS, d.head),
    back: oneOf(raw.back, BACK_EXTRAS, d.back),
    marking: oneOf(raw.marking, MARKINGS, "none"),
    eyes: oneOf(raw.eyes, EYE_KINDS, d.eyes),
    accessory: oneOf(raw.accessory, ACCESSORIES, "none"),
    personality: {
      energy: num(pers.energy, 0, 1, 0.5),
      curiosity: num(pers.curiosity, 0, 1, 0.5),
      shyness: num(pers.shyness, 0, 1, 0.5),
      playfulness: num(pers.playfulness, 0, 1, 0.5),
      sleepiness: num(pers.sleepiness, 0, 1, 0.5),
    },
    seed,
  };
  if (shape) spec.shape = { round: num(shape.round, 0.8, 1.2, 1), tall: num(shape.tall, 0.8, 1.2, 1) };
  if (about) spec.about = about;

  if (raw.sheet !== undefined) {
    const s = raw.sheet;
    if (!isObj(s)) return { error: "sheet must be an object." };
    if (typeof s.png !== "string" || !s.png.startsWith("data:image/png;base64,")) return { error: "sheet.png must be an inline data:image/png;base64 image (no web addresses)." };
    if (s.png.length > LIMITS.sheetBytes) return { error: "sheet.png is larger than 2 MB." };
    if (!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(s.png)) return { error: "sheet.png is not valid base64." };
    const frame = Math.round(num(s.frame, 8, 512, NaN));
    if (!Number.isFinite(frame)) return { error: "sheet.frame must be a cell size between 8 and 512." };
    const rows: Partial<Record<PetPose, number>> = {};
    const frames: Partial<Record<PetPose, number>> = {};
    const rIn = isObj(s.rows) ? s.rows : {};
    const fIn = isObj(s.frames) ? s.frames : {};
    for (const p of PET_POSES) {
      if (rIn[p] !== undefined) rows[p] = Math.round(num(rIn[p], 0, 63, 0));
      if (fIn[p] !== undefined) frames[p] = Math.round(num(fIn[p], 1, 64, 1));
    }
    if (rows.idle === undefined) return { error: "sheet.rows must include idle." };
    spec.sheet = { png: s.png, frame, rows, frames };
    if (s.frameH !== undefined) spec.sheet.frameH = Math.round(num(s.frameH, 8, 512, frame));
  }
  return { spec };
}
