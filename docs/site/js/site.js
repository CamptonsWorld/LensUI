// Shared behaviour for every page: the header (glass once you scroll, the sliding nav indicator, the
// appearance popover for mode, accent, pack and motion, the Download button that appears once the
// hero's scrolls away, the mobile sheet), #hash highlighting and the Lens Guide orb. Preferences live in localStorage under "lens-site" (read before first paint by the
// inline script in each page's <head>, see tools/site/lib/layout.mjs).
import { installCloudFeel } from "./cloudfeel.js";
const root = document.documentElement;
const KEY = "lens-site";
const SITE = new URL("../", import.meta.url);
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; } };
const save = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} };
let prefs = load();

export const isLight = () => root.dataset.scheme === "light";
export const reducedMotion = () => root.dataset.motion === "reduce" || (root.dataset.motion !== "full" && matchMedia("(prefers-reduced-motion: reduce)").matches);
// Every Lens orb on the page (the Guide orb, the logo marks) leans toward the pointer and billows
// faster on hover, eased like the hero words below, so it never jumps (js/cloudfeel.js).
installCloudFeel(reducedMotion);

// ---- apply preferences -----------------------------------------------------------------------
const PACK_KEYS = ["--pack-bg", "--pack-card", "--pack-sunk", "--pack-hue", "--pack-link", "--fg-2", "--fg-3"];
function apply() {
  const sys = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  const mode = prefs.mode || "dark"; // dark until the visitor picks light (Campton, 2026-12-07); a saved "auto" still follows the system
  PACK_KEYS.forEach((k) => root.style.removeProperty(k));
  let scheme = mode === "auto" ? sys : mode;
  // A pack a visitor saved before the appearance popover was removed still applies. Saved data can
  // be old or hand-edited, so only the keys this page knows are read, and only as text.
  if (prefs.accent === "pack" && prefs.pack && typeof prefs.pack === "object") {
    if (prefs.pack.scheme === "light" || prefs.pack.scheme === "dark") scheme = prefs.pack.scheme;
    const vars = prefs.pack.vars && typeof prefs.pack.vars === "object" ? prefs.pack.vars : {};
    for (const k of PACK_KEYS) if (typeof vars[k] === "string") root.style.setProperty(k, vars[k]);
  }
  root.dataset.scheme = scheme;
  root.dataset.accent = prefs.accent || "rainbow";
  root.dataset.density = prefs.density || "comfortable";
  root.style.setProperty("--text-scale", String(prefs.size || 1));
  if (prefs.motion && prefs.motion !== "auto") root.dataset.motion = prefs.motion; else delete root.dataset.motion;
  renderNotch();
  window.dispatchEvent(new CustomEvent("site-theme"));
}
function set(patch) { prefs = { ...prefs, ...patch }; save(prefs); apply(); }
matchMedia("(prefers-color-scheme: light)").addEventListener?.("change", () => { if (prefs.mode === "auto") apply(); });

// ---- the light/dark switch (header, right) ------------------------------------------------------
// Just the switch: the old appearance popover (mode, accent, motion) was removed at Campton's request.
// Accent and pack choices a visitor saved earlier still apply; flipping the switch clears a pack.
const ICON = {
  light: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`,
  dark: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>`,
};
let notch;
function buildNotch() {
  notch = document.createElement("div");
  notch.className = "appear";
  notch.innerHTML = `<button class="mode-switch" type="button" role="switch" aria-checked="false" aria-label="Light mode"><span class="ms-track"><svg class="ms-i ms-i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg><svg class="ms-i ms-i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M2.5 12h2M19.5 12h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg><span class="ms-thumb"><svg class="ms-i ms-i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg><svg class="ms-i ms-i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M2.5 12h2M19.5 12h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg></span></span><span class="ms-lbl">Dark</span></button>`;
  (document.getElementById("theme-slot") ?? document.body).append(notch);
  notch.querySelector(".mode-switch").addEventListener("click", () => set({ mode: root.dataset.scheme === "light" ? "dark" : "light", ...(prefs.accent === "pack" ? { accent: "rainbow", pack: null } : {}) }));
}
function renderNotch() {
  if (!notch) return;
  const sw = notch.querySelector(".mode-switch"); const isLight = root.dataset.scheme === "light";
  sw.setAttribute("aria-checked", String(isLight)); sw.querySelector(".ms-lbl").textContent = isLight ? "Light" : "Dark";
}
buildNotch();
apply();

