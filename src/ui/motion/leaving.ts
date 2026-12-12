// Quit fades every Lens window out together before Lens hides them (src-tauri/src/commands/power.rs,
// `quit`). One handler, installed by main.tsx for every surface. The fade is `.lens-leaving` in
// src/styles/motion.css: the soft exit curve over --lens-dur-exit, 1 ms with reduced motion.
import { listen } from "@tauri-apps/api/event";
import { quiet } from "../oops";
import { silencePage } from "../sound/output";

/** Sent once by Quit, `LEAVING_EVENT` in power.rs. */
export const LEAVING_EVENT = "lens://leaving";

/** The wallpaper stays as it is: it goes with the taskbar coming back, so the desktop changes once. */
export function fadesOnQuit(surface: string): boolean {
  return surface !== "wallpaper";
}

/** Marks the page as leaving: the root fades out and stops taking clicks. */
export function markLeaving(root: HTMLElement = document.documentElement): void {
  root.classList.add("lens-leaving");
}

export function installLeaving(surface: string): void {
  // Sound goes first on every page, the wallpaper included (docs/SAFETY_PROTOCOL.md, quit order):
  // faded and closed inside the 150 ms fade, never cut off with the page.
  const fades = fadesOnQuit(surface);
  listen(LEAVING_EVENT, () => {
    silencePage();
    if (fades) markLeaving();
  }).catch(quiet);
  // A page closed on its own (a reaped flyout, a reload) closes its sound too.
  globalThis.addEventListener?.("pagehide", () => silencePage());
}
