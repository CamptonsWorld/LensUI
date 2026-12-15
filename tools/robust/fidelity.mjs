// UI fidelity guard (DESIGN.md §9, docs/TESTING.md › Fidelity): the Dock and the Top Bar keep every
// control whole, at its real size and in its own place, in every Dock style, at every screen edge, at
// common screen sizes, with Lens Music playing or not, in a dark and a light pack. Geometry checks
// rather than pixel goldens, so a new style, a new control or a new size is covered without
// recording hundreds of images. It fails when anything is:
//
//   clipped    a control, icon, picture or text reaches outside a box that hides overflow, or off
//              the window (the Dock's music player cut off by its grid cell, 2026-12-10)
//   squashed   an icon or picture drawn narrower or flatter than it is (the Dock's music player
//              pressed into a 36 px cell), or a control smaller than a fingertip-safe 14 px
//   cut text   a label wider than its box with no ellipsis and no marquee
//   overlap    two controls on top of each other
//   missing    a part the state promises is not on screen (the music player, the clock, the gear)
//
//   node tools/robust/build.mjs && node tools/robust/fidelity.mjs
//   FIDELITY_ONLY=dock-taskbar,topbar   FIDELITY_SHOTS=1   # subset (id prefixes) · save every render
//
// A failing render is always saved to tools/robust/out-fidelity/ with its findings, so the person
// fixing it sees what broke. Something that may legitimately sit outside its box (a scroller, a
// marquee under a mask, a glow) is skipped by rule below, or marked data-fidelity="skip" in the app.
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { serve, launch, openSurface, here } from "./lib.mjs";

const STYLES = ["floating", "slim", "taskbar", "studio", "minimal", "split", "islands", "unified"];
const ONLY = (process.env.FIDELITY_ONLY || "").split(",").filter(Boolean);
const SHOTS = process.env.FIDELITY_SHOTS === "1";
const outDir = join(here, "out-fidelity");
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

/** Dock: every style, every edge, music on and off; two screen sizes on the bottom edge, where most Docks live. */
const DOCK_STATES = [];
for (const style of STYLES) {
  for (const music of [false, true]) {
    const m = music ? "&music=1" : "";
    const tag = music ? "-music" : "";
    for (const [w, h] of [[1920, 760], [1366, 640]]) {
      for (const preset of ["obsidian", "alabaster-daylight"]) {
        DOCK_STATES.push({ id: `dock-${style}-bottom${tag}-${w}-${preset}`, surface: "dock", preset, query: `dockStyle=${style}${m}`, width: w, height: h, music });
      }
    }
    DOCK_STATES.push({ id: `dock-${style}-top${tag}`, surface: "dock", query: `dockStyle=${style}&dockPos=top${m}`, width: 1920, height: 760, music });
    for (const pos of ["left", "right"]) {
      DOCK_STATES.push({ id: `dock-${style}-${pos}${tag}`, surface: "dock", query: `dockStyle=${style}&dockPos=${pos}${m}`, width: 760, height: 1080, music });
    }
    // The smallest and largest icon sizes the Dock offers, on a small screen.
    for (const icon of [34, 54]) {
      DOCK_STATES.push({ id: `dock-${style}-icons${icon}${tag}`, surface: "dock", query: `dockStyle=${style}&dockIcon=${icon}${m}`, width: 1366, height: 640, music });
    }
  }
}

// Skin kits (docs/plans/skin-kits.md) redraw the bar's parts: each kit on the Dock style it draws
// on, with music, on a big and a small screen.
for (const [kit, style] of [["bevel-95", "taskbar"], ["meadow-blue", "taskbar"], ["sky-glass", "taskbar"], ["gel-candy", "floating"], ["quiet-hills", "floating"]]) {
  for (const [w, h] of [[1920, 760], [1366, 640]]) {
    DOCK_STATES.push({ id: `dock-kit-${kit}-music-${w}`, surface: "dock", preset: `look-${kit}`, query: `dockStyle=${style}&music=1`, width: w, height: h, music: true });
  }
}

/**
 * Top Bar: screen widths from a 4K-scaled desktop down to a small laptop at 150 %, each bar height
 * the setting offers, the full-width strip and the floating pill, the music player in the bar, and
 * a Dock style that takes the clock and tray (the bar then has more room, and nothing may move).
 */
