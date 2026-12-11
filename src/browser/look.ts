// Lens Browser's own colours and styles (Appearance › Colours): any surface colour, flat or raised
// keys, line weight. Missing fields keep the theme's own look. What each colour paints is worked
// out in palette.ts. Pure; tested in src/__tests__/browserLook.test.ts and browserPalette.test.ts.
// Plans: docs/plans/browser-layouts.md, docs/plans/browser-appearance.md.
import type { Appearance } from "./api";

export type ColorKey = "frame" | "page" | "raised" | "text" | "quiet" | "lines";

/** Each colour, the token it sets on the browser root, and its name in Make it yours. */
export const COLOR_KEYS: { id: ColorKey; label: string; token: string }[] = [
  { id: "frame", label: "Frame", token: "--lb-plate" },
  { id: "page", label: "Pages", token: "--lens-bg-base" },
  { id: "raised", label: "Cards and menus", token: "--lens-bg-elevated" },
  { id: "text", label: "Text", token: "--lens-fg" },
  { id: "quiet", label: "Quiet text", token: "--lens-fg-muted" },
  { id: "lines", label: "Lines", token: "--lens-border" },
];

export interface LookPrefs {
  colors: Partial<Record<ColorKey, string>>;
  keys: "raised" | "flat";
  borders: "hairline" | "none" | "bold";
}

export const DEFAULT_LOOK: LookPrefs = { colors: {}, keys: "raised", borders: "hairline" };

const HEX = /^#[0-9a-f]{6}$/i;

export function lookOf(a: Pick<Appearance, "look"> | null | undefined): LookPrefs {
  const l = (a?.look ?? {}) as Partial<LookPrefs>;
  const colors: Partial<Record<ColorKey, string>> = {};
  for (const k of COLOR_KEYS) {
    const v = (l.colors as Record<string, unknown> | undefined)?.[k.id];
    if (typeof v === "string" && HEX.test(v)) colors[k.id] = v.toLowerCase();
  }
  return {
    colors,
    keys: l.keys === "flat" ? "flat" : "raised",
    borders: l.borders === "none" || l.borders === "bold" ? l.borders : "hairline",
  };
}

/** Contrast ratio of two #rrggbb colours (WCAG), or null when either isn't one. */
export function contrast(a: string, b: string): number | null {
  const lum = (h: string) => {
    const m = /^#([0-9a-f]{6})$/i.exec(h.trim());
    if (!m) return null;
    const [r, g, bl] = [0, 2, 4].map((i) => {
      const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const x = lum(a);
  const y = lum(b);
  if (x === null || y === null) return null;
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Text and quiet text below this on the frame, a card or a page would be hard to read, so they're left out (palette.ts). */
export const MIN_TEXT_CONTRAST = 3;

/** Root classes for the key and line styles ("" for the default look). */
export function lookClasses(l: LookPrefs): string {
  return `${l.keys === "flat" ? " lb-keys-flat" : ""}${l.borders === "hairline" ? "" : ` lb-borders-${l.borders}`}`;
}
