/**
 * Night Rain: a fogged window over a city at night. Drops run down the glass and clear little
 * trails; each drop is a tiny lens that brings the lights into focus. Draw on the glass with your
 * cursor to wipe the fog away (it slowly mists back), click to wipe a round window, and with
 * music on the city flashes with lightning on the beat.
 */
import { GLSL_COMMON, hexLinear, type Gpu, type PingPong, type Program } from "../gpu";
import { makeWonder, setCommon, type FrameState } from "../scene";

const PALETTES: Record<string, { label: string; c: string[] }> = {
  neon: { label: "Neon city", c: ["#05060F", "#1B1240", "#FF9F45", "#FF3D7F", "#36D1FF", "#FFE7B3"] },
  amber: { label: "Amber streets", c: ["#07050A", "#24140F", "#FFB347", "#FF6B3D", "#FFD27A", "#FFF1D6"] },
  blue: { label: "Blue hour", c: ["#030814", "#0D2147", "#7FB7FF", "#B48CFF", "#5DE2E7", "#E6F1FF"] },
};

const FOG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uPrev;
uniform vec2 uMouse, uLast, uRes;
uniform float uPresence, uDt, uInit, uRegrow, uBrush;
uniform vec3 uClicks[4];
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0., 1.); return length(pa - ba * h); }
void main() {
  if (uInit > .5) { o = vec4(1.); return; }
  vec2 asp = vec2(uRes.x / uRes.y, 1.);
  float m = texture(uPrev, vUv).r;
  m = min(1., m + uDt * uRegrow);
  if (uPresence > .5) {
    float d = seg(vUv * asp, uLast * asp, uMouse * asp);
    m = min(m, smoothstep(uBrush * .55, uBrush, d));
  }
  for (int k = 0; k < 4; k++) {
    vec3 c = uClicks[k];
    if (c.z > .5) continue;
    float r = length((vUv - c.xy) * asp);
    float grow = smoothstep(0., .5, c.z) * .16;
    m = min(m, smoothstep(grow * .7, grow, r));
  }
  o = vec4(m, 0., 0., 1.);
}`;

const DRAW = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uFog;
uniform float uTime, uLevel, uBeat, uSeed, uRain, uPresence;
uniform vec2 uRes, uMouse;
uniform vec3 uC0, uC1, uC2, uC3, uC4, uC5;
${GLSL_COMMON}

// City lights as bokeh. blur 0 = in focus (points), 1 = fully out of focus (big soft discs).
// Every light keeps wholly inside its own cell (disc, halo and all), so nothing is ever cut off
// at a cell edge; four layers of different sizes on staggered rows hide the grid.
vec3 lights(vec2 p, float blur, float t) {
  vec3 acc = vec3(0);
  float soft = smoothstep(.7, 1., blur);
  for (int L = 0; L < 4; L++) {
    float fl = float(L);
    float sc = 2.6 + fl * 2.1;
    vec2 q = p * sc + vec2(fl * 3.1, fl * 1.7);
    // Each layer drifts sideways at its own pace like traffic far below.
    q.x += t * .012 * (fl - 1.5);
    q.x += .5 * mod(floor(q.y), 2.);
    vec2 id = floor(q), f = fract(q) - .5;
    vec2 h = hash22(id + fl * 17.3 + uSeed * 9.), h2 = hash22(id * 1.7 + fl * 5.1 + 3.);
    // More lights low down (the streets), a few high up (towers).
    float dens = .22 + .6 * smoothstep(1.05, .05, (id.y + .5 - fl * 1.7) / sc);
    float on = smoothstep(dens, dens - .06, h.x);
    float r = mix(.035, .3 * (.4 + .6 * h.y), blur);
    float R = min(.48, r * 1.55 + .05);
    vec2 c = (h2 - .5) * 2. * (.49 - R);
    float d = length(f - c);
    // The disc: flat with a slightly brighter ring (a real lens does this), soft in fog.
    float disc = smoothstep(r, r * mix(.86, .05, soft), d);
    float ring = smoothstep(r * .5, r * .96, d);
    float halo = max(0., 1. - d / R);
    float I = disc * mix(.72 + .4 * ring, 1., soft) * mix(2.4, .55, sqrt(blur)) + halo * halo * halo * .3;
    float pick = hash12(id * 1.7 + fl);
    vec3 col = pick < .42 ? uC2 : pick < .66 ? uC3 : pick < .86 ? uC4 : uC5;
    // No two lights quite the same colour or strength; a few are very bright.
    col = mix(col, uC5, h2.x * .25);
    float power = .3 + 1.5 * h2.y * h2.y;
    float tw = .88 + .12 * sin(t * (.4 + h.y * 1.5) + h.x * 30.);
    acc += col * I * on * power * tw * (1.1 - fl * .13);
  }
  return acc;
}

vec3 city(vec2 uv, float blur, float t) {
  vec2 p = vec2(uv.x * uRes.x / uRes.y, uv.y);
  vec3 sky = mix(uC1, uC0, smoothstep(.0, .9, uv.y));
  sky += uC2 * .16 * smoothstep(.55, 0., uv.y); // glow of the streets
  vec3 col = sky + lights(p, blur, t);
  // Lightning on the music's beat.
  col += uC5 * uBeat * .35 * smoothstep(.0, 1., uv.y);
  return col;
}

// A drop sliding down one column. Returns (surface slope xy in -1..1, drop mask, trail clear).
vec4 slider(vec2 p, float t, float scale, float seed) {
  vec2 sp = p * scale;
  float col = floor(sp.x);
  float h = hash11(col * 3.7 + seed), h2 = hash11(col * 1.3 + seed * 7.);
  if (h2 > uRain) return vec4(0);
  float speed = .06 + h * .1;
  float tt = t * speed + h2 * 10.;
  // Drops stutter: they stick, then run.
  float y = 1.1 - fract(tt + .08 * sin(tt * 18. + h * 6.)) * 1.3;
  float lx = fract(sp.x);
  float wob = .5 + .22 * sin(y * 14. + h * 6.28) + .08 * sin(y * 37.);
  vec2 local = vec2((lx - wob) / scale, p.y - y);
  float r = (.011 + .009 * h) * (6. / scale + .5);
  // A teardrop: round below, drawn out above.
  vec2 e = local * vec2(1., mix(1., .62, step(0., local.y)));
  float d = length(e);
  float drop = smoothstep(r, r * .8, d);
  vec2 off = drop * e / r;
  // Trail: a cleared strip with beads, fading upwards.
  float trailLen = .25 + .2 * h;
  float above = local.y;
  float inTrail = step(0., above) * smoothstep(trailLen, 0., above);
  float tw = .5 + .22 * sin((p.y) * 14. + h * 6.28) + .08 * sin(p.y * 37.);
  float tx = abs(lx - tw) / scale;
  float clear = smoothstep(r * .9, r * .3, tx) * inTrail;
  float beadY = (fract(above * 38. + h * 3.) - .5) / 38.;
  float br = r * .42 * (.5 + .5 * hash11(floor(above * 38. + h * 3.) + col));
  vec2 bl = vec2((lx - tw) / scale, beadY);
  float bead = smoothstep(br, br * .75, length(bl)) * inTrail * step(.03, above);
  off = mix(off, bl / max(br, 1e-4), bead * (1. - drop));
  return vec4(off, max(drop, bead), clear);
}

// Static drops that land, sit and slowly evaporate. Returns (slope xy, mask).
vec3 statics(vec2 p, float t, float scale, float amount, float seed) {
  vec2 q = p * scale + seed * 7.3;
  vec2 id = floor(q), f = fract(q) - .5;
  vec2 h = hash22(id + uSeed * 3. + seed);
  if (h.x > uRain * amount) return vec3(0);
  float life = fract(t * (.02 + h.y * .04) + h.x * 9.);
  float r = .3 * (.3 + .7 * h.y * h.y) * smoothstep(0., .03, life) * smoothstep(1., .7, life);
  vec2 c = (hash22(id * 2.3 + seed) - .5) * (.98 - 2. * r);
  // Not quite round: surface tension pulls each one a little differently.
  vec2 e = (f - c) * vec2(1. + .25 * (h.x - .5), 1. - .2 * (h.y - .5));
  float d = length(e);
  float m = smoothstep(r, r * .8, d);
  return vec3(e / max(r, 1e-3) * m, m);
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 uv = vUv;
  float t = uTime;
  float asp = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * asp, uv.y);
  vec4 s1 = slider(p, t, 9., 1.);
  vec4 s2 = slider(p + vec2(.031, 0), t * 1.2, 14., 5.);
  vec3 st1 = statics(p, t, 13., .42, 0.);
  vec3 st2 = statics(p, t * 1.3, 29., .38, 1.);
  // The biggest drop wins where they overlap.
  vec3 dn = s1.z > s2.z ? s1.xyz : s2.xyz;
  dn = st1.z > dn.z ? st1 : dn;
  dn = st2.z > dn.z ? st2 : dn;
  float drop = dn.z;
  vec2 n = dn.xy;
  float nl = min(1., length(n));
  float clearTrail = max(s1.w, s2.w * .8);
  float fog = texture(uFog, uv).r;
  // The wiped edge is a little ragged, the way a finger leaves it.
  fog = smoothstep(.0, 1., fog + (vnoise(p * 60.) - .5) * .25 * fog * (1. - fog) * 4.);
  fog *= 1. - clearTrail * .9;
  // Fog scatters the street light into a pale glow: brighter low down, with fine condensation.
  vec3 mistCol = (uC1 * .8 + uC2 * .06 + uC4 * .03) * (1.2 - uv.y * .7) + .012;
  vec3 fogged = city(uv, 1., t) * .5 + mistCol;
  fogged *= .94 + .12 * vnoise(fc * .45);
  // Wiped glass: the city out of focus in deep colour, never quite black.
  vec3 clear = city(uv, .62, t) * 1.2 + (uC1 * .3 + uC2 * .03) * (1.1 - uv.y * .6);
  vec3 col = mix(clear, fogged, fog);
  // Each drop is a tiny lens: the whole street upside down and sharp inside it.
  vec3 lens = city(uv - n * vec2(.32 / asp, .32), .1, t) * 1.5 + clear * .2 + fogged * .4;
  // Dark where the surface turns away, a bright crescent where it gathers the light.
  lens *= 1. - .45 * smoothstep(.45, 1., nl);
  lens += (uC5 * .5 + fogged) * smoothstep(.3, .95, nl) * smoothstep(.1, -.9, n.y / max(nl, 1e-3)) * .32;
  vec2 hl = n - vec2(-.38, .42);
  lens += uC5 * exp(-dot(hl, hl) * 26.) * .7;
  col = mix(col, lens, drop);
  vec2 c = uv - .5;
  col *= 1. - .34 * dot(c, c);
  col = toSrgb(aces(col * 1.1));
  o = vec4(dither(col, fc), 1.);
}`;

