import { listen } from "./event";
const noop = async () => {};
/** The surface's real window label ("dock", "settings", ...), from the harness URL. The Dock page
 *  behaves differently on the main Dock ("dock") than on a Dock on another display. */
function harnessLabel(): string {
  try {
    const q = new URLSearchParams(location.search);
    return q.get("label") || q.get("surface") || "harness";
  } catch {
    return "harness";
  }
}
export function getCurrentWindow() {
  // `listen` on the window (events for this window) behaves like the global one in the harness.
  // It stands in the corner of its screen, so a place in the page is that place on the screen.
  const at = async () => ({ x: 0, y: 0 });
  return new Proxy({}, { get: (_t, k) => (k === "label" ? harnessLabel() : k === "onFocusChanged" ? async () => () => {} : k === "listen" ? listen : k === "outerPosition" ? at : noop) });
}
/** No display to measure in the harness. */
export const primaryMonitor = async () => null;
/** Sizes are plain records in the harness (src/snip/Record.tsx builds one). */
export class LogicalSize {
  constructor(public width: number, public height: number) {}
}
export class PhysicalSize {
  constructor(public width: number, public height: number) {}
}
