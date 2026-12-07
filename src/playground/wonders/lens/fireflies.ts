/**
 * Fireflies: a meadow at dusk. Hundreds of fireflies drift and blink over swaying grass; they
 * gather softly around your cursor and scatter when you click. The grass leans away from the
 * cursor as it passes. With music on, they blink together on the beat.
 */
import { makeRng } from "../../util";
import { GLSL_COMMON, hexLinear, type Gpu, type Program } from "../gpu";
import { makeWonder, setCommon, type FrameState } from "../scene";

const SETS: Record<string, { label: string; c: string[] }> = {
  dusk: { label: "Summer dusk", c: ["#0B1030", "#3B2E5A", "#E98C6B", "#050A0A", "#0D1F1A", "#FFE38A"] },
  night: { label: "Deep night", c: ["#02040C", "#0A1530", "#2A3F6E", "#010304", "#06120E", "#C8FF8A"] },
  rose: { label: "Rose evening", c: ["#1A0F2E", "#6B3A6B", "#F5A3A3", "#0A0610", "#1C0F1C", "#FFD1E8"] },
};

const BG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float uTime, uPresence, uLevel, uSeed, uWind;
uniform vec2 uRes, uMouse;
uniform vec3 uC0, uC1, uC2, uC3, uC4, uC5;
${GLSL_COMMON}

// One band of grass: pointed blades on a solid bank, bent by the breeze and by the cursor.
float grass(vec2 p, float band, float t, float px) {
  float dens = 38. + band * 30.;
  float baseY = .03 + band * .075;
  float tall = (.11 + .05 * band) * (1. - band * .15);
  float sway = sin(t * .9 * uWind + p.x * 3. + band) * .025 + (fbm(vec2(p.x * 1.5, t * .15 * uWind + band)) - .5) * .05;
  // The cursor pushes blades aside as it passes low over the grass.
  float dx = p.x - uMouse.x * uRes.x / uRes.y;
  float push = uPresence * smoothstep(.22, 0., abs(dx)) * smoothstep(.5, .15, uMouse.y) * sign(dx) * .07;
  float lift = clamp((p.y - baseY) / tall, 0., 1.);
  float xb = p.x - (sway + push) * lift * lift;
  float id = floor(xb * dens), f = fract(xb * dens);
  float h = hash11(id * 1.37 + band * 9.1 + uSeed * 3.);
  float tri = 1. - abs(f - .5) * 2.;
  float top = baseY + tall * (.35 + .65 * h) * pow(tri, 1.6);
  return smoothstep(px, -px, p.y - top);
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 uv = vUv;
  vec2 p = vec2(uv.x * uRes.x / uRes.y, uv.y);
  float t = uTime;
  vec3 col = mix(uC2, uC1, smoothstep(.05, .45, uv.y));
  col = mix(col, uC0, smoothstep(.4, 1., uv.y));
  // A low warm glow where the sun went down.
  col += uC2 * .25 * exp(-pow((uv.x - .7) * 2.2, 2.) - uv.y * 5.);
  // First stars.
  vec2 sq = p * 120.;
  vec2 st = floor(sq), sf = fract(sq) - .5;
  float star = step(.985, hash12(st)) * smoothstep(.14, .0, length(sf - (hash22(st) - .5) * .6));
  col += star * smoothstep(.45, .8, uv.y) * (.5 + .5 * sin(t + hash12(st) * 40.)) * .8;
  // Distant tree line.
  float trees = .2 + fbm(vec2(p.x * 2.5 + uSeed * 4., 0.)) * .14 + pow(vnoise(vec2(p.x * 14., 3.)), 3.) * .06;
  col = mix(col, uC3 * 1.4 + uC1 * .05, smoothstep(.003, -.003, uv.y - trees));
  // Mist over the meadow.
  col += uC1 * .25 * smoothstep(.3, .1, uv.y) * fbm(vec2(p.x * 2. + t * .02, uv.y * 4.));
  // Grass in three bands, back to front.
  float px = 1.5 / uRes.y;
  for (int b = 2; b >= 0; b--) {
    float fb = float(b);
    float g = grass(p, fb, t, px);
    vec3 gc = mix(uC4, uC3, fb / 2.) * (1. + .3 * (1. - fb / 2.));
    col = mix(col, gc, g);
  }
  vec2 c = uv - .5;
  col *= 1. - .3 * dot(c, c);
  o = vec4(dither(toSrgb(col), fc), 1.);
}`;

const FLY_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aP; // x, y (0..1), glow 0..1, size
uniform vec2 uRes;
uniform float uScale;
out float vGlow;
void main() {
  vGlow = aP.z;
  gl_Position = vec4(aP.xy * 2. - 1., 0., 1.);
  gl_PointSize = aP.w * uScale * (.5 + aP.z);
}`;

const FLY_FS = `#version 300 es
precision highp float;
in float vGlow;
out vec4 o;
uniform vec3 uGlow;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  float d = dot(q, q);
  float core = exp(-d * 40.) * 1.6;
  float halo = exp(-d * 5.) * .45;
  vec3 c = uGlow * (halo + core) + vec3(1.) * core * .4;
  o = vec4(c * vGlow, 1.);
}`;

interface Fly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  rate: number;
  size: number;
}

