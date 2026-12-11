/**
 * The Dock's and the Top Bar's own colour, set directly (Build your Dock, Settings › Dock & Bar),
 * over whatever material (`dock.finish`) they wear. Config: `dock.plateColor` / `dock.plateOpacity`,
 * `topBar.barColor` / `topBar.barOpacity` ("" = follow the material; the Top Bar's "" wears the
 * Dock's colour). The material keeps its edge, border and shadow; only the fill changes, and the
 * text on it turns dark or light to stay readable (the finishes' own ink classes).
 */
import type React from "react";
import { dockFinishClasses } from "./finishes";

export const BAR_OPACITY_MIN = 40;

/** A few colours to start from, beside the full picker. */
export const BAR_SWATCHES: readonly { hex: string; label: string }[] = [
  { hex: "#0b0b0f", label: "Black" },
  { hex: "#1f2430", label: "Graphite" },
  { hex: "#f4f4f5", label: "White" },
  { hex: "#1e3a8a", label: "Navy" },
  { hex: "#14532d", label: "Forest" },
  { hex: "#4c1d95", label: "Violet" },
  { hex: "#7f1d1d", label: "Wine" },
  { hex: "#c2410c", label: "Ember" },
];

export interface BarColour {
  color: string;
  /** 40..100 */
  opacity: number;
}

export const isHexColour = (c: unknown): c is string => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);

const clampOpacity = (n: unknown): number => {
  const v = typeof n === "number" && Number.isFinite(n) ? Math.round(n) : 100;
  return Math.min(100, Math.max(BAR_OPACITY_MIN, v));
};

type Cfg = { dock?: { plateColor?: string; plateOpacity?: number }; topBar?: { barColor?: string; barOpacity?: number } };

/** The Dock's own colour, or null when it follows its material. */
export function dockColourOf(config: Cfg | null | undefined): BarColour | null {
  const c = config?.dock?.plateColor;
  return isHexColour(c) ? { color: c, opacity: clampOpacity(config?.dock?.plateOpacity) } : null;
}

/** The Top Bar's own colour; without one it wears the Dock's (null when both follow the material). */
export function topBarColourOf(config: Cfg | null | undefined): BarColour | null {
  const c = config?.topBar?.barColor;
  return isHexColour(c) ? { color: c, opacity: clampOpacity(config?.topBar?.barOpacity) } : dockColourOf(config);
}

/** What the Top Bar is made of: its own finish when one is set, otherwise the Dock's. */
export function topBarFinishOf(config: { dock?: { finish?: string }; topBar?: { finish?: string } } | null | undefined): string | undefined {
  return config?.topBar?.finish || config?.dock?.finish;
}

/** Dark text on light colours, light text on dark ones (WCAG relative luminance). */
export function inkFor(hex: string): "dark" | "light" {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  return lum > 0.4 ? "dark" : "light";
}

/** The finish classes, with the material's ink swapped for the colour's when a colour is set. */
export function finishClassesWith(finish: string | null | undefined, colour: BarColour | null): string {
  const base = dockFinishClasses(finish);
  if (!colour) return base;
  const kept = base
    .split(" ")
    .filter((c) => c && !c.startsWith("df-ink-") && c !== "df-classic");
  if (!kept.includes("df-on")) kept.unshift("df-on");
  return `${kept.join(" ")} dc-on df-ink-${inkFor(colour.color)}`;
}

/** CSS variables for a colour set directly (spread into the element's style). */
export function barColourVars(colour: BarColour | null): React.CSSProperties {
  if (!colour) return {};
  return {
    ["--dc-color" as string]: colour.color,
    ["--dc-alpha" as string]: `${colour.opacity}%`,
    ["--dc-blur" as string]: colour.opacity < 100 ? "blur(16px) saturate(1.25)" : "none",
  } as React.CSSProperties;
}
