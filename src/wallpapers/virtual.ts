/**
 * The wallpapers Lens draws itself, listed beside your own files: the interactive wallpapers
 * (docs/plans/interactive-wallpapers.md). They play through the same wallpaper host and frame
 * budgets as everything else. Living themes' wallpapers retired in 0.6; the built-in Backdrop Lab
 * looks retired in 0.7 (Backdrop Lab stays, for looks you make yourself).
 */
import { EMPTY_META, type Card } from "./model";
import { WONDER_SCENES } from "../playground/wonders";
import { wonderArt } from "../playground/wonders/art";

function five(colours: string[]): string[] {
  const out = colours.slice(0, 5);
  while (out.length < 5) out.push(out[out.length - 1] ?? "#1B1B22");
  return out.map((c) => c.toUpperCase());
}

let cache: Card[] | null = null;

export function virtualCards(): Card[] {
  if (cache) return cache;
  const wonders: Card[] = WONDER_SCENES.map((w) => ({
    id: `scene:${w.id}`,
    kind: "interactive",
    name: w.name,
    detail: w.meta.credit ? `Interactive · ${w.meta.credit.name}` : "Interactive · Lens",
    thumb: "",
    art: wonderArt(w),
    palette: five(w.meta.swatch),
    meta: { ...EMPTY_META, tags: ["interactive", w.meta.origin] },
  }));
  cache = wonders;
  return cache;
}
