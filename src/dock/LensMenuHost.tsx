// The one place the Dock reaches Magic (docs/brain/MODULES.md §5.4): the Lens section at the end of
// an app's right-click menu, and Alt+right-click straight to the Magic window. An edition without
// Magic swaps this file for one whose section draws nothing.
import React from "react";
import { magicOpenFor } from "../magic/contract";
import { LensSection, primeLensSection } from "../magic/LensSection";

/** The Lens section for a Dock app: its Lens rows under the Lens mark, in the Dock menu's row style. */
export function DockLensSection({ id, label, path, onClose }: { id: string; label: string; path: string | null; onClose: () => void }) {
  return <LensSection item={{ kind: "dockItem", id, label, path }} rowClass="dock-ctx-item" sepClass="dock-ctx-sep" onClose={onClose} />;
}

/** Alt+right-click a Dock app: its Magic window. */
export const openMagicForDockItem = (id: string, label: string, path: string | null) => magicOpenFor("dockItem", id, label, path);

/** Read Magic's settings before the first right-click, so the Dock's first menu opens at its full size. */
export const primeDockLens = () => void primeLensSection();
