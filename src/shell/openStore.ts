// "Add apps" and "Lens Store": open Lens Browser with its left pane on the Lens Store
// (docs/plans/lens-menu.md). The browser listens for STORE_EVENT; a browser that is still loading
// picks the request up from PENDING_KEY when it mounts (takePendingStore), so the first open of
// the day lands on the store too.
import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";

/** The store sections the browser's pane shows (src/store/sections.ts). */
export type StoreSection = "overview" | "apps" | "plugins" | "games" | "wallpapers" | "themes" | "library";

export const STORE_EVENT = "lens://browser/store";
export const PENDING_KEY = "lens.browser.pendingStore";
/** A pending request older than this is stale (the browser was closed again before it loaded). */
export const PENDING_MS = 15_000;

interface Pending {
  section: StoreSection;
  at: number;
}

export async function openStoreInBrowser(section: StoreSection = "overview"): Promise<void> {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify({ section, at: Date.now() } satisfies Pending));
  } catch {
    /* storage off: the event below still reaches a browser that is already open */
  }
  await invoke("browser_open", {});
  await emit(STORE_EVENT, { section });
}

/** For the browser: the section asked for in the last few seconds, once. */
export function takePendingStore(now = Date.now()): StoreSection | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    localStorage.removeItem(PENDING_KEY);
    const p = raw ? (JSON.parse(raw) as Pending) : null;
    return p && typeof p.section === "string" && now - p.at <= PENDING_MS ? p.section : null;
  } catch {
    return null;
  }
}
