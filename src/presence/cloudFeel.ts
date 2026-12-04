// The Lens orb answers the pointer the way the website's hero words do (docs/site/js/site.js
// rainbowFlow): one rAF loop eases toward where the pointer is, quick to follow and slow to settle,
// so nothing ever jumps. Hovering any element that holds a `.lens-cloud` leans its colours toward
// the pointer (each blob by its own depth, --lc-k in lens-cloud.css) and lets it billow faster.
//
// Why JS and not a :hover rule: the old rule changed animation-duration on hover, which re-maps
// every blob's keyframe progress to the new duration, so the colours snapped to new spots each time
// the pointer crossed the edge (the "jitter"). playbackRate keeps each animation's current time, so
// easing it changes speed without moving anything.
//
// The website runs a generated copy, docs/site/js/cloudfeel.js: after editing this file run
// `bun tools/site/cloudfeel.ts` (src/__tests__/lens-cloud.test.ts fails while the copy is stale).

/** Most a blob leans, as a share of its own size, with the pointer at the orb's rim. */
export const LEAN = 16;
/** Playback rate while hovered (the resting cloud runs at 1). */
export const HOT_RATE = 1.8;
/** Seconds: follow the pointer quickly, settle back slowly (the hero words use 0.18 / 0.88). */
export const FOLLOW_S = 0.16;
export const SETTLE_S = 0.7;

interface Feel {
  cloud: HTMLElement;
  hot: boolean;
  tx: number;
  ty: number;
  x: number;
  y: number;
  rate: number;
}

/** Lens's rule (src/styles/global.css): data-motion forces it either way, else the OS setting. */
const motionOff = () => {
  const m = document.documentElement.dataset.motion;
  return m === "reduce" || (m !== "full" && matchMedia("(prefers-reduced-motion: reduce)").matches);
};

const ease = (from: number, to: number, dt: number, tau: number) => from + (to - from) * (1 - Math.exp(-dt / tau));

/** Installs once per page. `reduced` says whether motion is off right now. */
export function installCloudFeel(reduced: () => boolean = motionOff) {
  const w = window as Window & { __lensCloudFeel?: boolean };
  if (w.__lensCloudFeel) return;
  w.__lensCloudFeel = true;
  const live = new Map<HTMLElement, Feel>();
  let raf = 0;
  let last = 0;

  // The cloud under the pointer: inside it, beside it in the same parent, or anywhere in the
  // button or link that holds it (the website orb's bezel sits over the glass, not in it).
  const cloudAt = (t: EventTarget | null): HTMLElement | null => {
    if (!(t instanceof Element)) return null;
    const inside = t.closest(".lens-cloud");
    if (inside) return inside as HTMLElement;
    const host = t.closest("button, a, [role='button'], [data-cloud-host]");
    const found = host ? host.querySelector(".lens-cloud") : t.querySelector(":scope > .lens-cloud");
    return (found as HTMLElement | null) ?? null;
  };

  const tick = (now: number) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    for (const f of live.values()) {
      const tau = f.hot ? FOLLOW_S : SETTLE_S;
      f.x = ease(f.x, f.hot ? f.tx : 0, dt, tau);
      f.y = ease(f.y, f.hot ? f.ty : 0, dt, tau);
      f.rate = ease(f.rate, f.hot ? HOT_RATE : 1, dt, f.hot ? 0.3 : SETTLE_S);
      const done = !f.hot && Math.abs(f.x) < 0.002 && Math.abs(f.y) < 0.002 && Math.abs(f.rate - 1) < 0.005;
      if (done || !f.cloud.isConnected) {
        f.cloud.style.removeProperty("--lc-px");
        f.cloud.style.removeProperty("--lc-py");
        rate(f.cloud, 1);
        live.delete(f.cloud);
        continue;
      }
      f.cloud.style.setProperty("--lc-px", `${(f.x * LEAN).toFixed(2)}%`);
      f.cloud.style.setProperty("--lc-py", `${(f.y * LEAN).toFixed(2)}%`);
      rate(f.cloud, f.rate);
    }
    raf = live.size ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => {
    if (!raf && live.size) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  };

  let current: Feel | null = null;
  const release = () => {
    if (current) current.hot = false;
    current = null;
    wake();
  };
  document.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "touch" || reduced()) return release();
      const cloud = cloudAt(e.target);
      if (!cloud) return release();
      if (current && current.cloud !== cloud) release();
      let f = live.get(cloud);
      if (!f) live.set(cloud, (f = { cloud, hot: true, tx: 0, ty: 0, x: 0, y: 0, rate: 1 }));
      f.hot = true;
      current = f;
      const r = cloud.getBoundingClientRect();
      const half = Math.max(r.width, r.height, 1) / 2;
      let dx = (e.clientX - (r.left + r.width / 2)) / half;
      let dy = (e.clientY - (r.top + r.height / 2)) / half;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      f.tx = dx;
      f.ty = dy;
      wake();
    },
    { passive: true },
  );
  document.documentElement.addEventListener("pointerleave", release);
  window.addEventListener("blur", release);
}

function rate(cloud: HTMLElement, r: number) {
  for (const a of cloud.getAnimations?.({ subtree: true }) ?? []) if (a.playbackRate !== r) a.playbackRate = r;
}
