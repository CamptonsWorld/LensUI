// Pet studio and Settings › Pets: the pure parts (docs/plans/pets.md §3, §6). No React and no Tauri, so every rule
// here is a unit test (src/__tests__/petsStudio.test.ts): the level copy, reading an AI's reply, the no-AI fallback,
// adopt and its Undo, .lenspet export and import, and bringing a Codex pet.

import { DEFAULT_PET_APPS, DEFAULT_PET_SETTINGS, PET_BEHAVIOURS, PET_LEVELS, type PetLevel, type PetPose, type PetSettings, type PetSpec } from "../types";
import { codexToSpec } from "../art/codex";
import { describeToSpec } from "../art/describe";
import { sanitizePetSpec, LIMITS } from "../art/validate";

// ------------------------------------------------------------------ the ladder, in words

export const LEVEL_LABEL: Record<PetLevel, string> = {
  off: "Off",
  resting: "Resting",
  passive: "Passive",
  lively: "Lively",
  showtime: "Showtime",
};

/** One plain line under the level control. */
export const LEVEL_COPY: Record<PetLevel, string> = {
  off: "No pet on the desktop. Your pets stay in Your pets, below.",
  resting: "Sits still in its spot, breathes and blinks. Wakes only when Lens Magic needs your OK.",
  passive: "Stays near its spot, looks around, naps, and reacts when Lens Magic is working.",
  lively: "Walks along the Dock, the Top Bar and the tops of windows, and waves when you come back.",
  showtime: "Roams every display it may visit, climbs windows and plays. Still steps aside in games and meetings.",
};

/** What each layer means, in a line (Settings › Pets and the Pet lab). */
export const LAYER_COPY: Record<PetSettings["layer"], string> = {
  free: "In front of your apps. It can slip behind the Dock and pop up onto it.",
  front: "Always in front of your apps and the Dock.",
  top: "Over everything, Lens's pop-outs and other overlays too.",
};

/** Where it roams, least to most on your screen (pets.md §12.1). */
export const REACH_CARDS: { id: PetSettings["reach"]; label: string; line: string }[] = [
  { id: "dock", label: "On the Dock", line: "Walks the Dock, naps on it, and hides when the Dock does." },
  { id: "bottom", label: "Along the bottom", line: "Wanders the bottom of your desktop, hops on the Dock, sits for a while." },
  { id: "everywhere", label: "Everywhere", line: "Climbs your windows, walks the Top Bar and plays all over." },
];

/** How lively each card makes it (the level the card sets, §12.1). */
export const REACH_LEVEL: Record<PetSettings["reach"], PetSettings["level"]> = { dock: "lively", bottom: "lively", everywhere: "showtime" };

export const NOTIFY_OPTIONS: { id: PetSettings["notify"]; label: string }[] = [
  { id: "off", label: "Nothing" },
  { id: "lens", label: "From Lens" },
  { id: "all", label: "Everything" },
];
export const NOTIFY_COPY: Record<PetSettings["notify"], string> = {
  off: "No bubbles. It still shows when Lens Magic is working.",
  lens: "A one-line bubble for Lens's own notifications: timers, your calendar, Lens Magic waiting for your OK.",
  all: "Also apps asking for attention, like a new chat message. Never during Do Not Disturb, games or meetings.",
};

export const LEVEL_OPTIONS: { id: PetLevel; label: string }[] = PET_LEVELS.map((id) => ({ id, label: LEVEL_LABEL[id] }));

/** The poses the studio's strip lets you scrub through. */
export const STUDIO_POSES: readonly PetPose[] = ["idle", "walk", "sit", "sleep", "think", "ask", "happy"];
export const POSE_LABEL: Partial<Record<PetPose, string>> = {
  idle: "Idle",
  walk: "Walk",
  sit: "Sit",
  sleep: "Sleep",
  think: "Think",
  ask: "Ask",
  happy: "Happy",
};

/** Saved pet settings with every field filled in (an older config may miss some). */
const num = (v: unknown, fallback: number, lo: number, hi: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : fallback;
};

