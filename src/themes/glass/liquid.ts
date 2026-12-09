/**
 * Liquid, the clear glass finish (docs/LIQUID_GLASS.md).
 *
 * The problem. Every Lens surface is its own transparent window, and CSS `backdrop-filter` only
 * blurs what is inside a window, never the desktop behind it (docs/CORE_PATCH_PLAN.md §4). A live
 * blur would also cost every frame (DESIGN.md §9: no `backdrop-filter` in new code).
 *
 * The trick. Lens draws the wallpaper itself. When the wallpaper changes, the wallpaper window makes
 * one small, already-blurred still of it (makeGlassStill, about 160×90 px, a few KB) and keeps it in
 * localStorage, which every Lens window shares. A window that wears Liquid paints that still behind
 * its glass with `background-attachment: fixed`, offset by where the window sits on its screen, so
 * the blurred wallpaper lines up with the real one underneath. Light lines, a sheen and an inner
 * glow on top give the thick, wet edge. Nothing is blurred live, nothing runs per frame: a picture
 * is painted once and composited like any other.
 *
 * Readable on any wallpaper. The still also carries a 16×9 grid of the blurred wallpaper's colours.
 * Each window works out the least tint of its theme's surface that keeps body and secondary text at
 * 4.5:1 over the worst cell, with the sheen counted in (glassScrim): one tint for panels full of
 * small text, a lighter one for the Dock and the Top Bar (glassInks). A calm dark wallpaper gets
 * clear glass; a bright busy one gets more frost.
 *
 * Falls back to a frosted solid (the same finish with full tint) when Windows' transparency effects
 * are off, the person asks for reduced transparency or high contrast, or no still exists yet
 * (Windows' own wallpaper, or a live scene whose frame can't be read).
 */
import { contrastRatio } from "../packs";

export const GLASS_STILL_KEY = "lens.liquidGlass.v1";
/** Size of the colour grid the scrim is checked against. */
export const GRID_W = 16;
export const GRID_H = 9;
/** Strongest white the sheen adds over any point of the glass (src/dock/finishes.css `.df-liquid`):
 *  softer on dark themes, where white light eats into light text. */
export const SHEEN_MAX = { dark: 0.13, light: 0.24 } as const;
/** Tint used when there is no still: a frosted solid. */
export const NO_STILL_SCRIM = 0.9;

export interface GlassStill {
  /** JPEG data URL of the blurred wallpaper. */
  url: string;
  /** The wallpaper's place on its screen, in CSS px (screen-relative, so "same on every screen" lines up everywhere). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** GRID_W × GRID_H colours (#RRGGBB) of the blurred wallpaper, row by row. */
  cells: string[];
}

/* ---------- colour maths (pure, tested) ---------- */

const hex2 = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");
const rgb = (hex: string): [number, number, number] => {
  const c = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
};
/** `top` at `alpha` over `bottom`, both #RRGGBB, as the compositor mixes them (sRGB). */
export function over(top: string, alpha: number, bottom: string): string {
  const t = rgb(top), b = rgb(bottom);
  return "#" + [0, 1, 2].map((i) => hex2(t[i] * alpha + b[i] * (1 - alpha))).join("").toUpperCase();
}

/** Does every ink keep `target` contrast over every cell, at tint `a` and sheen `sheen`? */
function readable(cells: readonly string[], base: string, inks: readonly string[], a: number, sheen: number, target: number): boolean {
  return cells.every((cell) => {
    const under = over(base, a, cell);
    const lit = sheen > 0 ? over("#FFFFFF", sheen, under) : under;
    return inks.every((ink) => Math.min(contrastRatio(ink, under), contrastRatio(ink, lit)) >= target);
  });
}

export interface GlassTint {
  /** Tint of the theme's surface over the wallpaper, 0 to 1. */
  alpha: number;
  /** White of the sheen at its brightest, 0 to SHEEN_MAX. */
  sheen: number;
}

/**
 * The least tint of `base` (0 to 1, in 0.02 steps) over every cell that keeps each ink at `target`
 * contrast, with the sheen's white counted in where it hurts (light ink) and left out where it
 * helps (dark ink). When even a full tint is not enough (a theme whose secondary text is close to
 * the line), the sheen is halved, then dropped: text comes before shine.
 */
