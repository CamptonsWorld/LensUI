// GENERATED from src/presence/cloudFeel.ts by tools/site/cloudfeel.ts. Edit the .ts, then rerun it.
export const LEAN = 16;
export const HOT_RATE = 1.8;
export const FOLLOW_S = 0.16;
export const SETTLE_S = 0.7;
const motionOff = () => {
  const m = document.documentElement.dataset.motion;
  return m === "reduce" || m !== "full" && matchMedia("(prefers-reduced-motion: reduce)").matches;
};
const ease = (from, to, dt, tau) => from + (to - from) * (1 - Math.exp(-dt / tau));
export function installCloudFeel(reduced = motionOff) {
  const w = window;
  if (w.__lensCloudFeel)
    return;
  w.__lensCloudFeel = true;
  const live = new Map;
  let raf = 0;
  let last = 0;
  const cloudAt = (t) => {
    if (!(t instanceof Element))
      return null;
    const inside = t.closest(".lens-cloud");
    if (inside)
      return inside;
    const host = t.closest("button, a, [role='button'], [data-cloud-host]");
    const found = host ? host.querySelector(".lens-cloud") : t.querySelector(":scope > .lens-cloud");
    return found ?? null;
  };
  const tick = (now) => {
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
  let current = null;
  const release = () => {
    if (current)
      current.hot = false;
    current = null;
    wake();
  };
  document.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" || reduced())
      return release();
    const cloud = cloudAt(e.target);
    if (!cloud)
      return release();
    if (current && current.cloud !== cloud)
      release();
    let f = live.get(cloud);
    if (!f)
      live.set(cloud, f = { cloud, hot: true, tx: 0, ty: 0, x: 0, y: 0, rate: 1 });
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
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", release);
  window.addEventListener("blur", release);
}
function rate(cloud, r) {
  for (const a of cloud.getAnimations?.({ subtree: true }) ?? [])
    if (a.playbackRate !== r)
      a.playbackRate = r;
}
