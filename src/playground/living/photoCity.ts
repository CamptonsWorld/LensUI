/**
 * City Night, photoreal (docs/plans/photo-city.md). A real CC0 photo of a city (Joburg Central,
 * Poly Haven) baked into two layers by tools/media/photo-city/build.py, relit live by the real Sun
 * and Moon in one WebGL2 pass. Everything that picks colours and levels is the pure
 * `photoCityUniforms`, so it is tested without a GPU.
 *
 * Falls back to the pixel City Night painter (themes.ts) when WebGL2 or the images are missing;
 * module.ts already uses that painter for previews and software GPUs.
 */
import type { RGB } from "../types";
import { compile, FULLSCREEN_VS, getGL2 } from "../gl";
import { project, skyColours, sunColour, type LivingFrame } from "./sky";
import { windowsLit } from "./themes";

/** The baked photo: size, and where its horizon sits (crop.py: pitch +9°, 96° wide, 3200 x 1600). */
export const PHOTO = {
  width: 3200,
  height: 1600,
  /** Horizon line, fraction of the photo's height from the top: 0.5 + f·tan(9°)/1600. */
  horizon: 0.6427,
  city: "/wallpapers/photo-city/city.webp",
  aux: "/wallpapers/photo-city/lights.webp",
};

/** Sun/Moon placement over the photo: sunrise at the left edge, sunset at the right. */
const LAYOUT = { horizon: PHOTO.horizon, halfSpan: 115 };

export type Vec3 = [number, number, number];

export interface PhotoCityUniforms {
  /** Sky gradient, linear RGB radiance. */
  zenith: Vec3;
  mid: Vec3;
  horizon: Vec3;
  /** Direct sunlight colour × strength on the buildings. */
  sun: Vec3;
  /** Sky light on the buildings (diffuse). */
  ambient: Vec3;
  /** Sun position in photo uv (x right, y down) and how visible its disc is (0 below horizon / overcast). */
  sunPos: [number, number];
  sunDisc: number;
  sunGlow: number;
  moonPos: [number, number];
  /** 0 when below the horizon. */
  moonUp: number;
  /** Illuminated fraction and bright-limb angle (radians, from up, clockwise). */
  moonIllum: number;
  moonLimb: number;
  /** Share of windows lit, 0..1 (windowsLit). */
  lit: number;
  /** Street and car lights, 0..1. */
  street: number;
  /** City glow on low clouds at night (sodium orange), linear RGB. */
  glow: Vec3;
  /** Star visibility after light pollution and weather. */
  stars: number;
  /** 0 clear .. 1 grey (weather). */
  overcast: number;
  /** Haze towards the horizon (fog / rain). */
  haze: number;
  /** Exposure before the filmic curve: night photos are exposed brighter. */
  exposure: number;
  /** 0 night .. 1 day. */
  day: number;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const toLin = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
};
const lin = (c: RGB, k = 1): Vec3 => [toLin(c.r) * k, toLin(c.g) * k, toLin(c.b) * k];
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scale3 = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
/** Pulls the stylised Living palette towards photographic colour (less saturated). */
const photographic = (c: Vec3, k = 0.22): Vec3 => {
  const y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return mix3(c, [y, y, y], k);
};