const TOPBAR_STATES = [];
for (const w of [1920, 1366, 1280, 1024]) {
  for (const preset of ["obsidian", "alabaster-daylight"]) {
    TOPBAR_STATES.push({ id: `topbar-${w}-${preset}`, surface: "topbar", preset, query: "", width: w });
    TOPBAR_STATES.push({ id: `topbar-music-${w}-${preset}`, surface: "topbar", preset, query: "music=1&musicMini=topbar", width: w, topMusic: true });
  }
}
for (const height of [28, 34, 44]) {
  for (const floating of [false, true]) {
    const cfg = `c.topBar.height = ${height}; c.topBar.floating = ${floating};`;
    TOPBAR_STATES.push({ id: `topbar-h${height}${floating ? "-floating" : ""}`, surface: "topbar", query: "music=1&musicMini=topbar", width: 1366, height: height + (floating ? 16 : 0), config: cfg, topMusic: true });
  }
}
// The Top Bar's own choices (0.7.3, src/topbar/items.ts): clock in the middle, time only, 24 h,
// parts taken off, its own rim, and the tallest bar with every part on.
TOPBAR_STATES.push({ id: "topbar-custom-centre-clock", surface: "topbar", query: "music=1&musicMini=topbar", width: 1366, topMusic: true, config: "c.topBar.clockPosition = 'center'; c.topBar.clockFormat = 'time'; c.topBar.clockHours = '24';" });
TOPBAR_STATES.push({ id: "topbar-custom-few-parts", surface: "topbar", query: "", width: 1024, config: "c.topBar.hiddenItems = ['launcher', 'overview', 'desktops', 'keyboard', 'battery']; c.topBar.edge = 'razor';" });
TOPBAR_STATES.push({ id: "topbar-custom-tall-1024", surface: "topbar", query: "music=1&musicMini=topbar", width: 1024, height: 44, topMusic: true, config: "c.topBar.height = 44;" });
// The bar as it comes: no search pill (topBar.showSearch is off by default).
TOPBAR_STATES.push({ id: "topbar-no-search-1366", surface: "topbar", query: "", width: 1366, noSearch: true, config: "c.topBar.showSearch = false;" });
for (const kit of ["gel-candy", "quiet-hills"]) {
  TOPBAR_STATES.push({ id: `topbar-kit-${kit}-1024`, surface: "topbar", preset: `look-${kit}`, query: "music=1&musicMini=topbar", width: 1024, topMusic: true });
}
TOPBAR_STATES.push({ id: "topbar-dock-taskbar", surface: "topbar", query: "dockStyle=taskbar", width: 1366, systemInDock: true });
TOPBAR_STATES.push({ id: "topbar-music-dock-taskbar", surface: "topbar", query: "dockStyle=taskbar&music=1&musicMini=topbar", width: 1024, systemInDock: true, topMusic: true });

const STATES = [...DOCK_STATES, ...TOPBAR_STATES].filter((s) => !ONLY.length || ONLY.some((o) => s.id.startsWith(o)));

/**
 * Runs in the page. Returns the list of findings for everything visible under `rootSel`.
 * `expect` names parts that must be on screen and whole.
 */
