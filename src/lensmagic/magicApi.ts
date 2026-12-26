// Lens Magic's routines and skills (src-tauri/src/ai/magic.rs), plus the pure helpers the
// Settings card and the orb flyout share. Tested in src/__tests__/lensMagicBrand.test.ts.
import { invoke } from "@tauri-apps/api/core";
import { SAVE_RUN_ON } from "../features";

export interface MagicRoutine {
  id: string;
  name: string;
  /** Plain-language steps ("dark mode", "do not disturb for an hour", "open Spotify"). */
  steps: string[];
}

/** One step Lens took: a tool and its details. */
export interface SavedStep {
  tool: string;
  args: Record<string, unknown>;
}

/** A routine made from a run (Save as routine). */
export interface SavedRun {
  id: string;
  name: string;
  steps: SavedStep[];
}

/** What a step would keep, or why it can't be saved. */
export interface SavedStepPreview {
  summary: string;
  detail: string;
  ok: boolean;
  reason: string;
}

export interface MagicSkill {
  id: string;
  name: string;
  description: string;
  instructions: string;
  enabled: boolean;
  source: "you" | "imported";
}

export interface MagicStore {
  version: number;
  routines: MagicRoutine[];
  skills: MagicSkill[];
  saved_runs: SavedRun[];
}

export interface StepPreview {
  text: string;
  summary: string;
  tool: string | null;
  ok: boolean;
}

export const EMPTY_STORE: MagicStore = { version: 1, routines: [], skills: [], saved_runs: [] };
export const MAGIC_UPDATED = "lens://magic-updated";
export const MAX_ROUTINE_STEPS = 24;

export const magicGet = () => invoke<MagicStore>("magic_get");
export const magicSave = (store: MagicStore) => invoke<MagicStore>("magic_save", { store });
export const magicReset = () => invoke<void>("magic_reset");
export const magicSkillParse = (text: string) => invoke<MagicSkill>("magic_skill_parse", { text });
export const magicSkillMarkdown = (skill: MagicSkill) => invoke<string>("magic_skill_markdown", { skill });
export const magicPreviewSteps = (steps: string[]) => invoke<StepPreview[]>("magic_preview_steps", { steps });
export const magicPreviewRun = (steps: SavedStep[]) => invoke<SavedStepPreview[]>("magic_preview_run", { steps });
export const magicSaveRun = (name: string, steps: SavedStep[]) => invoke<SavedRun>("magic_save_run", { name, steps });
/** Runs a routine, typed or saved from a run. */
export const magicRunRoutine = (id: string) => invoke<string>("magic_run_routine", { id });

/** Starter routines offered on an empty list. Every step is one the offline engine understands
 *  (checked in the test), so a starter never shows a broken step. */
export const STARTER_ROUTINES: Omit<MagicRoutine, "id">[] = [
  { name: "Focus", steps: ["do not disturb for 60 minutes", "volume 20"] },
  { name: "Wind down", steps: ["night light on", "brightness 40", "volume 25"] },
  { name: "Present", steps: ["do not disturb for 2 hours", "show desktop"] },
];

/** Starter skills: instructions, not facts about the person. */
export const STARTER_SKILLS: Omit<MagicSkill, "id">[] = [
  {
    name: "Short answers",
    description: "Any question",
    instructions: "Answer in three sentences or fewer unless I ask for more. Lead with the answer.",
    enabled: false,
    source: "you",
  },
  {
    name: "Plain English",
    description: "Explaining or rewriting",
    instructions: "Use everyday words and short sentences. Explain any technical term the first time it appears.",
    enabled: false,
    source: "you",
  },
  {
    name: "Release notes",
    description: "Writing release notes or changelogs",
    instructions: "Group changes under New, Improved and Fixed. One line each, starting with what the person can now do.",
    enabled: false,
    source: "you",
  },
];

const line = (s: string) => s.split(/\s+/).filter(Boolean).join(" ");
const block = (s: string) => s.replace(/\r/g, "").trim();
const sameRoutine = (a: MagicRoutine, b: MagicRoutine) =>
  [b.name, ""].includes(line(a.name)) && JSON.stringify(a.steps.map(line).filter(Boolean)) === JSON.stringify(b.steps);
const sameSaved = (a: SavedRun, b: SavedRun) => [b.name, ""].includes(line(a.name)) && JSON.stringify(a.steps) === JSON.stringify(b.steps);
const sameSkill = (a: MagicSkill, b: MagicSkill) =>
  line(a.name) === b.name && line(a.description) === b.description && block(a.instructions) === b.instructions && a.enabled === b.enabled;

function keepMine<T extends { id: string }>(mine: T[], saved: T[], same: (a: T, b: T) => boolean, blank: (a: T) => boolean): T[] {
  const out = saved.map((s) => mine.find((m) => m.id === s.id && same(m, s)) ?? s);
  mine.forEach((m, i) => {
    if (blank(m) && !saved.some((s) => s.id === m.id)) out.splice(i, 0, m);
  });
  return out;
}

/** What the page shows once `saved` comes back. Lens tidies what it saves (no empty steps, no spare
 *  spaces, nothing blank), and the person may still be typing in it: an item that only differs by that
 *  stays as they left it. An item changed or removed somewhere else follows the file. */
export function takeSaved(mine: MagicStore, saved: MagicStore): MagicStore {
  return {
    ...saved,
    routines: keepMine(mine.routines, saved.routines, sameRoutine, (r) => !line(r.name) && !r.steps.some((s) => line(s))),
    skills: keepMine(mine.skills, saved.skills, sameSkill, (s) => !line(s.name) && !block(s.instructions)),
    saved_runs: keepMine(mine.saved_runs, saved.saved_runs, sameSaved, () => false),
  };
}

export function newId(prefix: "r" | "s", taken: string[]): string {
  let n = taken.length + 1;
  while (taken.includes(`${prefix}-${n}`)) n++;
  return `${prefix}-${n}`;
}

/** Every routine the person can run by name: the ones saved from a run first, newest first. */
export function runnable(store: Partial<MagicStore> | null | undefined, savedOn: boolean = SAVE_RUN_ON): (MagicRoutine | SavedRun)[] {
  return [...(savedOn ? [...(store?.saved_runs ?? [])].reverse() : []), ...(store?.routines ?? [])];
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
/** "The weekly report" and "my weekly report routine" are both "weekly report". */
const keyOf = (name: string) => name.replace(/^(the|my) /, "").replace(/ routine$/, "");

/** The routine a typed phrase names: "focus", "run focus", "do the weekly report", "start my Wind down routine". Lens Core reads the same after "run" and "do" (src-tauri/src/ai/magic.rs, asked_for). */
export function matchRoutine<R extends { name: string }>(text: string, routines: R[]): R | null {
  const typed = plain(text), t = typed.replace(/^(run|start|do|begin|routine) /, "");
  if (!t) return null;
  const same = (fits: (name: string) => boolean) => routines.find((r) => fits(plain(r.name)));
  return same((name) => name === t) ?? (t !== typed || t.endsWith(" routine") ? same((name) => keyOf(name) === keyOf(t)) : undefined) ?? null;
}

/** A file name for an exported skill. */
export function skillFileName(skill: Pick<MagicSkill, "name">): string {
  const slug = norm(skill.name).replace(/ /g, "-") || "skill";
  return `${slug}.SKILL.md`;
}