// ---- header: glass once scrolled, sliding nav indicator, Download on scroll, mobile sheet --------
const bar = document.getElementById("bar");
const nav = document.getElementById("site-nav");
const onScroll = () => bar?.classList.toggle("scrolled", scrollY > 8);
addEventListener("scroll", onScroll, { passive: true });
onScroll();
const ind = nav?.querySelector(".nav-ind");
const placeInd = (a, instant = false) => {
  if (!ind) return;
  if (!a) { ind.style.opacity = "0"; return; }
  const r = a.getBoundingClientRect(), n = nav.getBoundingClientRect();
  if (instant) ind.style.transition = "none";
  ind.style.opacity = "1";
  ind.style.transform = `translateX(${r.left - n.left}px)`;
  ind.style.width = `${r.width}px`;
  if (instant) { void ind.offsetWidth; ind.style.transition = ""; }
};
const current = () => nav?.querySelector('a[aria-current="page"]');
if (nav) {
  requestAnimationFrame(() => placeInd(current(), true));
  nav.addEventListener("pointerover", (e) => { const a = e.target.closest("a"); if (a && matchMedia("(min-width: 861px)").matches) placeInd(a); });
  nav.addEventListener("pointerleave", () => placeInd(current()));
  nav.addEventListener("focusin", (e) => { if (e.target.matches("a:focus-visible")) placeInd(e.target); });
  nav.addEventListener("focusout", () => placeInd(current()));
  addEventListener("resize", () => placeInd(current(), true));
  document.fonts?.ready.then(() => placeInd(current(), true));
}
// The header's Download shows once the hero's own button has scrolled away (always, on other pages).
const heroDl = document.querySelector(".hero [data-dl]");
if (heroDl) new IntersectionObserver(([e]) => document.body.classList.toggle("show-bar-dl", !e.isIntersecting), { rootMargin: "-60px 0px 0px 0px" }).observe(heroDl);
else document.body.classList.add("show-bar-dl");
const menuBtn = document.getElementById("menu-btn");
const setMenu = (o) => { nav.classList.toggle("open", o); menuBtn.setAttribute("aria-expanded", String(o)); document.body.classList.toggle("menu-open", o); };
menuBtn?.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
nav?.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
addEventListener("keydown", (e) => { if (e.key === "Escape" && nav?.classList.contains("open")) { setMenu(false); menuBtn.focus(); } });

// ---- highlight a section reached by #hash (the Guide's "Show me") ------------------------------
export function flash(id) {
  if (id.startsWith("scene/") || id.startsWith("tour/")) return true; // js/home.js opens the tour
  if (id === "features" && document.getElementById("sc-tabs")) {
    // The tours under the hero desk are the feature index.
    const tabs = document.getElementById("sc-tabs"), head = document.getElementById("bar")?.offsetHeight ?? 60;
    scrollTo({ top: scrollY + tabs.getBoundingClientRect().top - head - 8, behavior: reducedMotion() ? "auto" : "smooth" });
    tabs.querySelector("[role=tab]")?.focus({ preventScroll: true });
    return true;
  }
  const el = document.getElementById(id);
  if (!el) return false;
  el.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  return true;
}
if (location.hash) setTimeout(() => flash(decodeURIComponent(location.hash.slice(1))), 300);
addEventListener("hashchange", () => { if (location.hash === "#features") flash("features"); });

// ---- Guide, loaded on first use ----------------------------------------------------------------
let guide;
async function openGuide(q) { guide ??= await import(new URL("./guide.js", import.meta.url).href); guide.open(q); }
document.getElementById("guide-orb")?.addEventListener("click", () => (guide?.isOpen?.() ? guide.close() : openGuide()));
document.addEventListener("click", (e) => { const a = e.target.closest("[data-ask]"); if (a) { e.preventDefault(); openGuide(a.dataset.ask); } });
// The orb steps aside while a button scrolls under it (the dock demo's Next buttons at ~960 px),
// and comes back once the button has moved on. Checked once a frame at most, only on scroll/resize.
{
  const orb = document.getElementById("guide-orb");
  const PRESS = "button, a.btn, [role=button], [role=tab], input, select";
  let queued = false;
  const check = () => {
    queued = false;
    if (!orb || guide?.isOpen?.()) return orb?.classList.remove("tucked");
    // Where the orb sits when it isn't tucked: offset* ignore the tuck's translate, so it doesn't flicker.
    const o = { left: orb.offsetLeft, top: orb.offsetTop, right: orb.offsetLeft + orb.offsetWidth, bottom: orb.offsetTop + orb.offsetHeight, width: orb.offsetWidth, height: orb.offsetHeight };
    const pad = 6, hit = (b) => b.width && b.height && o.left - pad < b.right && b.left < o.right + pad && o.top - pad < b.bottom && b.top < o.bottom + pad;
    let under = false;
    for (const x of [o.left, o.left + o.width / 2, o.right]) for (const y of [o.top, o.top + o.height / 2, o.bottom]) {
      for (const el of document.elementsFromPoint(Math.min(x, innerWidth - 1), Math.min(y, innerHeight - 1))) {
        if (orb.contains(el)) continue;
        const b = el.closest(PRESS);
        if (b && !orb.contains(b) && hit(b.getBoundingClientRect())) { under = true; break; }
      }
      if (under) break;
    }
    orb.classList.toggle("tucked", under);
  };
  const soon = () => { if (!queued) { queued = true; requestAnimationFrame(check); } };
  addEventListener("scroll", soon, { passive: true });
  addEventListener("resize", soon);
  soon();
}
addEventListener("keydown", (e) => {
  if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement?.tagName ?? "") && !e.metaKey && !e.ctrlKey) { e.preventDefault(); openGuide(); }
});

