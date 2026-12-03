// Bring a Codex pet (docs/plans/pets.md §6.5). A Codex pet is `pet.json` plus a spritesheet: 8 columns × 9 rows of
// 192×208 cells (1536×1872), rows in the hatch-pet order below. Lens keeps the sheet as a painted sheet (spec.sheet)
// and maps Codex's states onto Lens poses; poses Codex has no row for fall back to idle. The result still goes
// through sanitizePetSpec, so a sheet must be an inline PNG.

import type { PetPose, PetSpec } from "../types";
import { sanitizePetSpec } from "./validate";

export const CODEX_CELL = { w: 192, h: 208, cols: 8, rows: 9 } as const;

/** Codex hatch-pet rows (references/animation-rows.md): name and frames used. */
export const CODEX_ROWS = [
  { name: "idle", frames: 6 },
  { name: "running-right", frames: 8 },
  { name: "running-left", frames: 8 },
  { name: "waving", frames: 4 },
  { name: "jumping", frames: 5 },
  { name: "failed", frames: 8 },
  { name: "waiting", frames: 6 },
  { name: "running", frames: 6 },
  { name: "review", frames: 6 },
] as const;

const ROW: Record<string, number> = Object.fromEntries(CODEX_ROWS.map((r, i) => [r.name, i]));

/** Lens pose → Codex row. Walk and run use running-right (Lens mirrors it to face left). */
export const CODEX_POSE_ROWS: Partial<Record<PetPose, (typeof CODEX_ROWS)[number]["name"]>> = {
  idle: "idle",
  blink: "idle",
  look: "idle",
  sit: "idle",
  sleep: "idle",
  petted: "idle",
  walk: "running-right",
  run: "running-right",
  climb: "running-right",
  wave: "waving",
  jump: "jumping",
  fall: "jumping",
  land: "jumping",
  happy: "review",
  oops: "failed",
  ask: "waiting",
  lookUp: "waiting",
  think: "running",
  work: "running",
};

/** Turn a Codex pet.json and its spritesheet (as a data:image/png URL) into a Lens PetSpec. */
export function codexToSpec(petJson: unknown, pngDataUrl: string): { spec: PetSpec } | { error: string } {
  const j = typeof petJson === "object" && petJson !== null ? (petJson as Record<string, unknown>) : {};
  const str = (k: string) => (typeof j[k] === "string" ? (j[k] as string) : "");
  const name = str("displayName") || str("name") || str("id") || "Codex pet";
  const rows: Partial<Record<PetPose, number>> = {};
  const frames: Partial<Record<PetPose, number>> = {};
  for (const [pose, row] of Object.entries(CODEX_POSE_ROWS) as [PetPose, string][]) {
    rows[pose] = ROW[row];
    frames[pose] = CODEX_ROWS[ROW[row]].frames;
  }
  return sanitizePetSpec({
    v: 1,
    id: `codex-${(str("id") || name).toLowerCase()}`,
    name,
    body: "blob",
    size: 48,
    colors: { body: "#9fb3c6", accent: "#5c6478" },
    about: str("description"),
    personality: { energy: 0.5, curiosity: 0.5, shyness: 0.5, playfulness: 0.5, sleepiness: 0.5 },
    seed: 1,
    sheet: { png: pngDataUrl, frame: CODEX_CELL.w, frameH: CODEX_CELL.h, rows, frames },
  });
}
