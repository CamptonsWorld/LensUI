// The home page: the Dock widget (the real dock, live, with a Type → Finish → Size → Feel step
// flow), the Theme lab desk, and (when it's on) the hero desk in js/hero.js. Desks come from
// js/desk.js (the app's real surfaces), and the sections' exhibits
// from js/exhibits.js. Nothing touches your system.
import { reducedMotion } from "./site.js";
import { createDesk, getPacks, APPS, OVERS } from "./desk.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const $ = (s, r = document) => r.querySelector(s);

// ---- OS-aware download buttons ----------------------------------------------------------------
export function detectOS(ua = navigator.userAgent, platform = navigator.userAgentData?.platform ?? navigator.platform ?? "") {
  const s = `${ua} ${platform}`;
  if (/Windows/i.test(s)) return "windows";
  if (/Mac|iPhone|iPad/i.test(s)) return "mac";
  if (/Linux|X11|CrOS|Android/i.test(s)) return "linux";
  return "other";
}
const os = detectOS();
document.documentElement.dataset.os = os;
document.querySelectorAll(".hero [data-dl]").forEach((a) => {
  const lbl = a.querySelector(".lbl") ?? a;
  if (os === "windows") lbl.textContent = "Download for Windows";
  else if (os === "mac" || os === "linux") { lbl.textContent = "Get Lens for Windows"; a.querySelector(".hint")?.replaceChildren(`${os === "mac" ? "macOS" : "Linux"} is on the roadmap`); a.href = a.href.replace(/download\.html.*$/, "download.html#platforms"); }
});

// ---- clips below the hero: they play only when asked (click, or hover with a mouse) ------------
{
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  const playing = new Set();
  const stop = (f) => { const v = f.querySelector("video"); v.pause(); f.classList.remove("is-playing"); playing.delete(f); f.querySelector(".clip-play").setAttribute("aria-label", f.querySelector(".clip-play").getAttribute("aria-label").replace(/^Pause/, "Play")); };
  const play = (f) => { const v = f.querySelector("video"); v.play().then(() => { f.classList.add("is-playing"); playing.add(f); f.querySelector(".clip-play").setAttribute("aria-label", f.querySelector(".clip-play").getAttribute("aria-label").replace(/^Play/, "Pause")); }).catch(() => {}); };
  document.querySelectorAll("[data-clip]").forEach((f) => {
    let pinned = false;
    f.querySelector(".clip-play").addEventListener("click", () => { if (playing.has(f)) { pinned = false; stop(f); } else { pinned = true; play(f); } });
    f.querySelector("video").addEventListener("click", () => { if (playing.has(f)) { pinned = false; stop(f); } else { pinned = true; play(f); } });
    f.addEventListener("pointerenter", () => { if (fine.matches && !reducedMotion() && !playing.has(f)) play(f); });
    f.addEventListener("pointerleave", () => { if (!pinned && playing.has(f)) stop(f); });
  });
  // Clips that scroll away stop, so nothing keeps running unseen.
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (!e.isIntersecting && playing.has(e.target)) stop(e.target); }), { threshold: 0.1 });
  document.querySelectorAll("[data-clip]").forEach((f) => io.observe(f));
}

window.lensSite = { ...(window.lensSite ?? {}), detectOS, APPS, OVERS };

// ---- the Dock widget: the real dock, live, and a short step flow under it ---------------------------
// Type → Finish → Size → Feel, one step at a time, then a summary. The type cards are drawn by
// tools/site/pages.mjs from the app's own DOCK_STYLES (src/dock/styles.ts) with its DockStylePreview
// drawing, so a new style shows up here by itself. Every pick is a real Dock setting sent to the live
// DockSurface, which changes in place with its own transition; the caption under the steps says in
// plain words what changed (crossfading in the direction of travel, DESIGN §5.3). No top bar here.
const cards = (sel) => [...document.querySelectorAll(`${sel} [role=radio]`)];
/** [style, name, line, { shape, pack, rec }] for each type card, in the page's order. */
export const DOCKS = cards("#dw-styles").map((b) => [b.dataset.style, b.dataset.label, b.dataset.line, { ...(b.dataset.shape ? { shape: b.dataset.shape } : {}), ...(b.dataset.pack ? { pack: b.dataset.pack } : {}), rec: Number(b.dataset.rec) || 40 }]);
const EDGES = cards("#dw-edges").map((b) => [b.dataset.edge, b.dataset.label, b.dataset.line]);
const ink = (h) => { const n = parseInt(h.slice(1, 7), 16); return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? "#09090b" : "#fafafa"; };
/**
 * A radio group of buttons with role=radio and a roving tabindex: arrow keys (and Home/End) move and
 * pick, as a radio group does. A `.dw-ind` in the group is the selection ring: it slides to the
 * picked option (transform only). pick(i, dir) is called on change, dir = +1 forward, -1 back.
 */
