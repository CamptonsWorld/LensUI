import { useEffect, useState } from "react";

/** A hidden window gets no animation frames, so the wait ends on a timer too. */
const FALLBACK_MS = 300;

/**
 * Runs `run` once the frame after this call has been painted (or after a short wait in a window
 * that is not being drawn). Returns a cancel. For work a window needs soon but not in its first
 * frame: loading code for parts that are not on screen yet.
 */
export function afterFirstPaint(run: () => void): () => void {
  let done = false;
  let raf = 0;
  let inner = 0;
  const go = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    window.clearTimeout(inner);
    window.clearTimeout(fallback);
    run();
  };
  const fallback = window.setTimeout(go, FALLBACK_MS);
  // The frame callback runs before that frame is painted; the timer inside it runs after.
  raf = requestAnimationFrame(() => {
    inner = window.setTimeout(go, 0);
  });
  return () => {
    done = true;
    cancelAnimationFrame(raf);
    window.clearTimeout(inner);
    window.clearTimeout(fallback);
  };
}

/** False for the first frame, true from then on: mount the parts that can wait behind it. */
export function useAfterFirstPaint(): boolean {
  const [painted, setPainted] = useState(false);
  useEffect(() => afterFirstPaint(() => setPainted(true)), []);
  return painted;
}
