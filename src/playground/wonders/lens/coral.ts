/**
 * Coral: a living reaction-diffusion reef (Gray-Scott) that grows across the desktop. Your
 * cursor seeds new growth where it moves, a click plants a bloom, and the pattern drifts between
 * coral, maze and spots so it never settles. Lit as embossed porcelain with soft shadow.
 */
import { GLSL_COMMON, hexLinear, type Program, type PingPong } from "../gpu";
import { makeWonder, setCommon } from "../scene";

const PALETTES: Record<string, { label: string; c: string[] }> = {
  reef: { label: "Reef", c: ["#04161C", "#0B3B47", "#FF7A6B", "#FFD3B8"] },
  porcelain: { label: "Porcelain", c: ["#F3EFE8", "#D9D2C6", "#1E3F8A", "#5C7FD1"] },
  ember: { label: "Ember", c: ["#0E0806", "#2A120B", "#FF8A2B", "#FFE2A8"] },
  moss: { label: "Moss", c: ["#0B120C", "#1B2B1D", "#9AD94F", "#E6FFB8"] },
};

const PATTERNS: Record<string, { label: string; f: number; k: number }> = {
  coral: { label: "Coral", f: 0.0545, k: 0.062 },
  maze: { label: "Maze", f: 0.029, k: 0.057 },
  spots: { label: "Spots", f: 0.035, k: 0.065 },
};

