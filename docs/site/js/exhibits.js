// The home page's exhibits: each one is a real Lens surface (a frame from live/app/, the same
// components the app ships) shown at its true size and scaled to fit, loaded when it comes near the
// screen. Each plays three steps slowly, on repeat (see loop): it holds while pointed at or focused, has
// a Pause button, and stays still with reduced motion. The magic right-click exhibit lays the real magic
// window over a real Lens Browser; the visitor can right-click the page instead.
import { reducedMotion, isLight } from "./site.js";
import { appUrl, createDesk, getPacks } from "./desk.js";

const preset = () => (isLight() ? "alabaster-daylight" : "obsidian");
const near = (el, f, margin = "400px") => new IntersectionObserver(([e], ob) => { if (e.isIntersecting) { ob.disconnect(); f(el); } }, { rootMargin: margin }).observe(el);

/** A stage holds frames at design size (data-w × data-h) and scales them to its width. */
function stage(el) {
  const W = +el.dataset.w, H = +el.dataset.h;
  const inner = document.createElement("div");
  inner.className = "xstage-in";
  inner.style.width = `${W}px`; inner.style.height = `${H}px`;
  inner.append(...el.childNodes);
  el.append(inner);
  // A stage that is hidden (display: none) measures 0 wide: it keeps its last size instead of going to
  // 0 px tall, or it would open at 0 and grow a frame later, a jump for everything below it.
  const fit = () => { if (!el.clientWidth) return; const k = el.clientWidth / W; inner.style.transform = `scale(${k})`; el.style.height = `${Math.round(H * k)}px`; el._k = k; };
  new ResizeObserver(fit).observe(el);
  fit();
  return { W, H, inner };
}
/** Scrolling inside a live surface stays inside it: a wheel that nothing in the surface can take (a list
 *  at its end, a part that doesn't scroll) is dropped instead of scrolling the page around it. */
function keepWheel(f) {
  let d;
  try { d = f.contentDocument; } catch { return; }
  if (!d || d._keepWheel) return;
  d._keepWheel = true;
  const w = d.defaultView;
  d.documentElement.style.overscrollBehavior = "contain";
  d.addEventListener("wheel", (e) => {
    const dy = e.deltaY, dx = e.deltaX;
    for (let el = e.target instanceof w.Element ? e.target : null; el; el = el.parentElement) {
      const cs = w.getComputedStyle(el);
      if (dy && /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1 && (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1)) return;
      if (dx && /(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1 && (dx < 0 ? el.scrollLeft > 0 : el.scrollLeft + el.clientWidth < el.scrollWidth - 1)) return;
    }
    e.preventDefault();
  }, { passive: false });
}
/** Mounts the real surface in a holder. Returns the frame. */
function mount(holder, src = holder.dataset.xf) {
  let f = holder.querySelector("iframe");
  if (!f) {
    f = document.createElement("iframe");
    f.title = holder.getAttribute("aria-label") ?? "Lens (live)";
    f.tabIndex = holder.getAttribute("aria-hidden") === "true" ? -1 : 0;
    f.addEventListener("load", () => keepWheel(f));
    holder.append(f);
  }
  if (holder._src !== src) { holder._src = src; holder.classList.remove("is-ready"); f.src = appUrl(src, preset()); }
  return f;
}
const frames = new Map(); // contentWindow → holder
addEventListener("message", (e) => {
  if (e.origin !== location.origin || e.data?.lens !== "win") return;
  const holder = [...document.querySelectorAll(".xf")].find((h) => h.querySelector("iframe")?.contentWindow === e.source);
  if (!holder) return;
  if (e.data.a === "ready") { holder.classList.add("is-ready"); holder.dispatchEvent(new CustomEvent("xf-ready")); }
  else holder.dispatchEvent(new CustomEvent("xf-msg", { detail: e.data }));
});
void frames;

/**
 * The calm loop under an exhibit: three steps, each held ~5 s, on repeat. It waits until the exhibit is
 * on screen, holds while the pointer or focus is inside, and stops on Pause (or for good once the visitor
 * takes over, e.g. by right-clicking). With reduced motion it shows step one, still.
 */
export const STEP_MS = 5200;
function loop(ex, n, onStep, caps = [], labels = [], ms = STEP_MS, { hover = true } = {}) {
  const cap = ex.querySelector(".xcap-t") ?? ex.querySelector(".xcap"), dots = [...ex.querySelectorAll(".xdots i")], pause = ex.querySelector("[data-xpause]");
  const capK = ex.querySelector(".xcap-k"), capL = ex.querySelector(".xcap-l"), strip = ex.querySelector(".xcap");
  let i = 0, timer = 0, seen = false, held = false, paused = false, taken = false, busy = false;
  const show = (k) => {
    i = (k + n) % n;
    dots.forEach((d, j) => d.classList.toggle("on", j === i));
    if (cap && caps[i] != null) {
      const put = () => { cap.textContent = caps[i]; if (capK) capK.textContent = `${i + 1} of ${n}`; if (capL && labels[i] != null) capL.textContent = labels[i]; };
      if (reducedMotion()) put();
      else { strip.classList.add("is-fade"); setTimeout(() => { put(); strip.classList.remove("is-fade"); }, 260); }
    }
    // A step that returns a promise holds the clock until its action has played (slow machines).
    busy = false;
    const r = onStep(i);
    if (r?.then) { busy = true; const me = i; r.finally(() => { if (i === me) { busy = false; run(); } }); }
  };
  // While a desk window is being dragged (html.is-calm) the loop waits, so the drag gets the frames.
  const run = () => { clearTimeout(timer); if (seen && !held && !paused && !taken && !busy && !reducedMotion()) timer = setTimeout(() => { if (!document.documentElement.classList.contains("is-calm")) show(i + 1); run(); }, typeof ms === "function" ? ms(i) : ms); };
  const hold = (on) => { held = on; run(); };
  // A pointer resting on a story exhibit (hover: false) must not freeze it: only Pause stops it.
  if (hover) {
    ex.addEventListener("pointerenter", () => hold(true));
    ex.addEventListener("pointerleave", () => hold(false));
    ex.addEventListener("focusin", () => hold(true));
    ex.addEventListener("focusout", (e) => { if (!ex.contains(e.relatedTarget)) hold(false); });
  }
  pause?.addEventListener("click", () => {
    paused = !paused; taken = false;
    pause.setAttribute("aria-pressed", String(paused));
    const sr = pause.querySelector(".sr"); if (sr) sr.textContent = sr.textContent.replace(/^(Pause|Play)/, paused ? "Play" : "Pause");
    run();
  });
  // The first step starts when the exhibit is first on screen (not merely near), so nothing off screen
  // loads windows or plays while the visitor is busy elsewhere on the page.
  let started = false;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !started) { started = true; show(0); } run(); }, { threshold: 0.35 }).observe(ex);
  return ex._xloop = { show: (k) => { started = true; show(k); run(); }, take: () => { taken = true; clearTimeout(timer); }, get index() { return i; }, get playing() { return seen && !held && !paused && !taken && !reducedMotion(); } };
}
const data = (ex) => { try { return JSON.parse(ex.querySelector(".xdata")?.textContent ?? "[]"); } catch { return []; } };

