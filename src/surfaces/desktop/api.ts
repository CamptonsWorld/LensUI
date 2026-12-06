// Lens Core calls for the Desktop drawer and its Organise view (commands/desktop_organise.rs).
import { invoke } from "@tauri-apps/api/core";
import type { DItem, OrganiseMove } from "./organiseModel";

export interface MovedItem {
  from: string;
  to: string;
}
export interface SkippedItem {
  path: string;
  reason: string;
}
export interface OrganiseRun {
  id: string;
  label: string;
  at: number;
  moves: MovedItem[];
  created: string[];
  undone: boolean;
}
export interface OrganiseOutcome {
  run: OrganiseRun | null;
  skipped: SkippedItem[];
}
export interface UndoOutcome {
  restored: number;
  skipped: SkippedItem[];
}

// The Desktop tab and the desktop row ask every 5 s. An unchanged answer hands back the same
// array, so React sees nothing new and neither list re-renders (or re-asks for icons).
let lastItems: { key: string; items: DItem[] } | null = null;
export const listDesktopItems = () =>
  invoke<DItem[]>("list_desktop_items_cmd").then((items) => {
    const key = JSON.stringify(items);
    if (lastItems && lastItems.key === key) return lastItems.items;
    lastItems = { key, items };
    return items;
  });
/** Moves exactly the approved items. Lens Core checks every one again and journals the run. */
export const organiseApply = (moves: OrganiseMove[], label: string) => invoke<OrganiseOutcome>("desktop_organise_apply", { moves, label });
export const organiseHistory = () => invoke<OrganiseRun[]>("desktop_organise_history");
export const organiseUndo = (id: string) => invoke<UndoOutcome>("desktop_organise_undo", { id });
export const revealDesktopItem = (path: string) => invoke<void>("desktop_reveal_cmd", { path });
export const openDesktopItem = (path: string) => invoke<void>("launch_app_cmd", { path });
