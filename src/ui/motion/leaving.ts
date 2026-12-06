// Quit fades every Lens window out together before Lens hides them (src-tauri/src/commands/power.rs,
// `quit`). One handler, installed by main.tsx for every surface. The fade is `.lens-leaving` in
// src/styles/motion.css: the soft exit curve over --lens-dur-exit, 1 ms with reduced motion.
import { listen } from "@tauri-apps/api/event";
import { quiet } from "../oops";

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
  if (!fadesOnQuit(surface)) return;
  // No listener means no fade: Lens still hides the window right after.
  listen(LEAVING_EVENT, () => markLeaving()).catch(quiet);
}
