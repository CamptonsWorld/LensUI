// Lens Pets palette maths (docs/plans/pets.md §4). Pure: every ramp is derived from one base colour in OKLCH,
// with hue shifting (shadows lean cool and a little more saturated, lights lean warm), so a pet made from two
// colours still reads as hand-painted. No DOM; unit-tested in src/__tests__/petsArt.test.ts.

export type RGB = [number, number, number];
export interface Lch { l: number; c: number; h: number }

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export function isHex(s: unknown): s is string {
  return typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s);
}

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  const h = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

const toLin = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};
const fromLin = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255;

/** sRGB hex → OKLab [L, a, b]. */
export function toOklab(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map(toLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** OKLab → linear sRGB (may be out of gamut). */
function labToLinear(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function toLch(hex: string): Lch {
  const [l, a, b] = toOklab(hex);
  const c = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l, c, h };
}

/** OKLCH → hex, pulling chroma in until the colour fits sRGB (keeps lightness and hue). */
export function fromLch({ l, c, h }: Lch): string {
  const L = clamp(l, 0, 1);
  const rad = (h * Math.PI) / 180;
  let lo = 0;
  let hi = Math.max(0, c);
  const fits = (cc: number) => labToLinear(L, cc * Math.cos(rad), cc * Math.sin(rad)).every((v) => v >= -1e-4 && v <= 1.0001);
  if (!fits(hi)) {
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    hi = lo;
  }
  const lin = labToLinear(L, hi * Math.cos(rad), hi * Math.sin(rad));
  return rgbToHex(lin.map((v) => fromLin(clamp(v, 0, 1))) as RGB);
}

/** Warm and cool hue targets in OKLCH degrees: lights lean to amber, shadows to blue-violet. */
const WARM = 75;
const COOL = 275;

function towards(h: number, target: number, amount: number): number {
  let d = target - h;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  const step = Math.sign(d) * Math.min(Math.abs(d), amount);
  return (h + step + 360) % 360;
}

function shade(base: Lch, dl: number, cMul: number, target: number, shift: number, cAdd = 0): string {
  // Near-greys have no reliable hue: give them a whisper of the target hue so shadows still read cool.
  const grey = base.c < 0.012;
  const h = grey ? target : towards(base.h, target, shift);
  const light = base.l > 0.86;
  const c = grey ? base.c + (light ? 0.006 : 0.012) + cAdd * 0.5 : base.c * cMul + cAdd * (light ? 0.4 : 1);
  return fromLch({ l: base.l + dl, c, h });
}

/**
 * A material's ramp: [outline, shadow, base, light, highlight].
 * The outline is the darkest, cool-shifted shade of the same colour (sel-out), never pure black.
 */
export function ramp(baseHex: string): string[] {
  const b = toLch(isHex(baseHex) ? baseHex : "#888888");
  const dark = b.l < 0.42;
  // Very light colours have little room above; push the shadow side further down instead.
  const upRoom = 0.97 - b.l;
  const up1 = Math.min(0.065, upRoom * 0.45);
  const up2 = Math.min(0.13, upRoom * 0.9);
  const down = b.l > 0.85 ? 0.12 : 0.1;
  const outlineL = dark ? Math.max(0.12, b.l - 0.13) : Math.max(0.17, Math.min(b.l - 0.26, 0.5));
  return [
    shade(b, outlineL - b.l, 1.0, COOL, 22, 0.012),
    shade(b, -down, 1.12, COOL, 11, 0.012),
    fromLch(b),
    shade(b, up1, 0.96, WARM, b.l > 0.86 ? 3 : 7),
    shade(b, up2, 0.72, WARM, b.l > 0.86 ? 5 : 14),
  ];
}

/** The outline shade only (ramp()[0]). */
export function outlineShade(baseHex: string): string {
  return ramp(baseHex)[0];
}

/** Mix two hex colours in OKLab (t = 0 → a, 1 → b). */
export function mix(a: string, b: string, t: number): string {
  const la = toOklab(a);
  const lb = toOklab(b);
  const L = la[0] + (lb[0] - la[0]) * t;
  const aa = la[1] + (lb[1] - la[1]) * t;
  const bb = la[2] + (lb[2] - la[2]) * t;
  let h = (Math.atan2(bb, aa) * 180) / Math.PI;
  if (h < 0) h += 360;
  return fromLch({ l: L, c: Math.hypot(aa, bb), h });
}

/** Perceptual distance (OKLab ΔE, ~0.02 is barely visible). */
export function deltaE(a: string, b: string): number {
  const A = toOklab(a);
  const B = toOklab(b);
  return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
}

/** WCAG relative luminance and contrast ratio, for "reads on dark and light desktops" checks. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(toLin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Desktop backgrounds every pet must read on. */
export const DARK_DESKTOP = "#09090b";
export const LIGHT_DESKTOP = "#fafafa";

/** Lighten or darken in OKLCH by dl, keeping hue. */
export function adjust(hex: string, dl: number, cMul = 1): string {
  const c = toLch(hex);
  return fromLch({ l: c.l + dl, c: c.c * cMul, h: c.h });
}

/** Rotate hue in OKLCH (for harmonious accent picks). */
export function rotate(hex: string, deg: number, dl = 0, cMul = 1): string {
  const c = toLch(hex);
  return fromLch({ l: c.l + dl, c: c.c * cMul, h: (c.h + deg + 360) % 360 });
}
