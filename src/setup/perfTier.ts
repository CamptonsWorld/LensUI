// How hard setup works the machine (docs/plans/setup-everywhere.md). Two tiers, picked quietly:
//   "full": everything as designed.
//   "lite": the same look and the same motion (durations, easing, every transition), with the
//           costly parts trimmed where nobody sees "less": the faintest star layer goes, glass
//           blurs less, the live wallpaper preview draws at 20 fps and a lower resolution, and
//           nothing animates while setup isn't the window in front.
// Cheap signals at start (cores, memory, a software renderer, a big screen on few cores, a low
// battery) pick the first tier. Then real frame times are watched: if frames keep being missed,
// setup steps down to "lite" at the next page change (never mid-page, never back up). There is no
// notice and no setting; reduced motion is honoured as before. ?perf=lite|full forces a tier
// (Startup Lab, tests).
import { useEffect, useState, useSyncExternalStore } from "react";

export type PerfTier = "full" | "lite";

let tier: PerfTier = "full";
const subs = new Set<() => void>();
function setTier(t: PerfTier) {
  if (t === tier) return;
  tier = t;
  subs.forEach((f) => f());
}
/** The tier now, for components that adapt (the live wallpaper preview). */
export function useTier(): PerfTier {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => tier,
    () => tier,
  );
}

export function forcedTier(search = typeof location !== "undefined" ? location.search : ""): PerfTier | null {
  const v = new URLSearchParams(search).get("perf");
  return v === "lite" || v === "full" ? v : null;
}

/** What the machine says about itself, before anything is drawn. */
export interface MachineSignals {
  cores?: number;
  memoryGb?: number;
  renderer?: string;
  screenPixels?: number;
  lowBattery?: boolean;
}

export function tierFromSignals(s: MachineSignals): PerfTier {
  if (s.renderer && SOFTWARE.test(s.renderer)) return "lite";
  if (s.cores !== undefined && s.cores <= 2) return "lite";
  if (s.memoryGb !== undefined && s.memoryGb <= 2) return "lite";
  if (s.cores !== undefined && s.cores <= 4 && s.memoryGb !== undefined && s.memoryGb <= 4) return "lite";
  if (s.cores !== undefined && s.cores <= 4 && (s.screenPixels ?? 0) > 6_000_000) return "lite";
  if (s.lowBattery) return "lite";
  return "full";
}

function rendererName(): string {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return "software (no WebGL)";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return name;
  } catch {
    return "";
  }
}

const SOFTWARE = /swiftshader|llvmpipe|basic render|software|microsoft basic/i;
let software: boolean | null = null;
/** True when the GPU is software (SwiftShader, Microsoft Basic Render, no WebGL). Read once. */
export function softwareGpu(): boolean {
  if (forcedTier() === "lite" && new URLSearchParams(location.search).get("gpu") === "software") return true;
  return (software ??= typeof document !== "undefined" && SOFTWARE.test(rendererName()));
}

export function readSignals(): MachineSignals {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    cores: nav.hardwareConcurrency || undefined,
    memoryGb: nav.deviceMemory,
    renderer: rendererName(),
    screenPixels: Math.round(screen.width * screen.height * (devicePixelRatio || 1) ** 2),
  };
}

/** Frames missed (over ~2 frames at 60 Hz) in a window of frame gaps, as a share. */
export function missedShare(gaps: number[]): number {
  if (!gaps.length) return 0;
  return gaps.filter((g) => g > 34).length / gaps.length;
}
/** Steps down when over a quarter of at least 60 recent frames were missed. */
export const STEP_DOWN_SHARE = 0.25;

/**
 * Setup's tier, kept on `root` as data-perf (and data-idle while setup isn't the window in front).
 * `pageKey` changing is when a pending step down applies.
 */
export function useSetupTier(root: React.RefObject<HTMLElement | null>, pageKey: string): PerfTier {
  const now = useTier();
  const [pending, setPending] = useState(false);

  // First tier from the machine, once.
  useEffect(() => {
    const f = forcedTier();
    if (f) return setTier(f);
    let t = tierFromSignals(readSignals());
    setTier(t);
    const bat = (navigator as Navigator & { getBattery?: () => Promise<{ charging: boolean; level: number }> }).getBattery;
    bat?.call(navigator)
      .then((b) => {
        if (!b.charging && b.level < 0.2) setTier((t = "lite"));
      })
      // No battery reading (a desktop, or the API is off): the tier stays as the other signals say.
      .catch((e) => console.debug("Setup: no battery reading", e));
  }, []);

  // Watch real frames while setup is in front; ask for a step down when too many are missed.
  useEffect(() => {
    if (forcedTier() || now === "lite") return;
    let raf = 0;
    let last = 0;
    const gaps: number[] = [];
    const tick = (t: number) => {
      if (last && document.visibilityState === "visible" && document.hasFocus()) {
        gaps.push(t - last);
        if (gaps.length > 120) gaps.shift();
        if (gaps.length >= 60 && missedShare(gaps) > STEP_DOWN_SHARE) {
          setPending(true);
          return;
        }
      }
      last = t;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [now]);

  // A step down waits for the next page, so nothing changes under the person's eyes.
  useEffect(() => {
    if (pending) {
      setPending(false);
      setTier("lite");
    }
    // Only on page change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKey]);

  useEffect(() => {
    root.current?.setAttribute("data-perf", now);
  }, [root, now]);

  // Nothing animates while setup isn't the window in front (both tiers).
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const sync = () => el.toggleAttribute("data-idle", document.visibilityState !== "visible" || !document.hasFocus());
    sync();
    addEventListener("focus", sync);
    addEventListener("blur", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      removeEventListener("focus", sync);
      removeEventListener("blur", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [root]);

  return now;
}