const SIM = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uState;
uniform vec2 uTexel, uMouse, uMouseVel, uRes;
uniform float uTime, uF, uK, uPresence, uLevel, uBeat, uSeed, uDrift, uInit;
uniform vec3 uClicks[4];
${GLSL_COMMON}
void main() {
  vec2 uv = vUv;
  if (uInit > .5) {
    // Start: empty sea with a scatter of seeds.
    vec2 cell = floor(uv * vec2(16., 9.));
    vec2 h = hash22(cell + uSeed * 31.);
    vec2 c = (cell + .2 + .6 * h) / vec2(16., 9.);
    vec2 d = (uv - c) * vec2(uRes.x / uRes.y, 1.);
    float s = step(length(d), .006 + .01 * h.x) * step(.3, h.y);
    o = vec4(1., s * .9, 0., 1.);
    return;
  }
  vec2 s = texture(uState, uv).rg;
  vec2 lap = -s;
  lap += .2 * (texture(uState, uv + vec2(uTexel.x, 0)).rg + texture(uState, uv - vec2(uTexel.x, 0)).rg + texture(uState, uv + vec2(0, uTexel.y)).rg + texture(uState, uv - vec2(0, uTexel.y)).rg);
  lap += .05 * (texture(uState, uv + uTexel).rg + texture(uState, uv - uTexel).rg + texture(uState, uv + vec2(uTexel.x, -uTexel.y)).rg + texture(uState, uv + vec2(-uTexel.x, uTexel.y)).rg);
  // Feed and kill wander slowly over space and time, so regions keep changing character.
  float n = vnoise(uv * 2.3 + vec2(uTime * .013, -uTime * .009) + uSeed * 9.);
  float F = uF + (n - .5) * .012 * uDrift;
  float K = uK + (vnoise(uv * 1.7 - uTime * .011 + 3.) - .5) * .004 * uDrift - uBeat * .002;
  float u = s.r, v = s.g;
  float uvv = u * v * v;
  u += 1.0 * lap.r - uvv + F * (1. - u);
  v += .5 * lap.g + uvv - (F + K) * v;
  vec2 asp = vec2(uRes.x / uRes.y, 1.);
  // The cursor seeds growth along its path (more when it moves fast).
  float sp = clamp(length(uMouseVel) * 2., 0., 1.);
  float dm = length((uv - uMouse) * asp);
  v += smoothstep(.018 + uLevel * .01, 0., dm) * (.06 + .5 * sp) * uPresence;
  // Clicks plant a ring-shaped bloom.
  for (int k = 0; k < 4; k++) {
    vec3 c = uClicks[k];
    if (c.z > .25) continue;
    float r = length((uv - c.xy) * asp);
    v += smoothstep(.006, 0., abs(r - .035)) * .8;
  }
  // A slow wandering spark keeps the reef alive with nobody around.
  vec2 sparkP = vec2(.5 + .42 * sin(uTime * .037 + uSeed * 6.), .5 + .4 * sin(uTime * .029 + 1.7));
  v += smoothstep(.012, 0., length((uv - sparkP) * asp)) * .25 * (1. - uPresence);
  o = vec4(clamp(u, 0., 1.), clamp(v, 0., 1.), 0., 1.);
}`;

const DRAW = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uState;
uniform vec2 uTexel, uRes, uMouse;
uniform float uTime, uPresence, uLevel;
uniform vec3 uC0, uC1, uC2, uC3;
${GLSL_COMMON}
float hgt(vec2 uv) { return smoothstep(.12, .42, texture(uState, uv).g); }
void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 uv = vUv;
  float h = hgt(uv);
  vec2 e = uTexel * 1.5;
  float hx = hgt(uv + vec2(e.x, 0)) - hgt(uv - vec2(e.x, 0));
  float hy = hgt(uv + vec2(0, e.y)) - hgt(uv - vec2(0, e.y));
  vec3 n = normalize(vec3(-hx * 2.6, -hy * 2.6, 1.));
  vec3 L = normalize(vec3(-.45, .55, .7));
  float diff = clamp(dot(n, L), 0., 1.);
  vec3 H = normalize(L + vec3(0, 0, 1));
  // A tight glaze highlight over a broad satin sheen.
  float nh = clamp(dot(n, H), 0., 1.);
  float spec = (pow(nh, 70.) + pow(nh, 12.) * .12) * h;
  // Soft shadow: the coral casts down and to the right onto the sea floor.
  float sh = 0.;
  for (int i = 1; i <= 4; i++) sh += hgt(uv + vec2(-1., 1.) * uTexel * float(i) * 2.5);
  sh = clamp(sh * .25, 0., 1.) * (1. - h);
  // Sea floor: a deep gradient with slow caustic light.
  vec2 p = uv * vec2(uRes.x / uRes.y, 1.);
  float caust = pow(vnoise(p * 6. + uTime * .15) * vnoise(p * 7. - uTime * .12 + 4.), 1.5);
  vec3 floorCol = mix(uC0, uC1, smoothstep(0., 1., uv.y * .7 + fbm(p * 1.5) * .5)) * (1. + caust * .6);
  floorCol *= 1. - sh * .55;
  vec3 coral = mix(uC2, uC3, smoothstep(.4, 1., h) * .7 + diff * .3);
  coral *= .55 + .65 * diff;
  // The foot of each branch sits in its own shade, and thin edges glow a little warm.
  coral *= mix(.72, 1., smoothstep(.1, .7, h));
  coral += uC2 * .12 * (1. - smoothstep(.2, .9, h));
  coral += spec * uC3 * .8;
  vec3 col = mix(floorCol, coral, smoothstep(.0, .35, h));
  // The cursor carries a faint glow.
  float dm = length((uv - uMouse) * vec2(uRes.x / uRes.y, 1.));
  float glow = smoothstep(.3, 0., dm);
  col += uC3 * glow * glow * .07 * uPresence;
  vec2 c = uv - .5;
  col *= 1. - .25 * dot(c, c);
  o = vec4(dither(toSrgb(col), fc), 1.);
}`;

