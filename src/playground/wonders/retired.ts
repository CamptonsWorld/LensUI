/**
 * 0.7: the interactive wallpapers replace Lens's older built-in sets (docs/plans/interactive-wallpapers.md).
 *
 * Every built-in Backdrop Lab look, and every scene the 0.6 step had already moved to one, has a
 * closest interactive wallpaper here. Lens Core runs the same table once at start
 * (src-tauri/src/backdrop_migration.rs, `PRESET_TO_WONDER`; a test keeps the two equal), backs the
 * old settings up and offers Undo. Looks people made themselves in Backdrop Lab are theirs and stay.
 */
import { SCENE_TO_PRESET } from "../../studio/backdrop/migration";

/** Built-in Backdrop Lab look id → the interactive wallpaper that replaces it. */
export const PRESET_TO_WONDER: Record<string, string> = {
  "lens-nebula": "wonder-paper-gem-smoke",
  "lens-obsidian-glow": "wonder-paper-mesh",
  "lens-aperture": "wonder-paper-smoke-ring",
  "lens-cloud": "wonder-paper-gem-smoke",
  "soft-peach-mist": "wonder-paper-mesh",
  "soft-lagoon": "wonder-paper-mesh",
  "soft-lilac-hour": "wonder-paper-mesh",
  "soft-tidal-bands": "wonder-paper-warp",
  "soft-ember-bands": "wonder-paper-warp",
  "soft-lava-lamp": "wonder-glass",
  "soft-ink-drift": "wonder-fluid",
  "soft-rose-smoke": "wonder-fluid",
  "light-gallery-beam": "wonder-paper-god-rays",
  "light-cold-beam": "wonder-paper-god-rays",
  "light-cathedral": "wonder-paper-god-rays",
  "light-dawn-line": "wonder-peaks",
  "light-edge-of-night": "wonder-paper-mesh",
  "light-mint-edge": "wonder-paper-mesh",
  "light-corona": "wonder-paper-smoke-ring",
  "light-hyperspace": "wonder-paper-god-rays",
  "light-festival": "wonder-fireflies",
  "light-prism": "wonder-paper-liquid-metal",
  "nature-polar-curtain": "wonder-paper-warp",
  "nature-stage-curtain": "wonder-paper-warp",
  "nature-pool-floor": "wonder-glass",
  "nature-moon-sea": "wonder-sea",
  "nature-violet-sea": "wonder-sea",
  "nature-afternoon-wall": "wonder-rain",
  "nature-blue-hour-wall": "wonder-rain",
  "nature-sky-islands": "wonder-peaks",
  "nature-orbit-dawn": "wonder-sea",
  "nature-red-giant": "wonder-sea",
  "pattern-carrara": "wonder-paper-warp",
  "pattern-malachite": "wonder-paper-warp",
  "pattern-leaded-glass": "wonder-coral",
  "pattern-dot-sun": "wonder-coral",
  "pattern-mandala": "wonder-coral",
  "pattern-midnight-tiles": "wonder-rain",
  "pattern-copper-tiles": "wonder-rain",
  "glass-fluted-dusk": "wonder-glass",
  "glass-ice-flutes": "wonder-glass",
  "glass-rose-quartz": "wonder-paper-liquid-metal",
  "glass-amethyst": "wonder-paper-liquid-metal",
  "glass-night-drive": "wonder-rain",
  "glass-blue-rush": "wonder-rain",
  "look-neon-haze": "wonder-paper-mesh",
  "look-ember-coals": "wonder-paper-mesh",
  "look-frost-bloom": "wonder-paper-mesh",
  "look-quiet-hills": "wonder-peaks",
  "look-sky-swoosh": "wonder-paper-warp",
  "look-meadow": "wonder-peaks",
  "look-silk-bloom": "wonder-paper-warp",
  "look-aqua-swoosh": "wonder-paper-warp",
  "look-dune-dusk": "wonder-peaks",
  "look-crt-green": "wonder-coral",
  "look-teal-desk": "wonder-paper-warp",
  "look-sunset-grid": "wonder-peaks",
  "look-pixel-quest": "wonder-peaks",
  "look-print-wave": "wonder-paper-warp",
  "look-riso-bloom": "wonder-coral",
  "look-night-skyline": "wonder-rain",
};

/** A Backdrop Lab look in the theme's colours (the old Theme glow) becomes this one. */
export const THEME_GLOW_WONDER = "wonder-paper-mesh";

/** The interactive wallpaper for a wonder id, a built-in look id or a retired scene id; null when
 *  there's no match (a look someone made, an unknown id). */
export function wonderFor(id: string | null | undefined): string | null {
  const k = String(id ?? "").trim().toLowerCase();
  if (!k) return null;
  if (k.startsWith("wonder-")) return k;
  if (PRESET_TO_WONDER[k]) return PRESET_TO_WONDER[k];
  // The old Theme glow and the looks drawn from theme packs ("pack-…").
  if (k === "ambient" || k.startsWith("pack-")) return THEME_GLOW_WONDER;
  const preset = SCENE_TO_PRESET[k];
  return preset ? PRESET_TO_WONDER[preset] ?? null : null;
}
