// Closing Lens Studio closes its window (0.7.3 clean-PC check: hidden, Backdrop Lab kept drawing,
// 70-80% of a no-GPU PC, until Lens restarted). The next open builds it again, like the first.
// Anything that must finish first (a "Try 10 s" puts the old wallpaper back) registers here.
import { getCurrentWindow } from "@tauri-apps/api/window";
import { quiet } from "../ui/oops";

const beforeClose = new Set<() => unknown>();

/** Runs `fn` before the Studio window closes; returns the way to take it off again. */
export function onStudioClose(fn: () => unknown): () => void {
  beforeClose.add(fn);
  return () => {
    beforeClose.delete(fn);
  };
}

/** Hides the window at once, lets each hook finish, then closes it (its page and renderer go). */
export async function closeStudio(): Promise<void> {
  const w = getCurrentWindow();
  await w.hide().catch(quiet); // the close below does the same, a moment later
  await Promise.allSettled([...beforeClose].map((fn) => Promise.resolve().then(fn)));
  await w.close();
}
