/**
 * The wallpapers Lens draws itself, listed beside your own files: Backdrop Lab presets (shaders).
 * They play through the same wallpaper host and frame budgets as everything else
 * (docs/BACKDROP_LAB.md). Living themes' wallpapers retired in 0.6, except City Night, which came
 * back as a real photo relit by your Sun and Moon (docs/plans/photo-city.md).
 */
import { allPresets, cssGradient, packPalette, tidyStops } from "../studio/backdrop/engine";
import { EMPTY_META, type Card } from "./model";

/** The City Night card's picture (a dusk frame of the photoreal wallpaper). */
const PHOTO_THUMB = "/wallpapers/photo-city/thumb.webp";

function five(colours: string[]): string[] {
  const out = colours.slice(0, 5);
  while (out.length < 5) out.push(out[out.length - 1] ?? "#1B1B22");
  return out.map((c) => c.toUpperCase());
}

/** Evenly picks five colours across a gradient's stops. */
function spread(colours: string[]): string[] {
  if (colours.length <= 5) return five(colours);
  return five([0, 1, 2, 3, 4].map((i) => colours[Math.round((i / 4) * (colours.length - 1))]));
}

let cache: Card[] | null = null;

export function virtualCards(): Card[] {
  if (cache) return cache;
  const presets: Card[] = allPresets().map((p) => ({
    id: `preset:${p.id}`,
    kind: "preset",
    name: p.name,
    detail: `Backdrop Lab · ${p.group}`,
    thumb: "",
    art: cssGradient(p.state),
    palette: spread(tidyStops(p.state.stops).map((s) => s.color)),
    meta: { ...EMPTY_META, tags: [p.group.toLowerCase()] },
  }));
  const city: Card = {
    id: "living:living-city-night",
    kind: "living",
    name: "City Night",
    detail: "Living · a real city, lit by your sun",
    thumb: "",
    art: `url("${PHOTO_THUMB}") center / cover no-repeat, linear-gradient(180deg, #2B2F6B, #6B4A7A 60%, #1A1620)`,
    palette: ["#1A1620", "#2B2F6B", "#6B4A7A", "#C9A27A", "#FFD08A"],
    meta: { ...EMPTY_META, tags: ["living", "city", "photo"] },
  };
  cache = [city, ...presets];
  return cache;
}
