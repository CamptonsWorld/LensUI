/**
 * Liquid Glass: drops of clear glass that melt into each other over a soft studio backdrop.
 * One drop follows your cursor, a click sends a ripple through the glass, and with music on the
 * drops swell on the beat. Raymarched metaballs with refraction, dispersion and a softbox
 * reflection; the backdrop is seen through the glass, magnified and split into colour.
 */
import { GLSL_COMMON, hexLinear } from "../gpu";
import { makeWonder, shaderHooks } from "../scene";

const PALETTES: Record<string, { label: string; c: string[] }> = {
  pearl: { label: "Pearl", c: ["#E9E4F2", "#F6D9CF", "#B9C7F0", "#F2B8C6", "#2A2540", "#C9B8F2"] },
  midnight: { label: "Midnight", c: ["#05070F", "#0F1838", "#342A6E", "#9A3F7A", "#AEBBEA", "#2F9C9A"] },
  citrus: { label: "Citrus", c: ["#FFF3D6", "#FFB86B", "#FF6F59", "#7BD3A8", "#2B2118", "#FFD84A"] },
};

const FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float uTime, uPresence, uLevel, uBeat, uSeed, uSpeed, uBlobs;
uniform vec2 uRes, uMouse, uMouseVel;
uniform vec3 uClicks[4];
uniform vec3 uC0, uC1, uC2, uC3, uC4, uInk;
${GLSL_COMMON}

float smin(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }

vec2 aspect() { return vec2(uRes.x / uRes.y, 1.); }
vec3 mouseWorld() { return vec3((uMouse - .5) * aspect() * (4. / 2.2), .3); }

vec3 blobPos(float i, float t) {
  float a = hash11(i * 7.3 + 1.) * 6.283, b = .25 + hash11(i * 3.1 + 2.) * .35, c = .2 + hash11(i * 5.7 + 3.) * .3;
  vec2 span = aspect() * vec2(.78, .62);
  return vec3(sin(t * b + a) * span.x, cos(t * c + a * 1.7) * span.y, sin(t * .3 + i) * .35);
}

float map(vec3 p) {
  float t = uTime * uSpeed * .5 + uSeed * 40.;
  float swell = 1. + uLevel * .25 + uBeat * .12;
  vec3 m = mouseWorld();
  float d = length(p - m) - (.2 + .02 * sin(uTime * 2.)) * swell;
  for (float i = 0.; i < 7.; i++) {
    if (i >= uBlobs) break;
    float r = (.15 + .18 * hash11(i * 9.1 + 4.)) * swell;
    d = smin(d, length(p - blobPos(i, t)) - r, .28);
  }
  // Ripples from clicks travel through the glass surface.
  for (int k = 0; k < 4; k++) {
    vec3 c = uClicks[k];
    if (c.z > 3.) continue;
    vec2 cw = (c.xy - .5) * aspect() * (4. / 2.2);
    float r = length(p.xy - cw);
    float wave = sin((r - c.z * 1.6) * 14.) * exp(-c.z * 1.4) * smoothstep(.6, 0., abs(r - c.z * 1.6));
    d += wave * .035;
  }
  return d;
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(.002, 0);
  return normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
}

