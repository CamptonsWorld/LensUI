// Every colour Lens Browser paints itself with, worked out in one place from Appearance
// (docs/plans/browser-appearance.md). Each choice changes what its name says, everywhere:
//
//  * Light / Dark is the browser's own. It used to change the words and leave the frame as Lens
//    had it, so Light under a dark Lens theme was dark words on a dark frame.
//  * A theme carries a frame colour. It used to change the accent and the new tab's backdrop only,
//    while its picture promised a tinted browser.
//  * Your Frame colour seeds the rest: pages, cards, words and lines follow it, light or dark, so
//    a pale frame gets dark words by itself.
//  * Text sets every weight of text, not one of five.
//
// Pure; tested in src/__tests__/browserPalette.test.ts. The frame writes `vars` on its root and
// `tone` as data-lb-scheme; accentLook.ts reads the surfaces for the accent's own tokens.
import type { Appearance } from "./api";
import { contrast, lookOf, MIN_TEXT_CONTRAST, type ColorKey, type LookPrefs } from "./look";
import { STOCK_THEMES, type StockTheme } from "./themes";

export type Tone = "light" | "dark";

/** Neutral light and dark, for when the browser picks its own and no colour seeds it. */
export const SCHEME_TOKENS: Record<Tone, Record<string, string>> = {
  dark: {
    "--lb-plate": "#222226", "--lens-ink": "255 255 255", "--lens-shade-k": "1",
    "--lens-pack-base": "#0a0a0b", "--lens-bg-base": "#0a0a0b", "--lens-bg-surface": "#111113", "--lens-bg-elevated": "#18181b", "--lens-bg-hover": "rgba(255,255,255,.06)",
    "--lens-fg": "#ededef", "--lens-fg-strong": "#fafafa", "--lens-fg-secondary": "#b4b4b9", "--lens-fg-muted": "#86868c", "--lens-border": "rgba(255,255,255,.08)",
    "--lens-border-strong": "rgba(255,255,255,.14)", "--lens-on-fg": "#0a0a0b",
  },
  light: {
    "--lb-plate": "#e9e9eb", "--lens-ink": "0 0 0", "--lens-shade-k": "0.22",
    "--lens-pack-base": "#f5f5f3", "--lens-bg-base": "#f5f5f3", "--lens-bg-surface": "#fbfbfa", "--lens-bg-elevated": "#ffffff", "--lens-bg-hover": "rgba(0,0,0,.05)",
    "--lens-fg": "#1c1c1e", "--lens-fg-strong": "#0a0a0b", "--lens-fg-secondary": "#4a4a50", "--lens-fg-muted": "#6e6e75", "--lens-border": "rgba(0,0,0,.08)",
    "--lens-border-strong": "rgba(0,0,0,.14)", "--lens-on-fg": "#ffffff",
  },
};

type Rgb = [number, number, number];
const HEX = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;
const rgb = (hex: string): Rgb => {
  const m = HEX.exec(hex);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [0, 0, 0];
};
const hex = (c: Rgb) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;

/** `a` moved `t` (0 to 1) of the way to `b`. */
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  return hex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as Rgb);
}

const WHITE = "#ffffff";
const BLACK = "#000000";
const ratio = (a: string, b: string) => contrast(a, b) ?? 1;

/** Whether words on this colour should be light (a dark surface) or dark (a light one). */
export function toneOf(surface: string): Tone {
  const onWhite = ratio(WHITE, surface);
  // White words wherever they read comfortably; black only when white would be hard to read.
  return onWhite >= 4.5 || onWhite >= ratio(BLACK, surface) ? "dark" : "light";
}

/** `color`, moved towards `ink` until it reads at `min` on `bg`. */
function readable(color: string, bg: string, min: number, ink: string): string {
  let c = color;
  for (let i = 0; i < 12 && ratio(c, bg) < min; i++) c = mix(c, ink, 0.18);
  return c;
}

/** Every surface, word and line colour from one frame colour. */
export function paletteFrom(frame: string): Record<string, string> {
  const tone = toneOf(frame);
  const dark = tone === "dark";
  const ink = dark ? WHITE : BLACK;
  // A frame that is already black has nowhere darker to go: its cards step up instead.
  const pitch = dark && ratio(frame, BLACK) < 1.12;
  const page = dark ? (pitch ? frame : mix(frame, BLACK, 0.45)) : mix(frame, WHITE, 0.6);
  const card = dark ? (pitch ? mix(frame, WHITE, 0.07) : mix(frame, BLACK, 0.28)) : mix(frame, WHITE, 0.88);
  const fg = readable(mix(frame, ink, 0.92), frame, 7, ink);
  const a = dark ? "255,255,255" : "0,0,0";
  return {
    "--lb-plate": frame,
    "--lens-ink": dark ? "255 255 255" : "0 0 0",
    "--lens-shade-k": dark ? "1" : "0.22",
    "--lens-pack-base": page,
    "--lens-bg-base": page,
    "--lens-bg-surface": dark ? (pitch ? mix(frame, WHITE, 0.04) : mix(frame, BLACK, 0.34)) : mix(frame, WHITE, 0.78),
    "--lens-bg-elevated": card,
    "--lens-bg-hover": `rgba(${a},${dark ? ".07" : ".06"})`,
    "--lens-fg": fg,
    "--lens-fg-strong": readable(mix(frame, ink, 0.98), frame, 7, ink),
    "--lens-fg-secondary": readable(mix(frame, ink, 0.72), frame, 4.5, ink),
    "--lens-fg-muted": readable(mix(frame, ink, 0.56), frame, 3.2, ink),
    "--lens-border": `rgba(${a},${dark ? ".1" : ".1"})`,
    "--lens-border-strong": `rgba(${a},${dark ? ".17" : ".17"})`,
    "--lens-on-fg": dark ? mix(frame, BLACK, 0.7) : WHITE,
  };
}