function audit({ rootSel, expect }) {
  // eslint-disable-next-line no-param-reassign
  const root = document.querySelector(rootSel);
  if (!root) return [{ kind: "missing", what: rootSel, detail: "the surface did not render" }];
  const findings = [];
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const TOL = 1.5;

  const describe = (el) => {
    const label = el.getAttribute("aria-label") || el.getAttribute("title") || "";
    const cls = typeof el.className === "string" ? el.className : el.getAttribute("class") || "";
    const tag = el.tagName.toLowerCase();
    const first = cls.split(/\s+/).filter(Boolean).slice(0, 2).join(".");
    const text = (el.textContent || "").trim().slice(0, 24);
    return `${tag}${first ? "." + first : ""}${label ? ` "${label}"` : text && tag !== "svg" ? ` "${text}"` : ""}`;
  };
  const styleOf = (el) => getComputedStyle(el);
  /** Shown to a person: laid out, not hidden, not faded out (an exit or a closed flyout). */
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 0.5 || r.height < 0.5) return false;
    let opacity = 1;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = styleOf(e);
      if (cs.display === "none" || cs.visibility === "hidden" || cs.visibility === "collapse") return false;
      opacity *= Number(cs.opacity);
      if (opacity < 0.05) return false;
      if (e.hasAttribute("hidden") || e.getAttribute("aria-hidden") === "true" && e !== el && e.matches(".lens-flyout, [role=dialog], [role=menu]")) return false;
    }
    return true;
  };
  /** Something that may sit outside its box on purpose. */
  const skipped = (el) =>
    !!el.closest(
      [
        "[data-fidelity='skip']",
        // Marquees scroll under a fade mask; tooltips, menus and hover cards are other states.
        "[class*='marquee']",
        ".dock-tooltip",
        ".lens-tip",
        ".dock-ctx-menu",
        ".dock-hover-card",
        ".dock-launcher-drawer",
        // The search field is clipped closed by design until Search opens (FLIP clip, G-11).
        ".topbar-search-glide-input",
        ".dock-search-glide-input",
        // Glows, halos and level meters paint past their boxes.
        "[class*='glow']",
        "[class*='halo']",
        "[class*='visualizer']",
        "[class*='-viz']",
      ].join(", "),
    );
  const hasMask = (cs) => (cs.maskImage && cs.maskImage !== "none") || (cs.webkitMaskImage && cs.webkitMaskImage !== "none");
  /** The nearest ancestors that cut off what is outside them (overflow hidden/clip, not scrollers). */
  const clippers = (el) => {
    const list = [];
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      const cs = styleOf(e);
      const cut = (v) => v === "hidden" || v === "clip";
      const scroll = (v) => v === "auto" || v === "scroll";
      if (scroll(cs.overflowX) || scroll(cs.overflowY)) return list; // inside a scroller: its own rules
      if (hasMask(cs)) return list;
      if (cut(cs.overflowX) || cut(cs.overflowY)) list.push({ e, x: cut(cs.overflowX), y: cut(cs.overflowY) });
    }
    return list;
  };

  const interactive = [...root.querySelectorAll("button, [role=button], [role=switch], [role=radio], [role=tab], a[href], input:not([type=hidden]), select")].filter(
    (el) => shown(el) && !skipped(el),
  );
  const media = [...root.querySelectorAll("img, svg, canvas, video, [class*='art'], [class*='cover']")].filter(
    (el) => shown(el) && !skipped(el) && !(el.tagName.toLowerCase() === "svg" && el.parentElement?.closest("svg")),
  );
  const texts = [...root.querySelectorAll("*")].filter(
    (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && shown(el) && !skipped(el),
  );
  const seen = new Set();
  const all = [...interactive, ...media, ...texts].filter((el) => (seen.has(el) ? false : (seen.add(el), true)));

  for (const el of all) {
    const r = el.getBoundingClientRect();
    // Off the window: the window is the screen edge for a Dock or bar.
    if (r.left < -TOL || r.top < -TOL || r.right > vw + TOL || r.bottom > vh + TOL) {
      findings.push({ kind: "clipped", what: describe(el), detail: `off the window (${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)} in ${vw}×${vh})` });
      continue;
    }
    for (const c of clippers(el)) {
      const b = c.e.getBoundingClientRect();
      const cs = styleOf(c.e);
      // The padding box: border widths are outside what the box shows.
      const bl = b.left + parseFloat(cs.borderLeftWidth), br = b.right - parseFloat(cs.borderRightWidth);
      const bt = b.top + parseFloat(cs.borderTopWidth), bb = b.bottom - parseFloat(cs.borderBottomWidth);
      const outX = c.x && (r.left < bl - TOL || r.right > br + TOL);
      const outY = c.y && (r.top < bt - TOL || r.bottom > bb + TOL);
      if (outX || outY) {
        const lost = Math.max(bl - r.left, r.right - br, bt - r.top, r.bottom - bb);
        findings.push({ kind: "clipped", what: describe(el), detail: `${Math.round(lost)} px cut off by ${describe(c.e)}` });
        break;
      }
    }
  }

  for (const el of media) {
    const r = el.getBoundingClientRect();
    const tag = el.tagName.toLowerCase();
    if (tag === "svg") {
      // Icons carry their drawn size (lucide: width/height = size). Drawn smaller or out of shape = squashed.
      const aw = parseFloat(el.getAttribute("width") || ""), ah = parseFloat(el.getAttribute("height") || "");
      if (aw > 0 && ah > 0) {
        if (r.width < aw * 0.8 - 0.5 || r.height < ah * 0.8 - 0.5) findings.push({ kind: "squashed", what: describe(el.parentElement || el), detail: `icon drawn ${r.width.toFixed(1)}×${r.height.toFixed(1)}, made at ${aw}×${ah}` });
        else if (Math.abs(r.width / r.height - aw / ah) > 0.15) findings.push({ kind: "squashed", what: describe(el.parentElement || el), detail: `icon out of shape ${r.width.toFixed(1)}×${r.height.toFixed(1)}` });
      }
    } else if (tag === "img" && el.naturalWidth > 0) {
      const fit = styleOf(el).objectFit;
      if (fit !== "cover" && fit !== "contain" && fit !== "scale-down") {
        const want = el.naturalWidth / el.naturalHeight;
        if (Math.abs(r.width / r.height - want) / want > 0.12) findings.push({ kind: "squashed", what: describe(el), detail: `picture stretched to ${r.width.toFixed(0)}×${r.height.toFixed(0)} (made ${el.naturalWidth}×${el.naturalHeight})` });
      }
    } else if (/(^|[-_ ])(art|cover)([-_ ]|$)/.test(typeof el.className === "string" ? el.className : "")) {
      // Album art and covers are square in Lens (docs/MUSIC.md): a cover pressed flat is the music crush.
      const ratio = r.width / r.height;
      if (ratio < 0.8 || ratio > 1.25) findings.push({ kind: "squashed", what: describe(el), detail: `cover drawn ${r.width.toFixed(0)}×${r.height.toFixed(0)}, should be square` });
    }
  }

  for (const el of interactive) {
    const r = el.getBoundingClientRect();
    if (el.tagName.toLowerCase() === "input" && r.width < 4) continue; // a closed field
    if (r.width < 14 || r.height < 14) findings.push({ kind: "squashed", what: describe(el), detail: `control only ${r.width.toFixed(1)}×${r.height.toFixed(1)} px` });
  }

  for (const el of texts) {
    const cs = styleOf(el);
    const cuts = cs.overflowX === "hidden" || cs.overflowX === "clip";
    if (cuts && cs.textOverflow !== "ellipsis" && !hasMask(cs) && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
      findings.push({ kind: "cut text", what: describe(el), detail: `text needs ${el.scrollWidth} px, has ${el.clientWidth}, no ellipsis` });
    }
  }

  // Controls on top of each other (not one inside the other).
  const boxes = interactive.map((el) => ({ el, r: el.getBoundingClientRect() }));
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w <= 2 || h <= 2) continue;
      const small = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
      if ((w * h) / small > 0.15) findings.push({ kind: "overlap", what: describe(a.el), detail: `${Math.round((100 * w * h) / small)} % on top of ${describe(b.el)}` });
    }
  }

  // A Dock style that carries the clock and tray (Taskbar, Studio, Split...) must show them.
  if (document.querySelector(".dock-stage.has-dock-system")) expect = [...expect, [".dock-sys-btn, .dock-sys-icon, [class*='dock-sys'] button", "the clock and tray in the Dock"]];
  for (const [sel, what] of expect) {
    const el = [...root.querySelectorAll(sel)].find(shown);
    if (!el) findings.push({ kind: "missing", what, detail: `nothing shown for ${sel}` });
  }
  return findings;
}