export const rainWonder = makeWonder({
  id: "wonder-rain",
  name: "Night Rain",
  blurb: "Rain on a fogged window over a city at night. Draw on the glass with your cursor to wipe the fog away.",
  meta: { origin: "lens", swatch: PALETTES.neon.c },
  scale: 0.5,
  maxFps: 30,
  warmup: 20,
  settings: [
    { key: "palette", label: "Colours", type: "choice", options: Object.entries(PALETTES).map(([id, p]) => ({ id, label: p.label })), default: "neon" },
    { key: "rain", label: "Rain", type: "range", min: 0.2, max: 1, step: 0.05, default: 0.7 },
    { key: "mist", label: "Fog returns", type: "range", min: 0.01, max: 0.3, step: 0.01, default: 0.06, unit: "/s" },
  ],
  hooks: () => {
    let fogP: Program | null = null;
    let draw: Program | null = null;
    let fog: PingPong | null = null;
    let w = 1, h = 1;
    let init = true;
    let lastX = 0.5, lastY = 0.5;
    let key = "";
    const ensure = (gpu: Gpu, f: FrameState) => {
      const fw = Math.max(64, Math.round(f.w / 6)), fh = Math.max(36, Math.round(f.h / 6));
      const k = `${fw}x${fh}`;
      if (fog && k === key) return;
      key = k;
      gpu.freeTarget(fog?.read);
      gpu.freeTarget(fog?.write);
      fog = gpu.pingPong(fw, fh, { float: true, channels: 1 });
      init = true;
    };
    return {
      init(gpu, bw, bh, f) {
        if (!fogP) fogP = gpu.program(FOG);
        if (!draw) draw = gpu.program(DRAW);
        w = bw;
        h = bh;
        ensure(gpu, f);
      },
      step(gpu, f) {
        ensure(gpu, f);
        const gl = gpu.gl;
        gl.useProgram(fogP!.prog);
        setCommon(gpu, fogP!, f, fog!.read.w, fog!.read.h);
        gl.uniform2f(fogP!.u("uRes"), f.w, f.h);
        gl.uniform2f(fogP!.u("uLast"), lastX, lastY);
        gl.uniform1f(fogP!.u("uDt"), f.dt);
        gl.uniform1f(fogP!.u("uInit"), init ? 1 : 0);
        gl.uniform1f(fogP!.u("uRegrow"), Number(f.opts.mist));
        gl.uniform1f(fogP!.u("uBrush"), 0.045);
        gpu.bindTex(fogP!.u("uPrev"), fog!.read.tex, 0);
        gpu.draw(fog!.write);
        fog!.swap();
        init = false;
        lastX = f.pointer.x;
        lastY = f.pointer.y;
      },
      render(gpu, f) {
        const gl = gpu.gl;
        const pal = (PALETTES[String(f.opts.palette)] ?? PALETTES.neon).c.map(hexLinear);
        gl.useProgram(draw!.prog);
        setCommon(gpu, draw!, f, w, h);
        pal.forEach((c, i) => gl.uniform3fv(draw!.u(`uC${i}`), c));
        gl.uniform1f(draw!.u("uRain"), Number(f.opts.rain));
        gpu.bindTex(draw!.u("uFog"), fog!.read.tex, 0);
        gpu.draw(null);
      },
      reset() {
        init = true;
      },
    };
  },
});