export const coralWonder = makeWonder({
  id: "wonder-coral",
  name: "Coral",
  blurb: "A living reef grows across your desktop. Your cursor seeds new growth and a click plants a bloom.",
  meta: { origin: "lens", swatch: PALETTES.reef.c },
  scale: 0.5,
  maxFps: 30,
  warmup: 240,
  settings: [
    { key: "palette", label: "Colours", type: "choice", options: Object.entries(PALETTES).map(([id, p]) => ({ id, label: p.label })), default: "reef" },
    { key: "pattern", label: "Pattern", type: "choice", options: Object.entries(PATTERNS).map(([id, p]) => ({ id, label: p.label })), default: "coral" },
    { key: "grain", label: "Size", type: "range", min: 0.2, max: 0.5, step: 0.05, default: 0.3 },
    { key: "speed", label: "Growth", type: "range", min: 2, max: 16, step: 1, default: 8 },
  ],
  hooks: () => {
    let sim: Program | null = null;
    let draw: Program | null = null;
    let state: PingPong | null = null;
    let w = 1, h = 1, sw = 1, sh = 1;
    let key = "";
    let needInit = true;
    let age = 0;
    const ensure = (gpu: import("../gpu").Gpu, f: import("../scene").FrameState) => {
      const g = Number(f.opts.grain);
      const k = `${g}|${f.w}x${f.h}`;
      if (state && k === key) return;
      key = k;
      gpu.freeTarget(state?.read);
      gpu.freeTarget(state?.write);
      // The simulation runs on its own grid (CSS pixels x Size), independent of render quality.
      sw = Math.max(64, Math.round(f.w * g));
      sh = Math.max(36, Math.round(f.h * g));
      state = gpu.pingPong(sw, sh, { float: true, channels: 2 });
      needInit = true;
    };
    const pass = (gpu: import("../gpu").Gpu, f: import("../scene").FrameState, init: boolean) => {
      const gl = gpu.gl;
      const pat = PATTERNS[String(f.opts.pattern)] ?? PATTERNS.coral;
      gl.useProgram(sim!.prog);
      setCommon(gpu, sim!, f, sw, sh);
      gl.uniform2f(sim!.u("uTexel"), 1 / sw, 1 / sh);
      gl.uniform2f(sim!.u("uRes"), f.w, f.h);
      gl.uniform1f(sim!.u("uF"), pat.f);
      gl.uniform1f(sim!.u("uK"), pat.k);
      gl.uniform1f(sim!.u("uDrift"), 1);
      gl.uniform1f(sim!.u("uInit"), init ? 1 : 0);
      gpu.bindTex(sim!.u("uState"), state!.read.tex, 0);
      gpu.draw(state!.write);
      state!.swap();
    };
    return {
      init(gpu, bw, bh, f) {
        if (!sim) sim = gpu.program(SIM);
        if (!draw) draw = gpu.program(DRAW);
        w = bw;
        h = bh;
        ensure(gpu, f);
      },
      step(gpu, f) {
        ensure(gpu, f);
        if (needInit) {
          pass(gpu, f, true);
          needInit = false;
          age = 0;
        }
        age += f.dt;
        // Grow in fast for the first seconds so the reef is there almost at once.
        const boost = age < 3 && !f.preview ? 6 : 1;
        const n = Math.round(Number(f.opts.speed) * boost * (1 + f.level * 0.6));
        for (let i = 0; i < n; i++) pass(gpu, f, false);
      },
      render(gpu, f) {
        const gl = gpu.gl;
        const pal = (PALETTES[String(f.opts.palette)] ?? PALETTES.reef).c.map(hexLinear);
        gl.useProgram(draw!.prog);
        setCommon(gpu, draw!, f, w, h);
        gl.uniform2f(draw!.u("uTexel"), 1 / sw, 1 / sh);
        gl.uniform2f(draw!.u("uRes"), f.w, f.h);
        gl.uniform3fv(draw!.u("uC0"), pal[0]);
        gl.uniform3fv(draw!.u("uC1"), pal[1]);
        gl.uniform3fv(draw!.u("uC2"), pal[2]);
        gl.uniform3fv(draw!.u("uC3"), pal[3]);
        gpu.bindTex(draw!.u("uState"), state!.read.tex, 0);
        gpu.draw(null);
      },
      reset() {
        needInit = true;
        age = 0;
      },
      free(gpu) {
        // Keep the reef across quality changes; only a size change rebuilds it (ensure()).
        void gpu;
      },
    };
  },
});