// ---- The rainbow word flows with the pointer ------------------------------------------------------
// One position per word, eased toward a target every frame, so nothing ever snaps. At rest the
// target drifts slowly back and forth (the old CSS flow); while the pointer is over the hero the
// colours slide along with it, left to right, and when it leaves they glide back into the drift.
// Reduced motion keeps the CSS (first frame, still); off-screen words don't run.
function rainbowFlow() {
  const words = [...document.querySelectorAll(".lens-rainbow")];
  if (!words.length || matchMedia("(forced-colors: active), (prefers-contrast: more)").matches) return;
  const live = new Set();
  const state = new Map();
  let raf = 0, last = 0;
  const DRIFT_S = 16; // one sweep, like the old 16 s alternate animation
  const drift = (t) => 50 - 50 * Math.cos((Math.PI * t) / DRIFT_S); // 0 → 100 → 0, eased at the ends
  const tick = (now) => {
    const t = now / 1000, dt = last ? Math.min(0.1, t - last) : 0.016; last = t;
    for (const el of live) {
      const s = state.get(el);
      const target = s.ptr == null ? drift(t) : s.ptr;
      s.hold += ((s.ptr == null ? 0 : 1) - s.hold) * (1 - Math.exp(-dt / 0.6));
      const tau = 0.18 + (1 - s.hold) * 0.7; // quick to follow, slow to settle back
      s.p += (target - s.p) * (1 - Math.exp(-dt / tau));
      el.style.backgroundPosition = `0 0, ${s.p.toFixed(2)}% 50%`;
    }
    raf = live.size ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => { if (!raf && live.size) { last = 0; raf = requestAnimationFrame(tick); } };
  const io = new IntersectionObserver((es) => { for (const e of es) e.isIntersecting ? live.add(e.target) : live.delete(e.target); wake(); });
  const start = () => {
    if (reducedMotion()) return;
    for (const el of words) {
      if (state.has(el)) continue;
      const s = { p: drift(performance.now() / 1000), ptr: null, hold: 0 };
      state.set(el, s);
      el.classList.add("rb-live");
      const zone = el.closest(".hero, section, header") ?? el.parentElement;
      zone.addEventListener("pointermove", (e) => {
        if (e.pointerType === "touch") return;
        const r = el.getBoundingClientRect(), span = Math.max(r.width, 1);
        const x = Math.min(1, Math.max(0, (e.clientX - (r.left - span * 0.75)) / (span * 2.5)));
        s.ptr = 100 - x * 100; // colours travel with the pointer: right moves them right
      });
      zone.addEventListener("pointerleave", () => { s.ptr = null; });
      io.observe(el);
    }
  };
  const stop = () => {
    cancelAnimationFrame(raf); raf = 0; live.clear(); io.disconnect();
    for (const el of words) { el.classList.remove("rb-live"); el.style.backgroundPosition = ""; }
    state.clear();
  };
  start();
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => (reducedMotion() ? stop() : start()));
}
rainbowFlow();

// ---- Busy animated blocks stand still off screen -----------------------------------------------------
// The theme gallery and the mini demos run well over a hundred small CSS animations. Running, each
// one is its own compositor layer, so anything that repaints the page (dragging a window on a demo
// desk, say) re-layers all of them every frame. Off screen they stop (animation: none, not paused:
// a paused animation keeps its layer) and start again as they come back into view.
{
  const io = new IntersectionObserver((es) => { for (const e of es) e.target.classList.toggle("is-offscreen", !e.isIntersecting); }, { rootMargin: "0px" });
  document.querySelectorAll("[data-offscreen-still]").forEach((el) => io.observe(el));
}

