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
vec3 lights(vec2 p, float blur, float t) {
  vec3 acc = vec3(0);
  for (int L = 0; L < 3; L++) {
    float fl = float(L);
    float sc = 5. + fl * 4.;
    vec2 q = p * sc + vec2(fl * 3.1, fl * 1.7);
    // The nearest layer drifts sideways like traffic far below.
    q.x += t * .05 * (fl - 1.);
    vec2 id = floor(q), f = fract(q) - .5;
    vec2 h = hash22(id + fl * 17.3 + uSeed * 9.);
    float dens = smoothstep(1.05, .15, p.y) * .4;
    if (h.x > dens) continue;
    vec2 c = (hash22(id * 3.1 + fl) - .5) * .4;
    float r = mix(.035, .24 + .05 * h.y, blur);
    float d = length(f - c);
    float disc = smoothstep(r, r * mix(.3, .7, blur), d) * mix(.25, .35, blur) * (1. - blur * .6) + exp(-d * d / (r * r * mix(.18, .2, blur))) * mix(1.6, .4, blur);
    // A faint halo even in focus (light scattering in the wet air).
    disc += exp(-d * d / .008) * .06;
    float pick = hash12(id * 1.7 + fl);
    vec3 col = pick < .45 ? uC2 : pick < .7 ? uC3 : pick < .88 ? uC4 : uC5;
    float tw = .8 + .2 * sin(t * (.4 + h.y * 1.5) + h.x * 30.);
    acc += col * disc * tw * (.6 + fl * .25);
  }
  return acc;
}

vec3 city(vec2 uv, float blur, float t) {
  vec2 p = vec2(uv.x * uRes.x / uRes.y, uv.y);
  vec3 sky = mix(uC1, uC0, smoothstep(.0, .9, uv.y));
  sky += uC2 * .18 * smoothstep(.55, 0., uv.y); // glow of the streets
  vec3 col = sky + lights(p, blur, t);
  // Lightning on the music's beat.
  col += uC5 * uBeat * .35 * smoothstep(.0, 1., uv.y);
  return col;
}

// A drop sliding down one column. Returns (lens offset xy, drop mask, trail clear).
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
  float r = (.009 + .008 * h) * (6. / scale + .5);
  float d = length(local * vec2(1., .85 + .3 * smoothstep(0., .02, local.y)));
  float drop = smoothstep(r, r * .55, d);
  vec2 off = drop * local / r;
  // Trail: a cleared strip with beads, fading upwards.
  float trailLen = .25 + .2 * h;
  float above = local.y;
  float inTrail = step(0., above) * smoothstep(trailLen, 0., above);
  float tw = .5 + .22 * sin((p.y) * 14. + h * 6.28) + .08 * sin(p.y * 37.);
  float tx = abs(lx - tw) / scale;
  float clear = smoothstep(r * .9, r * .3, tx) * inTrail;
  float beadY = fract(above * 45. + h * 3.) - .5;
  float bead = smoothstep(r * .45, r * .2, length(vec2(tx, beadY / 45.))) * inTrail * step(.02, above);
  off += bead * vec2(lx - tw, beadY) * 2.;
  return vec4(off, max(drop, bead), clear);
}

// Small static drops that land and slowly evaporate.
vec3 statics(vec2 p, float t) {
  vec2 q = p * 38.;
  vec2 id = floor(q), f = fract(q) - .5;
  vec2 h = hash22(id + uSeed * 3.);
  if (h.x > uRain * .9) return vec3(0);
  float life = fract(t * (.03 + h.y * .05) + h.x * 9.);
  float r = .22 * (.4 + h.y) * smoothstep(0., .03, life) * smoothstep(1., .6, life);
  vec2 c = (hash22(id * 2.3) - .5) * .5;
  float d = length(f - c);
  float m = smoothstep(r, r * .5, d);
  return vec3((f - c) / max(r, 1e-3) * m * .5, m);
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 uv = vUv;
  float t = uTime;
  vec2 p = vec2(uv.x * uRes.x / uRes.y, uv.y);
  vec4 s1 = slider(p, t, 9., 1.);
  vec4 s2 = slider(p + vec2(.031, 0), t * 1.2, 14., 5.);
  vec3 st = statics(p, t);
  vec2 off = s1.xy * .07 + s2.xy * .05 + st.xy * .04;
  float drop = max(max(s1.z, s2.z), st.z);
  float clearTrail = max(s1.w, s2.w * .8);
  float fog = texture(uFog, uv).r;
  fog *= 1. - clearTrail * .85;
  fog = max(0., fog - drop);
  // Through fog: soft and pale. Through clear glass: the city out of focus. Through a drop: sharp.
  // Fog scatters the street light: brighter low down, a little grain.
  vec3 fogged = city(uv, 1., t) * .7 + (uC1 * .9 + uC2 * .08) * (1.1 - uv.y * .6) + .015;
  fogged += (vnoise(fc * .4) - .5) * .015;
  // Wiped glass is darker than fog but never black: the wet air still glows.
  vec3 clear = city(uv, .45, t) * 1.15 + (uC1 * .55 + uC2 * .05) * (1.1 - uv.y * .6);
  vec3 sharp = mix(fogged * .6, city(uv - off * 1.6, .15, t) * 1.3 + uC1 * .4, .75);
  vec3 col = mix(clear, fogged, smoothstep(.0, 1., fog));
  col = mix(col, sharp, drop);
  // Drop edges catch a little light from above and darken below.
  col += drop * smoothstep(.0, -.6, off.y) * .05 * uC5;
  col *= 1. - drop * smoothstep(.2, .9, off.y) * .25;
  vec2 c = uv - .5;
  col *= 1. - .3 * dot(c, c);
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
    { key: "mist", label: "Mists back", type: "range", min: 0.01, max: 0.3, step: 0.01, default: 0.06, unit: "/s" },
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
