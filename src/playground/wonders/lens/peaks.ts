/**
 * Paper Peaks: mountains cut from layers of paper. The layers shift with your cursor like a
 * diorama (near ones more than far ones), mist drifts between them, and the sky follows your
 * real local time: sunrise, day, golden hour and stars at night. A click sends a flock of paper
 * birds across the sky.
 */
import { GLSL_COMMON, hexLinear } from "../gpu";
import { makeWonder, shaderHooks } from "../scene";

/** Far layer, near layer, sky low, sky high, sun, paper shadow. Night is derived from these. */
const SETS: Record<string, { label: string; c: string[] }> = {
  alpine: { label: "Alpine", c: ["#9DB4D6", "#1F2C4A", "#F6D7C3", "#7FA6D9", "#FFF1D0", "#0D1426"] },
  desert: { label: "Desert", c: ["#E9B48A", "#5B2A2A", "#FBE3C2", "#F2A07B", "#FFF6E0", "#2A1010"] },
  forest: { label: "Forest", c: ["#A8C8B0", "#173326", "#EAF2DC", "#8DBFA8", "#FFF7DA", "#0A1A12"] },
  lilac: { label: "Lilac", c: ["#C9B8E8", "#3A2459", "#FCE4EC", "#B39DDB", "#FFF0F5", "#1A0F2E"] },
};

const FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float uTime, uPresence, uLevel, uBeat, uSeed, uHour, uLayers, uDepth;
uniform vec2 uRes, uMouse;
uniform vec3 uClicks[4];
uniform vec3 uFar, uNear, uSkyLo, uSkyHi, uSun, uShadow;
${GLSL_COMMON}

// One layer's skyline. sharp 1 = creased alpine peaks (far layers), 0 = rolling hills (near ones).
float ridge(float x, float i, float sharp) {
  float xx = x * (1. + i * .22) + uSeed * 13. + i * 7.31, h = 0., a = .5;
  for (int k = 0; k < 4; k++) {
    float n = vnoise(vec2(xx, i * 3.7 + float(k) * 9.1));
    float r = 1. - abs(2. * n - 1.);
    h += a * mix(n, r * r, sharp);
    xx = xx * 2.07 + 11.3;
    a *= .46;
  }
  return h;
}

// A row of little paper pines along a near layer's edge, in patches with clearings between.
float pines(float x, float i) {
  float a = x * 37. + i * 5.1, b = x * 23. + i * 2.3;
  float ha = hash11(floor(a) + i * 31.), hb = hash11(floor(b) + i * 57.);
  float ta = max(0., 1. - abs(fract(a) - .3 - .4 * ha) * 3.6) * (.3 + .7 * ha);
  float tb = max(0., 1. - abs(fract(b) - .3 - .4 * hb) * 3.2) * (.45 + .55 * hb) * 1.5 * step(.35, hb);
  float tr = max(ta, tb);
  // Stepped boughs make the triangles read as firs.
  tr -= .07 * fract(tr * 5.) * step(.05, tr);
  return max(0., tr) * smoothstep(.36, .6, vnoise(vec2(x * 1.9 + i * 9., i)));
}

