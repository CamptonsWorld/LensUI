/**
 * Card art for an interactive wallpaper: its still (public/wallpapers/interactive/<id>.jpg,
 * drawn by tools/parity/wonders/thumbs.mjs) over a gradient of its colours, so a card never
 * shows empty while the still loads or if it is missing.
 */
import type { WonderModule } from "./scene";

export function wonderArt(w: Pick<WonderModule, "id" | "meta">): string {
  const sw = w.meta.swatch;
  const stops = sw.map((c, i) => `${c} ${Math.round((i / Math.max(1, sw.length - 1)) * 100)}%`).join(", ");
  return `url("/wallpapers/interactive/${w.id}.jpg") center / cover no-repeat, linear-gradient(135deg, ${stops})`;
}
