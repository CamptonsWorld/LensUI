// Lens Browser's own colours and styles (Make it yours › Colours and style): any surface colour,
// flat or raised keys, line weight. Missing fields keep the theme's own look. Pure; tested in
// src/__tests__/browserLook.test.ts. Plan: docs/plans/browser-layouts.md.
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

/** CSS variables for your colours (written on the browser root). */
export function lookVars(l: LookPrefs): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of COLOR_KEYS) if (l.colors[k.id]) out[k.token] = l.colors[k.id]!;
  return out;
}

/** Root classes for the key and line styles ("" for the default look). */
export function lookClasses(l: LookPrefs): string {
  return `${l.keys === "flat" ? " lb-keys-flat" : ""}${l.borders === "hairline" ? "" : ` lb-borders-${l.borders}`}`;
}