export function glassScrim(cells: readonly string[], base: string, inks: readonly string[], scheme: "dark" | "light" = "dark", target = 4.5): GlassTint {
  const valid = cells.filter((c) => /^#[0-9a-f]{6}$/i.test(c));
  const max = SHEEN_MAX[scheme];
  for (const sheen of [max, max / 2, 0]) {
    if (!valid.length) {
      if (readable([base], base, inks, 1, sheen, target)) return { alpha: NO_STILL_SCRIM, sheen };
      continue;
    }
    for (let i = 0; i <= 50; i++) {
      const a = i / 50;
      if (readable(valid, base, inks, a, sheen, target)) return { alpha: a, sheen };
    }
  }
  return { alpha: valid.length ? 1 : NO_STILL_SCRIM, sheen: 0 };
}

/** The CSS colour of the tint layer. */
export function scrimColor(base: string, alpha: number): string {
  const [r, g, b] = rgb(base);
  return `rgb(${r} ${g} ${b} / ${alpha})`;
}

/* ---------- the still: made once by the wallpaper window ---------- */

type Drawable = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;

function naturalSize(el: Drawable): [number, number] {
  if (el instanceof HTMLImageElement) return [el.naturalWidth, el.naturalHeight];
  if (el instanceof HTMLVideoElement) return [el.videoWidth, el.videoHeight];
  return [el.width, el.height];
}

/**
 * A blurred still of what the wallpaper window shows: `el` fitted like the wallpaper (cover by
 * default) into the window's `w`×`h`, then dimmed like it. Returns null for an empty or unreadable
 * frame (a tainted canvas, a WebGL scene whose buffer is already cleared).
 */
export function makeGlassStill(el: Drawable, view: { x: number; y: number; w: number; h: number }, opts: { fit?: string; dim?: number } = {}): GlassStill | null {
  const [nw, nh] = naturalSize(el);
  if (!nw || !nh || !view.w || !view.h) return null;
  const W = 160, H = Math.max(1, Math.round((160 * view.h) / view.w));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  // Fit as the wallpaper does: cover (default), contain, fill, or the picture's own size, centred.
  const fit = opts.fit || "cover";
  const sx = W / nw, sy = H / nh;
  const k = fit === "fill" ? 0 : fit === "contain" ? Math.min(sx, sy) : fit === "center" ? W / view.w : Math.max(sx, sy);
  const dw = fit === "fill" ? W : nw * k, dh = fit === "fill" ? H : nh * k;
  try {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    // At 1/12 scale a 4 px blur is ~48 px on screen: the frost of a thick pane. Saturation lifts the
    // colour the way light gathers in glass.
    ctx.filter = "blur(4px) saturate(1.7)";
    ctx.drawImage(el, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.filter = "none";
    if (opts.dim) {
      ctx.fillStyle = `rgb(0 0 0 / ${Math.max(0, Math.min(0.8, opts.dim / 100))})`;
      ctx.fillRect(0, 0, W, H);
    }
    const g = document.createElement("canvas");
    g.width = GRID_W;
    g.height = GRID_H;
    const gctx = g.getContext("2d", { willReadFrequently: true });
    if (!gctx) return null;
    gctx.drawImage(c, 0, 0, GRID_W, GRID_H);
    const px = gctx.getImageData(0, 0, GRID_W, GRID_H).data;
    const cells: string[] = [];
    let lit = 0;
    for (let i = 0; i < px.length; i += 4) {
      cells.push(("#" + hex2(px[i]) + hex2(px[i + 1]) + hex2(px[i + 2])).toUpperCase());
      lit += px[i] + px[i + 1] + px[i + 2];
    }
    // A cleared WebGL buffer reads back as pure black everywhere: no still rather than a black pane.
    if (lit === 0) return null;
    return { url: c.toDataURL("image/jpeg", 0.82), ...view, cells };
  } catch {
    return null; // tainted or undecodable
  }
}

/** Where this window's screen starts, so stills line up per screen. */
function screenOrigin(): [number, number] {
  const s = window.screen as Screen & { availLeft?: number; availTop?: number };
  return [s.availLeft ?? 0, s.availTop ?? 0];
}

/** The wallpaper window's place on its screen, for makeGlassStill. */
export function wallpaperView(): { x: number; y: number; w: number; h: number } {
  const [ox, oy] = screenOrigin();
  return { x: window.screenX - ox, y: window.screenY - oy, w: window.innerWidth, h: window.innerHeight };
}

/** Keeps the still for every Lens window. Unchanged stills are not written again (no storage events). */
export function saveGlassStill(still: GlassStill | null): void {
  try {
    if (!still) {
      if (localStorage.getItem(GLASS_STILL_KEY) !== null) localStorage.removeItem(GLASS_STILL_KEY);
      return;
    }
    const json = JSON.stringify(still);
    if (localStorage.getItem(GLASS_STILL_KEY) !== json) localStorage.setItem(GLASS_STILL_KEY, json);
  } catch {
    /* storage full or off: glass falls back to frost */
  }
}

export function readGlassStill(): GlassStill | null {
  try {
    const raw = localStorage.getItem(GLASS_STILL_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as GlassStill;
    if (typeof s.url !== "string" || !s.url.startsWith("data:image/") || !Array.isArray(s.cells)) return null;
    return s;
  } catch {
    return null;
  }
}

/* ---------- wearing it: every window with the finish ---------- */

export interface GlassWearer {
  /** The finish the desktop wears (dock.finish). */
  finish: string | undefined;
  base: string;
  scheme: "dark" | "light";
  inks: string[];
  /** Windows' transparency effects (Settings › Personalisation › Colours). */
  transparency: boolean;
  highContrast: boolean;
}

const VARS = ["--lg-wall", "--lg-scrim", "--lg-scrim-bar", "--lg-sheen", "--lg-secondary", "--lg-secondary-bar"] as const;

/**
 * Text on glass. Secondary text moves towards the body ink (half way on panels, most of the way on
 * the Dock and the Top Bar, which hold a clock and a few labels and no paragraphs), so the glass can
 * stay clearer for the same 4.5:1. Panels get a little headroom for the washes cards lay on them.
 */
export function glassInks(inks: readonly string[]): { panel: string[]; bar: string[] } {
  const fg = inks[0];
  const secondary = inks[1] ?? fg;
  return { panel: [fg, over(fg, 0.5, secondary)], bar: [fg, over(fg, 0.85, secondary)] };
}
export const PANEL_TARGET = 4.7;
export const BAR_TARGET = 4.5;
let lastWearer: GlassWearer | null = null;
let listening = false;
let lastKey = "";

function reducedTransparency(): boolean {
  try {
    return window.matchMedia?.("(prefers-reduced-transparency: reduce)").matches || window.matchMedia?.("(forced-colors: active)").matches || false;
  } catch {
    return false;
  }
}

function paint(): void {
  const w = lastWearer;
  const root = document.documentElement;
  if (!w || w.finish !== "liquid") {
    if (lastKey) for (const v of VARS) root.style.removeProperty(v);
    delete root.dataset.liquid;
    lastKey = "";
    return;
  }
  const clear = w.transparency && !w.highContrast && !reducedTransparency();
  const still = clear ? readGlassStill() : null;
  const [ox, oy] = screenOrigin();
  const dx = still ? Math.round(still.x - (window.screenX - ox)) : 0;
  const dy = still ? Math.round(still.y - (window.screenY - oy)) : 0;
  const cells = clear && still ? still.cells : [];
  const inks = glassInks(w.inks);
  const panel = glassScrim(cells, w.base, inks.panel, w.scheme, PANEL_TARGET);
  const bar = glassScrim(cells, w.base, inks.bar, w.scheme, BAR_TARGET);
  const tint = { sheen: Math.min(panel.sheen, bar.sheen) };
  const alpha = !clear ? 1 : panel.alpha;
  const barAlpha = !clear ? 1 : bar.alpha;
  const key = `${still?.url.length ?? 0}|${still?.url.slice(-24) ?? ""}|${dx}|${dy}|${still?.w}|${still?.h}|${alpha}|${barAlpha}|${tint.sheen}|${inks.panel[1]}|${w.base}|${w.scheme}`;
  if (key === lastKey) return;
  lastKey = key;
  if (still) root.style.setProperty("--lg-wall", `url("${still.url}") ${dx}px ${dy}px / ${still.w}px ${still.h}px no-repeat fixed`);
  else root.style.removeProperty("--lg-wall");
  root.style.setProperty("--lg-scrim", scrimColor(w.base, alpha));
  root.style.setProperty("--lg-scrim-bar", scrimColor(w.base, barAlpha));
  root.style.setProperty("--lg-secondary", inks.panel[1]);
  root.style.setProperty("--lg-secondary-bar", inks.bar[1]);
  // The stylesheet's sheen is two layers: the peak and 0.6 × it (finishes.css .df-liquid).
  root.style.setProperty("--lg-sheen", String(Math.round((tint.sheen / 1.6) * 1000) / 1000));
  root.dataset.liquid = still ? "clear" : "frost";
}

/**
 * Called by applyThemeToDocument on every config change, in every window. Cheap when nothing
 * changed; does nothing at all unless the finish is Liquid.
 */
export function applyLiquidGlass(wearer: GlassWearer): void {
  if (typeof document === "undefined") return;
  lastWearer = wearer;
  if (!listening && wearer.finish === "liquid") {
    listening = true;
    // A new still from the wallpaper window arrives as a storage event in every other window.
    window.addEventListener("storage", (e) => {
      if (e.key === GLASS_STILL_KEY || e.key === null) paint();
    });
    // A flyout is shown somewhere new, or the window moved: line the still up again.
    window.addEventListener("resize", paint);
    window.addEventListener("focus", paint);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") paint();
    });
  }
  paint();
}
