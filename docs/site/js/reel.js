// "As it ships": a quiet reel of real Lens screens (tools/media/showcase.mjs). It moves on by itself
// only while it is on screen, the tab is visible and nobody is pointing at or focused inside it.
// Videos play only while their slide is showing and move on when they end. With reduced motion
// nothing moves on its own and videos show their first frame until you pick play.
import { reducedMotion } from "./site.js";

export function init(root) {
  const media = [...root.querySelectorAll(".rl-m")];
  const tabs = [...root.querySelectorAll(".rl-t")];
  const cap = root.querySelector(".rl-cap");
  const step = Number(root.dataset.step) || 5200;
  let at = 0, timer = 0, onScreen = false, held = false;

  const stopVideos = () => media.forEach((m) => { if (m.tagName === "VIDEO") { m.pause(); m.currentTime = 0; } });
  const running = () => onScreen && !held && !document.hidden && !reducedMotion();
  function schedule() {
    clearTimeout(timer);
    if (!running()) { stopVideos(); return; }
    const m = media[at];
    if (m.tagName === "VIDEO") {
      m.onended = () => show(at + 1);
      m.play().catch(() => { timer = setTimeout(() => show(at + 1), step); });
    } else timer = setTimeout(() => show(at + 1), step);
  }
  // Screens load as they come up, plus the next one, so the page pays for what it shows.
  const load = (m) => { if (m?.dataset.src) { m.src = m.dataset.src; delete m.dataset.src; } };
  function show(i, focus = false) {
    at = (i + media.length) % media.length;
    load(media[at]);
    load(media[(at + 1) % media.length]);
    stopVideos();
    media.forEach((m, k) => m.classList.toggle("on", k === at));
    tabs.forEach((t, k) => { t.setAttribute("aria-selected", String(k === at)); t.tabIndex = k === at ? 0 : -1; });
    if (focus) tabs[at].focus();
    cap.textContent = tabs[at].dataset.cap;
    const m = media[at];
    if (m.tagName === "VIDEO") m.controls = reducedMotion();
    schedule();
  }
  tabs.forEach((t, k) => t.addEventListener("click", () => show(k)));
  root.querySelector(".rl-tabs").addEventListener("keydown", (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); show(at + d, true); }
    if (e.key === "Home") { e.preventDefault(); show(0, true); }
    if (e.key === "End") { e.preventDefault(); show(media.length - 1, true); }
  });
  const hold = (v) => () => { held = v; schedule(); };
  root.addEventListener("pointerenter", hold(true));
  root.addEventListener("pointerleave", hold(false));
  root.addEventListener("focusin", hold(true));
  root.addEventListener("focusout", (e) => { if (!root.contains(e.relatedTarget)) hold(false)(); });
  document.addEventListener("visibilitychange", schedule);
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; schedule(); }, { threshold: 0.35 }).observe(root);
  show(0);
}