// ---- Magic Mouse: hold for Magic at the pointer; hold, then drag, to grab an area ---------------------
// The page is the real Lens Browser and the window is the real Magic window (src/magic); the pointer is
// the Lens cloud, with a ring that fills while the button is held (the hold time, ~400 ms in Lens).
function magic(ex) {
  const st = stage(ex.querySelector(".xstage"));
  const target = ex.querySelector(".mx-target"), menu = ex.querySelector(".mx-menu"), menuHolder = menu.querySelector(".xf");
  const dim = ex.querySelector(".mx-dim"), ptr = ex.querySelector(".mm-ptr"), grab = ex.querySelector(".mm-grab");
  const spotlight = (x, y) => { dim.style.setProperty("--x", `${Math.round(x)}px`); dim.style.setProperty("--y", `${Math.round(y)}px`); dim.hidden = false; };
  const place = (x, y) => { const mx = Math.max(8, Math.min(x, st.W - 368)), my = Math.max(8, Math.min(y, st.H - 448)); menu.style.transform = `translate3d(${mx}px, ${my}px, 0)`; };
  let gen = 0;
  const wait = (ms, g) => new Promise((r) => setTimeout(() => r(g === gen), reducedMotion() ? 0 : ms));
  const moveTo = (x, y, ms = 700) => { ptr.style.transition = reducedMotion() ? "none" : `transform ${ms}ms var(--lens-ease-out)`; ptr.style.transform = `translate3d(${x}px, ${y}px, 0)`; };
  const hold = (on) => ptr.classList.toggle("is-held", on);
  const openMenu = (scene, x, y, extra = "") => {
    mount(menuHolder, `magic.html?scene=${scene}&drag=0&magic=0${extra}`);
    place(x + 6, y + 6);
    menu.hidden = false;
    if (!reducedMotion()) menu.animate([{ opacity: 0, transform: `${menu.style.transform} scale(.96)` }, { opacity: 1, transform: menu.style.transform }], { duration: 180, easing: "cubic-bezier(.22,1,.36,1)" });
  };
  const box = (a, b) => { const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]); Object.assign(grab.style, { transform: `translate3d(${x}px, ${y}px, 0)`, width: `${Math.abs(a[0] - b[0])}px`, height: `${Math.abs(a[1] - b[1])}px` }); };
  const A = [300, 150], B = [720, 420], LINK = [470, 150];
  // The real Snip studio sits in its own frame over the page, shown when the grab lands (both stay
  // loaded, so the loop never reloads a frame).
  const snipH = Object.assign(document.createElement("div"), { className: "xf mx-target mx-snip" });
  // It opens on exactly what was under the selection: media/snip-grab.webp is that part of the same page,
  // shot by tools/site/shoot-snip-grab.mjs from these A/B numbers (keep the two in step).
  Object.assign(snipH.dataset, { xf: `snip.html?scene=studio&img=${encodeURIComponent(new URL("media/snip-grab.webp", document.baseURI).href)}&w=${B[0] - A[0]}&h=${B[1] - A[1]}&title=${encodeURIComponent("Harbor & Vine · Tables — Lens Browser")}`, marker: ".snip-root" });
  snipH.setAttribute("role", "img"); snipH.setAttribute("aria-label", "Lens Snip, the real app, with the grabbed area and its actions");
  snipH.hidden = true;
  target.after(snipH);
  mount(target);
  async function step(id) {
    const g = ++gen;
    menu.hidden = true; dim.hidden = true; hold(false); grab.hidden = true; grab.classList.remove("is-done"); ptr.hidden = false;
    snipH.hidden = id !== "grab";
    if (id === "grab") mount(snipH);
    if (id === "hold") {
      moveTo(LINK[0] - 160, LINK[1] + 140, 0); if (!(await wait(60, g))) return;
      moveTo(...LINK); if (!(await wait(800, g))) return;
      hold(true); if (!(await wait(650, g))) return;
      hold(false); spotlight(...LINK); openMenu("link", ...LINK);
    } else if (id === "drag") {
      moveTo(A[0] - 60, A[1] - 40, 0); if (!(await wait(60, g))) return;
      moveTo(...A); if (!(await wait(700, g))) return;
      hold(true); if (!(await wait(650, g))) return;
      grab.hidden = false; box(A, A);
      if (reducedMotion()) { box(A, B); moveTo(...B, 0); return; }
      const t0 = performance.now(), D = 1400;
      const tick = (t) => { if (g !== gen) return; const k = Math.min(1, (t - t0) / D), e = 1 - (1 - k) ** 3; const p = [A[0] + (B[0] - A[0]) * e, A[1] + (B[1] - A[1]) * e]; box(A, p); ptr.style.transition = "none"; ptr.style.transform = `translate3d(${p[0]}px, ${p[1]}px, 0)`; if (k < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    } else {
      // Let go: the grabbed area opens in the real Snip studio, with its actions.
      ptr.hidden = true;
    }
  }
  const st3 = data(ex);
  loop(ex, st3.length || 3, (k) => step(st3[k]?.[0] ?? "hold"), st3.map((x) => x[2]), st3.map((x) => x[1]), 6400);
}

// ---- agentic desktop: a spoken command, then the Lens cursor works a real desk on its own ------------------
// The desk is the real one (js/desk.js: real dock, top bar and windows); the cursor is the real "Lens at
// work" presence (src/presence, live/app/presence.html) and the voice card is the real VoiceHud
// (live/app/voice.html). Four steps, slow enough to follow by eye: you say it; Lens opens Lens Browser from
// the dock and types the search; it reads the results and picks a place; the booking waits on the real
// approval card. Each ring is drawn from the real element's measured rect (inside its same-origin frame),
// once it has laid out, and follows it while it moves (the page scrolling, the card settling).
function agent(ex) {
  ex.querySelectorAll(".ag-card .xstage").forEach((x) => stage(x));
  const host = ex.querySelector("#agent-desk"), card = ex.querySelector(".ag-card"), cardH = card.querySelector(".xf");
  const plan = [...ex.querySelectorAll(".ag-plan li")];
  const desk = createDesk(host, { label: "Say it. Lens does it: a live Lens desktop", layout: [], ratio: 0.6, mobileRatio: 1, hint: false, minDesktop: 600, designW: 1040 });
  getPacks().then((ps) => desk.setPack(ps.find((p) => p.id === (isLight() ? "alabaster-daylight" : "obsidian"))));
  // The cursor and the voice card float over the whole desk, in desk px.
  // A layer's messages wait until its real surface has mounted (it says so with {lens:"win", a:"ready"}).
  const layer = (src, title) => {
    const f = document.createElement("iframe"); f.className = "ag-layer"; f.title = title; f.tabIndex = -1; f.setAttribute("aria-hidden", "true");
    f._q = []; f._ready = false;
    addEventListener("message", (e) => { if (e.source === f.contentWindow && e.data?.lens === "win" && e.data.a === "ready" && !f._ready) { f._ready = true; f._q.splice(0).forEach((m) => f.contentWindow.postMessage(m, location.origin)); } });
    f._src = appUrl(src, preset()); desk.canvas.append(f); return f;
  };
  // The layers load with the first step (when the exhibit is on screen), not when it comes near.
  // Warm the cache for the surfaces later steps open (Lens Browser, the OK card), so they appear quickly.
  let warmed = false;
  const warm = () => { if (warmed) return; warmed = true; for (const n of ["browser", "approval"]) document.head.append(Object.assign(document.createElement("link"), { rel: "modulepreload", href: new URL(`live/app/${n}.js`, document.baseURI).href })); };
  const wake = () => { warm(); for (const f of [cursor, voice]) if (!f.src) f.src = f._src; };
  const cursor = layer("presence.html", "The Lens cursor (live)"), voice = layer("voice.html", "Lens voice (live)");
  const post = (f, m) => { if (!f._ready) { if (m.lens === "clear") f._q.length = 0; else f._q.push(m); return; } try { f.contentWindow?.postMessage(m, location.origin); } catch { /* gone */ } };
  const mark = (done, now) => plan.forEach((li, k) => { li.classList.toggle("is-done", done.includes(k)); li.classList.toggle("is-now", now.includes(k)); });
  const still = () => reducedMotion();
  let at = [desk.W * 0.5, desk.H * 0.42], gen = 0, follow = null;
  const wait = (ms, g) => new Promise((r) => setTimeout(() => r(g === gen), still() ? 0 : ms));
  const frameWait = () => new Promise((r) => requestAnimationFrame(() => r()));

  // ---- measuring: an element's rect in desk px, wherever it lives -------------------------------------
  // Works through the canvas scale, a window's own transform (it may still be settling) and the frame:
  // page px per frame px is the frame's drawn width over its layout width.
  const deskRect = (el, frame) => {
    if (!el?.isConnected) return null;
    const cv = desk.canvas.getBoundingClientRect(), k = cv.width / desk.W || 1;
    const r = el.getBoundingClientRect();
    if (!r.width) return null;
    if (!frame) return { x: (r.left - cv.left) / k, y: (r.top - cv.top) / k, w: r.width / k, h: r.height / k };
    const fr = frame.getBoundingClientRect(), s = frame.offsetWidth ? fr.width / frame.offsetWidth : 1;
    if (!fr.width) return null;
    return { x: (fr.left - cv.left + (frame.clientLeft + r.left) * s) / k, y: (fr.top - cv.top + (frame.clientTop + r.top) * s) / k, w: (r.width * s) / k, h: (r.height * s) / k };
  };
  const same = (a, b) => !!(a && b) && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5;
  /** A target: finds the element afresh each time (pages re-render) and measures it. */
  const inApp = (app, sel) => () => { const w = desk.byApp(app); return w ? deskRect(desk.doc(app)?.querySelector(sel), w.frame) : null; };
  const dockItem = (name) => { try { return [...desk.frame.contentDocument.querySelectorAll(".dock-item[aria-label]")].find((b) => b.getAttribute("aria-label").startsWith(name)) ?? null; } catch { return null; } };
  const inDock = (name) => () => deskRect(dockItem(name), desk.frame);
  /** Resolves with the target's rect once it has stopped moving for a few frames (or after `max` ms). */
  async function settled(target, g, max = 2500) {
    const t0 = performance.now(); let last = null, calm = 0;
    while (g === gen) {
      const r = target();
      if (r && same(r, last)) { if (++calm >= 4) return r; } else calm = 0;
      if (r && still()) return r;
      last = r;
      if (performance.now() - t0 > max) return r;
      await frameWait();
    }
    return null;
  }
  /** Keeps the ring on a target that moves: re-measured every frame, sent only when it changed. */
  function track(target, g, first) {
    let last = first;
    follow = g;
    const tick = () => {
      if (follow !== g || g !== gen) return;
      const r = target();
      if (r && !same(r, last)) { last = r; at = [r.x + r.w / 2, r.y + r.h / 2]; post(cursor, { lens: "track", target: r }); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  /** Glides the Lens cursor to a target (eased, over `ms`) and keeps its ring there. */
  async function go(target, g, kind, label, { ms = 1100, captions = true } = {}) {
    const r = await settled(target, g);
    if (!r || g !== gen) return null;
    post(cursor, { lens: "go", from: at, target: r, kind, label, actor: "Lens", index: 1, total: null, ms, captions });
    at = [r.x + r.w / 2, r.y + r.h / 2];
    track(target, g, r);
    return r;
  }
  const ready = (app, g) => new Promise((res) => { const t0 = Date.now(); const chk = () => { if (g !== gen) return res(false); const w = desk.byApp(app); if (w?.ready || Date.now() - t0 > 8000) return res(true); setTimeout(chk, 100); }; chk(); });

  // ---- the browser window: big, and shown only once the real page inside has painted -----------------
  const roomy = () => ({ x: Math.round(desk.W * 0.04), y: desk.TOP + 12, w: Math.round(desk.W * 0.92), h: desk.H - desk.TOP - 104 });
  /** Opens (or re-scenes) Lens Browser. A new window stays invisible until its page is ready, then grows in. */
  async function browser(sceneId, g) {
    const src = `browser.html?site=1&scene=${sceneId}`;
    let w = desk.byApp("browser");
    const fresh = !w;
    if (fresh) {
      w = desk.open("browser", [0.04, 0]);
      if (!w) return null;
      w.el.getAnimations().forEach((a) => a.cancel());
      w.el.style.opacity = "0";
    }
    desk.setRect(w, roomy(), { animate: false });
    if (w.src !== src) desk.scene("browser", src, { keep: !fresh });
    if (!(await ready("browser", g))) return null;
    await settled(inApp("browser", sceneId === "home" ? ".lb-newtab-search" : "[data-book]"), g, 1500);
    if (g !== gen) return null;
    if (w.el.style.opacity === "0") {
      w.el.style.opacity = "";
      if (!still()) await w.el.animate([{ opacity: 0, transform: `translate3d(${w.x}px, ${w.y + 18}px, 0) scale(.97)` }, { opacity: 1, transform: `translate3d(${w.x}px, ${w.y}px, 0)` }], { duration: 460, easing: "cubic-bezier(.22,1,.36,1)" }).finished.catch(() => {});
    }
    return g === gen ? w : null;
  }
  async function showCard(g) {
    mount(cardH);
    card.hidden = false;
    if (!still()) card.animate([{ opacity: 0, transform: "translateY(14px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" });
    const t0 = Date.now();
    while (g === gen && !cardH.classList.contains("is-ready") && Date.now() - t0 < 6000) await wait(100, g);
    return g === gen;
  }

  async function step(k) {
    const g = ++gen;
    follow = null;
    wake();
    card.hidden = true;
    mark([...Array(k).keys()], [k]);
    if (k === 0) {
      // You say it: music playing on the desk, and the voice card hears the words as you say them.
      for (const w of [...desk.wins.values()]) if (w.app !== "music") desk.close(w.id);
      if (!desk.byApp("music")) {
        const m = desk.open("music", [0.2, 0.06]);
        if (m) desk.setRect(m, { x: Math.round(desk.W * 0.5 - 340), y: desk.TOP + 36, w: 680, h: 420 }, { animate: false });
      }
      post(cursor, { lens: "clear" });
      at = [desk.W * 0.5, desk.H * 0.42];
      post(voice, { lens: "clear" });
      post(voice, { lens: "say", text: "Lens, book Friday dinner for four" });
      await wait(2200, g);
    } else if (k === 1) {
      // Lens opens Lens Browser from the dock, then types the search at a person's pace.
      post(voice, { lens: "clear" });
      if (desk.byApp("browser")) { desk.close(desk.byApp("browser").id); post(cursor, { lens: "clear" }); }
      if (!(await wait(400, g))) return;
      if (!(await go(inDock("Lens Browser"), g, "click", "Open Lens Browser", { ms: 1300, captions: false }))) return;
      if (!(await wait(1500, g))) return;
      dockItem("Lens Browser")?.click();
      if (!(await browser("home", g))) return;
      if (!(await wait(500, g))) return;
      if (!(await go(inApp("browser", ".lb-newtab-search"), g, "type", "Type the search", { ms: 1100 }))) return;
      if (!(await wait(1300, g))) return;
      const input = desk.doc("browser")?.querySelector(".lb-newtab-search input"), q = "dinner for 4 near me, Friday 8 pm";
      if (input) {
        input.focus({ preventScroll: true });
        for (let c = 1; c <= q.length; c++) { input.value = q.slice(0, c); if (!(await wait(q[c - 1] === " " ? 110 : 62 + ((c * 37) % 40), g))) return; }
      }
      await wait(700, g);
    } else if (k === 2) {
      // It reads the results: the page scrolls to the places and the ring rides along on Harbor & Vine.
      post(voice, { lens: "clear" });
      post(cursor, { lens: "clear" });
      if (!(await browser("frame", g))) return;
      if (!(await wait(700, g))) return;
      if (!(await go(inApp("browser", "[data-place]"), g, "click", "Pick Harbor & Vine", { ms: 1200 }))) return;
      const doc = desk.doc("browser"), page = doc?.querySelector(".tp"), pick = doc?.querySelector("[data-place]");
      if (page && pick) page.scrollTo({ top: pick.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop - 56, behavior: still() ? "auto" : "smooth" });
      await wait(1800, g);
    } else {
      // The booking waits: Lens goes to Complete reservation, and the real "Needs your OK" card asks you.
      post(voice, { lens: "clear" });
      if (!desk.byApp("browser")?.src.includes("scene=frame")) { post(cursor, { lens: "clear" }); if (!(await browser("frame", g))) return; }
      if (!(await go(inApp("browser", "[data-book]"), g, "click", "Book", { ms: 1100 }))) return;
      if (!(await wait(1500, g))) return;
      if (!(await showCard(g))) return;
      if (!(await wait(250, g))) return;
      // The ring goes round the card itself (inside its frame), not the stage that holds it.
      const okCard = () => { const f = cardH.querySelector("iframe"); try { return deskRect(f?.contentDocument?.querySelector("#root > div > :first-child"), f); } catch { return null; } };
      await go(okCard, g, "wait", "Waiting for your OK", { ms: 1000 });
      await wait(1100, g);
    }
  }
  const st3 = data(ex);
  // Each step plays its action, then holds long enough to read; the OK card gets the longest look.
  const AGENT_MS = [2600, 2800, 3200, 6500];
  loop(ex, st3.length || 4, (k) => step(k), st3.map((x) => x[2]), st3.map((x) => x[1]), (k) => AGENT_MS[k] ?? 3200, { hover: false });
  window.lensSite = { ...(window.lensSite ?? {}), agentDesk: desk };
  // For the site check and screenshots: where the ring and the orb are drawn, in page px.
  window.lensSite.agentRing = () => {
    const d = cursor.contentDocument, box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(), c = cursor.getBoundingClientRect(), s = c.width / (cursor.offsetWidth || 1); return { x: Math.round(c.left + r.left * s), y: Math.round(c.top + r.top * s), w: Math.round(r.width * s), h: Math.round(r.height * s) }; };
    return { step: ex._xloop?.index, ring: box(d?.querySelector(".pr-ring")), orb: box(d?.querySelector(".pr-orb")) };
  };
}

// ---- Lens Browser: the real browser with Lens home on, a guided tour and the real setup ----------------
// The real BrowserSurface (browser.html?site=1&home=1), Lens home: pinned sites as icons in the tab row; tabs, folders and chats in the sidebar,
// the new tab page in the middle and no right pane. It's the visitor's to click around (the frame's stand-in
// core keeps tabs, folders, spaces and splits working, tools/parity/browser/demoCore.ts). "Where tabs go" under it
// lays the browser's own Layout presets on it and "All browser settings" opens its Settings, so the look a
// visitor picks stays on between steps. "Take the tour" walks seven stops, about 6 s each: a ring is
// drawn around one real part of the browser, measured from that element's own rect inside the frame (same
// origin) every frame, so it lands on its target at any width; the caption says what the part does. Back,
// Pause, Next and the dots steer it; touching the browser ends it. "Make it yours" opens the browser's
// real first-run setup on its tab-style step (the picks apply when you press Done). The browser's states
// come from the frame (__lensDemo in tools/parity/browser/entry.tsx). Reduced motion: the ring jumps
// instead of gliding and the ask appears without typing.
const DEMO_ASK = "Find seafood for Friday and save the best three to Notes";
const BW_STOPS = [
  { name: "Spaces", state: "home", ring: [".lb-side-top"], cap: "Switch spaces here. Work and Home each keep their own tabs and folders." },
  { name: "Your sites", state: "home", ring: [".lb-strip .lb-stab.is-pinned"], cap: "Pinned sites sit in the tab row as their own icons. One click opens one." },
  { name: "Tabs and folders", state: "home", ring: [".lb-tabs-zone", ".lb-folders"], cap: "Open tabs run down the side, with room for long titles. Folders keep a trip or a project together." },
  { name: "Where tabs go", state: "home", ring: [".lb-root"], cap: "Tabs down the side, along the top, or as a rail of icons. Pick one under the browser and it changes as you click.", act: "layouts", ms: 8000 },
  { name: "Make it yours", state: "customise", ring: [".lb-settingsview .lb-themes"], cap: "The browser's own Settings: a theme, an accent, the tab row, the sidebar and the new tab page. It all changes as you click.", act: "theme" },
  { name: "Lens chat", state: "home", ring: [".lb-hchats"], cap: "Ask in plain words. The chat opens in the middle and Lens works the browser for you.", act: "chat", ms: 9000 },
  { name: "Needs your OK", state: "ok", ring: [".lb-ok-float"], cap: "Lens wrote the shortlist into Notes. Booking the table waits for you, on top of any page.", ms: 7000 },
];
const BW_IDLE = "Everything here works: open a tab, fold a folder, split two tabs, or make a new space.";
function browser(ex) {
  const xs = ex.querySelector(".xstage"), holder = ex.querySelector(".xf");
  const play = ex.querySelector(".bw-play"), playL = ex.querySelector(".bw-play-l"), cap = ex.querySelector(".bw-cap");
  const ctl = ex.querySelector(".bw-ctl"), dotsEl = ex.querySelector(".bw-dots"), pauseB = ex.querySelector('[data-bw="pause"]');
  const ring = ex.querySelector(".bw-ring"), setupB = ex.querySelector(".bw-setup");
  const lays = [...ex.querySelectorAll(".bw-lay")], allB = ex.querySelector(".bw-all");
  stage(xs);
  mount(holder);
  const win = () => { try { return holder.querySelector("iframe")?.contentWindow; } catch { return null; } };
  const doc = () => { try { return holder.querySelector("iframe")?.contentDocument; } catch { return null; } };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const dots = BW_STOPS.map((s, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "bw-dot"; b.setAttribute("aria-label", `Stop ${i + 1} of ${BW_STOPS.length}: ${s.name}`);
    b.addEventListener("click", () => go(i));
    dotsEl.append(b);
    return b;
  });
  let run = 0, at = 0, paused = false, state = "home", targets = [];
  const live = (g) => g === run;
  const playing = () => ex.classList.contains("is-playing");

  /** Waits ms of tour time: the clock stands still while paused. */
  const hold = async (ms, g) => { let left = ms; while (left > 0 && live(g)) { await sleep(100); if (!paused) left -= 100; } return live(g); };
  /** Waits for a selector in the frame (each state remounts the browser). */
  const find = async (sel, g) => { for (let i = 0; i < 50 && live(g); i++) { const el = doc()?.querySelector(sel); if (el?.getBoundingClientRect().width) return el; await sleep(60); } return null; };
  /** Puts the frame in one of its states, unless it's already there. */
  const enter = async (name, g) => { if (state === name) return; state = name; win()?.__lensDemo?.step(name); await sleep(160); if (!live(g)) return; };

  // The ring: the union of the targets' rects, in the frame's own 1180 x 660 space (it sits in the scaled
  // stage next to the frame), re-measured every frame so it follows layout and reflow.
  let raf = 0;
  const place = () => {
    raf = 0;
    if (!playing()) return;
    const d = doc(), els = targets.flatMap((s) => [...(d?.querySelectorAll(s) ?? [])]).filter((e) => e.getBoundingClientRect().width);
    if (!els.length) ring.classList.remove("is-on");
    else {
      const rs = els.map((e) => e.getBoundingClientRect()), pad = 6;
      const l = Math.max(2, Math.min(...rs.map((r) => r.left)) - pad), t = Math.max(2, Math.min(...rs.map((r) => r.top)) - pad);
      const r = Math.min(1178, Math.max(...rs.map((x) => x.right)) + pad), b = Math.min(658, Math.max(...rs.map((x) => x.bottom)) + pad);
      ring.style.transform = `translate(${l}px, ${t}px)`; ring.style.width = `${r - l}px`; ring.style.height = `${b - t}px`;
      ring.classList.add("is-on");
    }
    raf = requestAnimationFrame(place);
  };
  const aim = (sels) => { targets = sels; if (!raf) raf = requestAnimationFrame(place); };

  const say = (stop) => {
    if (!stop) { cap.textContent = BW_IDLE; return; }
    const b = document.createElement("b"); b.textContent = `${stop.name}. `;
    cap.replaceChildren(b, stop.cap);
  };
  /** Types into a real React input in the frame, a few letters at a time. */
  const type = async (el, text, g) => {
    if (!el || !live(g)) return;
    const set = Object.getOwnPropertyDescriptor(win().HTMLInputElement.prototype, "value").set;
    const put = (v) => { set.call(el, v); el.dispatchEvent(new (win().Event)("input", { bubbles: true })); };
    if (reducedMotion()) return put(text);
    for (let i = 1; i <= text.length && live(g); i += 2) { while (paused && live(g)) await sleep(100); put(text.slice(0, i)); await sleep(45); }
    if (live(g)) put(text);
  };
  const acts = {
    // Picks a theme in the browser's real Settings, so the browser changes colour under the ring.
    theme: async (g) => {
      if (!(await hold(2400, g))) return;
      (await find('.lb-settingsview .lb-themes [role="radio"]:nth-child(4)', g))?.click();
    },
    // Walks the layout picker under the browser: tabs on top, an icon rail, then back to Lens.
    layouts: async (g) => {
      for (const id of ["top", "rail", "lens"]) {
        if (!(await hold(id === "top" ? 1400 : 2200, g))) return;
        lays.forEach((b) => b.classList.toggle("is-try", b.dataset.lay === id));
        layout(id);
      }
      if (await hold(900, g)) lays.forEach((b) => b.classList.remove("is-try"));
    },
    // Starts a chat from the sidebar's new-chat button, types the ask, then Lens is at work in the middle.
    chat: async (g) => {
      // The chats sit low in the sidebar: scroll its own list (never the page) so they're in view first.
      const chats = await find(".lb-hchats", g), sc = chats?.closest(".lb-scroll");
      if (sc) { const over = chats.getBoundingClientRect().bottom - sc.getBoundingClientRect().bottom + 8; if (over > 0) sc.scrollTo({ top: sc.scrollTop + over, behavior: reducedMotion() ? "auto" : "smooth" }); }
      aim([".lb-hchats .lb-hlabel"]);
      if (!(await hold(1600, g))) return;
      const pen = await find('[aria-label="New chat with Lens"]', g);
      pen?.click();
      // The chat view's text field (the compose row also holds a hidden file input) and its main column.
      const box = await find('.lb-chatview .lb-compose input:not([type="file"])', g);
      aim([".lb-chatview .lb-cp-main"]);
      await type(box, DEMO_ASK, g);
      if (!(await hold(700, g))) return;
      state = "chat"; win()?.__lensDemo?.step("chat");
      await sleep(160);
      const th = doc()?.querySelector(".lb-chatview .lb-thread"); if (th) th.scrollTop = th.scrollHeight;
    },
  };

  const mark = () => dots.forEach((d, i) => { d.classList.toggle("on", i === at); d.setAttribute("aria-current", i === at ? "step" : "false"); });
  async function go(i) {
    const g = ++run;
    at = Math.max(0, Math.min(BW_STOPS.length - 1, i));
    const stop = BW_STOPS[at];
    ex.classList.add("is-playing"); ctl.hidden = false; playL.textContent = "End tour";
    mark(); say(stop); lays.forEach((b) => b.classList.remove("is-try"));
    // Only the "Where tabs go" stop changes the layout; any other stop shows the browser's own (the theme stays).
    if (stop.act !== "layouts" && win()?.__lensDemo?.preset?.() !== "lens") { win()?.__lensDemo?.reset?.(); state = ""; }
    await enter(stop.state, g);
    if (!live(g)) return;
    aim(stop.ring);
    const ms = stop.ms ?? 6000, started = Date.now();
    if (stop.act) await acts[stop.act](g);
    if (!live(g)) return;
    if (!(await hold(Math.max(1500, ms - (Date.now() - started)), g))) return;
    if (at < BW_STOPS.length - 1) return void go(at + 1);
    end("That's the tour. Click around, or take it again.", "Take the tour again");
  }
  function end(msg, label = "Take the tour") {
    run++; paused = false;
    ex.classList.remove("is-playing", "is-paused"); ctl.hidden = true; ring.classList.remove("is-on"); lays.forEach((b) => b.classList.remove("is-try"));
    playL.textContent = label; pauseB.setAttribute("aria-label", "Pause");
    if (msg) cap.textContent = msg;
  }
  // The tour starts from the browser as the site first shows it (the visitor's theme and colours stay).
  const start = () => { paused = false; ex.classList.remove("is-paused"); state = ""; win()?.__lensDemo?.reset?.(); void go(0); };
  play.addEventListener("click", () => (playing() ? end("Tour ended. The browser is yours to try.") : start()));
  ctl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-bw]");
    if (!b) return;
    if (b.dataset.bw === "back") void go(at - 1);
    if (b.dataset.bw === "next") { if (at < BW_STOPS.length - 1) void go(at + 1); else end("That's the tour. Click around, or take it again.", "Take the tour again"); }
    if (b.dataset.bw === "pause") { paused = !paused; ex.classList.toggle("is-paused", paused); b.setAttribute("aria-label", paused ? "Resume" : "Pause"); }
  });
  // The real first-run setup, on its tab-style step: pick tabs and a theme, then Done applies them.
  setupB.addEventListener("click", () => {
    end("This is the browser's own setup. Pick how tabs look and a theme, then press Done.");
    state = "setup"; win()?.__lensDemo?.step("setup");
  });
  // Where tabs go: the browser's own Layout presets, laid on the live browser (it keeps the visitor's tabs
  // and look). The frame says which layout it's in after any change, Settings or setup included.
  const showLay = (id) => lays.forEach((b) => { const on = b.dataset.lay === id; b.setAttribute("aria-checked", String(on)); b.tabIndex = on || (!lays.some((x) => x.dataset.lay === id) && b === lays[0]) ? 0 : -1; });
  const layout = (id) => { state = "home"; win()?.__lensDemo?.layout?.(id); showLay(id); };
  window.addEventListener("lens-demo-look", (e) => showLay(e.detail?.preset));
  lays.forEach((b, i) => {
    b.addEventListener("click", () => {
      if (playing()) end();
      layout(b.dataset.lay);
      const em = document.createElement("b"); em.textContent = `${b.textContent.trim()}. `;
      cap.replaceChildren(em, b.dataset.line, " Your tabs stay where they are.");
    });
    b.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const n = lays[(i + d + lays.length) % lays.length]; n.focus(); n.click();
    });
  });
  // Every setting the browser has, as in Lens: Settings › Appearance with More options open.
  allB.addEventListener("click", () => {
    end("The browser's own Settings. Everything works here: themes, the tab row, the sidebar, the new tab page and more.");
    state = "customise"; win()?.__lensDemo?.settings?.();
  });
  // Touching the browser hands it back to the visitor.
  holder.addEventListener("xf-ready", () => {
    try { doc()?.addEventListener("pointerdown", (e) => { if (e.isTrusted && playing()) end("The browser is yours. Take the tour any time."); }, { capture: true }); } catch { /* cross-origin */ }
  });
  ex._magic = { play: () => start(), stop: () => end(), go: (i) => go(i), get playing() { return playing(); }, get at() { return at; }, get paused() { return paused; } };
}

