// Plugin icons, drawn exactly like Lens's own app icons (DESIGN.md §3.7): a bold white glyph
// (stroke 2.5 on a 24 px grid, round caps and joins) on the matte #18181B tile with one faint
// hairline. The tile comes from src/icons/lensApps.ts, so a plugin and a Lens app can never drift.
// Never a letter tile: an id the set doesn't know draws the `plugin` glyph.
import { LENS_APP_GLYPHS, TILE_CLOSE, TILE_OPEN } from "../icons/lensApps";

/** Stroked SVG path data on a 24×24 grid, one idea per icon. */
export const PLUGIN_GLYPHS = {
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 2",
  activity: "M4 20h16M4 15l4-5 4 3 4-6 4 4",
  timer: LENS_APP_GLYPHS.timer,
  music: LENS_APP_GLYPHS.music,
  note: "M5 4h14v10l-6 6H5zM13 20v-6h6",
  globe: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z",
  hourglass: "M6 3h12M6 21h12M8 3c0 4 8 5 8 9s-8 5-8 9M16 3c0 4-8 5-8 9s8 5 8 9",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  plugin: "M9 3v4M15 3v4M7 7h10v4a5 5 0 0 1-10 0zM12 16v5",
} as const;

export type PluginGlyphId = keyof typeof PLUGIN_GLYPHS;

/** The glyph id to draw for a catalogue `icon`: itself when the set has it, otherwise `plugin`. */
export function pluginGlyph(id: string | null | undefined): PluginGlyphId {
  return id && Object.prototype.hasOwnProperty.call(PLUGIN_GLYPHS, id) ? (id as PluginGlyphId) : "plugin";
}

/** One plugin icon as an SVG string, on the Lens app tile. */
export function pluginIconSvg(id: string | null | undefined): string {
  return `${TILE_OPEN}<path d='${PLUGIN_GLYPHS[pluginGlyph(id)]}'/>${TILE_CLOSE}`;
}
