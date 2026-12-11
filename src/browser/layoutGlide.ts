// A change to how Lens Browser is laid out (where the tabs go, the sidebar's side or width, density,
// tab style) glides from the old layout to the new one instead of jumping: the tabs slide from the
// left rail up to the top, the page area grows into the room they left. It uses the browser's own
// View Transitions (WebView2 has them); the named parts below morph, everything else cross-fades.
// Reduced motion (Windows' setting or Lens's own) and engines without them just switch.
import { flushSync } from "react-dom";

type Appearance = Record<string, unknown> | undefined;

/** The appearance fields that move things around (colour-only changes already ease on their own). */
const LAYOUT_KEYS = ["tabsLayout", "sidebar", "density", "tabStyle", "layout", "frame", "tabRow", "tabRowAbove"] as const;

export function layoutChanged(before: Appearance, after: Appearance): boolean {
  if (!before || !after) return false;
  return LAYOUT_KEYS.some((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
}

function motionReduced(): boolean {
  if (typeof window === "undefined") return true;
  if (document.documentElement.dataset.motion === "reduce") return true;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/** Runs `apply` (a React state update) as one gliding step when it can, at once when it can't. */
export function glideLayout(apply: () => void): void {
  const start = (document as Document & { startViewTransition?: (cb: () => void) => unknown }).startViewTransition;
  if (!start || motionReduced()) {
    apply();
    return;
  }
  start.call(document, () => flushSync(apply));
}