// Daylight 0 (night) .. 1 (noon) and a warm "golden" factor around sunrise and sunset.
float dayAmt(float hr) { return smoothstep(4.8, 7., hr) * (1. - smoothstep(18.6, 20.6, hr)); }
float golden(float hr) { float a = (hr - 6.6) / 1.5, b = (hr - 18.5) / 1.5; return exp(-a * a) + exp(-b * b); }

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 uv = vUv;
  float asp = uRes.x / uRes.y;
  float hr = uHour;
  float day = dayAmt(hr), gold = min(1., golden(hr));
  float night = 1. - day;
  vec2 lean = (uMouse - .5) * uDepth;

  // Sky: three stops. Golden hour pours orange along the horizon, rose above it, dusk violet on top.
  vec3 warm = uSun * vec3(1., .32, .08);
  vec3 rose = mix(uSkyLo, uSun * vec3(.9, .2, .3), .8);
  vec3 nightLo = uShadow * 2.2 + vec3(.012, .018, .05), nightHi = uShadow * .55;
  vec3 skyLo = mix(nightLo, mix(uSkyLo, warm, gold * .9), day);
  vec3 skyMid = mix(mix(nightLo, nightHi, .5), mix(mix(uSkyLo, uSkyHi, .6), rose, gold * .85), day);
  vec3 skyHi = mix(nightHi, mix(uSkyHi, uSkyHi * vec3(.28, .22, .5), gold * .9), day);
  float sy = uv.y + lean.y * .04;
  vec3 col = mix(skyLo, skyMid, smoothstep(.34, .62, sy));
  col = mix(col, skyHi, smoothstep(.55, 1.02, sy));

  // Sun (or Moon) on an arc through the day.
  float sunT = (hr - 5.5) / 14.;
  bool isDay = sunT > 0. && sunT < 1.;
  float mT = isDay ? sunT : fract((hr - 19.5) / 10. + 1.);
  vec2 sp = vec2(.14 + .72 * mT, .36 + .46 * sin(3.1416 * clamp(mT, 0., 1.)));
  sp -= lean * .12;
  vec2 dp = (uv - sp) * vec2(asp, 1.);
  float sd = length(dp);
  vec3 sunCol = mix(uSun, uSun * vec3(1., .7, .36), gold);
  if (isDay) {
    col += sunCol * (exp(-sd * 2.4) * (.08 + .3 * gold) + exp(-sd * 9.) * (.3 + .55 * gold));
    col = mix(col, sunCol * 1.5 + .15, smoothstep(.062, .058, sd));
  } else {
    vec3 moon = vec3(.9, .93, 1.);
    col += moon * (exp(-sd * 4.) * .07 + exp(-sd * 16.) * .2) * night;
    // A crescent: the disc with a bite out of it.
    float bite = length(dp - vec2(.022, .012));
    col = mix(col, moon, smoothstep(.046, .043, sd) * smoothstep(.04, .044, bite) * night);
  }
  // Stars at night: round, a few bright ones, twinkling slowly.
  vec2 sq = uv * vec2(asp, 1.) * 70.;
  vec2 st = floor(sq);
  vec2 sh2 = hash22(st + uSeed * 31.);
  float sr = length(fract(sq) - .5 - (sh2 - .5) * .6);
  float star = step(.9, sh2.x) * smoothstep(.16 * sh2.y + .05, 0., sr) * (.35 + .65 * sh2.y);
  col += star * night * night * smoothstep(.3, .75, uv.y) * (.65 + .35 * sin(uTime * (1. + sh2.y * 2.) + sh2.x * 50.));

  // Long paper clouds, lit from below by the low sun.
  vec2 cp = vec2((uv.x + lean.x * .1) * asp * .55 + uTime * .003 + uSeed * 5., uv.y * 5.5);
  float cl = fbm(cp) + .18 * vnoise(cp * vec2(3., 1.5) + 7.);
  float band = smoothstep(.5, .66, uv.y) * smoothstep(1.02, .8, uv.y);
  float cloud = smoothstep(.6, .64, cl * (.55 + .5 * band));
  float under = smoothstep(.6, .72, cl * (.55 + .5 * band));
  vec3 cloudCol = mix(mix(skyMid, vec3(1.), .5 * day), mix(warm, rose, .5) * 1.25, gold * (1. - under * .6));
  cloudCol = mix(cloudCol * .5 + nightHi, cloudCol, day);
  col = mix(col, cloudCol, cloud * (.3 + .5 * gold) * (.35 + .65 * day));

  // Paper birds: a click sends a little flock gliding across.
  for (int k = 0; k < 4; k++) {
    vec3 c = uClicks[k];
    if (c.z > 6.) continue;
    for (int b = 0; b < 5; b++) {
      float fb = float(b);
      vec2 bp = c.xy + vec2(c.z * .12 + fb * .03, c.z * .03 + sin(c.z * 3. + fb) * .01 - abs(fb - 2.) * .02);
      vec2 q = (uv - bp) * vec2(asp, 1.) * 80.;
      float flap = sin(uTime * 10. + fb * 1.3) * .5;
      float wing = abs(q.x) * (.45 + flap * .3) - q.y;
      float bird = smoothstep(.75, .25, abs(wing)) * smoothstep(3., 2.2, abs(q.x));
      col = mix(col, uShadow * 1.5, bird * smoothstep(6., 4.5, c.z) * smoothstep(0., .15, c.z));
    }
  }

  // Layers from far (0) to near: each one a paper cut with its own colour and a soft shadow.
  float n = uLayers;
  vec3 haze = mix(mix(skyLo, skyHi, .45), mix(skyLo, skyMid, .3), max(gold, night));
  float grain = vnoise(fc * .9);
  vec3 mistCol = mix(haze, vec3(1.), .22 * day * (1. - gold)) * (.55 + .45 * day);
  vec3 goldFar = mix(rose, warm, .35) * .85, goldNear = uNear * vec3(.8, .42, .62) * .5 + uShadow * .6;
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    if (fi >= n) break;
    float k = fi / max(1., n - 1.);
    float depth = .15 + k * .85;
    vec2 p = uv + lean * depth * vec2(1., .45);
    float x = p.x * asp;
    float base = mix(.33, .06, pow(k, 1.1));
    float y = base + ridge(x * 1.15 + uTime * .002 * (1. - k), fi, 1. - smoothstep(.2, .95, k)) * mix(.4, .26, k);
    // The two nearest layers carry trees.
    float tree = pines(x, fi) * .05 * smoothstep(.55, .8, k) * (.55 + .45 * k);
    y += tree;
    float edge = p.y - y;
    // Far layers sink into the sky's haze; near ones keep their full colour.
    vec3 paper = mix(uFar, uNear, pow(k, .85));
    paper = mix(paper, haze, (1. - k) * (1. - k) * .5 + .03);
    // Golden hour: far paper glows peach, near paper turns to deep backlit plum.
    paper = mix(paper, mix(goldFar, goldNear, pow(k, .7)), gold * .82);
    // Night: moonlit blue silhouettes.
    paper = mix(paper * mix(.3, .12, k) * vec3(.7, .85, 1.25) + uShadow * mix(.5, .25, k), paper, day);
    // Each sheet fades into valley mist towards its foot, more so far away.
    float below = max(0., -edge - tree);
    vec2 mq = vec2(x * 1.6 + uTime * .02 * (1. + fi * .5), p.y * 9. + fi * 5.);
    float mistN = .65 * vnoise(mq) + .35 * vnoise(mq * 2.3 + 4.);
    paper = mix(paper, mistCol, smoothstep(.0, .26, below) * (.15 + .5 * mistN) * (1. - k * .85));
    // The low sun spills over the sheets nearest to it.
    paper += sunCol * exp(-length((p - sp) * vec2(asp, 1.)) * 3.2) * .22 * gold * day * (1. - k);
    // Fine paper grain and a lit rim along the cut edge.
    paper *= .96 + .07 * grain;
    float rim = smoothstep(-.009, 0., edge);
    paper += rim * rim * mix(vec3(.05), sunCol * .3, gold) * (day + .2) * (1. - k * .5) * (1. - smoothstep(.5, .75, k));
    // The sheet's shadow falls on whatever is behind it, just above its edge.
    float ao = 1. - smoothstep(.0, .008 + k * .01, edge);
    col = mix(col, mix(col * .6, uShadow, .12), ao * ao * .8);
    col = mix(col, paper, smoothstep(.0015, -.0015, edge));
  }
  // Music makes the sky breathe a little.
  col *= 1. + uBeat * .05;
  vec2 c = uv - .5;
  col *= 1. - .28 * dot(c, c);
  // A soft shoulder so the sun's glow rolls off instead of clipping.
  col = mix(vec3(dot(col, vec3(.2126, .7152, .0722))), col, 1.12);
  col = mix(col, 1. - exp(-col * 1.35), smoothstep(.55, 1.1, max(col.r, max(col.g, col.b))));
  col = toSrgb(col);
  o = vec4(dither(col, fc), 1.);
}`;

function localHour(): number {
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
}

export const peaksWonder = makeWonder({
  id: "wonder-peaks",
  name: "Paper Peaks",
  blurb: "Mountains cut from layers of paper that shift with your cursor. The sky follows your real time of day.",
  meta: { origin: "lens", swatch: SETS.alpine.c },
  scale: 0.5,
  maxFps: 30,
  calm: true,
  settings: [
    { key: "set", label: "Colours", type: "choice", options: Object.entries(SETS).map(([id, p]) => ({ id, label: p.label })), default: "alpine" },
    {
      key: "hour",
      label: "Time of day",
      type: "choice",
      options: [
        { id: "live", label: "Follow my clock" },
        { id: "dawn", label: "Sunrise" },
        { id: "noon", label: "Day" },
        { id: "gold", label: "Golden hour" },
        { id: "night", label: "Night" },
      ],
      default: "live",
    },
    { key: "layers", label: "Layers", type: "range", min: 3, max: 8, step: 1, default: 6 },
    { key: "depth", label: "Depth", type: "range", min: 0, max: 0.2, step: 0.01, default: 0.08 },
  ],
  hooks: shaderHooks(FS, (gpu, p, f) => {
    const gl = gpu.gl;
    const c = (SETS[String(f.opts.set)] ?? SETS.alpine).c.map(hexLinear);
    ["uFar", "uNear", "uSkyLo", "uSkyHi", "uSun", "uShadow"].forEach((n, i) => gl.uniform3fv(p.u(n), c[i]));
    const fixed: Record<string, number> = { dawn: 6.9, noon: 13, gold: 18.1, night: 23 };
    const h = fixed[String(f.opts.hour)] ?? localHour();
    gl.uniform1f(p.u("uHour"), h);
    gl.uniform1f(p.u("uLayers"), Number(f.opts.layers));
    gl.uniform1f(p.u("uDepth"), Number(f.opts.depth));
  }),
});
