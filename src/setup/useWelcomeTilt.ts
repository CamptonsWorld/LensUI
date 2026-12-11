// Setup's Welcome leans toward the mouse: the Lens orb follows the pointer a little and tilts, and
// the words move with it on a smaller step, so the page has depth. The pointer's place goes to the
// page as --tilt-x and --tilt-y (-1 to 1, eased each frame); tour.css turns them into movement.
// Only a mouse or pen moves it; with reduced motion (Windows' setting or Lens's own) it stays still.
// It eases back to rest when the pointer leaves the window.
import { useEffect, type RefObject } from "react";

function stillPlease(): boolean {
  if (document.documentElement.dataset.motion === "reduce") return true;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export function useWelcomeTilt(ref: RefObject<HTMLElement | null>, on: boolean): void {
  useEffect(() => {
    const el = ref.current;
    if (!on || !el || stillPlease()) return;
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let frame = 0;
    const tick = () => {
      // Ease toward the target; stop asking for frames once it has arrived.
      x += (tx - x) * 0.12;
      y += (ty - y) * 0.12;
      el.style.setProperty("--tilt-x", x.toFixed(4));
      el.style.setProperty("--tilt-y", y.toFixed(4));
      frame = Math.abs(tx - x) + Math.abs(ty - y) > 0.0005 ? requestAnimationFrame(tick) : 0;
    };
    const kick = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      tx = Math.max(-1, Math.min(1, (e.clientX / window.innerWidth) * 2 - 1));
      ty = Math.max(-1, Math.min(1, (e.clientY / window.innerHeight) * 2 - 1));
      kick();
    };
    const rest = () => {
      tx = 0;
      ty = 0;
      kick();
    };
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", rest);
    window.addEventListener("blur", rest);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", rest);
      window.removeEventListener("blur", rest);
      if (frame) cancelAnimationFrame(frame);
      el.style.removeProperty("--tilt-x");
      el.style.removeProperty("--tilt-y");
    };
  }, [ref, on]);
}
