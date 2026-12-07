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

float ridge(float x, float i) {
  float s = uSeed * 13. + i * 7.31;
  float h = fbm(vec2(x * (.9 + i * .25) + s, i * 3.7)) * (.32 - i * .015);
  h += .12 * abs(sin(x * (1.3 + i * .4) + s));
  return h;
}

// Daylight 0 (night) .. 1 (noon) and a warm "golden" factor from the hour.
float dayAmt(float hr) { return smoothstep(5., 8., hr) * (1. - smoothstep(18., 20.5, hr)); }
float golden(float hr) { return exp(-pow((hr - 7.) / 1.2, 2.)) + exp(-pow((hr - 18.6) / 1.2, 2.)); }

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 uv = vUv;
  float asp = uRes.x / uRes.y;
  float hr = uHour;
  float day = dayAmt(hr), gold = golden(hr);
  vec2 lean = (uMouse - .5) * uDepth;

  // Sky.
  vec3 nightLo = uShadow * 1.6 + vec3(.02, .02, .05), nightHi = uShadow * .7;
  vec3 skyLo = mix(nightLo, mix(uSkyLo, uSun * vec3(1., .65, .45), gold * .6), day + gold * .3);
  vec3 skyHi = mix(nightHi, uSkyHi, day);
  vec3 col = mix(skyLo, skyHi, smoothstep(.3, 1., uv.y));
  // Sun (or Moon) on an arc through the day.
  float sunT = (hr - 6.) / 12.;
  bool isDay = sunT > -.05 && sunT < 1.05;
  float mT = isDay ? sunT : fract((hr - 18.) / 12. + 1.);
  vec2 sp = vec2(.15 + .7 * mT, .42 + .45 * sin(3.1416 * clamp(mT, 0., 1.)));
  sp -= lean * .15;
  vec2 dp = (uv - sp) * vec2(asp, 1.);
  float sd = length(dp);
  vec3 orb = isDay ? uSun : vec3(.92, .94, 1.);
  col += orb * (smoothstep(.065, .06, sd) * 1.2 + exp(-sd * 9.) * (isDay ? .35 : .15));
  // Stars at night.
  vec2 st = floor(uv * vec2(asp, 1.) * 160.);
  float star = step(.996, hash12(st)) * (1. - smoothstep(.0, .3, day)) * smoothstep(.35, .7, uv.y);
  col += star * (.6 + .4 * sin(uTime * 2. + hash12(st) * 50.));

  // Paper birds: a click sends a little flock gliding across.
  for (int k = 0; k < 4; k++) {
    vec3 c = uClicks[k];
    if (c.z > 6.) continue;
    for (int b = 0; b < 5; b++) {
      float fb = float(b);
      vec2 bp = c.xy + vec2(c.z * .12 + fb * .03, c.z * .03 + sin(c.z * 3. + fb) * .01 - abs(fb - 2.) * .02);
      vec2 q = (uv - bp) * vec2(asp, 1.) * 90.;
      float flap = sin(uTime * 10. + fb * 1.3) * .5;
      float wing = abs(q.x) * (.45 + flap * .3) - q.y;
      float bird = smoothstep(.9, .2, abs(wing)) * step(abs(q.x), 3.);
      col = mix(col, uShadow * 1.5, bird * smoothstep(6., 4.5, c.z));
    }
  }

  // Layers from far (0) to near: each one a paper cut with its own colour and a soft shadow.
  float n = uLayers;
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    if (fi >= n) break;
    float k = fi / max(1., n - 1.);
    float depth = .15 + k * .85;
    vec2 p = uv + lean * depth * vec2(1., .45);
    float base = .4 - k * .36;
    float y = base + ridge(p.x * asp * .55 + uTime * .002 * (1. - k), fi) * (.55 + .45 * k);
    float edge = p.y - y;
    // Far layers sink into the sky's haze; near ones keep their full colour.
    vec3 paper = mix(uFar, uNear, pow(k, .8));
    paper = mix(mix(skyLo, skyHi, .3), paper, .35 + .65 * k);
    // Night and golden hour tint the paper.
    paper = mix(paper * mix(.25, .45, k) + uShadow * .3, paper, day);
    paper = mix(paper, paper * vec3(1.15, .9, .75), gold * .35 * (1. - k));
    // Fine paper grain and a lit rim along the top edge.
    paper *= .97 + .05 * vnoise(fc * .8 + fi * 20.);
    paper += smoothstep(-.008, 0., edge) * mix(vec3(.08), uSun * .35, gold) * (day + .25);
    // Ambient occlusion: the layer behind darkens just above this layer's edge.
    float ao = smoothstep(.0, .035 + k * .02, edge) ;
    col *= mix(.72, 1., ao);
    col = mix(col, paper, smoothstep(.0015, -.0015, edge));
    // Mist between layers, drifting.
    float mist = fbm(vec2(p.x * 3. + uTime * .02 * (1. + fi), fi * 5.)) * smoothstep(.08, -.06, edge - .04);
    col = mix(col, mix(skyLo, vec3(1.), .25) * (.6 + .4 * day), mist * .12 * (1. - k * .7));
  }
  // Music makes the sky breathe a little.
  col *= 1. + uBeat * .05;
  vec2 c = uv - .5;
  col *= 1. - .22 * dot(c, c);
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
    const fixed: Record<string, number> = { dawn: 7, noon: 13, gold: 17.7, night: 23 };
    const h = fixed[String(f.opts.hour)] ?? localHour();
    gl.uniform1f(p.u("uHour"), h);
    gl.uniform1f(p.u("uLayers"), Number(f.opts.layers));
    gl.uniform1f(p.u("uDepth"), Number(f.opts.depth));
  }),
});
