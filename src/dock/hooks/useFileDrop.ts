// Drop files on a Dock app to open them with it. Tauri delivers OS file drags as window events with
// physical-pixel positions; the app under the pointer is hit-tested. (The Dock no longer has a Lens
// Magic drop target: Magic lives in the Top Bar orb, its shortcut and Lens Browser, DESIGN.md §3.8.)
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen, type Options } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { logFail } from "../../failsafe/calls";
import type { DragDropPayload } from "../model";

/**
 * Listen options for this window's own drag events. A bare `listen` hears every Lens window's
 * (its target is "any"): a file dropped on Settings, the Launcher or another display's Dock was
 * measured against this page too, and opened with whichever icon sat at the same spot here, once
 * per Dock. Tauri sends a window's drag events to its webview, so that is the target.
 */
export function ownDropEvents(label: string): Options {
  return { target: { kind: "WebviewWindow", label } };
}

/** Returns the Dock item under a file drag (its `data-dock-drag-key`), or null. */
export function useFileDrop(fileDropOn: boolean): string | null {
  const [dropKey, setDropKey] = useState<string | null>(null);
  useEffect(() => {
    if (!fileDropOn) return;
    let own: Options;
    try {
      own = ownDropEvents(getCurrentWindow().label);
    } catch {
      return; // not a Lens window (a preview page): nothing can be dropped here
    }
    const target = (p?: { x: number; y: number }) => {
      if (!p) return null;
      const dpr = window.devicePixelRatio || 1;
      const el = document.elementFromPoint(p.x / dpr, p.y / dpr) as HTMLElement | null;
      return el?.closest<HTMLElement>("[data-dock-launch-path]") ?? null;
    };
    const offs = [
      listen<DragDropPayload>("tauri://drag-over", (e) => {
        setDropKey(target(e.payload?.position)?.dataset.dockDragKey ?? null);
      }, own),
      listen<DragDropPayload>("tauri://drag-leave", () => setDropKey(null), own),
      listen<DragDropPayload>("tauri://drag-drop", (e) => {
        const t = target(e.payload?.position);
        setDropKey(null);
        const files = e.payload?.paths ?? [];
        const appPath = t?.dataset.dockLaunchPath;
        if (!appPath || files.length === 0) return;
        invoke("open_files_with_app_cmd", { appPath, files }).catch(logFail("Dock", "open the dropped files"));
      }, own),
    ];
    return () => offs.forEach((u) => u.then((fn) => fn()));
  }, [fileDropOn]);
  return dropKey;
}
