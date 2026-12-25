// Lens Buddy: the look's own hues as ink. Words over a clip, on a sticker's edge and on the sign it
// holds are written in them, as deep or as light as it takes to read them. Pure.
import { hsl, type HSL, type RGB } from "./looks";

/** The look's hues, the deepest first. A blue or a red stays rich in the dark; a yellow turns to mud there. */
export function deepest(hues: readonly HSL[]): HSL[] {
  const bright = ([h, s]: HSL): number => {
    const [r, g, b] = hsl(h, s, 50);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  return [...hues].sort((a, b) => bright(a) - bright(b));
}

/** How much light a colour gives, the way contrast is reckoned (WCAG): 0 black … 1 white. */
export const lightness = (c: RGB): number => {
  const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** How far apart two of those are: 1 the same … 21 black on white. */
export const against = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** The look's own hue for words on this colour, as deep or as light as it takes to read them. */
export function inkOver(ground: RGB, hues: readonly HSL[], want = 7): RGB {
  const behind = lightness(ground), dark = behind > 0.18, all = deepest(hues), [h, s] = dark ? all[0] : all[all.length - 1];
  let l = dark ? 42 : 72;
  while (l > 4 && l < 96 && against(lightness(hsl(h, s, l)), behind) < want) l += dark ? -2 : 2;
  return hsl(h, s * 0.9, l);
}
