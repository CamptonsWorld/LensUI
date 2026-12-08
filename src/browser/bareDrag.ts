// The bare space of a tab list moves the Lens Browser window like a title bar. The window API is
// loaded on first use, so the tab strip and pane don't pull it in at import time.
import type React from "react";
import { quiet } from "./oops";

/**
 * The bare space of a tab list moves the window like a title bar (2026-12-06, Campton: where there
 * are no tabs, grab and drag the whole window). Only a press on the list's own background counts:
 * `bare` says which elements are background (the list, its sections), so tabs, folders and keys
 * keep their own clicks and drags. A double-click there maximises or restores, as a title bar does.
 */
export function dragFromBare(bare: (el: Element) => boolean): Pick<React.DOMAttributes<HTMLElement>, "onPointerDown" | "onDoubleClick"> {
  return {
    onPointerDown(e) {
      if (e.button !== 0 || e.pointerType === "touch" || e.detail > 1 || !bare(e.target as Element)) return;
      try {
        void import("@tauri-apps/api/window").then((w) => w.getCurrentWindow().startDragging()).catch(quiet);
      } catch {
        // The parity harness has no Tauri window.
      }
    },
    onDoubleClick(e) {
      if (!bare(e.target as Element)) return;
      try {
        void import("@tauri-apps/api/window").then((w) => w.getCurrentWindow().toggleMaximize()).catch(quiet);
      } catch {
        // The parity harness has no Tauri window.
      }
    },
  };
}

/** Background parts of the pane's tab list and the tab strip: a press on these moves the window. */
export const BARE_TAB_SPACE = ".lb-scroll, .lb-tabs-zone, .lb-section, .lb-folders, .lb-strip, .lb-strip-tabs";
// An element Tauri already drags (data-tauri-drag-region) is left to Tauri, so a double-click
// doesn't maximise twice.
export const isBareTabSpace = (el: Element) => (el.matches?.(BARE_TAB_SPACE) ?? false) && !el.hasAttribute("data-tauri-drag-region");