export function radios(el, pick) {
  const all = () => [...el.querySelectorAll("[role=radio]")];
  const ind = el.querySelector(".dw-ind");
  const cur = () => all().findIndex((b) => b.getAttribute("aria-checked") === "true");
  const place = (instant = false) => {
    const b = all()[cur()];
    if (!ind || !b || !b.offsetWidth) return;
    if (instant) ind.style.transition = "none";
    Object.assign(ind.style, { width: `${b.offsetWidth}px`, height: `${b.offsetHeight}px`, transform: `translate3d(${b.offsetLeft}px, ${b.offsetTop}px, 0)` });
    ind.classList.add("is-on");
    if (instant) { void ind.offsetWidth; ind.style.transition = ""; }
  };
  const set = (i, { focus = false } = {}) => {
    all().forEach((b, k) => { b.setAttribute("aria-checked", String(k === i)); b.tabIndex = k === i ? 0 : -1; });
    place();
    if (focus) all()[i]?.focus({ preventScroll: true });
  };
  const go = (i, opts) => { const was = cur(); if (i === was) return; set(i, opts); pick(i, i > was ? 1 : -1); };
  el.addEventListener("click", (e) => { const b = e.target.closest("[role=radio]"); if (b) go(all().indexOf(b)); });
  el.addEventListener("keydown", (e) => {
    const bs = all(), i = cur(), d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const n = e.key === "Home" ? 0 : e.key === "End" ? bs.length - 1 : d != null ? (i + d + bs.length) % bs.length : null;
    if (n == null) return;
    e.preventDefault();
    go(n, { focus: true });
  });
  // The pressed state shows for at least 90 ms, even on the quickest click (DESIGN §5.1).
  el.addEventListener("pointerdown", (e) => {
    const b = e.target.closest("[role=radio]"); if (!b) return;
    const t0 = performance.now(); b.classList.add("is-pressed");
    const up = () => { removeEventListener("pointerup", up); removeEventListener("pointercancel", up); setTimeout(() => b.classList.remove("is-pressed"), Math.max(0, 90 - (performance.now() - t0))); };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
  });
  // A step that was hidden has no size: the ring finds its place when the step shows.
  new ResizeObserver(() => place(true)).observe(el);
  place(true);
  return { set, cur, go, all };
}
/** A line that crossfades to new text with a 6 px slide in the direction of travel (DESIGN §5.3). */
export function crossfade(box, html, dir = 1) {
  box.querySelectorAll(".is-out").forEach((n) => n.remove());
  const old = box.querySelector(".dw-info-t");
  const nu = document.createElement("span");
  nu.className = "dw-info-t"; nu.innerHTML = html;
  if (!old || reducedMotion()) { box.replaceChildren(nu); return; }
  old.classList.add("is-out");
  box.append(nu);
  const gone = () => old.remove();
  old.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translate3d(${-6 * dir}px, 0, 0)` }], { duration: 120, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" }).finished.then(gone, gone);
  nu.animate([{ opacity: 0, transform: `translate3d(${6 * dir}px, 0, 0)` }, { opacity: 1, transform: "none" }], { duration: 180, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
}
{
  const host = $("#dock-desk");
  if (host) {
    // A short strip of desktop with only the dock on it (no top bar), close enough that the dock reads.
    // The dock holds the six sample apps, so it fits up the side of the strip on the Left and Right edges.
    // A phone draws a wider desk (840) scaled down, so a full bar with its tray and clock has room, as on a PC.
    const RATIO = { across: [0.3, 0.42], side: [0.62, 0.82] };
    const dock = createDesk(host, { label: "Lens dock, live", layout: [], ratio: RATIO.across[0], mobileRatio: RATIO.across[1], mobileW: 840, designW: 1120, accentLayer: true, hint: false, running: ["browser", "music", "notes"], topBar: true, dockQuery: "mini=1&music=1" });
    // A moving wallpaper from the Lens playground, in the theme's own colours on its dark base.
    dock.setWallpaper(new URLSearchParams(location.search).get("dockwall") || "aurora");
    topBarMouse(dock, host);
    // The desk shows the theme's own ambient backdrop, exactly as the app draws it: no extra horizon line,
    // dot grid or glow painted on top (those scaled into banding and stray lines).
    const w = $("#dockw"), info = $("#dock-info"), hint = $("#dw-style-hint"), finHint = $("#dw-fin-hint");
    const label = (sel) => document.querySelector(`${sel} [aria-checked="true"]`)?.dataset.label ?? "";
    const pick = { style: 0, edge: 0, acc: null, accLabel: "Theme's own", finish: "matte", rim: "none", size: "m", space: "normal", mag: "off", launch: "lift", mark: "line" };
    let basePack = null, shownPack = null;
    const say = (html, dir) => crossfade(info, html, dir);
    const packFor = async (id) => (await getPacks()).find((p) => p.id === id);
    const tint = () => { const c = pick.acc || shownPack?.accent || basePack?.accent || "#fafafa"; w.style.setProperty("--dw-acc", c); w.style.setProperty("--dw-on", ink(c)); };
    const applyPack = async () => { const o = DOCKS[pick.style][3]; const p = (o.pack && (await packFor(o.pack))) || basePack; shownPack = p; if (p) dock.setPack(p, { acc: pick.acc }); tint(); };
    // Icon size: Medium is the type's own size (as Lens sets it when you pick a type); Small and Large step from it.
    const iconSize = () => { const rec = DOCKS[pick.style][3].rec; return pick.size === "s" ? rec - 6 : pick.size === "l" ? rec + 10 : rec; };
    const sendDock = (patch) => dock.config({ dock: patch });

    // 1 · Type
    radios($("#dw-styles"), (i, dir) => {
      pick.style = i; const [st, name, line, o] = DOCKS[i];
      w.dataset.style = st;
      dock.dockStyle(st, o.shape ?? "classic"); applyPack();
      if (pick.size !== "m") sendDock({ iconSize: iconSize() });
      hint.textContent = line;
      say(`<b>${esc(name)}</b>. ${esc(line)}`, dir);
    });
    // The hint under the heading names what a card does while you point at it or focus it.
    const showHint = (b) => { hint.textContent = b ? b.dataset.line : DOCKS[pick.style]?.[2] ?? ""; };
    $("#dw-styles").addEventListener("pointerover", (e) => { const b = e.target.closest("[role=radio]"); if (b) showHint(b); });
    $("#dw-styles").addEventListener("pointerleave", () => showHint(document.activeElement?.closest?.("#dw-styles [role=radio]")));
    $("#dw-styles").addEventListener("focusin", (e) => showHint(e.target.closest("[role=radio]")));
    $("#dw-styles").addEventListener("focusout", () => showHint(null));

    // 2 · Finish: families are tabs over one tidy grid of six; a dot marks the family the dock is wearing.
    const sendFinish = () => sendDock({ finish: pick.finish, edge: pick.rim });
    // Dock colour and Top Bar colour, set directly over the material, as in Build your Dock
    // (config dock.plateColor and topBar.barColor; "" follows the material, or the Dock).
    // A material is a fresh start: picking one puts both colours back to following it, so Bare is bare
    // and glass is glass whatever colour was tried before.
    const colourRows = [];
    const coloured = () => colourRows.some((r) => r.on());
    for (const box of w.querySelectorAll(".bc")) {
      const bar = box.dataset.bar === "bar", any = box.querySelector(".bc-any"), input = any.querySelector("input");
      colourRows.push({ on: () => box.querySelector(".bc-follow").getAttribute("aria-checked") !== "true", clear: () => {
        const f = box.querySelector(".bc-follow");
        box.querySelectorAll("[role=radio]").forEach((b) => b.setAttribute("aria-checked", String(b === f)));
        any.classList.remove("is-on");
        dock.config(bar ? { topBar: { barColor: "", barOpacity: 100 } } : { dock: { plateColor: "", plateOpacity: 100 } });
      } });
      const set = (hex, el, name) => {
        box.querySelectorAll("[role=radio]").forEach((b) => b.setAttribute("aria-checked", String(b === el)));
        any.classList.toggle("is-on", el === any); if (el === any) any.style.setProperty("--c", hex);
        dock.config(bar ? { topBar: { barColor: hex, barOpacity: 100 } } : { dock: { plateColor: hex, plateOpacity: 100 } });
        const what = bar ? "Top Bar" : "Dock";
        say(hex ? `<b>${esc(name)} ${what}</b>. The colour sits over the material, which keeps its edge and shadow. Pick a material to go back to its own look.` : `<b>${what} colour: ${bar ? "same as the Dock" : "from the material"}</b>.`, 1);
      };
      box.addEventListener("click", (e) => { const b = e.target.closest("button[role=radio]"); if (b) set(b.dataset.hex, b, b.dataset.name); });
      input.addEventListener("input", () => set(input.value, any, "Your colour"));
    }
    const tabs = [...document.querySelectorAll("#dw-fin-tabs [role=tab]")];
    const markFam = () => tabs.forEach((t) => t.classList.toggle("has-pick", !!$(`#dw-fam-${t.dataset.fam} [aria-checked="true"]`)));
    const showFam = (t, focus) => {
      tabs.forEach((x) => { const on = x === t; x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1; const panel = $(`#dw-fam-${x.dataset.fam}`); if (panel) panel.hidden = !on; });
      // The panel's tab stop is its picked tile, or its first one when the pick lives in another family.
      const panel = $(`#dw-fam-${t.dataset.fam}`); const tiles = panel ? [...panel.querySelectorAll("[role=radio]")] : [];
      if (tiles.length && !tiles.some((b) => b.tabIndex === 0)) tiles[0].tabIndex = 0;
      if (focus) t.focus();
    };
    $("#dw-fin-tabs")?.addEventListener("click", (e) => { const t = e.target.closest("[role=tab]"); if (t) showFam(t); });
    $("#dw-fin-tabs")?.addEventListener("keydown", (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
      e.preventDefault(); const i = tabs.indexOf(document.activeElement); showFam(tabs[(i + d + tabs.length) % tabs.length], true);
    });
    markFam();
    // Finish tiles: one radio set across the families; arrows move among the tiles you can see.
    const fins = $("#dw-fins");
    const finTiles = () => [...fins.querySelectorAll("[role=radio]")];
    const setFinish = (b, focus) => {
      finTiles().forEach((x) => { const on = x === b; x.setAttribute("aria-checked", String(on)); x.tabIndex = on ? 0 : -1; });
      if (focus) b.focus();
      for (const r of colourRows) if (r.on()) r.clear();
      pick.finish = b.dataset.finish; finHint.textContent = b.dataset.line; markFam(); sendFinish();
      say(`<b>${esc(b.dataset.label)}</b> material. ${esc(b.dataset.line)}`, 1);
    };
    fins.addEventListener("click", (e) => { const b = e.target.closest("[role=radio]"); if (b && (b.getAttribute("aria-checked") !== "true" || coloured())) setFinish(b); });
    fins.addEventListener("keydown", (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
      e.preventDefault(); const a = finTiles().filter((x) => !x.closest("[hidden]")), i = a.indexOf(document.activeElement); setFinish(a[(i + d + a.length) % a.length], true);
    });
    const segs = {};
    const seg = (id, key, onPick) => { segs[key] = radios($(`#${id}`), (i, dir) => { const b = cards(`#${id}`)[i]; pick[key] = b.dataset.rim ?? b.dataset.v; onPick(b, dir); }); };
    seg("dw-rims", "rim", (b, dir) => { sendFinish(); say(`<b>${esc(b.dataset.label === "None" ? "No rim" : `${b.dataset.label} rim`)}</b>. ${esc(b.dataset.line)}`, dir); });

    // 3 · Size and place
    seg("dw-size", "size", (b, dir) => { sendDock({ iconSize: iconSize() }); say(`<b>${esc(b.dataset.label)}</b> icons. ${esc(b.dataset.line)}`, dir); });
    seg("dw-space", "space", (b, dir) => { sendDock({ iconSpacing: pick.space }); say(`<b>${esc(b.dataset.label)}</b> spacing. ${esc(b.dataset.line)}`, dir); });
    radios($("#dw-edges"), (i, dir) => {
      pick.edge = i;
      // A dock up the side needs a taller strip of desktop; across the top or bottom, a short one.
      const side = /left|right/.test(EDGES[i][0]); dock.setRatio(...RATIO[side ? "side" : "across"]);
      dock.dockEdge(EDGES[i][0]);
      w.dataset.edge = EDGES[i][0];
      say(`Moved to the <b>${esc(EDGES[i][1].toLowerCase())}</b> edge. ${esc(EDGES[i][2])}`, dir);
    });

    // 4 · Feel
    seg("dw-mag", "mag", (b, dir) => { sendDock({ magnification: pick.mag }); say(`Magnify: <b>${esc(b.dataset.label)}</b>. ${esc(b.dataset.line)} Point at the dock to see it.`, dir); });
    seg("dw-launch", "launch", (b, dir) => { sendDock({ launchAnimation: pick.launch }); say(`<b>${esc(b.dataset.label)}</b> on click. ${esc(b.dataset.line)} Click an app on the dock.`, dir); });
    seg("dw-run", "mark", (b, dir) => { sendDock({ indicator: pick.mark }); say(`Running apps: <b>${esc(b.dataset.label)}</b>. ${esc(b.dataset.line)}`, dir); });
    const accs = radios($("#dw-acc"), (i, dir) => {
      const b = cards("#dw-acc")[i]; pick.acc = b.dataset.acc || null; pick.accLabel = b.dataset.name || "Theme's own";
      applyPack(); dock.wash(pick.acc || basePack?.accent || "#fafafa");
      say(pick.acc ? `<b>${esc(pick.accLabel)}</b> accent. The dock's running marks and focus follow it.` : `The <b>theme's own</b> accent again.`, dir);
    });

    // ---- the steps: tabs you can jump between, Back and Next, then a summary of the picks ----
    const stepTabs = [...document.querySelectorAll(".dk-steps [role=tab]")];
    const panels = [...document.querySelectorAll(".dk-p")];
    const back = $(".dk-back"), next = $(".dk-next");
    const LAST = stepTabs.length; // the summary
    const names = stepTabs.map((t) => t.querySelector(".dk-sl").textContent);
    let step = 0;
    const summary = () => {
      const row = (k, v) => `<li><span>${esc(k)}</span><b>${esc(v)}</b></li>`;
      $("#dk-sum").innerHTML = [
        row("Type", DOCKS[pick.style][1]), row("Material", label("#dw-fins")), row("Rim", label("#dw-rims")),
        row("Icons", label("#dw-size")), row("Spacing", label("#dw-space")), row("Edge", EDGES[pick.edge][1]),
        row("Magnify", label("#dw-mag")), row("On click", label("#dw-launch")), row("Running", label("#dw-run")), row("Accent", pick.accLabel),
      ].join("");
    };
    const go = (to, { focus = false } = {}) => {
      if (to === step || to < 0 || to > LAST) return;
      const dir = to > step ? 1 : -1, from = panels[step], into = panels[to];
      if (to === LAST) summary();
      step = to;
      from.hidden = true; into.hidden = false;
      // The new step slides in from the side it comes from (transform and opacity only).
      if (!reducedMotion()) into.animate([{ opacity: 0, transform: `translate3d(${24 * dir}px, 0, 0)` }, { opacity: 1, transform: "none" }], { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      stepTabs.forEach((t, i) => { const on = i === to; t.setAttribute("aria-selected", String(on)); t.tabIndex = on || (to === LAST && i === 0) ? 0 : -1; t.classList.toggle("is-done", i < to); });
      w.dataset.step = String(to);
      back.disabled = to === 0;
      next.hidden = to === LAST;
      next.textContent = to === LAST - 1 ? "Done" : `Next: ${names[to + 1]}`;
      say(STEP_SAY[to](), dir);
      if (focus) (to === LAST ? $("#dk-done-h") : stepTabs[to]).focus({ preventScroll: true });
    };
    // What the caption says as a step opens: where to look and what to try.
    const STEP_SAY = [
      () => `<b>${esc(DOCKS[pick.style][1])}</b> now. Pick any type: each is a real Lens dock style.`,
      () => `<b>${esc(label("#dw-fins"))}</b> now. Try a material, then a rim if you like.`,
      () => `Make the icons bigger or smaller, or move the dock to <b>any edge</b>.`,
      () => `Turn on Magnify and point at the dock to feel it, and click an app to see it open.`,
      () => `<b>Ten picks</b>, and every one is a real setting in Lens.`,
    ];
    $("#dk-done-h").tabIndex = -1;
    stepTabs.forEach((t, i) => t.addEventListener("click", () => go(i)));
    $(".dk-steps").addEventListener("keydown", (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
      e.preventDefault(); const i = stepTabs.indexOf(document.activeElement); const n = (i + d + stepTabs.length) % stepTabs.length; go(n); stepTabs[n].focus();
    });
    next.addEventListener("click", () => go(step + 1, { focus: step + 1 === LAST }));
    back.addEventListener("click", () => go(step - 1));
    // Start over: every pick back to Lens's defaults, and the first step again.
    $("#dk-again").addEventListener("click", () => {
      const first = (sel, v) => cards(sel).findIndex((b) => (b.dataset.v ?? b.dataset.rim) === v);
      cards("#dw-styles")[0]?.click(); cards("#dw-edges")[0]?.click(); accs.go(0);
      for (const [k, sel, v] of [["rim", "#dw-rims", "none"], ["size", "#dw-size", "m"], ["space", "#dw-space", "normal"], ["mag", "#dw-mag", "off"], ["launch", "#dw-launch", "lift"], ["mark", "#dw-run", "line"]]) segs[k].go(first(sel, v));
      const matte = fins.querySelector('[data-finish="matte"]'); if (matte && (pick.finish !== "matte" || coloured())) setFinish(matte);
      showFam(tabs.find((t) => t.contains(matte) || $(`#dw-fam-${t.dataset.fam}`)?.contains(matte)) ?? tabs[0]);
      go(0, { focus: true });
    });

    // The demo dock wears the site's mode: Obsidian in dark, Alabaster Daylight in light. The header
    // switch fires "site-theme", so flipping it restyles the dock too, keeping the visitor's picks.
    let baseId = null;
    const loadBase = () => {
      const id = isLightSite() ? "alabaster-daylight" : "obsidian"; if (id === baseId) return; baseId = id;
      packFor(id).then((p) => { if (id !== baseId) return; basePack = p; const a = $("#dw-acc .auto"); if (a && p) { a.style.setProperty("--c", p.accent); a.style.setProperty("--on", ink(p.accent)); } if (shownPack) applyPack(); else { shownPack = p; dock.setPack(p); tint(); } });
    };
    loadBase(); window.addEventListener("site-theme", loadBase);
    w.dataset.style = DOCKS[0]?.[0] ?? "floating"; w.dataset.edge = "bottom"; w.dataset.step = "0";
    tint();
    window.lensSite = { ...window.lensSite, dock, dockStyles: DOCKS, dockFlow: { go, get step() { return step; } } };
  }
}
function isLightSite() { return document.documentElement.dataset.scheme === "light"; }

// ---- the hero desk (off for now; js/hero.js) ---------------------------------------------------------
let hero = null;
if ($("#desk-host")) hero = import("./hero.js");

// ---- the rest loads when it comes near ------------------------------------------------------------
const lazy = (sel, f) => { const el = $(sel); if (!el) return; new IntersectionObserver(([e], ob) => { if (e.isIntersecting) { ob.disconnect(); f(el); } }, { rootMargin: "500px" }).observe(el); };
let labDone;
const labReady = new Promise((r) => { labDone = r; });
lazy("#themes", (el) => import("./themelab.js").then((m) => m.init(el)).then(() => labDone(window.lensSite.lab)));
lazy("#theme-gallery", () => import("./themeshow.js").then((m) => m.init(document.getElementById("themes"), labReady)));
import("./exhibits.js").then((m) => m.init());
if (document.querySelector(".md")) import("./minidemos.js");
/** Opens a real app: on the hero desk when it's on, otherwise on the Theme lab's desk. */
async function openApp(app) {
  if (hero) { const m = await hero; return m.openApp(app); }
  document.getElementById("themes")?.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
  const d = await labReady;
  return d.open(app);
}
const SCENE_TO_APP = { music: "music", cleaner: "cleaner", apps: "store", core: "monitor", "core-apps": "monitor" };
export function playScene(id) {
  if (hero) return hero.then((m) => m.playScene(id));
  return openApp(SCENE_TO_APP[id] ?? "browser");
}
window.lensSite = { ...window.lensSite, playScene, openApp, labReady };
addEventListener("lens-play-scene", (e) => playScene(e.detail));
document.querySelectorAll("[data-play-scene]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); playScene(b.dataset.playScene); }));
// "Get" opens the real Lens Apps on a desk; a core app's picture opens that app there.
document.querySelectorAll("[data-get]").forEach((b) => b.addEventListener("click", () => openApp("store")));
document.querySelectorAll("[data-open-app]").forEach((b) => b.addEventListener("click", () => openApp(b.dataset.openApp)));
// ---- pop-outs: a small app or an extra opens a card with its picture on top and three descriptors ----
{
  const dlg = document.getElementById("pop");
  if (dlg) {
    const pic = dlg.querySelector(".pop-pic"), go = dlg.querySelector(".pop-go"), open = dlg.querySelector(".pop-open");
    // A link to a demo on this page closes the card on the way there.
    go.addEventListener("click", () => { if (go.getAttribute("href")?.startsWith("#")) dlg.close(); });
    let from = null;
    const show = (b) => {
      from = b;
      const d = b.dataset;
      // A small app's card holds its live mini demo: the pop-out shows the same demo, larger.
      const demo = b.querySelector(".md");
      if (demo) {
        const big = demo.cloneNode(true), bar = document.createElement("span");
        bar.className = "md-bar"; bar.append(document.createElement("i"), d.popT);
        big.prepend(bar);
        pic.replaceChildren(big);
      }
      else pic.innerHTML = d.popClip && !reducedMotion()
        ? `<video muted playsinline loop autoplay poster="${d.popImg}" aria-hidden="true"><source src="${d.popClip}" type="video/mp4"></video>`
        : `<img src="${d.popImg}" alt="">`;
      dlg.querySelector("#pop-t").textContent = d.popT;
      dlg.querySelector(".pop-line").textContent = d.popLine;
      let pts = [];
      try { pts = JSON.parse(d.popPoints || "[]"); } catch { /* none */ }
      dlg.querySelector(".pop-pts").replaceChildren(...pts.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
      go.hidden = !d.popHref; if (d.popHref) { go.href = d.popHref; go.textContent = d.popHref.startsWith("#") ? "Try it on this page" : "Visit the website"; }
      open.hidden = !d.popOpen; open.dataset.app = d.popOpen ?? "";
      dlg.showModal();
    };
    const close = () => { if (dlg.open) dlg.close(); };
    dlg.addEventListener("close", () => { pic.querySelector("video")?.pause(); pic.replaceChildren(); from?.focus({ preventScroll: true }); });
    dlg.querySelector(".pop-x").addEventListener("click", close);
    // A click on the dimmed backdrop (outside the card) closes it.
    dlg.addEventListener("click", (e) => { if (e.target === dlg) close(); });
    open.addEventListener("click", () => { const app = open.dataset.app; close(); if (app) openApp(app); });
    document.querySelectorAll("[data-pop]").forEach((b) => b.addEventListener("click", () => show(b)));
  }
}


// ---- the Dock exhibit's small mouse: it goes up to the Top Bar and shows the see-through ring ----
// In Lens the empty parts of the Top Bar let clicks through to the app behind, and the bar turns
// see-through in a ring under the pointer (src/topbar/clickThrough.ts). Lens Core sends the ring's
// place from the real cursor; here the page sends it, from this drawn mouse or from your own.
function topBarMouse(desk, host) {
  const HIT = 'button, a[href], input, select, textarea, [role="button"], [role="switch"], [role="menuitem"], [role="tab"], [data-tb-hit], [data-opens], .topbar-media-pill';
  const halo = (x, y, on) => { try { desk.topbar.contentWindow?.__lensEmit?.("lens://topbar-halo", { x: Math.round(x), y: Math.round(y), on }); } catch { /* frame not ready */ } };
  const m = document.createElement("div");
  m.className = "dk-mouse"; m.setAttribute("aria-hidden", "true");
  m.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 3l14 8.2-6.3 1.4 3.6 6.9-2.6 1.3-3.5-6.9L5 18.6z" fill="#fff" stroke="#09090b" stroke-width="1.4" stroke-linejoin="round"/></svg><span class="dk-mouse-tip">See-through under the pointer. Clicks reach the app behind.</span>`;
  desk.canvas.append(m);
  let raf = 0, t0 = 0, seen = false, held = false, own = false;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  // One loop: rest by the Dock, rise to the bar, glide along it, come back down.
  const LOOP = 9000, pts = () => { const W = desk.W, H = desk.H, y = desk.TOP / 2 + 1; return [[W * 0.56, H * 0.62, 0], [W * 0.56, H * 0.62, 0.14], [W * 0.31, y, 0.34], [W * 0.455, y, 0.7], [W * 0.455, y, 0.78], [W * 0.56, H * 0.62, 1]]; };
  const at = (t) => { const p = pts(); for (let i = 1; i < p.length; i++) if (t <= p[i][2]) { const a = p[i - 1], b = p[i], u = ease((t - a[2]) / Math.max(1e-6, b[2] - a[2])); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; } return p[p.length - 1]; };
  const place = (x, y) => { m.style.transform = `translate3d(${x}px, ${y}px, 0)`; const onBar = y < desk.TOP; m.classList.toggle("on-bar", onBar); halo(x, y, onBar && empty(x, y)); };
  // The ring only shows over an empty part of the bar, as in Lens: never over a button.
  const empty = (x, y) => { try { return !desk.topbar.contentDocument?.elementFromPoint(x, y)?.closest?.(HIT); } catch { return true; } };
  const tick = (now) => { if (!t0) t0 = now; const [x, y] = at(((now - t0) % LOOP) / LOOP); place(x, y); raf = requestAnimationFrame(tick); };
  const run = () => { const go = seen && !held && !own && !document.hidden; m.classList.toggle("is-off", !go && !matchMedia("(prefers-reduced-motion: reduce)").matches); if (go && !raf) { t0 = 0; raf = requestAnimationFrame(tick); } else if (!go && raf) { cancelAnimationFrame(raf); raf = 0; if (!own) halo(0, 0, false); } };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    // No movement: the mouse rests on the bar with the ring showing, once the bar has loaded.
    const still = () => { const W = desk.W; place(W * 0.42, desk.TOP / 2 + 1); };
    new IntersectionObserver(([e]) => { if (e.isIntersecting) { still(); setTimeout(still, 1500); setTimeout(still, 4000); } }, { threshold: 0.3 }).observe(host);
    return;
  }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }, { threshold: 0.3 }).observe(host);
  document.addEventListener("visibilitychange", run);
  // Your own pointer takes over: the drawn mouse steps aside, and the ring follows you on the bar.
  host.addEventListener("pointerenter", () => { held = true; run(); });
  host.addEventListener("pointerleave", () => { held = false; own = false; halo(0, 0, false); run(); });
  const wire = () => {
    const doc = desk.topbar.contentDocument; if (!doc?.head || doc.__dkHalo) return; doc.__dkHalo = true;
    // The bar is drawn scaled inside the page. Give it a layer of its own while the ring shows, and move
    // the ring without a glide, so the browser redraws the whole bar each step, not a patch of it.
    const st = doc.createElement("style"); st.textContent = '.topbar[data-halo="on"]{transition:none!important;will-change:transform;transform:translateZ(0);-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-size:100% 100%;mask-size:100% 100%}'; doc.head.append(st);
    doc.addEventListener("pointermove", (e) => { own = true; halo(e.clientX, e.clientY, !e.target.closest?.(HIT)); });
    doc.addEventListener("pointerleave", () => { halo(0, 0, false); });
    doc.documentElement.addEventListener("mouseleave", () => { halo(0, 0, false); });
  };
  desk.topbar.addEventListener("load", wire); wire();
}


