/**
 * Ink: Pavel Dobryakov's WebGL Fluid Simulation as a Lens wallpaper. Drag the cursor through it
 * to push glowing ink around; a click throws a splash; with music on, beats throw splashes too.
 *
 * Ported to GLSL ES 3.00 and the Lens runner from WebGL-Fluid-Simulation
 * (https://github.com/PavelDoGreat/WebGL-Fluid-Simulation) by way of the webgl-fluid package
 * (https://github.com/cloydlau/webgl-fluid). Changes: Lens frame loop and desktop input, idle
 * splats, palettes, music splats, no sunrays pass.
 *
 * MIT License
 *
 * Copyright (c) 2017 Pavel Dobryakov
 * Copyright (c) 2020-present Cloyd Lau
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import { makeRng } from "../../util";
import type { Gpu, PingPong, Program, Target } from "../gpu";
import { makeWonder, type FrameState } from "../scene";

const BASE_VS = `#version 300 es
precision highp float;
out vec2 vUv, vL, vR, vT, vB;
uniform vec2 texelSize;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  vL = vUv - vec2(texelSize.x, 0.0);
  vR = vUv + vec2(texelSize.x, 0.0);
  vT = vUv + vec2(0.0, texelSize.y);
  vB = vUv - vec2(0.0, texelSize.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const head = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv, vL, vR, vT, vB;
out vec4 o;
`;

const COPY = `${head}uniform sampler2D uTexture; void main() { o = texture(uTexture, vUv); }`;
const CLEAR = `${head}uniform sampler2D uTexture; uniform float value; void main() { o = value * texture(uTexture, vUv); }`;
const SPLAT = `${head}
uniform sampler2D uTarget;
uniform float aspectRatio, radius;
uniform vec3 color;
uniform vec2 point;
void main() {
  vec2 p = vUv - point.xy;
  p.x *= aspectRatio;
  vec3 splat = exp(-dot(p, p) / radius) * color;
  o = vec4(texture(uTarget, vUv).xyz + splat, 1.0);
}`;
const ADVECT = `${head}
uniform sampler2D uVelocity, uSource;
uniform vec2 texelSize;
uniform float dt, dissipation;
void main() {
  vec2 coord = vUv - dt * texture(uVelocity, vUv).xy * texelSize;
  o = texture(uSource, coord) / (1.0 + dissipation * dt);
}`;
const DIVERGENCE = `${head}
uniform sampler2D uVelocity;
void main() {
  float L = texture(uVelocity, vL).x, R = texture(uVelocity, vR).x, T = texture(uVelocity, vT).y, B = texture(uVelocity, vB).y;
  vec2 C = texture(uVelocity, vUv).xy;
  if (vL.x < 0.0) L = -C.x;
  if (vR.x > 1.0) R = -C.x;
  if (vT.y > 1.0) T = -C.y;
  if (vB.y < 0.0) B = -C.y;
  o = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`;
const CURL = `${head}
uniform sampler2D uVelocity;
void main() {
  float L = texture(uVelocity, vL).y, R = texture(uVelocity, vR).y, T = texture(uVelocity, vT).x, B = texture(uVelocity, vB).x;
  o = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}`;
const VORTICITY = `${head}
uniform sampler2D uVelocity, uCurl;
uniform float curl, dt;
void main() {
  float L = texture(uCurl, vL).x, R = texture(uCurl, vR).x, T = texture(uCurl, vT).x, B = texture(uCurl, vB).x, C = texture(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= curl * C;
  force.y *= -1.0;
  vec2 vel = texture(uVelocity, vUv).xy + force * dt;
  o = vec4(clamp(vel, -1000.0, 1000.0), 0.0, 1.0);
}`;
const PRESSURE = `${head}
uniform sampler2D uPressure, uDivergence;
void main() {
  float L = texture(uPressure, vL).x, R = texture(uPressure, vR).x, T = texture(uPressure, vT).x, B = texture(uPressure, vB).x;
  float divergence = texture(uDivergence, vUv).x;
  o = vec4((L + R + B + T - divergence) * 0.25, 0.0, 0.0, 1.0);
}`;
const GRADIENT = `${head}
uniform sampler2D uPressure, uVelocity;
void main() {
  float L = texture(uPressure, vL).x, R = texture(uPressure, vR).x, T = texture(uPressure, vT).x, B = texture(uPressure, vB).x;
  vec2 velocity = texture(uVelocity, vUv).xy - vec2(R - L, T - B);
  o = vec4(velocity, 0.0, 1.0);
}`;
const BLOOM_PRE = `${head}
uniform sampler2D uTexture;
uniform vec3 curve;
uniform float threshold;
void main() {
  vec3 c = texture(uTexture, vUv).rgb;
  float br = max(c.r, max(c.g, c.b));
  float rq = clamp(br - curve.x, 0.0, curve.y);
  rq = curve.z * rq * rq;
  c *= max(rq, br - threshold) / max(br, 0.0001);
  o = vec4(c, 0.0);
}`;
const BLOOM_BLUR = `${head}
uniform sampler2D uTexture;
uniform float intensity;
void main() {
  vec4 sum = texture(uTexture, vL) + texture(uTexture, vR) + texture(uTexture, vT) + texture(uTexture, vB);
  o = sum * 0.25 * intensity;
}`;
const DISPLAY = `${head}
uniform sampler2D uTexture, uBloom;
uniform vec2 texelSize;
uniform vec3 back;
uniform float bloomOn;
vec3 linearToGamma(vec3 color) { color = max(color, vec3(0)); return max(1.055 * pow(color, vec3(0.416666667)) - 0.055, vec3(0)); }
float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  vec3 c = texture(uTexture, vUv).rgb;
  vec3 lc = texture(uTexture, vL).rgb, rc = texture(uTexture, vR).rgb, tc = texture(uTexture, vT).rgb, bc = texture(uTexture, vB).rgb;
  float dx = length(rc) - length(lc), dy = length(tc) - length(bc);
  vec3 n = normalize(vec3(dx, dy, length(texelSize)));
  float diffuse = clamp(dot(n, vec3(0.0, 0.0, 1.0)) + 0.7, 0.7, 1.0);
  c *= diffuse;
  if (bloomOn > 0.5) {
    vec3 bloom = texture(uBloom, vUv).rgb + (h12(gl_FragCoord.xy) * 2.0 - 1.0) / 255.0;
    c += linearToGamma(bloom);
  }
  float a = clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0);
  o = vec4(mix(back, c, a) + (h12(gl_FragCoord.xy + 3.1) - .5) / 255.0, 1.0);
}`;

const PALETTES: Record<string, { label: string; back: [number, number, number]; hue: (r: () => number, t: number) => number; sat: number }> = {
  rainbow: { label: "Every colour", back: [0, 0, 0], hue: (r) => r(), sat: 1 },
  ocean: { label: "Ocean", back: [0.01, 0.02, 0.05], hue: (r) => 0.48 + r() * 0.2, sat: 0.9 },
  sunset: { label: "Sunset", back: [0.04, 0.01, 0.02], hue: (r) => (0.93 + r() * 0.17) % 1, sat: 0.95 },
  aurora: { label: "Aurora", back: [0.0, 0.02, 0.03], hue: (r, t) => (0.3 + 0.25 * Math.sin(t * 0.1) + r() * 0.12 + 1) % 1, sat: 0.85 },
};

function hsv(h: number, s: number, v: number): [number, number, number] {
  const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: return [v, t, p];
    case 1: return [q, v, p];
    case 2: return [p, v, t];
    case 3: return [p, q, v];
    case 4: return [t, p, v];
    default: return [v, p, q];
  }
}

export const fluidWonder = makeWonder({
  id: "wonder-fluid",
  name: "Ink",
  blurb: "Glowing ink that swirls wherever your cursor goes. Click to throw a splash.",
  meta: {
    origin: "community",
    credit: { name: "WebGL Fluid Simulation by Pavel Dobryakov", url: "https://github.com/PavelDoGreat/WebGL-Fluid-Simulation", licence: "MIT" },
    swatch: ["#000000", "#1A0B3D", "#FF3D7F", "#29C7FF", "#9DFF6A"],
  },
  scale: 0.5,
  maxFps: 60,
  warmup: 40,
  settings: [
    { key: "palette", label: "Colours", type: "choice", options: Object.entries(PALETTES).map(([id, p]) => ({ id, label: p.label })), default: "rainbow" },
    { key: "swirl", label: "Swirl", type: "range", min: 0, max: 50, step: 1, default: 30 },
    { key: "fade", label: "Fade", type: "range", min: 0.2, max: 3, step: 0.1, default: 1 },
    { key: "glow", label: "Glow", type: "toggle", default: true },
  ],
  hooks: () => {
    let P: Record<string, Program> | null = null;
    let dye: PingPong | null = null;
    let vel: PingPong | null = null;
    let pressure: PingPong | null = null;
    let divergence: Target | null = null;
    let curl: Target | null = null;
    let bloom: Target | null = null;
    let blooms: Target[] = [];
    let w = 1, h = 1;
    let rng = makeRng(7);
    let idle = 0;
    let hueT = 0;
    let gpuRef: Gpu | null = null;

    const color = (f: FrameState) => {
      const pal = PALETTES[String(f.opts.palette)] ?? PALETTES.rainbow;
      const [r, g, b] = hsv(pal.hue(rng, hueT), pal.sat, 1);
      return [r * 0.3, g * 0.3, b * 0.3] as [number, number, number];
    };

    const blit = (gpu: Gpu, prog: Program, to: Target | null, texel: [number, number]) => {
      gpu.gl.useProgram(prog.prog);
      gpu.gl.uniform2f(prog.u("texelSize"), texel[0], texel[1]);
      void to;
    };

    const splat = (gpu: Gpu, x: number, y: number, dx: number, dy: number, c: [number, number, number], radius = 0.25) => {
      const gl = gpu.gl;
      const p = P!.splat;
      gl.useProgram(p.prog);
      gl.uniform1f(p.u("aspectRatio"), w / h);
      gl.uniform2f(p.u("point"), x, y);
      gl.uniform3f(p.u("color"), dx, dy, 0);
      const r = (radius / 100) * (w / h > 1 ? w / h : 1);
      gl.uniform1f(p.u("radius"), r);
      gl.uniform2f(p.u("texelSize"), 1 / vel!.read.w, 1 / vel!.read.h);
      gpu.bindTex(p.u("uTarget"), vel!.read.tex, 0);
      gpu.draw(vel!.write);
      vel!.swap();
      gl.uniform3f(p.u("color"), c[0], c[1], c[2]);
      gpu.bindTex(p.u("uTarget"), dye!.read.tex, 0);
      gpu.draw(dye!.write);
      dye!.swap();
    };

    const burst = (gpu: Gpu, f: FrameState, n: number) => {
      for (let i = 0; i < n; i++) {
        const c = color(f);
        splat(gpu, rng(), rng(), 1000 * (rng() - 0.5), 1000 * (rng() - 0.5), [c[0] * 10, c[1] * 10, c[2] * 10]);
      }
    };

    const freeAll = (gpu: Gpu) => {
      for (const t of [dye?.read, dye?.write, vel?.read, vel?.write, pressure?.read, pressure?.write, divergence, curl, bloom, ...blooms]) gpu.freeTarget(t);
      dye = vel = pressure = null;
      divergence = curl = bloom = null;
      blooms = [];
    };

    return {
      init(gpu, bw, bh, f) {
        gpuRef = gpu;
        if (!P) {
          const mk = (fs: string) => gpu.program(fs, BASE_VS);
          P = {
            copy: mk(COPY), clear: mk(CLEAR), splat: mk(SPLAT), advect: mk(ADVECT), divergence: mk(DIVERGENCE), curl: mk(CURL),
            vorticity: mk(VORTICITY), pressure: mk(PRESSURE), gradient: mk(GRADIENT), bloomPre: mk(BLOOM_PRE), bloomBlur: mk(BLOOM_BLUR), display: mk(DISPLAY),
          };
          rng = makeRng(f.seed || 7);
        }
        w = bw;
        h = bh;
        freeAll(gpu);
        const aspect = bw / bh;
        const res = (n: number) => (aspect > 1 ? { x: Math.round(n * aspect), y: n } : { x: n, y: Math.round(n / aspect) });
        const sim = res(f.preview ? 64 : 128);
        // The dye grid follows the screen, not the internal resolution, so a quality step keeps the ink.
        const dy = res(f.preview ? 256 : Math.min(720, Math.max(256, Math.round(f.h * 0.5))));
        dye = gpu.pingPong(dy.x, dy.y, { float: true, channels: 4 });
        vel = gpu.pingPong(sim.x, sim.y, { float: true, channels: 2 });
        pressure = gpu.pingPong(sim.x, sim.y, { float: true, channels: 1 });
        divergence = gpu.target(sim.x, sim.y, { float: true, channels: 1 });
        curl = gpu.target(sim.x, sim.y, { float: true, channels: 1 });
        const b = res(f.preview ? 64 : 192);
        bloom = gpu.target(b.x, b.y, { float: true });
        for (let i = 1; i < 6; i++) {
          const bw2 = b.x >> i, bh2 = b.y >> i;
          if (bw2 < 2 || bh2 < 2) break;
          blooms.push(gpu.target(bw2, bh2, { float: true }));
        }
        burst(gpu, f, 6 + Math.floor(rng() * 6));
      },
      rescale(_gpu, bw, bh) {
        // A quality step only changes the canvas the display pass draws into.
        w = bw;
        h = bh;
      },
      step(gpu, f) {
        const gl = gpu.gl;
        const dt = Math.min(f.dt, 1 / 30);
        hueT += dt;
        // Input: every cursor segment becomes a splat along the drag.
        for (const m of f.pointer.moves) {
          const c = color(f);
          splat(gpu, m.x, m.y, m.dx * 6000, m.dy * 6000, f.pointer.down ? [c[0] * 2, c[1] * 2, c[2] * 2] : c);
        }
        for (const c of f.pointer.clicks) if (c.age === f.dt) burst(gpu, f, 1), splat(gpu, c.x / f.w, 1 - c.y / f.h, 0, 0, color(f).map((v) => v * 30) as [number, number, number], 0.6);
        idle += dt;
        if (f.beat > 0.95) burst(gpu, f, 2);
        if (idle > (f.pointer.presence > 0.5 ? 8 : 2.2)) {
          idle = 0;
          // Alone, it keeps itself company with a slow swirl near the wandering cursor.
          const c = color(f);
          const a = rng() * Math.PI * 2;
          splat(gpu, f.pointer.x, f.pointer.y, Math.cos(a) * 600, Math.sin(a) * 600, [c[0] * 6, c[1] * 6, c[2] * 6], 0.35);
        }
        const st = (pp: Target) => [1 / pp.w, 1 / pp.h] as [number, number];
        const vt = st(vel!.read);
        // curl
        blit(gpu, P!.curl, curl, vt);
        gpu.bindTex(P!.curl.u("uVelocity"), vel!.read.tex, 0);
        gpu.draw(curl);
        // vorticity
        blit(gpu, P!.vorticity, vel!.write, vt);
        gpu.bindTex(P!.vorticity.u("uVelocity"), vel!.read.tex, 0);
        gpu.bindTex(P!.vorticity.u("uCurl"), curl!.tex, 1);
        gl.uniform1f(P!.vorticity.u("curl"), Number(f.opts.swirl));
        gl.uniform1f(P!.vorticity.u("dt"), dt);
        gpu.draw(vel!.write);
        vel!.swap();
        // divergence
        blit(gpu, P!.divergence, divergence, vt);
        gpu.bindTex(P!.divergence.u("uVelocity"), vel!.read.tex, 0);
        gpu.draw(divergence);
        // clear pressure
        blit(gpu, P!.clear, pressure!.write, vt);
        gpu.bindTex(P!.clear.u("uTexture"), pressure!.read.tex, 0);
        gl.uniform1f(P!.clear.u("value"), 0.8);
        gpu.draw(pressure!.write);
        pressure!.swap();
        // pressure solve
        blit(gpu, P!.pressure, null, vt);
        gpu.bindTex(P!.pressure.u("uDivergence"), divergence!.tex, 0);
        for (let i = 0; i < 20; i++) {
          gpu.bindTex(P!.pressure.u("uPressure"), pressure!.read.tex, 1);
          gpu.draw(pressure!.write);
          pressure!.swap();
        }
        // subtract gradient
        blit(gpu, P!.gradient, vel!.write, vt);
        gpu.bindTex(P!.gradient.u("uPressure"), pressure!.read.tex, 0);
        gpu.bindTex(P!.gradient.u("uVelocity"), vel!.read.tex, 1);
        gpu.draw(vel!.write);
        vel!.swap();
        // advect velocity
        blit(gpu, P!.advect, vel!.write, vt);
        gl.uniform2f(P!.advect.u("texelSize"), vt[0], vt[1]);
        gpu.bindTex(P!.advect.u("uVelocity"), vel!.read.tex, 0);
        gpu.bindTex(P!.advect.u("uSource"), vel!.read.tex, 0);
        gl.uniform1f(P!.advect.u("dt"), dt);
        gl.uniform1f(P!.advect.u("dissipation"), 0.2);
        gpu.draw(vel!.write);
        vel!.swap();
        // advect dye
        gpu.bindTex(P!.advect.u("uVelocity"), vel!.read.tex, 0);
        gpu.bindTex(P!.advect.u("uSource"), dye!.read.tex, 1);
        gl.uniform1f(P!.advect.u("dissipation"), Number(f.opts.fade));
        gpu.draw(dye!.write);
        dye!.swap();
      },
      render(gpu, f) {
        const gl = gpu.gl;
        const glow = !!f.opts.glow && blooms.length > 1;
        if (glow) {
          blit(gpu, P!.bloomPre, bloom, [1 / dye!.read.w, 1 / dye!.read.h]);
          const knee = 0.45 * 0.7 + 0.0001;
          gl.uniform3f(P!.bloomPre.u("curve"), 0.45 - knee, knee * 2, 0.25 / knee);
          gl.uniform1f(P!.bloomPre.u("threshold"), 0.45);
          gpu.bindTex(P!.bloomPre.u("uTexture"), dye!.read.tex, 0);
          gpu.draw(bloom);
          let last = bloom!;
          gl.useProgram(P!.bloomBlur.prog);
          gl.uniform1f(P!.bloomBlur.u("intensity"), 1);
          for (const dest of blooms) {
            gl.uniform2f(P!.bloomBlur.u("texelSize"), 1 / last.w, 1 / last.h);
            gpu.bindTex(P!.bloomBlur.u("uTexture"), last.tex, 0);
            gpu.draw(dest);
            last = dest;
          }
          gl.blendFunc(gl.ONE, gl.ONE);
          gl.enable(gl.BLEND);
          for (let i = blooms.length - 2; i >= 0; i--) {
            const dest = blooms[i];
            gl.uniform2f(P!.bloomBlur.u("texelSize"), 1 / last.w, 1 / last.h);
            gpu.bindTex(P!.bloomBlur.u("uTexture"), last.tex, 0);
            gpu.draw(dest);
            last = dest;
          }
          gl.disable(gl.BLEND);
          gl.uniform1f(P!.bloomBlur.u("intensity"), 0.8);
          gl.uniform2f(P!.bloomBlur.u("texelSize"), 1 / last.w, 1 / last.h);
          gpu.bindTex(P!.bloomBlur.u("uTexture"), last.tex, 0);
          gpu.draw(bloom);
        }
        const pal = PALETTES[String(f.opts.palette)] ?? PALETTES.rainbow;
        gl.useProgram(P!.display.prog);
        gl.uniform2f(P!.display.u("texelSize"), 1 / w, 1 / h);
        gl.uniform3f(P!.display.u("back"), pal.back[0], pal.back[1], pal.back[2]);
        gl.uniform1f(P!.display.u("bloomOn"), glow ? 1 : 0);
        gpu.bindTex(P!.display.u("uTexture"), dye!.read.tex, 0);
        gpu.bindTex(P!.display.u("uBloom"), bloom!.tex, 1);
        gpu.draw(null);
      },
      reset(gpu, f) {
        gpu.gl.useProgram(P!.clear.prog);
        for (const pp of [dye!, vel!]) {
          gpu.bindTex(P!.clear.u("uTexture"), pp.read.tex, 0);
          gpu.gl.uniform1f(P!.clear.u("value"), 0);
          gpu.draw(pp.write);
          pp.swap();
        }
        burst(gpu, f, 5);
      },
      free(gpu) {
        if (gpuRef === gpu) freeAll(gpu);
      },
    };
  },
});
