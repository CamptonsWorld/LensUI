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

// One band of grass: curved, tapering blades of mixed heights on a solid bank, bent by the breeze
// and by the cursor. band 0 is nearest (tall, sparse), higher bands are further (short, dense).
// Returns (coverage, shade 0..1 along the blade).
vec2 grass(vec2 p, float band, float t, float px) {
  float dens = 16. + band * 15.;
  float baseY = .015 + band * .05;
  float tall = .3 - band * .062;
  float sway = sin(t * .9 * uWind + p.x * 3. + band) * .03 + (vnoise(vec2(p.x * 1.5 + band * 7., t * .2 * uWind)) - .5) * .09;
  // The cursor pushes blades aside as it passes low over the grass.
  float dx = p.x - uMouse.x * uRes.x / uRes.y;
  float push = uPresence * smoothstep(.25, 0., abs(dx)) * smoothstep(.55, .15, uMouse.y) * sign(dx) * .09;
  float cell = floor(p.x * dens);
  float cov = smoothstep(px, -px, p.y - baseY), shade = 0.;
  for (int j = -2; j <= 2; j++) {
    float id = cell + float(j);
    vec2 h = hash22(vec2(id, band * 9.1 + uSeed * 3.));
    float h3 = hash11(id * 1.37 + band * 5.);
    float hgt = tall * (.3 + .7 * h.x * h.x + .25 * step(.9, h3));
    float u = (p.y - baseY) / hgt;
    if (u > 1. || u < -.05) continue;
    float uc = max(u, 0.);
    // Each blade leans its own way, then the wind and the cursor add to it.
    float bend = (h.y - .5) * .9 / dens + (sway * (.6 + .8 * h3) + push) * tall * 3.;
    float cx = (id + .2 + .6 * h.y) / dens + bend * uc * uc;
    float hw = (.2 + .16 * h3) / dens * pow(1. - uc, .75);
    float c = smoothstep(px, -px, abs(p.x - cx) - hw);
    if (c > cov) shade = uc * (.55 + .45 * h3);
    cov = max(cov, c);
  }
  return vec2(cov, shade);
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 uv = vUv;
  float asp = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * asp, uv.y);
  float t = uTime;
  vec3 col = mix(uC2, uC1, smoothstep(.05, .5, uv.y));
  col = mix(col, uC0, smoothstep(.4, 1., uv.y));
  // A low warm glow where the sun went down.
  vec2 sg = vec2((uv.x - .68) * 1.5, uv.y - .2);
  col += uC2 * (.5 * exp(-dot(sg, sg) * 7.) + .2 * exp(-pow((uv.x - .68) * 2., 2.) - uv.y * 4.));
  // First stars: round, of mixed size, twinkling.
  vec2 sq = p * 70.;
  vec2 st = floor(sq);
  vec2 sh = hash22(st + uSeed * 17.);
  float star = step(.9, sh.x) * smoothstep(.05 + .14 * sh.y * sh.y, .0, length(fract(sq) - .5 - (sh - .5) * .6));
  col += star * smoothstep(.4, .85, uv.y) * (.55 + .45 * sin(t * (.6 + sh.y) + sh.x * 40.)) * (.3 + .7 * sh.y);
  // Far hills, soft in the haze, then the tree line: leafy crowns with the odd taller tree.
  float hills = .2 + fbm(vec2(p.x * 1.1 + uSeed * 9. + 4., 2.)) * .2;
  col = mix(col, mix(uC1, uC3, .45) + uC2 * .08, smoothstep(.004, -.004, uv.y - hills) * .85);
  float trees = .17 + fbm(vec2(p.x * 2.5 + uSeed * 4., 0.)) * .12 + fbm(vec2(p.x * 16., 7.)) * .035 + pow(vnoise(vec2(p.x * 9., 3.)), 4.) * .07;
  col = mix(col, uC3 * 1.5 + uC1 * .06, smoothstep(.003, -.003, uv.y - trees));
  // Mist lying over the meadow.
  float mist = smoothstep(.34, .08, uv.y) * (.35 + .65 * fbm(vec2(p.x * 1.6 + t * .02, uv.y * 5.)));
  col += (uC1 * .32 + uC2 * .1) * mist;
  // Grass in four bands, back to front: far bands sit in the mist, near ones are dark and tall.
  float px = 1.5 / uRes.y;
  for (int b = 3; b >= 0; b--) {
    float fb = float(b);
    float k = fb / 3.;
    vec2 g = grass(p, fb, t, px);
    vec3 gc = uC4 * mix(1.25, 2.6, k) + uC1 * .14 * k;
    // Tips catch the last light of the sky; the foot of each band falls into shadow.
    gc *= .5 + .85 * g.y;
    gc += (uC2 * .12 + uC1 * .22) * g.y * g.y;
    gc = mix(gc, uC3, (1. - k) * .4);
    col = mix(col, gc, g.x);
  }
  vec2 c = uv - .5;
  col *= 1. - .32 * dot(c, c);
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
  gl_PointSize = aP.w * uScale * (.65 + aP.z) * 1.25;
}`;

const FLY_FS = `#version 300 es
precision highp float;
in float vGlow;
out vec4 o;
uniform vec3 uGlow;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  float d = dot(q, q);
  float core = exp(-d * 60.) * 1.6;
  // The halo falls to nothing before the sprite's edge, so no square ever shows.
  float halo = exp(-d * 6.) * .5 * (1. - smoothstep(.6, 1., d));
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