/** The stock theme whose colours the browser wears: the one last picked, while its light or dark still holds. */
export function activeTheme(a: Pick<Appearance, "scheme"> & Partial<Pick<Appearance, "theme">>): StockTheme | null {
  const t = STOCK_THEMES.find((x) => x.id === a.theme);
  return t && t.patch.scheme === a.scheme ? t : null;
}

export interface Palette {
  /** Light or dark when the browser paints its own surfaces; null when it wears Lens's. */
  tone: Tone | null;
  /** CSS variables for the browser's root. */
  vars: Record<string, string>;
  /** The frame, card and text colours as hex, when the browser's own (for the accent's tokens). */
  frame: string | null;
  card: string | null;
  fg: string | null;
  secondary: string | null;
}

/** What Lens's own theme paints, to judge a colour of yours against when the browser follows Lens. */
export interface LensSurfaces {
  surface?: string | null;
  card?: string | null;
}

const hexOr = (v: string | undefined): string | null => (v && HEX.test(v) ? v : null);

/**
 * The browser's colours for an Appearance. Order: Lens's theme, then the browser's own light or
 * dark, then the theme's frame, then your colours (Frame seeds the rest; Pages, Cards, Text,
 * Quiet text and Lines each replace their own).
 */
export function browserPalette(a: Pick<Appearance, "scheme"> & Partial<Pick<Appearance, "theme" | "look">>, lens: LensSurfaces = {}): Palette {
  const look: LookPrefs = lookOf(a as Pick<Appearance, "look">);
  const c = look.colors;
  const own = a.scheme === "auto" ? null : a.scheme;
  const seed = c.frame ?? activeTheme(a)?.frame ?? null;
  const vars: Record<string, string> = seed ? paletteFrom(seed) : own ? { ...SCHEME_TOKENS[own] } : {};
  const tone: Tone | null = seed ? toneOf(seed) : own;

  if (c.page) {
    vars["--lens-bg-base"] = c.page;
    vars["--lens-pack-base"] = c.page;
  }
  if (c.raised) vars["--lens-bg-elevated"] = c.raised;

  // Words must read on what they sit on: the frame and the cards. A colour that wouldn't is left
  // out (the control that undoes it would vanish with everything else).
  const frame = hexOr(vars["--lb-plate"]) ?? hexOr(lens.surface ?? undefined);
  const card = hexOr(vars["--lens-bg-elevated"]) ?? hexOr(lens.card ?? undefined);
  const reads = (v: string) => [frame, card, c.page ?? null].every((bg) => !bg || ratio(v, bg) >= MIN_TEXT_CONTRAST);
  const text = c.text && reads(c.text) ? c.text : null;
  const quiet = c.quiet && reads(c.quiet) ? c.quiet : null;
  if (text) {
    // Every weight of text follows: strong, body, secondary and quiet, and the ink of placeholders.
    const under = frame ?? "var(--lb-plate)";
    const towards = (pct: number) => (frame ? mix(text, frame, 1 - pct / 100) : `color-mix(in srgb, ${text} ${pct}%, ${under})`);
    vars["--lens-fg"] = text;
    vars["--lens-fg-strong"] = text;
    vars["--lens-fg-secondary"] = towards(80);
    vars["--lens-fg-muted"] = towards(62);
    vars["--lens-ink"] = rgb(text).join(" ");
  }
  if (quiet) vars["--lens-fg-muted"] = quiet;

  if (c.lines && look.borders !== "none") {
    // The Lines style decides first: none hides them, strong colours the strong line too.
    if (look.borders === "bold") vars["--lens-border-strong"] = c.lines;
    else {
      vars["--lens-border"] = c.lines;
      vars["--lens-border-strong"] = c.lines;
    }
  }
  return { tone, vars, frame: hexOr(vars["--lb-plate"]), card: hexOr(vars["--lens-bg-elevated"]), fg: hexOr(vars["--lens-fg"]), secondary: hexOr(vars["--lens-fg-secondary"]) };
}

/** What each colour of yours changes, in the words Appearance shows beside it. */
export const COLOR_LINES: Record<ColorKey, string> = {
  frame: "The sidebar and the top bar. The rest follows it.",
  page: "The new tab page and Lens docs.",
  raised: "Cards, menus and pop-ups.",
  text: "Every word in the browser.",
  quiet: "Hints, counts and placeholder words.",
  lines: "Outlines and dividers.",
};