export function petSettingsOf(saved: Partial<PetSettings> | null | undefined): PetSettings {
  const s = saved ?? {};
  return {
    ...DEFAULT_PET_SETTINGS,
    ...s,
    walkOn: { ...DEFAULT_PET_SETTINGS.walkOn, ...(s.walkOn ?? {}) },
    level: PET_LEVELS.includes(s.level as PetLevel) ? (s.level as PetLevel) : DEFAULT_PET_SETTINGS.level,
    zoom: Math.max(0, Math.min(4, Math.round(Number(s.zoom ?? 0)) || 0)),
    displays: s.displays === "all" ? "all" : "home",
    layer: s.layer === "front" || s.layer === "top" ? s.layer : "free",
    roamer: s.roamer === "orb" ? "orb" : "pet",
    reach: s.reach === "bottom" || s.reach === "everywhere" ? s.reach : "dock",
    notify: s.notify === "off" || s.notify === "all" ? s.notify : "lens",
    opacity: num(s.opacity, 100, 30, 100),
    throwStrength: num(s.throwStrength, 100, 0, 200),
    gravity: num(s.gravity, 100, 40, 200),
    fpsCap: num(s.fpsCap, 0, 0, 30) === 0 ? 0 : num(s.fpsCap, 0, 5, 30),
    bubblesPerHour: num(s.bubblesPerHour, 12, 0, 60),
    bubbleSeconds: num(s.bubbleSeconds, 7, 3, 20),
    off: PET_BEHAVIOURS.filter((b) => Array.isArray(s.off) && s.off.includes(b)),
    apps: { ...DEFAULT_PET_APPS, ...(s.apps && typeof s.apps === "object" ? s.apps : {}) },
    agentShow: s.agentShow === "each" ? "each" : "one",
  };
}

// ------------------------------------------------------------------ adopt and Undo (P7)

/** The settings after adopting a pet: it becomes the active one and the pet turns on. A pet that was Off comes
 *  back at Passive (D2), any other level is kept. */
export function adoptSettings(prev: PetSettings, id: string): PetSettings {
  return { ...prev, active: id, enabled: true, level: prev.level === "off" ? "passive" : prev.level };
}

export interface AdoptStep {
  next: PetSettings;
  /** What Undo puts back: exactly the settings before Adopt. */
  undo: PetSettings;
}

export function planAdopt(prev: PetSettings, id: string): AdoptStep {
  return { next: adoptSettings(prev, id), undo: { ...prev, walkOn: { ...prev.walkOn } } };
}

/** An id that never overwrites a different pet already on the shelf (never lose a pet). A pet saved again with the
 *  same id and the same bones (a rename, a soul) keeps its id. */
export function idForShelf(spec: PetSpec, shelf: readonly PetSpec[]): string {
  const same = (a: PetSpec, b: PetSpec) => bonesKey(a) === bonesKey(b);
  const taken = (id: string) => shelf.find((p) => p.id === id);
  const hit = taken(spec.id);
  if (!hit || same(hit, spec)) return spec.id;
  const base = spec.id.replace(/-\d+$/, "").slice(0, LIMITS.id - 4);
  for (let n = 2; n < 1000; n++) {
    const id = `${base}-${n}`;
    const t = taken(id);
    if (!t || same(t, spec)) return id;
  }
  return `${base}-${Date.now() % 100000}`;
}

/** Everything but the soul (name, about): two specs with the same bones are the same pet. */
export function bonesKey(spec: PetSpec): string {
  const { name: _n, about: _a, id: _i, ...bones } = spec;
  return stable(bones);
}

function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v);
}

// ------------------------------------------------------------------ describe it: your AI, or the keyword map

/** The quiet line when a pet was made from the keyword map instead of an AI. */
export const NO_AI_LINE = "Made from the words Lens knows. Pick an AI in Lens Magic and it can design from anything you write.";