/** Colours and levels for one frame. Pure and deterministic. */
export function photoCityUniforms(f: LivingFrame): PhotoCityUniforms {
  const alt = f.sun.altitude;
  const overcast = f.weather === "clear" ? 0 : f.weather === "cloudy" ? 0.55 : f.weather === "fog" ? 0.7 : 0.8;
  const haze = f.weather === "fog" ? 0.65 : f.weather === "rain" || f.weather === "storm" ? 0.35 : f.weather === "snow" ? 0.3 : 0.06;
  const day = smooth(-6, 10, alt);
  const sky = skyColours(alt, f.evening);
  // Sky radiance: the Living keyframes as light, a little brighter by day, greyer under cloud.
  const skyK = 1.1 + 0.1 * day;
  const grey = (c: Vec3) => photographic(c, 0.22 + 0.5 * overcast);
  const zenith = grey(lin(sky.zenith, skyK));
  const mid = grey(lin(sky.mid, skyK));
  const horizon = grey(lin(sky.horizon, skyK));

  const sc = lin(sunColour(alt));
  const sunUp = smooth(-1.5, 6, alt);
  const sunStrength = sunUp * (0.25 + 0.95 * smooth(0, 35, alt)) * (1 - 0.8 * overcast);
  const sun = scale3(sc, sunStrength);
  // Diffuse sky light: bright by day, a deep blue trickle after dusk, a little moonlight.
  const skyLight = 0.035 + 0.95 * smooth(-12, 12, alt);
  const moonUp = smooth(-2, 3, f.moon.altitude);
  const moonLight = 0.025 * f.moon.illumination * moonUp * (1 - day);
  const ambient = mix3(mix3(zenith, horizon, 0.35), [0.6, 0.66, 0.8], 0.35 * (1 - day)).map((v) => v * skyLight * 0.62 + moonLight) as Vec3;

  const sp = project(alt, f.sun.azimuth, f, 1, 1, LAYOUT);
  const mp = project(f.moon.altitude, f.moon.azimuth, f, 1, 1, LAYOUT);
  const street = smooth(4, -5, alt);
  const night = 1 - day;
  const glow: Vec3 = scale3([1.0, 0.55, 0.24], 0.05 * street + 0.015 * night);
  return {
    zenith,
    mid,
    horizon,
    sun,
    ambient,
    sunPos: [sp.x, sp.y],
    sunDisc: sunUp * (1 - overcast) * (alt < -1 ? 0 : 1),
    sunGlow: smooth(-6, 2, alt) * (1 - 0.6 * overcast),
    moonPos: [mp.x, mp.y],
    moonUp,
    moonIllum: f.moon.illumination,
    moonLimb: (f.moon.brightLimb * Math.PI) / 180,
    // windowsLit peaks at 0.72; a real city at night shows fewer lit windows than that.
    lit: windowsLit(f) * 0.75,
    street,
    glow,
    stars: f.stars * 0.45 * (1 - overcast),
    overcast,
    haze,
    exposure: 0.85 + 0.85 * night,
    day,
  };
}

// ---- Renderer -------------------------------------------------------------------------------

const FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uCity, uAux;
uniform vec2 uRes;        // canvas pixels
uniform vec2 uFrac;       // share of the photo the canvas shows (cover fit)
uniform float uHorizon, uT, uMotion;
uniform vec3 uZen, uMid, uHor, uSun, uAmb, uGlow;
uniform vec2 uSunPos, uMoonPos;
uniform float uSunDisc, uSunGlow, uMoonUp, uMoonIllum, uMoonLimb;
uniform float uLit, uStreet, uStars, uOver, uHaze, uExpo, uDay;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 toLin(vec3 c){ return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 toSrgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

void main(){
  vec2 suv = vec2(vUv.x, 1.0 - vUv.y);                  // screen, y down
  vec2 p = 0.5 + (suv - 0.5) * uFrac;                     // photo uv, y down
  vec4 city = texture(uCity, p);
  vec4 aux = texture(uAux, p);
  float aspect = 2.0;                                     // the photo is 2:1
  // ---- Sky ----
  float t = clamp((uHorizon - p.y) / uHorizon, 0.0, 1.0); // 0 horizon .. 1 top
  vec3 sky = mix(uHor, uMid, smoothstep(0.0, 0.42, t));
  sky = mix(sky, uZen, smoothstep(0.35, 1.0, t));
  float det = aux.a - 0.5;                                // the photo's own clouds
  float cloud = smoothstep(-0.12, 0.28, det) * (0.55 + 0.45 * uOver);
  vec2 dv = (p - uSunPos) * vec2(aspect, 1.0);
  float ds = length(dv);
  vec3 sunCol = uSun / max(1e-3, max(uSun.r, max(uSun.g, uSun.b)));
  // Cloud colour: lit by the Sun (pink-gold low down), grey by day, city glow from below at night.
  vec3 cloudLit = mix(vec3(dot(sky, vec3(0.3, 0.55, 0.15))) * 1.25, sunCol * (0.6 + 0.8 * uSunGlow), 0.55 * uSunGlow * (1.0 - uDay * 0.6));
  // At night clouds are only lit from below by the streets, strongest near the horizon.
  cloudLit = mix(cloudLit * 0.55, cloudLit, uDay) + uGlow * (0.6 + 3.0 * (1.0 - t) * (1.0 - t)) * 2.2;
  cloudLit = mix(cloudLit, vec3(dot(sky, vec3(0.33))) * 0.9, uOver * 0.6);
  sky = mix(sky * (1.0 + det * mix(0.5, 0.75, uDay)), cloudLit, cloud * mix(0.7, 1.0, uDay));
  // Sun: disc, close halo, broad glow (hidden behind thick cloud).
  float clear = 1.0 - cloud * 0.85;
  sky += sunCol * uSunGlow * (exp(-ds * ds * 60.0) * 0.6 + exp(-ds * 7.0) * 0.18) * (0.4 + 0.6 * clear);
  sky += sunCol * 12.0 * uSunDisc * smoothstep(0.0125, 0.0105, ds) * clear;
  // Moon with its real phase: a sphere lit from the bright-limb side.
  vec2 dm = (p - uMoonPos) * vec2(aspect, 1.0);
  float mr = 0.0105;
  float md = length(dm);
  if (uMoonUp > 0.0) {
    float inc = acos(clamp(2.0 * uMoonIllum - 1.0, -1.0, 1.0));
    vec2 limb = vec2(sin(uMoonLimb), cos(uMoonLimb));
    vec3 L = normalize(vec3(sin(inc) * limb.x, sin(inc) * limb.y, cos(inc)));
    if (md < mr) {
      vec2 q = dm / mr; q.y = -q.y;
      vec3 n = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q))));
      float lambert = smoothstep(-0.03, 0.06, dot(n, L));
      float maria = 0.82 + 0.18 * hash(floor(q * 6.0 + 9.0));
      vec3 moon = vec3(1.0, 0.97, 0.9) * lambert * maria * 2.4 + uZen * 0.4;
      sky = mix(sky, moon, uMoonUp * smoothstep(mr, mr * 0.9, md) * clear);
    }
    sky += vec3(0.75, 0.82, 1.0) * uMoonIllum * uMoonUp * exp(-md * 28.0) * 0.12 * (1.0 - uDay);
  }
  // A few bright stars: city light hides the rest.
  if (uStars > 0.01) {
    vec2 cellPx = suv * uRes / 3.0;
    vec2 g = floor(cellPx);
    float h = hash(g);
    float dot1 = smoothstep(0.42, 0.15, length(fract(cellPx) - 0.5));
    float tw = uMotion > 0.5 ? 0.75 + 0.25 * sin(uT * (1.0 + h * 3.0) + h * 40.0) : 0.9;
    sky += vec3(0.95, 0.97, 1.0) * step(0.9982, h) * dot1 * uStars * tw * smoothstep(0.12, 0.5, t) * (1.0 - cloud) * 1.6;
  }
  // ---- Buildings ----
  vec3 alb = toLin(city.rgb);
  alb = pow(alb, vec3(1.18)) * 1.25;                      // the dusk photo is soft: give it back some contrast
  float lum = dot(alb, vec3(0.2126, 0.7152, 0.0722));
  // Higher floors catch a low Sun while the street canyon is already in shade.
  float upper = 1.0 - smoothstep(0.30, 0.92, p.y);
  vec3 light = uAmb * 1.55 + uSun * (0.32 + 0.6 * upper) * (0.6 + 0.4 * smoothstep(0.05, 0.4, lum));
  vec3 col = alb * light;
  // Glass reflects the sky by day.
  float glass = aux.r;
  col += glass * mix(uHor, uZen, 0.5) * 0.18 * uDay;
  // Windows: each has its own threshold, so the city fills in window by window.
  float id = aux.g;
  float on = glass * smoothstep(id - 0.004, id + 0.004, uLit) * step(0.01, id);
  float hue = fract(id * 97.13);
  vec3 lamp = hue < 0.72 ? vec3(1.0, 0.68, 0.38) : hue < 0.9 ? vec3(1.0, 0.86, 0.66) : vec3(0.72, 0.84, 1.0);
  float flick = (hue > 0.985 && uMotion > 0.5) ? 0.8 + 0.2 * sin(uT * 7.0 + id * 300.0) * sin(uT * 2.3) : 1.0;
  float bright = 0.25 + 0.75 * fract(id * 311.7);  // curtains, lamps, bare bulbs
  float nightK = 1.0 - 0.92 * uDay;
  // The photo's own mullions, blinds and frames stay dark against the lit glass.
  float interior = clamp(1.45 - lum / 0.11, 0.2, 1.0);
  col = mix(col, lamp * 0.95 * bright * flick * interior, on * nightK);
  // Street lights and cars already in the photo.
  col += vec3(1.0, 0.72, 0.42) * aux.b * uStreet * 2.2;
  // Aerial haze towards the horizon.
  float far = exp(-abs(p.y - uHorizon) * 7.0);
  float distant = smoothstep(0.35, 1.0, far) * (1.0 - glass);
  col *= mix(1.0, 0.4, distant * (1.0 - uDay));   // the distant haze goes dark at night
  col = mix(col, uHor * (0.25 + 0.6 * uDay) + uGlow, clamp((0.05 + uHaze) * far, 0.0, 0.8));
  vec3 rgb = mix(sky, col, city.a);
  // Bloom: the window and street layers' small mips, times how lit the city is.
  vec4 blur = textureLod(uAux, p, 5.0);
  vec4 blur2 = textureLod(uAux, p, 7.0);
  rgb += vec3(1.0, 0.66, 0.36) * (blur.r * uLit * 0.1 + blur.b * uStreet * 0.7 + blur2.r * uLit * 0.04) * nightK;
  // Film: exposure, filmic curve, sRGB, a little grain against banding.
  rgb = aces(rgb * uExpo);
  rgb = toSrgb(rgb);
  rgb += (hash(suv * uRes + fract(uT)) - 0.5) / 255.0 * 1.5;
  o = vec4(rgb, 1.0);
}`;

export interface PhotoCityRenderer {
  readonly ready: boolean;
  /** Draws one frame; returns false while the images are still loading. */
  draw(u: PhotoCityUniforms, t: number, motion: number): boolean;
  resize(w: number, h: number): void;
  dispose(): void;
}

async function loadBitmap(url: string): Promise<ImageBitmap> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`photo city: ${url} ${res.status}`);
  const blob = await res.blob();
  return createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
}

/** Canvas size for a CSS size: CSS pixels, capped at the photo's own detail (2560 wide). */
export function canvasSize(cssW: number, cssH: number): { w: number; h: number } {
  const k = Math.min(1, 2560 / Math.max(1, cssW), 1440 / Math.max(1, cssH));
  return { w: Math.max(16, Math.round(cssW * k)), h: Math.max(9, Math.round(cssH * k)) };
}

/** Share of the photo a canvas of this shape shows when the photo covers it. */
export function coverFrac(w: number, h: number): [number, number] {
  const s = Math.max(w / PHOTO.width, h / PHOTO.height);
  return [w / (PHOTO.width * s), h / (PHOTO.height * s)];
}

/** Returns null when WebGL2 is missing (the caller falls back to the pixel painter). */
export function createPhotoCityRenderer(canvas: HTMLCanvasElement, onReady: () => void, onFail: () => void): PhotoCityRenderer | null {
  const gl = getGL2(canvas);
  if (!gl) return null;
  let prog: WebGLProgram;
  try {
    prog = compile(gl, FULLSCREEN_VS, FS);
  } catch (e) {
    console.warn("photo city", e);
    return null;
  }
  const vao = gl.createVertexArray();
  const loc = (n: string) => gl.getUniformLocation(prog, n);
  const U = Object.fromEntries(
    ["uCity", "uAux", "uRes", "uFrac", "uHorizon", "uT", "uMotion", "uZen", "uMid", "uHor", "uSun", "uAmb", "uGlow", "uSunPos", "uMoonPos", "uSunDisc", "uSunGlow", "uMoonUp", "uMoonIllum", "uMoonLimb", "uLit", "uStreet", "uStars", "uOver", "uHaze", "uExpo", "uDay"].map((n) => [n, loc(n)])
  );
  const textures: WebGLTexture[] = [];
  let ready = false;
  let disposed = false;
  const upload = (unit: number, bmp: ImageBitmap) => {
    const tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    textures.push(tex);
    bmp.close();
  };
  Promise.all([loadBitmap(PHOTO.city), loadBitmap(PHOTO.aux)])
    .then(([c, a]) => {
      if (disposed) return;
      upload(0, c);
      upload(1, a);
      ready = true;
      onReady();
    })
    .catch((e) => {
      console.warn("photo city", e);
      if (!disposed) onFail();
    });

  return {
    get ready() {
      return ready;
    },
    resize(w, h) {
      canvas.width = w;
      canvas.height = h;
    },
    draw(u, t, motion) {
      if (!ready || disposed) return false;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textures[0]);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, textures[1]);
      gl.uniform1i(U.uCity, 0);
      gl.uniform1i(U.uAux, 1);
      gl.uniform2f(U.uRes, canvas.width, canvas.height);
      const fr = coverFrac(canvas.width, canvas.height);
      gl.uniform2f(U.uFrac, fr[0], fr[1]);
      gl.uniform1f(U.uHorizon, PHOTO.horizon);
      gl.uniform1f(U.uT, t);
      gl.uniform1f(U.uMotion, motion);
      gl.uniform3fv(U.uZen, u.zenith);
      gl.uniform3fv(U.uMid, u.mid);
      gl.uniform3fv(U.uHor, u.horizon);
      gl.uniform3fv(U.uSun, u.sun);
      gl.uniform3fv(U.uAmb, u.ambient);
      gl.uniform3fv(U.uGlow, u.glow);
      // Sun/Moon x comes from the Living projection (0..1 of the screen); map it into photo uv.
      const px = (x: number, i: 0 | 1) => 0.5 + (x - 0.5) * fr[i];
      gl.uniform2f(U.uSunPos, px(u.sunPos[0], 0), u.sunPos[1]);
      gl.uniform2f(U.uMoonPos, px(u.moonPos[0], 0), u.moonPos[1]);
      gl.uniform1f(U.uSunDisc, u.sunDisc);
      gl.uniform1f(U.uSunGlow, u.sunGlow);
      gl.uniform1f(U.uMoonUp, u.moonUp);
      gl.uniform1f(U.uMoonIllum, u.moonIllum);
      gl.uniform1f(U.uMoonLimb, u.moonLimb);
      gl.uniform1f(U.uLit, u.lit);
      gl.uniform1f(U.uStreet, u.street);
      gl.uniform1f(U.uStars, u.stars);
      gl.uniform1f(U.uOver, u.overcast);
      gl.uniform1f(U.uHaze, u.haze);
      gl.uniform1f(U.uExpo, u.exposure);
      gl.uniform1f(U.uDay, u.day);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
    dispose() {
      disposed = true;
      textures.forEach((t) => gl.deleteTexture(t));
      gl.deleteProgram(prog);
      gl.deleteVertexArray(vao);
    },
  };
}
