/**
 * Shared GPU plumbing for the interactive wallpapers (docs/plans/interactive-wallpapers.md).
 *
 * - `Gpu`: one WebGL2 context, programs with cached uniform locations, render targets and a
 *   full-screen triangle. Every scene draws through it.
 * - `Pointer`: the desktop cursor as a scene sees it, smoothed, with velocity, clicks and a slow
 *   wander when the cursor is away so the wallpaper never looks frozen.
 * - `Quality`: the internal resolution. Starts at the scene's own scale and steps down when
 *   frames run late (never up past the start), so a slow GPU keeps its frame rate.
 * - `GLSL_COMMON`: hash, noise, fbm, tone mapping and dithering every shader shares.
 */
import type { InputState } from "../types";

export const VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const GLSL_COMMON = `
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float hash11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0., a = .5;
  mat2 r = mat2(.8, .6, -.6, .8);
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = r * p * 2.02 + 17.1; a *= .5; }
  return s;
}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec3 toSrgb(vec3 c) { return pow(max(c, 0.), vec3(1. / 2.2)); }
vec3 toLinear(vec3 c) { return pow(max(c, 0.), vec3(2.2)); }
/** Half a step of 8-bit blue-ish noise so gradients never band after the upscale. */
vec3 dither(vec3 c, vec2 fc) { return c + (hash12(fc + fract(c.r * 7.13)) - .5) / 255.; }
`;

export interface Program {
  prog: WebGLProgram;
  u(name: string): WebGLUniformLocation | null;
}

export interface Target {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
}

export interface PingPong {
  read: Target;
  write: Target;
  swap(): void;
}

export class Gpu {
  readonly gl: WebGL2RenderingContext;
  floatTargets: boolean;
  readonly linearFloat: boolean;
  private vao: WebGLVertexArrayObject;
  private programs: WebGLProgram[] = [];
  private targets: Target[] = [];
  lost = false;
  /** Goes up each time the context comes back after a loss: every program and target is gone. */
  generation = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: "low-power",
    }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error("WebGL2 unavailable");
    this.gl = gl;
    this.floatTargets = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
    this.linearFloat = true; // half float textures are filterable in WebGL2 core
    gl.getExtension("OES_texture_float_linear");
    this.vao = gl.createVertexArray()!;
    canvas.addEventListener("webglcontextlost", this.onLost, false);
    canvas.addEventListener("webglcontextrestored", this.onRestored, false);
  }

  private onLost = (e: Event) => {
    // preventDefault asks the browser to give the context back (after sleep, a driver reset or
    // when too many pages hold contexts).
    e.preventDefault();
    this.lost = true;
  };

  private onRestored = () => {
    const gl = this.gl;
    this.programs = [];
    this.targets = [];
    this.floatTargets = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
    gl.getExtension("OES_texture_float_linear");
    this.vao = gl.createVertexArray()!;
    this.lost = false;
    this.generation++;
  };

  program(fs: string, vs: string = VS): Program {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s);
        gl.deleteShader(s);
        throw new Error(`shader: ${log}`);
      }
      return s;
    };
    const p = gl.createProgram()!;
    const v = sh(gl.VERTEX_SHADER, vs);
    const f = sh(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    gl.deleteShader(v);
    gl.deleteShader(f);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`link: ${gl.getProgramInfoLog(p)}`);
    this.programs.push(p);
    const cache = new Map<string, WebGLUniformLocation | null>();
    return {
      prog: p,
      u: (name) => {
        if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
        return cache.get(name)!;
      },
    };
  }

  /** A colour target. `float` asks for half-float, which simulations need: signed velocities and
   *  pressures can't live in 8 bits, so without it the scene fails cleanly instead of drawing garbage. */
  target(w: number, h: number, opts: { float?: boolean; channels?: 1 | 2 | 4; linear?: boolean } = {}): Target {
    const gl = this.gl;
    if (opts.float && !this.floatTargets) throw new Error("This graphics driver can't render to float textures");
    const float = !!opts.float;
    const ch = opts.channels ?? 4;
    const internal = float ? (ch === 1 ? gl.R16F : ch === 2 ? gl.RG16F : gl.RGBA16F) : ch === 1 ? gl.R8 : ch === 2 ? gl.RG8 : gl.RGBA8;
    const format = ch === 1 ? gl.RED : ch === 2 ? gl.RG : gl.RGBA;
    const type = float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    const filter = opts.linear === false ? gl.NEAREST : gl.LINEAR;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const t = { tex, fbo, w, h };
    this.targets.push(t);
    return t;
  }

  pingPong(w: number, h: number, opts: { float?: boolean; channels?: 1 | 2 | 4; linear?: boolean } = {}): PingPong {
    const pp = {
      read: this.target(w, h, opts),
      write: this.target(w, h, opts),
      swap() {
        const t = pp.read;
        pp.read = pp.write;
        pp.write = t;
      },
    };
    return pp;
  }

  freeTarget(t: Target | null | undefined) {
    if (!t) return;
    this.gl.deleteTexture(t.tex);
    this.gl.deleteFramebuffer(t.fbo);
    this.targets = this.targets.filter((x) => x !== t);
  }

  /** Binds `tex` to texture unit `unit` and points `loc` at it. */
  bindTex(loc: WebGLUniformLocation | null, tex: WebGLTexture, unit: number) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (loc) gl.uniform1i(loc, unit);
  }

  /** Draws the full-screen triangle into `to` (null = the canvas). */
  draw(to: Target | null) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fbo : null);
    gl.viewport(0, 0, to ? to.w : this.canvas.width, to ? to.h : this.canvas.height);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    const gl = this.gl;
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    for (const t of this.targets) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fbo);
    }
    for (const p of this.programs) gl.deleteProgram(p);
    gl.deleteVertexArray(this.vao);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