// ---- Open source: the credits feed and the reel ---------------------------------------------------
// The feed walks every project in the build (data/credits.json, the same file the Credits page and
// Settings › About › Open source read): the featured ones first, with what Lens uses them for.
{
  const box = document.querySelector("[data-oc-feed]");
  if (box) {
    const list = box.querySelector(".oc-list"), count = box.querySelector("[data-oc-count]"), pauseBtn = box.querySelector("[data-oc-pause]");
    const escH = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    let items = null, i = 6, timer = 0, seen = false, paused = false, hover = false, data = null;
    const load = async () => (data ??= await fetch(new URL("../data/credits.json", import.meta.url)).then((r) => r.json()));
    const row = (f) => { const li = document.createElement("li"); li.className = "oc-row"; li.innerHTML = `<a href="${escH(f.href)}" rel="noopener"><span class="oc-row-t"><b>${escH(f.name)}</b><span class="oc-row-by">${escH(f.by)}</span>${f.licence ? `<span class="cr-chip">${escH(f.licence)}</span>` : ""}</span><span class="oc-row-l">${escH(f.line)}</span></a>`; return li; };
    const step = () => {
      if (!items) return;
      const f = items[i % items.length]; i++;
      const li = row(f); list.prepend(li);
      li.animate([{ opacity: 0, transform: "translateY(-14px)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      while (list.children.length > 6) list.lastElementChild.remove();
      count.textContent = `${((i - 1) % items.length) + 1} of ${items.length}`;
    };
    const run = async () => {
      const go = seen && !paused && !hover && !document.hidden && !reducedMotion();
      if (go && !timer) {
        if (!items) { const d = await load(); const seenNames = new Set(d.featured.map((f) => f.name.toLowerCase())); items = [...d.featured.map((f) => ({ name: f.name, by: f.by, licence: f.licence, line: f.line, href: f.repo ? `https://github.com/${f.repo}` : f.url })), ...d.projects.filter((p) => !seenNames.has(p.name.toLowerCase())).map((p) => ({ name: p.name, by: p.by, licence: p.licence, line: p.desc || p.packages.join(", "), href: p.repo }))]; }
        timer = setInterval(step, 2400);
      } else if (!go && timer) { clearInterval(timer); timer = 0; }
    };
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }, { threshold: 0.2 }).observe(box);
    document.addEventListener("visibilitychange", run);
    box.addEventListener("pointerenter", () => { hover = true; run(); });
    box.addEventListener("pointerleave", () => { hover = false; run(); });
    box.addEventListener("focusin", () => { hover = true; run(); });
    box.addEventListener("focusout", () => { hover = false; run(); });
    pauseBtn?.addEventListener("click", () => { paused = !paused; pauseBtn.setAttribute("aria-pressed", String(paused)); pauseBtn.textContent = paused ? "Play" : "Pause"; run(); });
    if (reducedMotion() && pauseBtn) pauseBtn.hidden = true;
    const roll = document.querySelector("[data-oc-roll]");
    if (roll) { roll.hidden = false; let mod = null; roll.addEventListener("click", async () => { const [m, d] = await Promise.all([mod ?? import("../live/credits-reel.js"), load()]); mod = m; m.playCredits(d); }); }
  }
}


// ---- "And the extras": a list of small features and one stage that plays the picked one ----------
{
  const box = document.getElementById("extras");
  if (box) {
    const tabs = [...box.querySelectorAll(".xt-tab")], stage = box.querySelector(".xt-stage"), pic = box.querySelector(".xt-pic"), name = box.querySelector(".xt-name"), pts = box.querySelector(".xt-pts");
    let seen = false, cur = 0;
    const playIt = () => { const v = pic.querySelector("video"); if (!v) return; if (seen && !reducedMotion() && !document.hidden) v.play().catch(() => {}); else v.pause(); };
    const pick = (i, focus = false) => {
      cur = (i + tabs.length) % tabs.length;
      const t = tabs[cur];
      tabs.forEach((x, k) => { x.setAttribute("aria-selected", String(k === cur)); x.tabIndex = k === cur ? 0 : -1; });
      if (focus) t.focus();
      stage.setAttribute("aria-labelledby", t.id);
      const v = document.createElement("video");
      Object.assign(v, { muted: true, playsInline: true, loop: true, preload: "none", poster: t.dataset.poster });
      v.setAttribute("aria-label", t.dataset.name);
      v.innerHTML = `<source src="media/${t.dataset.clipId}.mp4" type="video/mp4">`;
      pic.replaceChildren(v);
      if (!reducedMotion()) pic.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
      name.textContent = t.dataset.name;
      pts.replaceChildren(...JSON.parse(t.dataset.points).map((p) => Object.assign(document.createElement("li"), { textContent: p })));
      playIt();
    };
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => pick(i));
      t.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); pick(cur + 1, true); } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); pick(cur - 1, true); } });
    });
    pic.addEventListener("click", () => { const v = pic.querySelector("video"); if (v) v.paused ? v.play().catch(() => {}) : v.pause(); });
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; playIt(); }, { threshold: 0.35 }).observe(box);
    document.addEventListener("visibilitychange", playIt);
  }
}