// ---- Space backdrop: the one behind Lens's first-run tour (src/setup/Tour.tsx, Cosmos) --------------
// Same star maths, layers, nebula colours and timings, fixed behind every page. Three star layers drift
// and lean a few pixels toward the pointer, the nebula turns slowly, and a shooting star passes now and
// then. Still under reduced motion; stops while the tab is hidden.
{
  const stars = (count, seed, size, field = 1600) => {
    let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); const out = [];
    for (let i = 0; i < count; i++) {
      const x = Math.round(rnd() * field), y = Math.round(rnd() * field), a = (0.35 + rnd() * 0.65).toFixed(2);
      // Each star twice across, so wide screens are covered (the field is 1600 px).
      for (const dx of [0, field]) out.push(`${x + dx}px ${y}px 0 ${size}px rgb(var(--sx-star) / ${a})`);
    }
    return out.join(",");
  };
  if (!document.querySelector(".sx-cosmos")) {
    const el = document.createElement("div");
    el.className = "sx-cosmos"; el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<div class="sx-nebula"></div>${[0, 1, 2].map((i) => `<span class="sx-par sx-par-${i}"><i class="sx-stars sx-stars-${i}"></i></span>`).join("")}<i class="sx-shoot"></i><i class="sx-shoot sx-shoot-2"></i>`;
    [[110, 7, 0], [46, 31, 0.6], [16, 97, 1.1]].forEach(([n, seed, size], i) => el.querySelector(`.sx-stars-${i}`).style.setProperty("--sx-stars", stars(n, seed, size)));
    document.body.prepend(el);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      let frame = 0, x = 0, y = 0;
      // It moves only while the top of the page is in view. Further down it is a still picture: moving
      // stars behind every glass panel made the browser redraw the whole page each frame (measured:
      // half the frame rate on every section), and its drifting layers held large graphics memory.
      let live = false;
      const setLive = () => { const on = scrollY < innerHeight * 0.8 && !document.hidden; if (on !== live) { live = on; el.classList.toggle("is-live", on); if (!on) { el.style.removeProperty("--px"); el.style.removeProperty("--py"); } } };
      addEventListener("scroll", setLive, { passive: true }); addEventListener("resize", setLive); document.addEventListener("visibilitychange", setLive); setLive();
      addEventListener("pointermove", (e) => { if (!live) return; x = e.clientX / Math.max(1, innerWidth) - 0.5; y = e.clientY / Math.max(1, innerHeight) - 0.5; if (!frame) frame = requestAnimationFrame(() => { frame = 0; el.style.setProperty("--px", x.toFixed(3)); el.style.setProperty("--py", y.toFixed(3)); }); }, { passive: true });
      document.addEventListener("visibilitychange", () => el.classList.toggle("is-paused", document.hidden));
    }
  }
}

// ---- The hero lens looks toward the pointer: Setup's Welcome (src/setup/useWelcomeTilt.ts) -----------
// Same maths and amounts as the app: the pointer's place goes to the hero as --tilt-x and --tilt-y
// (-1 to 1, eased each frame); the lens moves and tilts most, the words a third as much, and the lens's
// highlight slides the same way. Mouse or pen only; still under reduced motion; eases back to rest when
// the pointer leaves the page.
{
  const el = document.querySelector(".hero-copy");
  const mark = el?.querySelector(".hero-mark");
  if (el && mark && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    let tx = 0, ty = 0, x = 0, y = 0, frame = 0;
    const tick = () => {
      x += (tx - x) * 0.12; y += (ty - y) * 0.12;
      el.style.setProperty("--tilt-x", x.toFixed(4)); el.style.setProperty("--tilt-y", y.toFixed(4));
      mark.lookAt?.(x, y);
      frame = Math.abs(tx - x) + Math.abs(ty - y) > 0.0005 ? requestAnimationFrame(tick) : 0;
    };
    const kick = () => { if (!frame) frame = requestAnimationFrame(tick); };
    // Aim from the lens itself, so it turns to face the pointer from wherever it sits on the page.
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const r = mark.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200) { tx = 0; ty = 0; kick(); return; }
      tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (innerWidth / 2)));
      ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (innerHeight / 2)));
      kick();
    }, { passive: true });
    const rest = () => { tx = 0; ty = 0; kick(); };
    document.documentElement.addEventListener("pointerleave", rest);
    addEventListener("blur", rest);
  }
}

// ---- Support popout: the header's Support pill and any [data-support-open] open one bubble ------------
// Without script (or without <dialog>) the same controls are plain links to support.html.
{
  const pop = document.getElementById("sp-pop");
  if (pop?.showModal) {
    const close = () => { if (!pop.open) return; pop.classList.add("is-out"); setTimeout(() => { pop.classList.remove("is-out"); pop.close(); }, reducedMotion() ? 0 : 160); };
    document.addEventListener("click", (e) => {
      const t = e.target instanceof Element ? e.target : null;
      const opener = t?.closest("[data-support-open]");
      if (opener && !e.metaKey && !e.ctrlKey && !e.shiftKey && opener.getAttribute("aria-current") !== "page") { e.preventDefault(); if (!pop.open) pop.showModal(); return; }
      if (t?.closest("[data-support-close]") || t === pop) close();
    });
    pop.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  }
}
