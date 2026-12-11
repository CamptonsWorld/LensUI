import type { Options } from "@tauri-apps/api/event";

/**
 * Listen options for this window's own drag events. A bare `listen` hears every Lens window's
 * (its target is "any"): a file dropped on Settings, the Launcher or another display's Dock was
 * measured against this page too, and opened with whichever icon sat at the same spot here, once
 * per Dock. Tauri sends a window's drag events to its webview, so that is the target.
 * (Kept apart from useFileDrop so tests can read it without loading Tauri.)
 */
export function ownDropEvents(label: string): Options {
  return { target: { kind: "WebviewWindow", label } };
}
