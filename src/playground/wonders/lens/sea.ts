/**
 * Moon Sea: a calm ocean under a big Moon. The Moon follows your cursor across the sky and its
 * path of light follows it over the water; a click drops a ripple where you point. The sky and
 * water take the colour of the hour you pick, or of your real local time.
 */
import { GLSL_COMMON, hexLinear } from "../gpu";
import { makeWonder, shaderHooks } from "../scene";

/** Sky zenith, sky horizon, water deep, light colour, haze. */
const MOODS: Record<string, { label: string; c: string[] }> = {
  night: { label: "Moonlit night", c: ["#020613", "#0E2347", "#01070F", "#DCE8FF", "#4C6FA8"] },
  dusk: { label: "Dusk", c: ["#141A3D", "#F28C5B", "#07101C", "#FFD3A1", "#D86C70"] },
  dawn: { label: "Dawn", c: ["#3A5B9A", "#F9C7B0", "#0A1A2A", "#FFF2DA", "#E8A3B8"] },
  aurora: { label: "Aurora", c: ["#010812", "#06353B", "#01080B", "#C8FFF0", "#29D8A0"] },
};

const FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float uTime, uLevel, uBeat, uSeed, uPresence, uWaves, uAurora;
uniform vec2 uRes, uMouse;
uniform vec3 uClicks[4];
uniform vec3 uZen, uHor, uDeep, uLight, uHaze;
${GLSL_COMMON}

const float HORIZON = .42;

// Water height: a few long swells and finer chop, plus ripples from clicks.
float waves(vec2 p, float t, float dist) {
  // A sum of smooth swells in many directions (no noise, so the normals never crease).
  float h = 0.;
  float a = .35, f = .6;
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    // Finer swells fade out with distance, so the far sea is calm and never aliases.
    float fade = 1. - smoothstep(50. / f, 120. / f, dist);
    if (fade <= 0.) break;
    float ang = fi * 2.399 + .3;
    vec2 d = vec2(cos(ang), sin(ang) * .6 + .4);
    float ph = dot(p, normalize(d)) * f + t * sqrt(f) * 1.3 + fi * 1.7;
    float s = sin(ph);
    h += fade * a * (s + .35 * s * s * sign(s)) ;
    f *= 1.45;
    a *= .72;
  }
  return h * .5 * uWaves;
}

vec3 sky(vec3 rd, vec3 moonDir) {
  float y = max(rd.y, 0.);
  vec3 col = mix(uHor, uZen, pow(smoothstep(0., .55, y), .6));
  float md = dot(rd, moonDir);
  // Halo, glow and the disc with faint maria.
  col += uLight * (pow(max(md, 0.), 600.) * .5 + pow(max(md, 0.), 40.) * .12 + pow(max(md, 0.), 6.) * .05);
  float disc = smoothstep(.99955, .9997, md);
  vec2 mp = (rd.xy - moonDir.xy) * 70.;
  float maria = fbm(mp * 1.2 + 3.) * .35;
  col = mix(col, uLight * (1.3 - maria), disc);
  // Stars, fewer near the horizon and the Moon.
  vec2 sp = rd.xy / max(rd.z, .05) * 140.; // a reflected ray can point sideways; never divide by zero
  vec2 sid = floor(sp), sf = fract(sp) - .5;
  vec2 so = (hash22(sid + 7.) - .5) * .6;
  float star = step(.985, hash12(sid)) * smoothstep(.12, .0, length(sf - so)) * smoothstep(.0, .25, y) * (1. - smoothstep(.95, .995, md));
  star *= .6 + .4 * sin(uTime * (1. + hash12(sid + 2.) * 3.) + hash12(sid) * 40.);
  col += star * (.5 + .8 * hash12(sid + 3.)) * vec3(.9, .95, 1.) * (1. - uHor.r * .6);
  // Aurora curtains when that mood is on.
  if (uAurora > 0.) {
    float a = 0.;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float x = rd.x / (rd.y + .25) * 1.5 + fi * 1.3;
      float band = fbm(vec2(x * .8 + uTime * .03, fi * 4. + uTime * .02));
      float yy = rd.y - (.18 + .1 * fi + band * .15);
      a += smoothstep(.12, 0., abs(yy)) * smoothstep(.0, .3, yy + .12) * (.5 + .5 * vnoise(vec2(x * 8., uTime * .4)));
    }
    col += uHaze * a * uAurora * .6;
  }
  return col;
}

