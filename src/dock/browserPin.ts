// Lens Browser's Dock pin (DESIGN.md §3.8): pinned by default so the browser is one click away
// after install, and added once to existing Docks by the config v6 migration
// (src-tauri/src/win_backup.rs). `launch_app_cmd` knows the "lens-surface:browser" path and opens
// Lens Browser. It is an ordinary pin: it can be moved or unpinned like any other.
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { quiet } from "../failsafe/calls";
import type { PinnedApp } from "../types/lens";

export const BROWSER_PIN_PATH = "lens-surface:browser";
export const BROWSER_PIN: PinnedApp = { id: "lens-browser", name: "Lens Browser", path: BROWSER_PIN_PATH, iconHint: null };

export const isBrowserPin = (path: string): boolean => path.trim().toLowerCase() === BROWSER_PIN_PATH;

/** Said when the Lens Browser window opens or closes, and nothing else (src-tauri/src/browser/host.rs
 *  EVT_OPEN): the Dock used to be sent every tab and bookmark for this one mark. */
export const BROWSER_OPEN_EVENT = "lens://browser/open";

/** Whether the Lens Browser window is open. */
export function useBrowserOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let told = false;
    const un = listen<boolean>(BROWSER_OPEN_EVENT, (e) => {
      told = true;
      setOpen(e.payload === true);
    });
    // Asked once the event is heard, so a window that opens in between isn't missed.
    void un
      .then(() => invoke<boolean>("browser_is_open"))
      .then((now) => { if (!told) setOpen(now === true); })
      .catch(quiet);
    return () => {
      void un.then((f) => f());
    };
  }, []);
  return open;
}
