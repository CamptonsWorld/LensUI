// What Lens Browser shows before its page is ready (docs/plans/smooth-first-open.md).
//
// The window is built in the colour the page last painted (src-tauri browser/boot_paint.rs), and
// the page URL carries it (?paint=rrggbb&tone=dark), so the placeholder below matches the window
// from its first frame. Once the real page is up it reports the colour it painted, for next time.
// Pure; tested in src/__tests__/browserBoot.test.ts.

export type BootTone = "light" | "dark";
export interface BootPaint {
  page: string;
  tone: BootTone;
}

const HEX6 = /^[0-9a-f]{6}$/i;

/** The paint the window was built in, from the page's query. Null when it carried none. */
export function bootPaintFrom(search: string): BootPaint | null {
  const q = new URLSearchParams(search);
  const raw = (q.get("paint") ?? "").trim();
  if (!HEX6.test(raw)) return null;
  const page = `#${raw.toLowerCase()}`;
  const t = q.get("tone");
  return { page, tone: t === "light" || t === "dark" ? t : toneOfHex(page) };
}

/** Light or dark for "#rrggbb" (relative luminance, the same cut as the backend's). */
export function toneOfHex(hex: string): BootTone {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return "dark";
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b >= 140 ? "light" : "dark";
}

/**
 * A computed CSS colour ("rgb(10, 10, 11)", "rgba(10, 10, 11, 0.96)", "#0a0a0b") as "#rrggbb".
 * A see-through colour counts as its solid self: the window behind it is the same colour.
 * Fully clear, or anything else (a gradient, color-mix text), is null.
 */
export function cssColorToHex(css: string): string | null {
  const s = css.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(s);
  if (!m) return null;
  if (m[4] !== undefined) {
    const a = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    if (!(a > 0)) return null;
  }
  const ch = [m[1], m[2], m[3]].map((v) => Math.max(0, Math.min(255, Math.round(parseFloat(v)))));
  return `#${ch.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}