/** Pull one JSON object out of an AI reply (code fences and a sentence around it are tolerated). */
export function extractJson(reply: string): string | null {
  const t = String(reply ?? "").replace(/```(?:json)?/gi, "").trim();
  const start = t.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return t.slice(start, i + 1);
  }
  return null;
}

/** An AI's reply to petPrompt, through the same gate as every other pet. A painted sheet is never taken from an AI. */
export function parseAiPet(reply: string): { spec: PetSpec } | { error: string } {
  const json = extractJson(reply);
  if (!json) return { error: "The reply had no pet in it." };
  let obj: unknown;
  try {
    obj = JSON.parse(json);
  } catch {
    return { error: "Not valid JSON." };
  }
  if (obj && typeof obj === "object") delete (obj as Record<string, unknown>).sheet;
  return sanitizePetSpec(obj);
}

export interface MadePet {
  spec: PetSpec;
  /** True when the AI's pet was used; false means the keyword map made it. */
  viaAi: boolean;
}

/** Turn words into a pet: the AI's reply when it is a valid pet, otherwise the keyword map (never a dead box). */
export function makeFromWords(text: string, aiReply: string | null | undefined, seed: number): MadePet {
  if (aiReply) {
    const r = parseAiPet(aiReply);
    if ("spec" in r) {
      const about = r.spec.about || cleanLine(text, LIMITS.about);
      return { spec: { ...r.spec, ...(about ? { about } : {}), id: r.spec.id.startsWith("ai-") ? r.spec.id : `ai-${r.spec.id}`.slice(0, LIMITS.id) }, viaAi: true };
    }
  }
  return { spec: describeToSpec(text, seed), viaAi: false };
}

/** The soul (docs/plans/pets.md §6): a name and one line, written once by the person's AI when the pet hatches. */
export function soulPrompt(spec: PetSpec): string {
  const parts = [spec.body, spec.colors.body, spec.ears !== "none" ? `${spec.ears} ears` : "", spec.tail !== "none" ? `${spec.tail} tail` : "", spec.accessory !== "none" ? `a ${spec.accessory}` : ""].filter(Boolean);
  return [
    "Name a small pixel desktop pet and give it a one-line personality.",
    `It is a ${parts.join(", ")}.${spec.about ? ` It was made from: "${cleanLine(spec.about, 200)}".` : ""}`,
    'Reply with exactly one JSON object and nothing else: {"name": "<short friendly name, at most 24 characters>", "about": "<one plain sentence, at most 120 characters>"}.',
  ].join("\n");
}

export function parseSoul(reply: string): { name: string; about: string } | null {
  const json = extractJson(reply);
  if (!json) return null;
  try {
    const o = JSON.parse(json) as Record<string, unknown>;
    const name = cleanLine(o.name, LIMITS.name);
    const about = cleanLine(o.about, 120);
    if (!name) return null;
    return { name, about };
  } catch {
    return null;
  }
}

/** Ask the soul only with an AI on, and only when the person kept the name the pet came with. */
export function shouldAskSoul(aiOn: boolean, nameEdited: boolean): boolean {
  return aiOn && !nameEdited;
}

function cleanLine(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").replace(/\s+/g, " ").trim();
  return [...t].slice(0, max).join("");
}

/** Which AI the studio may ask: the provider Lens Magic uses, when it is on, can write text and is ready. */
export function pickAiProvider<P extends { id: string; kind: string; available: boolean; label: string }>(
  status: { providers: P[]; active: string } | null | undefined,
): P | null {
  if (!status || !status.active || status.active === "off") return null;
  const p = status.providers.find((x) => x.id === status.active);
  if (!p || p.kind === "off" || p.kind === "script" || !p.available) return null;
  return p;
}

/** True when the saved Lens Magic config has an AI that can write (not Off, not the built-in script). */
export function aiConfigured(ai: { enabled?: boolean; provider?: string } | null | undefined): boolean {
  return !!ai?.enabled && !!ai.provider && ai.provider !== "script";
}

// ------------------------------------------------------------------ share: .lenspet and Codex pets

/** A .lenspet file is the pet's JSON, pretty-printed. */
export function exportPet(spec: PetSpec): string {
  return JSON.stringify(spec, null, 2);
}

export function exportFileName(spec: PetSpec): string {
  const slug = spec.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || spec.id || "pet";
  return `${slug}.lenspet`;
}

/** A .lenspet or .json file's text, through the gate. */
export function importPetText(text: string): { spec: PetSpec } | { error: string } {
  let obj: unknown;
  try {
    obj = JSON.parse(text);
  } catch {
    return { error: "That file isn't a pet." };
  }
  if (looksLikeCodex(obj)) return { error: "That's a Codex pet. Choose its pet.json and spritesheet together." };
  const r = sanitizePetSpec(obj);
  return "spec" in r ? r : { error: `That file isn't a pet Lens can read. ${r.error}` };
}

/** A Codex pet.json: no Lens colours, and Codex's own fields. */
export function looksLikeCodex(obj: unknown): boolean {
  if (!obj || typeof obj !== "object") return false;
  const o = obj as Record<string, unknown>;
  if (o.colors && typeof o.colors === "object") return false;
  return typeof o.displayName === "string" || typeof o.spritesheetPath === "string" || typeof o.spritesheet === "string" || (typeof o.id === "string" && !("body" in o));
}

export type ImportPlan =
  | { kind: "codex"; json: number; image: number }
  | { kind: "pets"; files: number[] }
  | { kind: "error"; message: string };

const IMAGE = /\.(png|webp)$/i;
const JSONISH = /\.(lenspet|json)$/i;

/** What the chosen files are: a Codex pet (a json and a sheet together) or .lenspet files. */
export function planImport(files: readonly { name: string }[]): ImportPlan {
  const images = files.map((f, i) => (IMAGE.test(f.name) ? i : -1)).filter((i) => i >= 0);
  const jsons = files.map((f, i) => (JSONISH.test(f.name) ? i : -1)).filter((i) => i >= 0);
  if (images.length) {
    if (images.length > 1 || jsons.length !== 1) return { kind: "error", message: "For a Codex pet, choose its pet.json and one spritesheet together." };
    return { kind: "codex", json: jsons[0], image: images[0] };
  }
  if (!jsons.length) return { kind: "error", message: "Choose a .lenspet file, or a Codex pet's pet.json and spritesheet." };
  return { kind: "pets", files: jsons };
}

/** Bring a Codex pet: pet.json text and its sheet as a data:image/png URL. `scale` < 1 when the sheet was shrunk to
 *  fit the 2 MB limit; the cell size follows it. */
export function importCodex(petJsonText: string, pngDataUrl: string, scale = 1): { spec: PetSpec } | { error: string } {
  let json: unknown;
  try {
    json = JSON.parse(petJsonText);
  } catch {
    return { error: "That pet.json isn't valid JSON." };
  }
  const r = codexToSpec(json, pngDataUrl);
  if (!("spec" in r) || scale === 1 || !r.spec.sheet) return r;
  const s = r.spec.sheet;
  return sanitizePetSpec({ ...r.spec, sheet: { ...s, frame: Math.round(s.frame * scale), frameH: Math.round((s.frameH ?? s.frame) * scale) } });
}

/** MCP previews: which app made it, from the raw preview file (the gate drops unknown fields). */
export function previewMaker(raw: unknown): string {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  for (const k of ["madeBy", "app", "client", "maker"]) {
    const v = cleanLine(o[k], 40);
    if (v) return v;
  }
  return "an AI app";
}

/** Raw shelf or preview rows → valid pets (rows that fail the gate are skipped, never shown half-broken). */
export function readPets(rows: readonly unknown[]): { spec: PetSpec; raw: unknown }[] {
  const out: { spec: PetSpec; raw: unknown }[] = [];
  const seen = new Set<string>();
  for (const raw of rows) {
    const r = sanitizePetSpec(raw);
    if ("spec" in r && !seen.has(r.spec.id)) {
      seen.add(r.spec.id);
      out.push({ spec: r.spec, raw });
    }
  }
  return out;
}

// ------------------------------------------------------------------ tweak

/** Colour swatches for the Tweak tab: mid-value colours that read on dark and light desktops. */
export const SWATCHES: readonly string[] = [
  "#f2b8a0", "#e07a3c", "#f2a144", "#e6b23c", "#7cb85c", "#4fae9c", "#6aa9e0", "#8792a6", "#a993d6", "#f2a9c0", "#d1a26b", "#e9e2d6",
];

/** A tweak keeps the pet valid: the patch goes through the gate, and a field the gate rejects keeps its old value. */
export function tweakPet(spec: PetSpec, patch: Partial<PetSpec>): PetSpec {
  const next = { ...spec, ...patch, colors: { ...spec.colors, ...(patch.colors ?? {}) }, personality: { ...spec.personality, ...(patch.personality ?? {}) } };
  const r = sanitizePetSpec(next);
  return "spec" in r ? r.spec : spec;
}

/** A fresh seed for Roll. */
export function newSeed(rand: () => number = Math.random): number {
  return Math.floor(rand() * 0xffffffff) >>> 0;
}

/** Display names for the Tweak menus ("headphones" → "Headphones"). */
export function partLabel(v: string): string {
  return v === "none" ? "None" : v.charAt(0).toUpperCase() + v.slice(1);
}