export const firefliesWonder = makeWonder({
  id: "wonder-fireflies",
  name: "Fireflies",
  blurb: "Fireflies blink over a meadow at dusk. They gather round your cursor and scatter when you click.",
  meta: { origin: "lens", swatch: SETS.dusk.c },
  scale: 0.5,
  maxFps: 30,
  calm: true,
  settings: [
    { key: "set", label: "Colours", type: "choice", options: Object.entries(SETS).map(([id, p]) => ({ id, label: p.label })), default: "dusk" },
    { key: "count", label: "Fireflies", type: "range", min: 40, max: 400, step: 10, default: 180 },
    { key: "wind", label: "Breeze", type: "range", min: 0.2, max: 2, step: 0.1, default: 0.8 },
  ],
  hooks: () => {
    let bg: Program | null = null;
    let fly: Program | null = null;
    let vao: WebGLVertexArrayObject | null = null;
    let buf: WebGLBuffer | null = null;
    let flies: Fly[] = [];
    let data = new Float32Array(0);
    let rng = makeRng(7);
    let w = 1, h = 1;
    const spawn = (n: number) => {
      while (flies.length < n) {
        flies.push({ x: rng(), y: 0.08 + Math.pow(rng(), 1.6) * 0.6, vx: 0, vy: 0, phase: rng() * 10, rate: 0.3 + rng() * 0.6, size: 22 + rng() * 26 });
      }
      flies.length = n;
      data = new Float32Array(n * 4);
    };
    return {
      init(gpu: Gpu, bw: number, bh: number, f: FrameState) {
        const gl = gpu.gl;
        if (!bg) {
          bg = gpu.program(BG);
          fly = gpu.program(FLY_FS, FLY_VS);
          vao = gl.createVertexArray();
          buf = gl.createBuffer();
          gl.bindVertexArray(vao);
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.enableVertexAttribArray(0);
          gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
          gl.bindVertexArray(null);
          rng = makeRng(f.seed || 7);
        }
        w = bw;
        h = bh;
        spawn(f.preview ? 60 : Number(f.opts.count));
      },
      step(_gpu: Gpu, f: FrameState) {
        const want = f.preview ? 60 : Number(f.opts.count);
        if (want !== flies.length) spawn(want);
        const dt = f.dt;
        const asp = f.w / Math.max(1, f.h);
        const mx = f.pointer.x, my = f.pointer.y;
        const fresh = f.pointer.clicks.filter((c) => c.age <= f.dt + 1e-6);
        for (let i = 0; i < flies.length; i++) {
          const fl = flies[i];
          // Wander on a slow noise-like path.
          const a = Math.sin(f.t * 0.3 * fl.rate + fl.phase * 3) * 3 + Math.cos(f.t * 0.17 + fl.phase) * 2;
          fl.vx += Math.cos(a) * 0.02 * dt;
          fl.vy += Math.sin(a) * 0.015 * dt;
          // Gather loosely around the cursor (each keeps its own distance).
          const dx = (mx - fl.x) * asp, dy = my - fl.y;
          const d = Math.hypot(dx, dy) + 1e-4;
          const ring = 0.06 + (fl.phase % 1) * 0.14;
          const pull = f.pointer.presence * 0.05 * (d - ring) / d;
          if (d < 0.5) {
            fl.vx += (dx / asp) * pull * dt * 2;
            fl.vy += dy * pull * dt * 2;
          }
          for (const c of fresh) {
            const cx = c.x / f.w, cy = 1 - c.y / f.h;
            const ex = (fl.x - cx) * asp, ey = fl.y - cy;
            const e = Math.hypot(ex, ey) + 1e-3;
            if (e < 0.35) {
              fl.vx += ((ex / e) * 0.25 * (0.35 - e)) / asp;
              fl.vy += (ey / e) * 0.25 * (0.35 - e);
            }
          }
          // Stay over the meadow: drift back between 5 % and 75 % height.
          if (fl.y < 0.05) fl.vy += 0.03 * dt;
          if (fl.y > 0.75) fl.vy -= 0.03 * dt;
          fl.vx *= 1 - Math.min(1, dt * 0.9);
          fl.vy *= 1 - Math.min(1, dt * 0.9);
          fl.x += fl.vx * dt * 6;
          fl.y += fl.vy * dt * 6;
          if (fl.x < -0.05) fl.x = 1.05;
          if (fl.x > 1.05) fl.x = -0.05;
          // Blink: a quick rise, a slow fade, then dark for a while. On the beat they sync up.
          const ph = (f.t * fl.rate + fl.phase) % 3;
          let glow = ph < 0.25 ? ph / 0.25 : ph < 1.3 ? 1 - (ph - 0.25) / 1.05 : 0;
          glow = Math.max(glow * glow, f.beat * 0.9, 0.06);
          data[i * 4] = fl.x;
          data[i * 4 + 1] = fl.y;
          data[i * 4 + 2] = glow;
          data[i * 4 + 3] = fl.size * (0.6 + 0.6 * (1 - fl.y));
        }
      },
      render(gpu: Gpu, f: FrameState) {
        const gl = gpu.gl;
        const c = (SETS[String(f.opts.set)] ?? SETS.dusk).c.map(hexLinear);
        gl.useProgram(bg!.prog);
        setCommon(gpu, bg!, f, w, h);
        c.forEach((v, i) => gl.uniform3fv(bg!.u(`uC${i}`), v));
        gl.uniform1f(bg!.u("uWind"), Number(f.opts.wind));
        gpu.draw(null);
        gl.useProgram(fly!.prog);
        gl.uniform2f(fly!.u("uRes"), w, h);
        gl.uniform1f(fly!.u("uScale"), w / Math.max(1, f.w));
        const glow = (SETS[String(f.opts.set)] ?? SETS.dusk).c[5];
        gl.uniform3fv(fly!.u("uGlow"), hexLinear(glow).map((v) => Math.pow(v, 1 / 2.2)));
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.drawArrays(gl.POINTS, 0, flies.length);
        gl.disable(gl.BLEND);
        gl.bindVertexArray(null);
      },
    };
  },
});