const { base, close } = await serve();
const browser = await launch();
const failures = [];
let count = 0;
for (const st of STATES) {
  const page = await openSurface(browser, base, {
    surface: st.surface,
    preset: st.preset || "obsidian",
    query: st.query,
    width: st.width,
    height: st.height || (st.surface === "topbar" ? 34 : undefined),
    reducedMotion: true,
    fixedTime: "2026-01-14T22:30:00",
    settle: 1400,
  });
  if (st.config) {
    await page.evaluate((src) => {
      const next = JSON.parse(JSON.stringify(window.__lensConfig()));
      new Function("c", src)(next);
      window.__lensSetConfig(next);
      window.__lensEmit("lens://config-updated", next);
    }, st.config);
    await page.waitForTimeout(500);
  }
  const expect = [];
  if (st.surface === "dock") {
    expect.push([".dock-pill button[aria-label='Settings'], .dock-split-pill button[aria-label='Settings']", "the Dock's Settings gear"]);
    if (st.music) expect.push(["[class*='lm-mini']", "the music player in the Dock"]);
  } else {
    if (!st.noSearch) expect.push([".topbar-search-well", "the Top Bar's search"]);
    if (!st.systemInDock) expect.push([".topbar-clock", "the Top Bar's clock"]);
    if (st.topMusic) expect.push(["[class*='lm-mini']", "the music player in the Top Bar"]);
  }
  const rootSel = st.surface === "dock" ? "#root" : ".topbar";
  const found = await page.evaluate(audit, { rootSel, expect });
  const errors = page.problems.errors;
  count++;
  const bad = found.length > 0 || errors.length > 0;
  if (bad || SHOTS) await page.screenshot({ path: join(outDir, `${st.id}.png`) });
  if (bad) failures.push({ id: st.id, findings: found, errors });
  console.log(`${bad ? "FAIL" : "ok  "} ${st.id}${bad ? "\n      " + [...found.map((f) => `${f.kind}: ${f.what}: ${f.detail}`), ...errors].slice(0, 8).join("\n      ") : ""}`);
  await page.context().close();
}
await browser.close();
close();
writeFileSync(join(outDir, "report.json"), JSON.stringify({ renders: count, failures }, null, 2));
console.log(`[fidelity] ${count - failures.length}/${count} renders whole (Dock styles × edges × sizes × music, Top Bar widths × heights × music)`);
if (failures.length) console.log(`[fidelity] screenshots of each failure: ${outDir}`);
process.exit(failures.length ? 1 : 0);