// Ripples from clicks: each click is projected onto the sea plane.
float ripple(vec2 xz, vec3 ro) {
  float h = 0.;
  for (int k = 0; k < 4; k++) {
    vec3 c = uClicks[k];
    if (c.z > 5. || c.y > HORIZON) continue;
    vec2 cuv = vec2((c.x - .5) * uRes.x / uRes.y, c.y - HORIZON);
    vec3 crd = normalize(vec3(cuv, 1.6));
    vec3 cp = ro + crd * (ro.y / -crd.y);
    float r = length(xz - cp.xz);
    float rr = c.z * 3.;
    h += sin((r - rr) * 6.) * exp(-c.z * .8) * smoothstep(1.5, 0., abs(r - rr)) * .25;
  }
  return h;
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 uv = (fc - vec2(.5 * uRes.x, HORIZON * uRes.y)) / uRes.y;
  vec3 ro = vec3(0., 1.2, 0.);
  vec3 rd = normalize(vec3(uv.x, uv.y, 1.6));
  // The Moon sits where the cursor points, but never below the horizon.
  vec2 m = vec2((uMouse.x - .5) * uRes.x / uRes.y, max(uMouse.y - HORIZON, .06) + .02);
  vec3 moonDir = normalize(vec3(m.x, m.y, 1.6));
  vec3 col;
  float t = uTime * .6;
  if (rd.y >= 0.) {
    col = sky(rd, moonDir);
    // Haze on the horizon.
    col = mix(col, uHaze * .5 + uHor * .5, exp(-rd.y * 30.) * .6);
  } else {
    float dist = ro.y / -rd.y;
    vec3 p = ro + rd * dist;
    // Fewer octaves far away keeps the horizon calm (and cheaper).
    vec2 e = vec2(.02 * (1. + dist * .05), 0);
    // Ripples from clicks join every height sample so the normals see their slope.
    float hC = waves(p.xz, t, dist) + ripple(p.xz, ro);
    float hX = waves(p.xz + e.xy, t, dist) + ripple(p.xz + e.xy, ro);
    float hZ = waves(p.xz + e.yx, t, dist) + ripple(p.xz + e.yx, ro);
    vec3 n = normalize(vec3(hC - hX, e.x * 1.4, hC - hZ));
    vec3 refl = reflect(rd, n);
    refl.y = abs(refl.y);
    float fres = .02 + .98 * pow(1. - max(dot(-rd, n), 0.), 5.);
    vec3 skyR = sky(refl, moonDir);
    vec3 water = uDeep * (1. + hC * .5);
    col = mix(water, skyR, fres);
    // The Moon's path: tight glitter on the wave faces.
    float glit = pow(max(dot(refl, moonDir), 0.), 220.) * 6. + pow(max(dot(refl, moonDir), 0.), 30.) * .4;
    col += uLight * glit * (1. + uLevel * 1.5 + uBeat);
    col = mix(col, uHaze * .45 + uHor * .4, 1. - exp(-dist * .012));
  }
  vec2 c = vUv - .5;
  col *= 1. - .35 * dot(c, c);
  col = toSrgb(aces(col * 1.15));
  o = vec4(dither(col, fc), 1.);
}`;

export const seaWonder = makeWonder({
  id: "wonder-sea",
  name: "Moon Sea",
  blurb: "A calm ocean under a big moon that follows your cursor. Click the water to send a ripple.",
  meta: { origin: "lens", swatch: MOODS.night.c },
  scale: 0.5,
  maxFps: 30,
  settings: [
    { key: "mood", label: "Hour", type: "choice", options: Object.entries(MOODS).map(([id, p]) => ({ id, label: p.label })), default: "night" },
    { key: "waves", label: "Waves", type: "range", min: 0.2, max: 2, step: 0.1, default: 1 },
  ],
  hooks: shaderHooks(FS, (gpu, p, f) => {
    const gl = gpu.gl;
    const mood = String(f.opts.mood);
    const c = (MOODS[mood] ?? MOODS.night).c.map(hexLinear);
    gl.uniform3fv(p.u("uZen"), c[0]);
    gl.uniform3fv(p.u("uHor"), c[1]);
    gl.uniform3fv(p.u("uDeep"), c[2]);
    gl.uniform3fv(p.u("uLight"), c[3]);
    gl.uniform3fv(p.u("uHaze"), c[4]);
    gl.uniform1f(p.u("uWaves"), Number(f.opts.waves));
    gl.uniform1f(p.u("uAurora"), mood === "aurora" ? 1 : 0);
  }),
});