// The studio backdrop: a slow mesh of the palette with two soft pools of coloured light, each
// with a hairline ring, and a field of fine dots. The glass bends the rings and dots, which is
// what makes it read as glass.
vec3 backdrop(vec2 q) {
  float t = uTime * .04 * uSpeed;
  vec2 w = q * .3 + vec2(fbm(q * .35 + t), fbm(q * .35 - t + 5.)) * .9;
  vec3 col = mix(uC0, uC1, smoothstep(.2, .8, fbm(w + 1.3)));
  col = mix(col, uC2, smoothstep(.4, .85, fbm(w * 1.25 - 4.1)) * .85);
  // A soft diagonal sheen, like light falling across a wall.
  float band = .5 + .5 * sin((q.x + q.y * .6) * 1.5 + t * 4.);
  col = mix(col, uC3, band * band * band * band * .14);
  vec2 p1 = vec2(-1.5, .65) + .3 * vec2(sin(t * 3.), cos(t * 2.));
  vec2 p2 = vec2(1.7, -.55) + .35 * vec2(cos(t * 2.3), sin(t * 3.1));
  float d1 = length(q - p1), d2 = length(q - p2);
  col = mix(col, uC3, exp(-d1 * d1 * 1.3) * .8);
  col = mix(col, uC4, exp(-d2 * d2 * 1.5) * .75);
  float rings = smoothstep(.014, .004, abs(d1 - .95)) + .6 * smoothstep(.012, .004, abs(d1 - 1.3)) + smoothstep(.014, .004, abs(d2 - .78));
  col = mix(col, uInk, min(1., rings) * .26);
  vec2 g = fract(q * 3.2) - .5;
  col = mix(col, uInk, smoothstep(.06, .035, length(g)) * .26);
  return col;
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 uv = (fc - .5 * uRes) / uRes.y;
  vec3 ro = vec3(0, 0, 4.);
  vec3 rd = normalize(vec3(uv, -2.2));
  const float PLANE = -1.6;
  // Backdrop as seen directly.
  vec2 qBg = ro.xy + rd.xy * ((ro.z - PLANE) / -rd.z);
  // Soft contact shadow of the glass on the backdrop (light from the top left).
  float occ = map(vec3(qBg + vec2(.35, -.45), PLANE + 1.2));
  vec3 col = backdrop(qBg) * mix(.72, 1., smoothstep(-.2, 1.4, occ));

  float t = 2.2, hit = 0., near = 1.;
  for (int i = 0; i < 56; i++) {
    vec3 p = ro + rd * t;
    float d = map(p);
    near = min(near, d);
    if (d < .002) { hit = 1.; break; }
    t += d * .9;
    if (t > 6.5) break;
  }
  if (hit > .5) {
    vec3 p = ro + rd * t;
    vec3 n = normalAt(p);
    float fres = pow(1. - max(dot(-rd, n), 0.), 3.);
    // Refraction with a little dispersion: each colour bends by its own amount.
    vec3 refr = vec3(0);
    for (int c = 0; c < 3; c++) {
      float ior = 1.38 + float(c) * .045;
      vec3 r = refract(rd, n, 1. / ior);
      float depth = (p.z - PLANE) / max(.2, -r.z);
      vec2 q = p.xy + rd.xy * depth + (r.xy - rd.xy) * depth * 1.1;
      vec3 b = backdrop(q);
      refr[c] = b[c];
    }
    // Softbox reflection: a bright window up and to the left, a dim floor.
    vec3 rf = reflect(rd, n);
    float box = smoothstep(.55, .75, rf.y) * smoothstep(-.2, .35, -rf.x + .2);
    float rim = smoothstep(.2, .9, rf.y) * .35;
    vec3 env = mix(uC0 * .4, vec3(1.15), box) + rim * uC2;
    // A second, dimmer light from below right tints the far edge with the backdrop's colours.
    env += mix(uC4, uC3, .5 + .5 * rf.x) * smoothstep(.1, -.8, rf.y) * .35;
    vec3 L = normalize(vec3(-.5, .7, .6));
    float spec = pow(max(dot(rf, L), 0.), 90.) * 2.5;
    float thick = clamp(1. - abs(dot(rd, n)), 0., 1.);
    vec3 glass = refr * mix(vec3(1.), uC2 * 1.2 + .3, .08 + thick * .12);
    glass *= 1. - thick * .25;
    // Light gathers on the far side of each drop, opposite the highlight, the way a glass bead glows.
    float gather = pow(max(dot(n.xy, vec2(.58, -.81)), 0.), 2.5) * (1. - thick * thick);
    glass += (refr * 1.4 + mix(uC3, uC4, .5 + .5 * n.x) * .5) * gather * .8;
    col = mix(glass, env, clamp(fres * .85 + .06, 0., 1.)) + spec;
    // A thin darker edge where the glass turns away.
    col *= 1. - smoothstep(.75, 1., thick) * .35;
  } else {
    // Rays that just miss still graze the glass: a soft edge instead of a stair-stepped one.
    col *= 1. - smoothstep(.014, .002, near) * .3;
  }
  // Light vignette and grain, then out to sRGB.
  col *= 1. - .18 * dot(uv * .8, uv * .8);
  col = toSrgb(mix(col, aces(col * 1.2), .6));
  o = vec4(dither(col, fc), 1.);
}`;

export const glassWonder = makeWonder({
  id: "wonder-glass",
  name: "Liquid Glass",
  blurb: "Drops of clear glass melt into each other. One follows your cursor; click to send a ripple through them.",
  meta: { origin: "lens", swatch: PALETTES.midnight.c },
  scale: 0.5,
  maxFps: 30,
  settings: [
    { key: "palette", label: "Colours", type: "choice", options: Object.entries(PALETTES).map(([id, p]) => ({ id, label: p.label })), default: "midnight" },
    { key: "blobs", label: "Drops", type: "range", min: 2, max: 7, step: 1, default: 5 },
    { key: "speed", label: "Speed", type: "range", min: 0.2, max: 2, step: 0.1, default: 1 },
  ],
  hooks: shaderHooks(FS, (gpu, p, f) => {
    const gl = gpu.gl;
    const pal = (PALETTES[String(f.opts.palette)] ?? PALETTES.pearl).c.map(hexLinear);
    gl.uniform3fv(p.u("uC0"), pal[0]);
    gl.uniform3fv(p.u("uC1"), pal[1]);
    gl.uniform3fv(p.u("uC2"), pal[2]);
    gl.uniform3fv(p.u("uC3"), pal[3]);
    gl.uniform3fv(p.u("uInk"), pal[4]);
    gl.uniform3fv(p.u("uC4"), pal[5]);
    gl.uniform1f(p.u("uSpeed"), Number(f.opts.speed));
    gl.uniform1f(p.u("uBlobs"), Number(f.opts.blobs));
  }),
});