export interface Click {
  /** Canvas CSS pixels, y down. */
  x: number;
  y: number;
  /** Seconds since the click. */
  age: number;
}

/**
 * The cursor as the shaders see it. Positions are 0..1 of the canvas with y UP (GL style).
 * When the cursor is away (or in previews) it wanders on a slow figure of eight.
 */
export class Pointer {
  x = 0.5;
  y = 0.5;
  vx = 0;
  vy = 0;
  /** 0..1, eases to 1 while the cursor is over the desktop. */
  presence = 0;
  down = false;
  clicks: Click[] = [];
  private tx = 0.5;
  private ty = 0.5;
  private wander = 0;
  private hadInput = false;
  /** Raw moves this step in 0..1 units (fluid splats want every segment, not the smoothed one). */
  moves: { x: number; y: number; dx: number; dy: number }[] = [];

  constructor(private seed = 1) {
    this.wander = (seed % 997) * 0.37;
  }

  step(dt: number, input: InputState, w: number, h: number, smoothing = 10) {
    this.moves.length = 0;
    let lastX = this.tx, lastY = this.ty;
    for (const e of input.events) {
      if (e.kind === "down") this.clicks.push({ x: e.x, y: e.y, age: 0 });
      if (e.kind === "move" || e.kind === "down") {
        const nx = e.x / Math.max(1, w), ny = 1 - e.y / Math.max(1, h);
        if (this.hadInput) this.moves.push({ x: nx, y: ny, dx: nx - lastX, dy: ny - lastY });
        lastX = nx;
        lastY = ny;
        this.hadInput = true;
      }
    }
    this.down = (input.buttons & 1) === 1;
    for (const c of this.clicks) c.age += dt;
    this.clicks = this.clicks.filter((c) => c.age < 6).slice(-8);
    if (input.inside && input.x >= 0) {
      this.tx = input.x / Math.max(1, w);
      this.ty = 1 - input.y / Math.max(1, h);
      this.presence = Math.min(1, this.presence + dt * 2);
    } else {
      this.presence = Math.max(0, this.presence - dt * 0.5);
      this.wander += dt * 0.07;
      const a = this.wander;
      const wx = 0.5 + 0.28 * Math.sin(a * 1.0) + 0.06 * Math.sin(a * 2.7);
      const wy = 0.5 + 0.18 * Math.sin(a * 2.0 + 1.1);
      // Ease from where the cursor left towards the wander path.
      const k = 1 - this.presence;
      this.tx += (wx - this.tx) * Math.min(1, dt * 0.6 * k);
      this.ty += (wy - this.ty) * Math.min(1, dt * 0.6 * k);
      this.hadInput = false;
    }
    const nx = this.x + (this.tx - this.x) * Math.min(1, dt * smoothing);
    const ny = this.y + (this.ty - this.y) * Math.min(1, dt * smoothing);
    const inv = dt > 0 ? 1 / dt : 0;
    this.vx += ((nx - this.x) * inv - this.vx) * Math.min(1, dt * 8);
    this.vy += ((ny - this.y) * inv - this.vy) * Math.min(1, dt * 8);
    this.x = nx;
    this.y = ny;
  }
}

/**
 * Internal resolution relative to CSS pixels. Starts at `start` and steps down by 15 % after
 * 2 s of late frames (frame gap above 1.6x the cap), to `floor` at the lowest.
 */
export class Quality {
  scale: number;
  private late = 0;
  private last = 0;
  constructor(
    readonly start: number,
    private fps: number,
    private floor = 0.3
  ) {
    this.scale = start;
  }
  /** Call once per rendered frame. Returns true when the scale changed (resize targets). */
  tick(now: number): boolean {
    const gap = this.last ? now - this.last : 0;
    this.last = now;
    if (!gap || gap > 500) return false; // paused or the first frame
    if (gap > (1000 / this.fps) * 1.6) this.late += gap;
    else this.late = Math.max(0, this.late - gap * 0.5);
    if (this.late > 2000 && this.scale > this.floor) {
      this.scale = Math.max(this.floor, this.scale * 0.85);
      this.late = 0;
      return true;
    }
    return false;
  }
}

/** "#RRGGBB" to linear-light floats (shaders mix in linear and convert at the end). */
export function hexLinear(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  const f = (v: number) => Math.pow(v / 255, 2.2);
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
}

/** "#RRGGBB" to sRGB floats 0..1. */
export function hexSrgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
