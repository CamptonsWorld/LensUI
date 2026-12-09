// Lens Studio and outside AI apps (docs/plans/lens-studio.md, "Your own AI"). Lens Control's MCP
// tools lens_studio_open / lens_studio_draft / lens_studio_propose reach the open Studio through
// these events, and read the draft Studio last reported (`studio_report_draft`, kept in memory by
// Lens Core, never on disk). A proposal only shows a card: the person decides, then Applies.
import { invoke } from "@tauri-apps/api/core";
import { oops, quiet } from "../../ui/oops";
import { setPendingStudioView } from "../../wallpapers/open";
import { PARTS } from "./parts";
import type { PartId } from "./catalogue";
import { changesBetween, type Values } from "./model";
import type { Proposal } from "./magicCards";

export const STUDIO_EVENTS = {
  /** Lens Core → Studio: show this part ({ part }). */
  open: "lens://studio-open",
  /** Lens Core → Studio: an outside AI's change list waiting for the person (Proposal). */
  proposal: "lens://studio-proposal",
} as const;

const PART_KEY = "lens.studio.part";

export function readPendingPart(): PartId | null {
  try {
    const p = localStorage.getItem(PART_KEY);
    localStorage.removeItem(PART_KEY);
    return PARTS.some((x) => x.id === p) ? (p as PartId) : null;
  } catch {
    return null;
  }
}

/** Opens the Studio window on the editor (and a part), from any Lens window. */
export function openStudioOn(part?: PartId): void {
  try {
    if (part) localStorage.setItem(PART_KEY, part);
  } catch {
    /* private storage: Studio opens on Looks */
  }
  setPendingStudioView("editor");
  invoke("open_surface", { label: "studio" }).catch(() => invoke("toggle_surface", { label: "studio" }).catch(oops("open Lens Studio")));
}

let timer: ReturnType<typeof setTimeout> | null = null;

/** Tells Lens Core what the draft holds, a moment after it settles (for lens_studio_draft). */
export function reportDraft(part: PartId, mode: string, base: Values, present: Values): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    const changes = changesBetween(base, present).slice(0, 200);
    // Background note for outside AIs; the next edit sends it again.
    invoke("studio_report_draft", { draft: { part, mode, changes, values: present } }).catch(quiet);
  }, 400);
}

/** What an AI app left in Lens Core for a Studio window that wasn't open yet (part, proposal). */
export async function takePending(): Promise<{ part: PartId | null; proposal: Proposal | null }> {
  // Lens Core without Studio support (or the rig) answers with nothing; Studio just opens as usual.
  const got = await invoke<{ part?: string | null; proposal?: Proposal | null } | null>("studio_take_pending").catch(() => ({ part: null, proposal: null }));
  const part = PARTS.some((x) => x.id === got?.part) ? (got!.part as PartId) : null;
  const p = got?.proposal;
  const proposal = p && typeof p === "object" && p.changes && typeof p.changes === "object" ? { client: String(p.client ?? "An app").slice(0, 60), note: typeof p.note === "string" ? p.note.slice(0, 300) : undefined, changes: p.changes } : null;
  return { part, proposal };
}
