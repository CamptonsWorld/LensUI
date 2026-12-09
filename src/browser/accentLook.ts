// Lens Browser's own look (Appearance: its own accent, light or dark, theme and colours; the
// surfaces come from palette.ts) and the accent tokens computed for it (src/themes/accentTokens.ts,
// scopedAccentVariables). Pure; tested in src/__tests__/accentApps.test.ts.
import { themeAccentInput, type ScopedLook } from "../themes/accentTokens";
import type { Appearance } from "./api";
import { browserPalette } from "./palette";

export { SCHEME_TOKENS } from "./palette";

/**
 * The look the accent tokens are computed for when Lens Browser paints its own accent, light or
 * dark, theme or colours, so switches, selected items and focus rings stay readable on the
 * browser's own surfaces; null when it follows Lens (the window's tokens already fit).
 */
export function browserAccentLook(appearance: Pick<Appearance, "accent" | "scheme"> & Partial<Pick<Appearance, "theme" | "look">>, theme = themeAccentInput()): ScopedLook | null {
  const p = browserPalette(appearance, { surface: theme?.surface, card: theme?.card });
  // Nothing of the browser's own: the window's tokens already fit.
  if (!appearance.accent && !p.tone && !p.frame && !p.card && !p.fg) return null;
  return {
    accent: appearance.accent ?? theme?.accent ?? "#FAFAFA",
    surface: p.frame ?? theme?.surface ?? "#08080B",
    card: p.card ?? theme?.card ?? "#111116",
    scheme: p.tone ?? theme?.scheme ?? "dark",
    fg: p.fg ?? theme?.fg,
    secondary: p.secondary ?? theme?.secondary,
  };
}