/**
 * Lens Mobile: the real phone page (docs/site/mobile/, built from src-tauri/src/mobile/page) with a
 * pretend PC, and that PC's screen beside it (js/mobilepc.js). Every message the phone page sends
 * lands on the screen: glide and the pointer moves, tap and it clicks, type and the words appear.
 * Lens Mobile does not stream the screen to the phone; the screen is the monitor across the room.
 * On its own it walks through the five tabs, showing what each does on the PC, until the visitor
 * touches the phone; then it's theirs. Holds between steps while pointed at; still with reduced motion.
 */
const PHONE_TABS = [
  ["desk", "Desk", "Your desktop on your phone, live. Turn it sideways, tap to click, drag to move things."],
  ["chat", "Chat", "Message Lens from the sofa. It answers, and does things on your PC for you."],
  ["agents", "Agents", "When Lens, Claude or TribeCode needs your OK, it waits here. Allow it, turn it down or stop it."],
  ["apps", "Apps", "Open any app, jump to any window, or open Overview and Lens Command."],
  ["pad", "Remote", "And a trackpad, keyboard, music and slides remote, and a game controller for the Lens Arcade."],
];
// The phone's own tabs: Remote holds Trackpad, Keys, Media and Play.
const REMOTE_TABS = ["pad", "keys", "media", "play", "remote"];
function phone(ex) {
  const screen = ex.querySelector(".mphone-screen"), cap = ex.querySelector(".mphone-cap"), mon = ex.querySelector(".mpc-screen");
  const f = document.createElement("iframe");
  f.title = "Lens Mobile, live: the real phone page with a pretend PC. Glide on the trackpad or tap the tabs to try it.";
  f.src = screen.dataset.src;
  screen.append(f);
  // The phone page lays out at a real phone's width and is scaled to fit, so nothing is squeezed.
  // Desk turns the phone sideways (the page lays out at a landscape phone's size then).
  const fit = () => f.style.setProperty("--k", String(screen.clientWidth / (ex.classList.contains("is-land") ? 812 : 375)));
  new ResizeObserver(fit).observe(screen);
  const land = (on) => { if (ex.classList.contains("is-land") !== on) { ex.classList.toggle("is-land", on); fit(); } };
  let i = 0, gen = 0, seen = false, held = false, taken = false, running = false, pc = null;
  const api = () => { try { return f.contentWindow.__lensMobile; } catch { return null; } };
  const remote = () => { try { return f.contentWindow.__lensDemoPC; } catch { return null; } };
  const doc = () => { try { return f.contentDocument; } catch { return null; } };
  const say = (k) => { const t = PHONE_TABS[k]; cap.innerHTML = `<b>${t[1]}</b> <span>${t[2]}</span>`; };
  const calm = () => document.documentElement.classList.contains("is-calm");
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // What the phone would send: the pretend PC acts on it and the screen shows it.
  const send = (m) => { pc?.apply("out", m); remote()?.handle(m); };

  // A fingertip on the phone (or two, for scrolling), drawn inside the phone page.
  let tips = [];
  const tip = (n, show, pts = []) => {
    const d = doc();
    if (!d) return;
    while (tips.length < 2) { const t = d.createElement("i"); t.style.cssText = "position:fixed;left:0;top:0;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;background:rgb(255 255 255/.22);box-shadow:0 0 0 1.5px rgb(255 255 255/.55);pointer-events:none;z-index:9999;opacity:0;transition:opacity .18s"; d.body.append(t); tips.push(t); }
    tips.forEach((t, k) => { t.style.opacity = show && k < n ? "1" : "0"; if (pts[k]) t.style.transform = `translate(${pts[k][0]}px, ${pts[k][1]}px)`; });
  };
  const padBox = () => doc()?.getElementById("pad")?.getBoundingClientRect();
  const press = (el, ms = 220) => { if (!el) return; el.classList.add("down"); setTimeout(() => el.classList.remove("down"), ms); };

  // Glide the pointer to a spot on the screen, with a fingertip tracing it on the phone's trackpad.
  async function swipe(g, sel, ms = 1100) {
    const to = pc.spot(sel), b = padBox();
    if (!to || !b) return;
    const [x0, y0] = pc.pointer, K = 2.3;
    const dx = (to[0] - x0) / K, dy = (to[1] - y0) / K;
    const sx = Math.max(b.left + 30, Math.min(b.right - 30, b.left + b.width / 2 - dx / 2)), sy = Math.max(b.top + 30, Math.min(b.bottom - 30, b.top + b.height * 0.45 - dy / 2));
    tip(1, true, [[sx, sy]]);
    await sleep(160);
    if (g !== gen) return;
    await pc.glide(to[0], to[1], ms, (_, __, p) => { const e = 1 - Math.pow(1 - p, 3); tip(1, true, [[sx + dx * e, sy + dy * e]]); });
  }
  async function tap(g) {
    if (g !== gen) return;
    const t = tips[0];
    t?.animate([{ scale: 1 }, { scale: 0.8 }, { scale: 1 }], { duration: 200 });
    send({ t: "click", b: "left" });
    await sleep(260);
    tip(1, false);
  }
  async function scroll(g, rows = 7) {
    const b = padBox();
    if (!b) return;
    let y = b.top + b.height * 0.32;
    const xs = [b.left + b.width * 0.4, b.left + b.width * 0.6];
    tip(2, true, [[xs[0], y], [xs[1], y]]);
    await sleep(200);
    for (let k = 0; k < rows * 4 && g === gen; k++) { y += 6; tip(2, true, [[xs[0], y], [xs[1], y]]); send({ t: "scroll", dx: 0, dy: -7 }); await sleep(30); }
    tip(2, false);
  }

  const STEPS = [
    async (g) => {
      // Desk: tap a window in the phone's picture to bring it forward, then drag Notes aside.
      const d = doc();
      await sleep(1500);
      if (g !== gen) return;
      const at = (px, py) => { const b = d?.getElementById("shot")?.getBoundingClientRect(); return b && b.width ? [b.left + (px / 1280) * b.width, b.top + (py / 800) * b.height] : null; };
      const p1 = at(330, 345);
      if (!p1) return;
      tip(1, true, [p1]);
      await sleep(350);
      if (g !== gen) return;
      tips[0]?.animate([{ scale: 1 }, { scale: 0.8 }, { scale: 1 }], { duration: 200 });
      send({ t: "point", x: 330 / 1280, y: 345 / 800 }); send({ t: "click", b: "left" });
      await sleep(900);
      if (g !== gen) return;
      const from = [960, 80], to = [900, 150];
      tip(1, true, [at(...from)]);
      await sleep(300);
      send({ t: "point", x: from[0] / 1280, y: from[1] / 800 }); send({ t: "button", b: "left", down: true });
      for (let k = 1; k <= 14 && g === gen; k++) {
        const px = from[0] + ((to[0] - from[0]) * k) / 14, py = from[1] + ((to[1] - from[1]) * k) / 14;
        tip(1, true, [at(px, py)]);
        send({ t: "point", x: px / 1280, y: py / 800 });
        await sleep(45);
      }
      send({ t: "button", b: "left", down: false });
      await sleep(250);
      tip(1, false);
    },
    async (g) => {
      // Chat: ask Lens to tidy the windows; it answers and the monitor follows.
      const d = doc(), box = d?.getElementById("chatin");
      if (!box) return;
      await sleep(700);
      const ask = "Tidy my windows";
      for (let n = 1; n <= ask.length && g === gen; n++) { box.value = ask.slice(0, n); await sleep(55); }
      if (g !== gen) return;
      press(d.getElementById("chatsend"), 200);
      api()?.askLens(ask);
      box.value = "";
      await sleep(3600);
    },
    async (g) => {
      // Agents: Claude asked to move some files; allow it from the phone.
      const d = doc();
      await sleep(1400);
      if (g !== gen) return;
      const yes = d?.querySelector("#waiting .card .primary");
      press(yes, 300);
      await sleep(320);
      if (g !== gen) return;
      yes?.click();
      await sleep(900);
    },
    async (g) => {
      const d = doc();
      await sleep(1100);
      if (g !== gen) return;
      const row = [...(d?.querySelectorAll("#winlist .win") ?? [])].find((b) => /Files/.test(b.textContent));
      press(row, 300);
      send({ t: "focus", id: "w3" });
      await sleep(1500);
      if (g !== gen) return;
      press(d?.querySelector('.lensgrid [data-lens="overview"], [data-lens="overview"]:not(.chip)'), 300);
      send({ t: "lens", a: "overview" });
      await sleep(2000);
      if (g !== gen) { pc.reset(); return; }
      send({ t: "lens", a: "overview" });
    },
    async (g) => {
      await sleep(400);
      await swipe(g, '.mw[data-app="Lens Browser"] .mw-page h4'); await tap(g);
      if (g !== gen) return;
      await sleep(250); await scroll(g);
      if (g !== gen) return;
      await sleep(300); await swipe(g, '.mw[data-app="Spotify"] [data-pp]', 1000); await tap(g);
      await sleep(900);
      if (g !== gen) return;
      await swipe(g, '.mw[data-app="Spotify"] [data-pp]', 200); await tap(g);
      await sleep(300);
      if (g !== gen) return;
      await swipe(g, '.mw[data-app="Notes"] .mw-typed', 1000); await tap(g);
    },
  ];
  const DWELL = [1000, 1400, 1200, 900, 600];

  const show = (k) => {
    i = (k + PHONE_TABS.length) % PHONE_TABS.length;
    tip(2, false);
    land(PHONE_TABS[i][0] === "desk");
    api()?.setTab(PHONE_TABS[i][0]);
    say(i);
  };
  // Runs one step at a time, then moves on unless the visitor is pointing at the exhibit.
  async function tour() {
    if (running) return;
    running = true;
    while (seen && !taken && !reducedMotion()) {
      if (held || calm()) { await sleep(400); continue; }
      const g = ++gen;
      show(i);
      await STEPS[i](g);
      if (g !== gen || taken) break;
      await sleep(DWELL[i]);
      if (g !== gen || taken) break;
      i = (i + 1) % STEPS.length;
      if (i === 0) { pc.reset(); remote()?.resetAgents?.(); api()?.clearChat?.(); }
    }
    running = false;
  }
  const stop = () => { gen++; pc?.stop(); tip(2, false); };

  f.addEventListener("load", async () => {
    const d = doc();
    if (!d) return;
    const { createPC } = await import("./mobilepc.js");
    pc = createPC(mon, { remote });
    f.contentWindow.addEventListener("lensdemo", (e) => pc.apply(e.detail.dir, e.detail.m));
    // Once the visitor touches the phone it stops the tour, and the caption follows their tab.
    d.addEventListener("pointerdown", () => { if (!taken) { taken = true; stop(); } }, { capture: true });
    const follow = (e) => {
      const t = e.target.closest("[data-tab]")?.dataset.tab;
      if (!t) return;
      const k = PHONE_TABS.findIndex((p) => p[0] === (REMOTE_TABS.includes(t) ? "pad" : t));
      land(t === "desk");
      if (k >= 0) { i = k; say(k); }
    };
    d.getElementById("tabs")?.addEventListener("click", follow);
    d.getElementById("rseg")?.addEventListener("click", follow);
    setTimeout(() => { pc.sync(); ex.classList.add("is-ready"); show(0); tour(); }, 160);
  });
  ex.addEventListener("pointerenter", () => { held = true; });
  ex.addEventListener("pointerleave", () => { held = false; });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && pc) tour(); }, { threshold: 0.35 }).observe(ex);
}

// ---- Backdrop Lab: the real Lab (live/app/backdrop.html, tools/site/live/surfaces/backdrop.tsx) ----------
// Everything in it runs in the visitor's browser on Lens's own engine. "Set as live wallpaper" plays the
// look behind this section with the same scene Lens's wallpaper uses (the Playground's "backdrop" scene,
// live/playground); "Still" shows the picture it saved. "Put it on the demo desk" hands the look to the
// Theme lab's desk. Exports and "Make a theme" download as files from inside the Lab.
const SITE = new URL("..", import.meta.url);
function backdrop(ex) {
  const xs = ex.querySelector(".xstage"), holder = ex.querySelector(".xf"), sec = ex.closest(".bl-sec");
  const wall = sec?.querySelector(".bl-wall"), cap = ex.querySelector(".bl-cap");
  const deskB = ex.querySelector(".bl-desk"), clearB = ex.querySelector(".bl-clear");
  stage(xs);
  // The Lab is the heaviest thing on the page (its own graphics contexts and some thirty looks), so it
  // waits for a press on Start, and it is put away again once it has been off screen for a while. Until
  // then the stage shows a picture of it. The look you were on is kept, so Start picks it up again.
  const startB = ex.querySelector(".bl-start");
  let f = null, away = 0;
  if (startB) xs.append(startB); // out of the scaled stage, so its key keeps a readable size on phones
  // While the Lab is up, the small always-moving things on the page (the guide orb's cloud) hold still:
  // anything animating over the Lab makes the browser redraw the whole Lab each frame.
  const heavy = (on) => document.documentElement.classList.toggle("is-heavy", on);
  // Crash guard. On a few setups starting the Lab takes the whole page down (the graphics process dies),
  // which no script can catch. So a note is left before each start and removed once the Lab says it is
  // up. A note still there on the next visit means the last start killed the page: the key then says so
  // and offers the graphics check, and nothing starts by itself.
  const GUARD = "lens.site.labStart";
  const store = { get: () => { try { return localStorage.getItem(GUARD); } catch { return null; } }, set: (v) => { try { v ? localStorage.setItem(GUARD, v) : localStorage.removeItem(GUARD); } catch { /* no storage */ } } };
  if (store.get()) ex.classList.add("is-guarded");
  // Weak machines. The live Lab needs a real graphics card; on a browser that draws in software, a small
  // or old device, or one where the Lab already failed, pressing Start opens pictures of the looks
  // instead, with no live graphics at all. "Try the live Lab anyway" is always there for a person who
  // knows better. The answer is worked out on the press, not on page load.
  const WEAK = "lens.site.labWeak";
  const weak = { get: () => { try { return localStorage.getItem(WEAK); } catch { return null; } }, set: (v) => { try { v ? localStorage.setItem(WEAK, v) : localStorage.removeItem(WEAK); } catch { /* no storage */ } } };
  const machine = () => {
    if (store.get()) return "stopped";
    if (weak.get()) return "lost";
    let card = "";
    try {
      if (!window.WebGL2RenderingContext) return "none";
      const g = document.createElement("canvas").getContext("webgl");
      if (!g) return "none";
      const x = g.getExtension("WEBGL_debug_renderer_info");
      card = String(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER));
      g.getExtension("WEBGL_lose_context")?.loseContext();
    } catch { return "none"; }
    if (/swiftshader|llvmpipe|softpipe|software|basic render|virgl|svga3d|mesa offscreen/i.test(card)) return "software";
    if (/HD Graphics (?:[2-5]\d{3})\b|\bGMA\b|Mali-[4T]|Adreno \(TM\) [2-5]\d\d|PowerVR/i.test(card)) return "small";
    if (/Electron\//.test(navigator.userAgent)) return "small"; // a page shown inside another app: its graphics are not the browser's
    if ((navigator.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4 || navigator.connection?.saveData) return "small";
    if (matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 820) return "small";
    return "";
  };
  const WHY = {
    stopped: "Last time the live Lab stopped this page on this device, so here are its looks as pictures.",
    lost: "This device lost its graphics while the live Lab was running, so here are its looks as pictures.",
    none: "This browser has no graphics card to draw with, so here are the Lab's looks as pictures.",
    software: "This browser draws without a graphics card, which is too slow for the live Lab. Here are its looks as pictures.",
    small: "The live Lab needs a stronger graphics card than this device seems to have. Here are its looks as pictures.",
  };
  let pg = null, play = null, opts = null, img = null, seen = false;
  const say = (html) => { cap.innerHTML = html; };
  const firstSay = cap.innerHTML;
  const SAY = {
    picked: (name) => `<b>${name}.</b> In Lens this look moves, and you can change its colours, shape and speed.`,
    still: "<b>Still wallpaper.</b> That's the picture Lens would put on your desktop. Set it live again to bring the motion back.",
    labOff: "Wallpaper off. In Lens, your old wallpaper comes back the same way.",
    live: "<b>It's your wallpaper now.</b> In Lens it plays behind your windows, the way it plays behind this page, and it pauses for games and on battery.",
    off: "Wallpaper off. Pick another look, or set this one live again.",
  };
  // The caption changes as the Lab is used, often from a press inside the Lab's own frame, which is no
  // input on this page. A caption one line taller would push the whole page below it down, so the bar
  // keeps room for the tallest caption it can show, measured with this page's fonts and width (and with
  // "Take the wallpaper away" showing, the narrowest the caption gets).
  const roomy = () => {
    const keep = cap.innerHTML, was = clearB.hidden;
    const longest = [...ex.querySelectorAll(".bl-look span")].map((x) => x.textContent).sort((a, b) => b.length - a.length)[0] ?? "Ribbed glass";
    cap.style.minHeight = ""; clearB.hidden = false;
    let h = 0;
    for (const t of [firstSay, SAY.picked(longest), SAY.still, SAY.labOff, SAY.live, SAY.off]) { cap.innerHTML = t; h = Math.max(h, cap.offsetHeight); }
    cap.innerHTML = keep; clearB.hidden = was;
    cap.style.minHeight = `${h}px`;
  };
  roomy();
  let roomyW = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== roomyW) { roomyW = innerWidth; roomy(); } });
  document.fonts?.ready.then(roomy);
  const still = () => reducedMotion() || !seen || document.hidden;
  const off = () => {
    play?.dispose(); play = null; img?.remove(); img = null; opts = null;
    sec?.classList.remove("is-live"); clearB.hidden = true;
  };
  const gal = ex.querySelector(".bl-gal");
  let alive = 0;
  // The grid is in the page already (written at build time), so it opens at its full size.
  const pics = (why) => {
    clearTimeout(alive);
    rest();
    ex.classList.add("is-pics"); gal.hidden = false;
    gal.querySelector(".bl-gal-why").textContent = `${WHY[why] ?? WHY.small} Pick one to see it behind this page.`;
  };
  const begin = (src) => {
    if (f) return;
    const diag = src === "diag";
    if (!diag) store.set(String(Date.now()));
    ex.classList.remove("is-pics"); gal.hidden = true;
    // A picture picked from the grid was behind the page: it goes, with its words, so the caption and
    // the wallpaper never describe a look the live Lab isn't on.
    if (gal.querySelector('.bl-look[aria-pressed="true"]')) {
      off(); say(firstSay);
      gal.querySelectorAll(".bl-look").forEach((x) => x.setAttribute("aria-pressed", "false"));
    }
    f = mount(holder, diag ? "backdrop.html?diag=1" : holder.dataset.xf); ex.classList.add("is-on"); heavy(true);
    // The Lab says it is up a few seconds after it loads. If it never does, its graphics did not start:
    // it is put away and the pictures take its place.
    clearTimeout(alive);
    if (!diag) { const fr = f; fr.addEventListener("load", () => { alive = setTimeout(() => { if (f === fr) { weak.set("1"); pics("lost"); } }, 14000); }, { once: true }); }
  };
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || !f || e.source !== f.contentWindow) return;
    if (e.data?.lens === "backdrop-alive") { clearTimeout(alive); store.set(null); ex.classList.remove("is-guarded"); }
    // Graphics lost (or never there) inside the Lab: remember it, so the next Start goes straight to pictures.
    if (e.data?.lens === "backdrop-lost") { store.set(null); ex.classList.remove("is-guarded"); weak.set("1"); pics("lost"); }
  });
  gal?.querySelector(".bl-live").addEventListener("click", () => { weak.set(null); begin(); });
  gal?.addEventListener("click", (e) => {
    const b = e.target.closest(".bl-look"); if (!b) return;
    gal.querySelectorAll(".bl-look").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    play?.dispose(); play = null;
    if (!img) { img = document.createElement("img"); img.alt = ""; img.decoding = "async"; wall.append(img); }
    img.src = b.querySelector("img").src;
    sec?.classList.add("is-live"); clearB.hidden = false;
    say(SAY.picked(b.textContent));
  });
  ex.querySelector(".bl-check")?.addEventListener("click", (e) => { e.stopPropagation(); rest(); begin("diag"); });
  const rest = () => { clearTimeout(alive); if (!f) return; f.remove(); f = null; holder._src = null; holder.classList.remove("is-ready"); ex.classList.remove("is-on"); heavy(false); };
  startB?.addEventListener("click", () => { const why = machine(); if (why) pics(why); else begin(); });
  if (!startB) begin();
  async function live(o) {
    img?.remove(); img = null;
    opts = { ...o };
    pg ??= await import(new URL("live/playground/playground.js", SITE).href);
    if (!play) play = pg.mount(wall, { scene: "backdrop", fps: 30, still: still(), ripples: false, options: opts });
    else { play.setScene("backdrop"); for (const [k, v] of Object.entries(opts)) play.setOption(k, v); }
    sec?.classList.add("is-live"); clearB.hidden = false;
  }
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || !f || e.source !== f.contentWindow || !e.data) return;
    const m = e.data;
    if (m.lens === "backdrop-still" && m.png) {
      play?.dispose(); play = null;
      if (!img) { img = document.createElement("img"); img.alt = ""; img.decoding = "async"; wall.append(img); }
      img.src = m.png;
      sec?.classList.add("is-live"); clearB.hidden = false;
      say(SAY.still);
    } else if (m.lens === "backdrop-wallpaper" && m.settings) {
      const st = m.settings;
      if (!st.enabled) { off(); say(SAY.labOff); }
      else if (st.scene === "backdrop") { void live(st.sceneOptions?.backdrop ?? {}); say(SAY.live); }
    }
  });
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting; play?.setStill(still());
    clearTimeout(away);
    if (!seen && startB) away = setTimeout(rest, 12000);
  }, { threshold: 0.05 }).observe(sec ?? ex);
  document.addEventListener("visibilitychange", () => play?.setStill(still()));
  clearB.addEventListener("click", () => {
    off();
    try { f?.contentWindow?.postMessage({ lens: "backdrop-clear" }, location.origin); } catch { /* gone */ }
    say(SAY.off);
  });
  // The Lab keeps the look you're on (lens.backdrop.current); the desk plays the same code.
  deskB.addEventListener("click", async () => {
    let o = opts;
    if (!o) { try { const c = JSON.parse(localStorage.getItem("lens.backdrop.current") ?? "null"); if (c) o = { preset: "custom", code: c }; } catch { /* no look yet */ } }
    document.getElementById("themes")?.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
    const d = await window.lensSite?.labReady;
    if (!d) return;
    d.setWallpaper("backdrop", o ?? {});
  });
}

const KINDS = { magic, agent, browser, phone, backdrop };
export function init() {
  document.querySelectorAll("[data-exhibit]").forEach((ex) => near(ex, () => KINDS[ex.dataset.exhibit]?.(ex)));
  // The site's own light/dark switch re-themes the exhibits.
  new MutationObserver(() => document.querySelectorAll(".xf iframe").forEach((f) => { const h = f.parentElement; const src = h._src; if (src) { h._src = null; mount(h, src); } })).observe(document.documentElement, { attributes: true, attributeFilter: ["data-scheme"] });

  // Core apps: all nine at once; a highlight moves through them until the visitor points at one.
  document.querySelectorAll("[data-cycle]").forEach((grid) => {
    const items = [...grid.children];
    let i = -1, timer = 0, seen = false, held = false;
    const mark = (n) => { i = n; items.forEach((el, k) => el.classList.toggle("is-on", k === i)); };
    const run = () => { clearInterval(timer); if (seen && !held && !reducedMotion()) timer = setInterval(() => mark((i + 1) % items.length), 2600); };
    grid.addEventListener("pointerenter", () => { held = true; clearInterval(timer); mark(-1); });
    grid.addEventListener("pointerleave", () => { held = false; run(); });
    grid.addEventListener("focusin", () => { held = true; clearInterval(timer); mark(-1); });
    grid.addEventListener("focusout", () => { held = false; run(); });
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && i < 0 && !held && !reducedMotion()) mark(0); run(); }, { threshold: 0.3 }).observe(grid);
  });
}
