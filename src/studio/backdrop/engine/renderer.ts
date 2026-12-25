/**
 * Backdrop renderer: WebGL2, framework-free, shared by the Lab, the live wallpaper, thumbnails and
 * exports (docs/BACKDROP_LAB.md §Engine).
 *
 * Pipeline per frame:  look → texture A  (+ layer look → texture B)  → finish → canvas.
 * Switching states crossfades from a snapshot of the last finished frame (texture S), and a new
 * look's shader is compiled before the swap (in parallel where the driver allows), so the canvas
 * never shows a blank or half-built frame.
 *
 * With a world in front (world.ts) all of it happens on a small picture, the art, which the owner
 * shows larger (`onPixels`) or the renderer enlarges itself.
 */
import { buildLut } from "./color";
import { FINISH_FS, FULLSCREEN_VS, LOOK_HEADER, LOOK_MAIN } from "./glsl";
import { modeById, type ModeId } from "./modes";
import { phaseAt } from "./clock";
import type { BackdropState, LookState, WorldPixels } from "./state";
import { LAYERS, MASKS, WorldPass } from "./world";
import { daylightFor, skyColours, type Daylight } from "./world-colours";
import { loadWorld, worldNow, type World } from "./world-file";
import { byItself } from "./world-life";
import { rowOf } from "./world-look";
import { WorldTouch } from "./world-touch";
import { CLIMATES, lightWith, weatherIn } from "./world-weather";
import { artPixel, screenWidth } from "./world-view";

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;

export interface RendererOptions {
  /** Keep the drawing buffer (needed for toDataURL / readPixels after the frame). */
  preserve?: boolean;
  /** Called when the GPU context is lost / restored (driver reset, sleep, RDP). */
  onLost?: () => void;
  onRestored?: () => void;
  /**
   * For a page that is not Lens (the website's Lab), on machines nobody has seen: take whichever
   * graphics card the browser is already using (asking for the power-saving one makes a two-card laptop
   * switch cards, which has taken whole pages down), draw into plain 8-bit targets, and once graphics
   * are lost stay stopped instead of building everything again.
   */
  gentle?: boolean;
  /**
   * For a canvas on a page: called right before a frame whenever the size of the art's pixels changes
   * (null: no world, so the canvas is drawn at its full size). The owner then gives the canvas one
   * pixel per pixel of the art and lets the page enlarge it, which costs the graphics card nothing.
   * Without it the renderer enlarges the art to the canvas itself (pictures, films, tiles).
   */
  onPixels?: (pixels: WorldPixels | null) => void;
  /** Real time in seconds, for what a touch sets off (tests). */
  now?: () => number;
}

/** Where a screen stands among the others, for a row of worlds that runs across all of them. */
export interface Desk {
  /** This screen, counted from the left, and how many there are. */
  at: number;
  of: number;
  /** All screens side by side as one long sky, in widths of this one: where this one begins in it, and how long it is. */
  sky: [from: number, long: number];
}

interface Target {
  fb: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

/** The size a state is drawn at, and how many pixels of the canvas one of its pixels covers. */
interface Stage {
  w: number;
  h: number;
  pixel: number;
}

const GRAIN_IDS = { fine: 0, film: 1, paper: 2 } as const;
const DITHER_IDS = { off: 0, blue: 1, ordered: 2 } as const;

/** Which picture of a world belongs to a moment: it moves `steps` times a second. */
const stepOf = (time: number, steps: number) => Math.floor(time * steps + 1e-6);

export function lookFragmentSource(mode: ModeId): string {
  const m = modeById(mode) ?? modeById("mesh")!;
  return LOOK_HEADER + m.glsl + LOOK_MAIN;
}

export function hasWebGL2(): boolean {
  try {
    if (typeof document === "undefined") return false;
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    const ok = !!gl;
    (gl?.getExtension("WEBGL_lose_context") as { loseContext?: () => void } | null)?.loseContext?.();
    return ok;
  } catch {
    return false;
  }
}

export class BackdropRenderer {
  readonly canvas: AnyCanvas;
  private gl: WebGL2RenderingContext;
  private parallel: { COMPLETION_STATUS_KHR: number } | null = null;
  private floatTargets = false;
  private looks = new Map<ModeId, WebGLProgram>();
  private uniforms = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private finish!: WebGLProgram;
  private vao!: WebGLVertexArrayObject;
  private lutA!: WebGLTexture;
  private lutB!: WebGLTexture;
  private image!: WebGLTexture;
  private hasImage = false;
  private imageSource: TexImageSource | null = null;
  private tA: Target | null = null;
  /** Only made when there is a second look, a crossfade, a world. */
  private tB: Target | null = null;
  private tS: Target | null = null;
  private art: Target | null = null;
  private finished: Target | null = null;
  private worldPass: WorldPass | null = null;
  private touch: { world: World; is: WorldTouch } | null = null;
  private pointer: [number, number] | null = null;
  private beyond: [number, number] | null = null;
  private pixels: WorldPixels | null = null;
  private readonly daylight = new WeakMap<BackdropState, Daylight>();
  /** What the skies of worlds look like in their light and weather. */
  private readonly skies = new WeakMap<BackdropState, BackdropState>();
  private sky: { look: string; light: Daylight } | null = null;
  /** The world step on show, so nothing is drawn twice. */
  private step = -1;
  /** The canvas as it was at the last frame. */
  private w = 0;
  private h = 0;
  private state: BackdropState | null = null;
  private pending: BackdropState | null = null;
  private pendingFadeMs = 0;
  private lutKeyA = "";
  private lutKeyB = "";
  private fadeStart = 0;
  private fadeMs = 0;
  private lastTime = 0;
  private frame = 0;
  private desk: Desk | null = null;
  /** When something was last asked to happen by itself, in seconds since 1970, and whether it may. */
  private livedAt = Date.now() / 1000;
  private alive = false;
  private cursor: [number, number, number] = [0.5, 0.5, 0];
  private pulse = 0;
  private lost = false;
  private disposed = false;
  private finishChecked = false;
  private released = false;
  /** Test builds: draw a mask of NaN / Inf look pixels (red) instead of the image. */
  debugNaN = false;
  private readonly opts: RendererOptions;
  private readonly onLostEvt = (e: Event) => {
    e.preventDefault();
    this.lost = true;
    this.opts.onLost?.();
  };
  private readonly onRestoredEvt = () => {
    if (this.opts.gentle) return; // stays stopped: see RendererOptions.gentle
    this.lost = false;
    this.initGL();
    this.opts.onRestored?.();
  };

  constructor(canvas: AnyCanvas, opts: RendererOptions = {}) {
    this.canvas = canvas;
    this.opts = opts;
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: !!opts.preserve,
      ...(opts.gentle ? {} : { powerPreference: "low-power" as const }),
    }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error("WebGL2 is not available");
    this.gl = gl;
    canvas.addEventListener("webglcontextlost", this.onLostEvt as EventListener);
    canvas.addEventListener("webglcontextrestored", this.onRestoredEvt as EventListener);
    this.initGL();
  }

  private initGL(): void {
    const gl = this.gl;
    this.looks.clear();
    this.uniforms.clear();
    this.tA = this.tB = this.tS = this.art = this.finished = null;
    this.worldPass = null;
    this.lutKeyA = this.lutKeyB = "";
    this.parallel = gl.getExtension("KHR_parallel_shader_compile") as { COMPLETION_STATUS_KHR: number } | null;
    this.floatTargets = !this.opts.gentle && !!gl.getExtension("EXT_color_buffer_float");
    this.vao = gl.createVertexArray()!;
    // Compiled in the background where it can be (render() waits for it; replace() blocks on it).
    this.finish = this.link(FULLSCREEN_VS, FINISH_FS, !this.parallel);
    this.finishChecked = !this.parallel;
    this.lutA = this.makeTex(256, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR);
    this.lutB = this.makeTex(256, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR);
    this.image = this.makeTex(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]), gl.LINEAR);
    if (this.imageSource) this.setImage(this.imageSource);
    this.w = this.h = 0;
  }

  private makeTex(w: number, h: number, internal: number, format: number, type: number, data: ArrayBufferView | null, filter: number): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  /** `crisp` targets hold pixel art: plain 8-bit colours that are never blurred when enlarged. */
  private makeTarget(w: number, h: number, crisp = false): Target {
    const gl = this.gl;
    const tex = this.floatTargets && !crisp
      ? this.makeTex(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, null, gl.LINEAR)
      : this.makeTex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, crisp ? gl.NEAREST : gl.LINEAR);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fb, tex, w, h };
  }

  /** The same target when it still has the right size, a new one otherwise. */
  private sized(t: Target | null, w: number, h: number, crisp = false): Target {
    if (t && t.w === w && t.h === h) return t;
    this.freeTarget(t);
    return this.makeTarget(w, h, crisp);
  }

  private freeTarget(t: Target | null): void {
    if (!t) return;
    this.gl.deleteFramebuffer(t.fb);
    this.gl.deleteTexture(t.tex);
  }

  private link(vs: string, fs: string, wait: boolean): WebGLProgram {
    const gl = this.gl;
    const mk = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const v = mk(gl.VERTEX_SHADER, vs);
    const f = mk(gl.FRAGMENT_SHADER, fs);
    const p = gl.createProgram()!;
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    (p as WebGLProgram & { _shaders?: WebGLShader[] })._shaders = [v, f];
    if (wait) this.checkProgram(p);
    return p;
  }

  /** Throws with the compiler log when a program failed (blocks until linking is done). */
  private checkProgram(p: WebGLProgram): void {
    const gl = this.gl;
    if (gl.getProgramParameter(p, gl.LINK_STATUS)) return;
    const shaders = (p as WebGLProgram & { _shaders?: WebGLShader[] })._shaders ?? [];
    const logs = shaders.map((s) => gl.getShaderInfoLog(s)).filter(Boolean).join("\n");
    throw new Error(`Backdrop shader failed: ${logs || gl.getProgramInfoLog(p)}`);
  }

  private dropProgram(p: WebGLProgram): void {
    for (const s of (p as WebGLProgram & { _shaders?: WebGLShader[] })._shaders ?? []) this.gl.deleteShader(s);
    this.gl.deleteProgram(p);
  }

  private checkFinish(): void {
    if (this.finishChecked) return;
    this.checkProgram(this.finish);
    this.finishChecked = true;
  }

  private programReady(p: WebGLProgram): boolean {
    if (!this.parallel) return true;
    return !!this.gl.getProgramParameter(p, this.parallel.COMPLETION_STATUS_KHR);
  }

  /** Starts compiling a look (non-blocking where KHR_parallel_shader_compile exists). */
  preload(mode: ModeId): WebGLProgram {
    let p = this.looks.get(mode);
    if (!p) {
      p = this.link(FULLSCREEN_VS, lookFragmentSource(mode), false);
      this.looks.set(mode, p);
    }
    return p;
  }

  /** True once a state's looks are compiled and its world is here, so drawing it won't wait. Starts
   *  both (in the background where KHR_parallel_shader_compile exists). */
  readyFor(s: BackdropState): boolean {
    if (this.disposed) return false;
    const look = this.programReady(this.preload(s.mode));
    const layer = !s.layer || this.programReady(this.preload(s.layer.look.mode));
    return this.worldReadyFor(s) && look && layer;
  }

  /** True once a state's looks have at least started compiling (so asking again costs nothing). */
  startedFor(s: BackdropState): boolean {
    return this.looks.has(s.mode) && (!s.layer || this.looks.has(s.layer.look.mode)) && (!s.world || worldNow(s.world.id) !== undefined);
  }

  /** The world a state shows, once its file is here; null when it has none, or none this Lens can draw. */
  private worldOf(s: BackdropState): World | null {
    return (s.world && worldNow(s.world.id)) ?? null;
  }

  private worldReadyFor(s: BackdropState): boolean {
    if (!s.world) return true;
    const world = worldNow(s.world.id);
    // Asked for on every frame until it is here; asking again costs nothing.
    if (world === undefined) void loadWorld(s.world.id);
    return world === null || (!!world && this.worlds().ready());
  }

  private worlds(): WorldPass {
    return (this.worldPass ??= new WorldPass({
      gl: this.gl,
      link: (vs, fs, wait) => this.link(vs, fs, wait),
      ready: (p) => this.programReady(p),
      check: (p) => this.checkProgram(p),
      loc: (p, name) => this.loc(p, name),
      drop: (p) => this.dropProgram(p),
    }));
  }

  /** True where looks compile in the background (KHR_parallel_shader_compile). */
  get compilesInBackground(): boolean {
    return !!this.parallel;
  }

  /** Compiles a look now and reports errors (tests, the shader check). */
  compileNow(mode: ModeId): void {
    this.checkProgram(this.preload(mode));
  }

  private loc(p: WebGLProgram, name: string): WebGLUniformLocation | null {
    let m = this.uniforms.get(p);
    if (!m) {
      m = new Map();
      this.uniforms.set(p, m);
    }
    if (!m.has(name)) m.set(name, this.gl.getUniformLocation(p, name));
    return m.get(name)!;
  }

  get isLost(): boolean {
    return this.lost;
  }

  get current(): BackdropState | null {
    return this.state;
  }

  /** True while a crossfade or a pending swap is still running. */
  get busy(): boolean {
    return !!this.pending || (this.fadeMs > 0 && this.lastTime * 1000 - this.fadeStart < this.fadeMs);
  }

  setState(s: BackdropState, opts: { fadeMs?: number } = {}): void {
    if (this.disposed) return;
    this.readyFor(s);
    if (!this.state) {
      this.state = s;
      return;
    }
    this.pending = s;
    this.pendingFadeMs = opts.fadeMs ?? 0;
  }

  /** Swap to `s` right now, compiling if needed (thumbnails, exports, tests). */
  replace(s: BackdropState): void {
    if (this.disposed) return;
    this.checkFinish();
    this.checkState(s);
    this.state = s;
    this.pending = null;
    this.fadeMs = 0;
    this.step = -1;
  }

  /** Builds everything a state needs now, and reports what is wrong with it. */
  private checkState(s: BackdropState): void {
    this.checkProgram(this.preload(s.mode));
    if (s.layer) this.checkProgram(this.preload(s.layer.look.mode));
    this.worldReadyFor(s);
    if (this.worldOf(s)) this.worlds().check();
  }

  // ── touching a world ──────────────────────────────────────────────────────────────────────

  /** Where the pointer is on the canvas (0..1, y down), or null once it left. Only worlds feel it. While it
   *  is on another screen, `beyond` says where, on the same scale. */
  pointAt(at: [number, number] | null, beyond: [number, number] | null = null): void {
    this.pointer = at;
    this.beyond = beyond;
  }

  /** What a click on the canvas would do, in a person's words, or null when nothing would answer. */
  get answers(): string | null {
    return this.touch?.is.over?.name ?? null;
  }

  /** A click where the pointer is. Gives what it did, in a person's words, or null when nothing was there. */
  press(): string | null {
    if (!this.state?.world?.touch || !this.touch) return null;
    this.touch.is.point(this.pointer);
    return this.touch.is.press(this.now())?.name ?? null;
  }

  /** Does what a touch of one of the world's spots does (its button in the Lab, or a touch on another
   *  screen), as it looks `ago` seconds after the touch. */
  play(name: string, ago = 0): void {
    const world = this.state && this.worldOf(this.state);
    const spot = world?.header.spots.find((s) => s.name === name);
    if (spot) this.touchOf(world!).play(spot, this.now(), this.now() - ago);
  }

  /** Lets something happen by itself now and then. Whoever shows a world to a person asks before each frame. */
  live(): void {
    const world = this.state?.world?.alive ? this.worldOf(this.state) : null;
    this.alive = !!world;
    if (!world) return;
    const now = Date.now() / 1000;
    const next = byItself(world.header, now, this.livedAt);
    this.livedAt = now;
    if (next) this.play(next.name, now - next.at);
  }

  private touchOf(world: World): WorldTouch {
    if (this.touch?.world !== world) this.touch = { world, is: new WorldTouch(world) };
    return this.touch.is;
  }

  private now(): number {
    return this.opts.now?.() ?? performance.now() / 1000;
  }

  /** Tells the renderer which of several screens it draws. Only a row of worlds makes use of it. */
  setDesk(desk: Desk | null): void {
    this.desk = desk;
    this.step = -1;
  }

  /** Cursor in 0..1 of the field (y down); strength 0 turns the warp off. */
  setCursor(x: number, y: number, strength: number): void {
    this.cursor = [x, y, Math.max(0, Math.min(1, strength))];
  }

  /** 0..1 brightness pulse (notification arrivals). */
  setPulse(v: number): void {
    this.pulse = Math.max(0, Math.min(1, v));
  }

  setImage(src: TexImageSource | null): void {
    this.imageSource = src;
    this.step = -1;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.image);
    if (!src) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
      this.hasImage = false;
      return;
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    this.hasImage = true;
  }

  private stageFor(s: BackdropState): Stage {
    const w = Math.max(1, this.canvas.width);
    const h = Math.max(1, this.canvas.height);
    if (!this.worldOf(s) || this.opts.onPixels) return { w, h, pixel: 1 };
    const pixel = artPixel(w, h, s.world!.pixels);
    return { w: Math.ceil(w / pixel), h: Math.ceil(h / pixel), pixel };
  }

  /** Lets the owner size the canvas for what is about to be drawn, in the same frame. */
  private settlePixels(s: BackdropState): void {
    const pixels = this.worldOf(s) ? s.world!.pixels : null;
    if (this.opts.onPixels && pixels !== this.pixels) {
      this.pixels = pixels;
      this.opts.onPixels(pixels);
    }
    this.w = Math.max(1, this.canvas.width);
    this.h = Math.max(1, this.canvas.height);
  }

  private uploadLut(tex: WebGLTexture, look: LookState, which: "A" | "B"): void {
    const key = JSON.stringify([look.stops, look.space, look.bias, look.sharpness]);
    if ((which === "A" ? this.lutKeyA : this.lutKeyB) === key) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildLut(look.stops, look));
    if (which === "A") this.lutKeyA = key;
    else this.lutKeyB = key;
  }

  private drawLook(look: LookState, loop: number, time: number, lut: WebGLTexture, target: Target, [from, long]: Desk["sky"]): void {
    const gl = this.gl;
    const p = this.preload(look.mode);
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
    gl.viewport(0, 0, target.w, target.h);
    const u = (n: string) => this.loc(p, n);
    gl.uniform2f(u("uRes"), target.w, target.h);
    gl.uniform2f(u("uOrigin"), from * target.w, 0);
    gl.uniform2f(u("uWorld"), long * target.w, target.h);
    gl.uniform1f(u("uPhase"), phaseAt(time, loop));
    gl.uniform1f(u("uOrbit"), look.speed * 1.1);
    gl.uniform1f(u("uSpd"), look.speed);
    gl.uniform1f(u("uKs"), Math.round(look.speed * 4));
    gl.uniform1f(u("uScale"), look.scale);
    gl.uniform1f(u("uSoft"), look.softness);
    gl.uniform1f(u("uWarp"), look.warp);
    gl.uniform1ui(u("uSeed"), look.seed >>> 0);
    const pr = look.params;
    gl.uniform4f(u("uP"), pr.a ?? 0, pr.b ?? 0, pr.c ?? 0, pr.d ?? 0);
    const h0 = look.handles[0] ?? { x: 0.5, y: 0.5 };
    const h1 = look.handles[1] ?? { x: 0.7, y: 0.7 };
    gl.uniform2f(u("uH0"), h0.x, h0.y);
    gl.uniform2f(u("uH1"), h1.x, h1.y);
    gl.uniform3f(u("uCursor"), this.cursor[0], this.cursor[1], this.cursor[2]);
    gl.uniform1f(u("uPulse"), this.pulse);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, lut);
    gl.uniform1i(u("uLut"), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.image);
    gl.uniform1i(u("uImage"), 1);
    gl.uniform1f(u("uHasImage"), this.hasImage ? 1 : 0);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Grades `from` (the look, or the art with its world) into `to`. */
  private drawFinish(s: BackdropState, fade: number, from: Target, to: Target | null, still = false): void {
    const gl = this.gl;
    const p = this.finish;
    const layer = from === this.tA ? s.layer : null;
    const { w, h } = to ?? from;
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null);
    gl.viewport(0, 0, w, h);
    const u = (n: string) => this.loc(p, n);
    const bind = (unit: number, tex: WebGLTexture, name: string) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(u(name), unit);
    };
    bind(0, from.tex, "uA");
    bind(1, layer ? this.tB!.tex : from.tex, "uB");
    // Never sample the texture being drawn into (snapshot pass): bind A in S's place then.
    bind(2, fade >= 1 || to === this.tS ? from.tex : this.tS!.tex, "uS");
    gl.uniform2f(u("uRes"), w, h);
    gl.uniform1f(u("uFade"), fade);
    gl.uniform1i(u("uLayer"), layer ? LAYERS[layer.blend] : 0);
    gl.uniform1i(u("uMask"), layer ? MASKS[layer.mask] : 0);
    gl.uniform1f(u("uAmt"), layer ? layer.amount : 0);
    gl.uniform1f(u("uBright"), s.brightness);
    gl.uniform1f(u("uContrast"), s.contrast);
    gl.uniform1f(u("uSat"), s.saturation);
    gl.uniform1f(u("uExpo"), s.exposure);
    gl.uniform1i(u("uTone"), s.tone === "aces" ? 1 : 0);
    gl.uniform1f(u("uGrain"), s.grain);
    gl.uniform1i(u("uGrainStyle"), GRAIN_IDS[s.grainStyle]);
    gl.uniform1f(u("uVig"), s.vignette);
    gl.uniform1i(u("uDither"), DITHER_IDS[s.dither]);
    gl.uniform1f(u("uAberr"), s.aberration);
    gl.uniform1f(u("uBloom"), s.bloom);
    // Grain / dither pattern index from loop time, so it repeats with the loop (seamless files).
    gl.uniform1f(u("uFrame"), still ? 0 : Math.floor(((this.lastTime % s.loop) + s.loop) % s.loop * 30) % 64);
    gl.uniform1i(u("uDebug"), this.debugNaN ? 1 : 0);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** The look into A, and its second look into B: all of it, or this screen's part of it. */
  private drawLooks(s: BackdropState, time: number, w: number, h: number, part: Desk["sky"] = [0, 1]): void {
    this.tA = this.sized(this.tA, w, h);
    this.uploadLut(this.lutA, s, "A");
    this.drawLook(s, s.loop, time, this.lutA, this.tA, part);
    if (!s.layer) return;
    this.tB = this.sized(this.tB, w, h);
    this.uploadLut(this.lutB, s.layer.look, "B");
    this.drawLook(s.layer.look, s.loop, time, this.lutB, this.tB, part);
  }

  /** Draws a state into `to` (at its stage's size) or, with none, onto the canvas. */
  private pipeline(s: BackdropState, time: number, fade: number, to: Target | null): void {
    const world = this.worldOf(s);
    const { w, h, pixel } = this.stageFor(s);
    if (!world) {
      this.drawLooks(s, time, w, h);
      this.drawFinish(s, fade, this.tA!, to);
      return;
    }
    const light = this.lightFor(s);
    const sky = this.skyFor(s, world, light);
    const { steps } = s.world!;
    const at = stepOf(time, steps) / steps;
    const desk = rowOf(world.header.id) ? this.desk : null;
    this.drawLooks(sky, at, w, h, desk?.sky);
    this.art = this.sized(this.art, w, h, true);
    const touch = this.touchOf(world);
    touch.row = desk && { at: desk.at, of: desk.of, pitch: screenWidth(world.header, s.world!.size) };
    const felt = s.world!.touch && to === null;
    touch.point(felt ? this.pointer : null, felt ? this.beyond : null);
    touch.time = this.alive ? this.livedAt : null;
    this.worlds().draw({
      world,
      s: sky,
      place: s.world!,
      light,
      a: this.tA!.tex,
      b: (s.layer ? this.tB! : this.tA!).tex,
      to: this.art.fb,
      width: w,
      height: h,
      phase: phaseAt(at, s.loop),
      pulse: this.pulse,
      touch,
      now: this.now(),
    });
    if (to || pixel === 1) {
      this.drawFinish(s, fade, this.art, to, true);
      return;
    }
    this.finished = this.sized(this.finished, w, h, true);
    this.drawFinish(s, fade, this.art, this.finished, true);
    this.worlds().enlargeArt(this.finished.tex, null, this.w, this.h, pixel);
  }

  /** The light a world stands in: the one that was chosen, or else the one of its sky. */
  private lightFor(s: BackdropState): Daylight {
    const { light } = s.world!;
    return lightWith(weatherIn(s.world!), light === "auto" || light === "outside" ? this.lightOfSky(s) : light);
  }

  /** The sky behind a world, in the colours of the light and the weather the world has. */
  private skyFor(s: BackdropState, { header }: World, light: Daylight): BackdropState {
    const known = this.skies.get(s);
    if (known) return known;
    const { light: chosen } = s.world!;
    const { haze } = CLIMATES[weatherIn(s.world!)];
    // The sky a world was made for has the light it was made in, whatever its brightness says.
    const own = chosen !== "auto" && s.mode === header.sky?.mode && s.seed === header.sky.seed;
    const to = light === (own ? header.light : this.lightOfSky(s)) ? null : light;
    const sky = to || haze ? { ...s, stops: skyColours(s.stops, to, haze), layer: s.layer && { ...s.layer, look: { ...s.layer.look, stops: skyColours(s.layer.look.stops, to, haze) } } } : s;
    this.skies.set(s, sky);
    return sky;
  }

  /** The light a sky would give, read off the look once: a bright sky is day. */
  private lightOfSky(s: BackdropState): Daylight {
    const known = this.daylight.get(s);
    if (known) return known;
    // A world that is dragged makes a new state at every step, in front of the same sky.
    const sky = JSON.stringify({ ...s, world: null });
    if (this.sky?.look === sky) {
      this.daylight.set(s, this.sky.light);
      return this.sky.light;
    }
    const gl = this.gl;
    const [w, h] = [32, 18];
    const shown = [this.tA, this.tB];
    this.tA = this.tB = null;
    // All of the sky, so every screen it runs across comes to the same light.
    this.drawLooks(s, s.loop * 0.3, w, h);
    const small = this.makeTarget(w, h, true);
    this.drawFinish(s, 1, this.tA!, small, true);
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (const t of [this.tA, this.tB, small]) this.freeTarget(t);
    [this.tA, this.tB] = shown;
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    const light = daylightFor(sum / (w * h * 255));
    this.sky = { look: sky, light };
    this.daylight.set(s, light);
    return light;
  }

  /** False while the next frame would look like the one on show: a world only moves a few times a second. */
  needsDraw(time: number): boolean {
    const s = this.state;
    const world = s && this.worldOf(s);
    if (!world || this.pending || this.canvas.width !== this.w || this.canvas.height !== this.h) return true;
    if (this.fadeMs > 0 && this.fadeMs < 1000) return true;
    const pointed = !!s.world!.touch && this.pointer !== null;
    return stepOf(time, s.world!.steps) !== this.step || (pointed && this.touch?.world !== world) || !!this.touch?.is.busy || (pointed && !this.touch?.is.sees(this.pointer!));
  }

  /**
   * Draws the frame for scene time `time` (seconds). Returns false when nothing could be drawn
   * (context lost or no state yet); the canvas keeps its last frame in that case.
   */
  render(time: number): boolean {
    if (this.disposed || this.lost || !this.state || this.gl.isContextLost()) return false;
    // The first look and the finish pass still compiling (setState on a new renderer): draw nothing
    // yet rather than make the page wait on the GPU; the canvas keeps what it had.
    if (!this.finishChecked) {
      if (!this.programReady(this.finish)) return false;
      this.checkFinish();
    }
    if (!this.readyFor(this.state)) return false;
    // A snapshot of a canvas that has been resized since is meaningless.
    if (this.w !== Math.max(1, this.canvas.width) || this.h !== Math.max(1, this.canvas.height)) this.fadeMs = 0;
    this.lastTime = time;
    // Swap to a pending state only once its shaders and its world are here: no blank frame meanwhile.
    if (this.pending && this.readyFor(this.pending)) {
      const next = this.pending;
      this.checkState(next);
      if (this.pendingFadeMs > 0) {
        this.settlePixels(this.state);
        const { w, h } = this.stageFor(this.state);
        this.freeTarget(this.tS);
        this.tS = this.makeTarget(w, h, !!this.worldOf(this.state));
        this.pipeline(this.state, time, 1, this.tS);
        this.fadeStart = time * 1000;
        this.fadeMs = this.pendingFadeMs;
      } else {
        this.fadeMs = 0;
      }
      this.state = next;
      this.pending = null;
    }
    const fade = this.fadeMs > 0 ? Math.min(1, Math.max(0, (time * 1000 - this.fadeStart) / this.fadeMs)) : 1;
    if (fade >= 1) {
      this.fadeMs = 0;
      this.freeTarget(this.tS);
      this.tS = null;
    }
    this.settlePixels(this.state);
    const world = this.worldOf(this.state);
    if (!world && this.art) this.forgetWorld();
    this.pipeline(this.state, time, fade, null);
    this.step = world ? stepOf(time, this.state.world!.steps) : -1;
    this.frame++;
    return true;
  }

  /** Gives back what only a world needs, once none is on show. */
  private forgetWorld(): void {
    this.freeTarget(this.art);
    this.freeTarget(this.finished);
    this.art = this.finished = null;
    this.touch = null;
    this.worldPass?.rest();
  }

  /** RGBA bytes of the canvas, bottom row first (needs `preserve` or a call right after render). */
  readPixels(): Uint8Array {
    const gl = this.gl;
    const out = new Uint8Array(this.w * this.h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, this.w, this.h, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return out;
  }

  /**
   * Frees everything this renderer made and, unless `keepContext` is set, gives the GPU context
   * back at once. A WebView keeps only about 16 live contexts per page and drops the oldest without
   * asking, so waiting for the canvas to be collected could cost the Lab's live canvas (or the
   * wallpaper) its context after a few exports or re-opened previews. Keep the context only when
   * the same canvas may get a new renderer (a context given back can't draw again), and call
   * `release()` once the canvas is gone.
   */
  dispose(opts: { keepContext?: boolean } = {}): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener("webglcontextlost", this.onLostEvt as EventListener);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestoredEvt as EventListener);
    const gl = this.gl;
    this.state = this.pending = null;
    this.imageSource = null;
    if (gl.isContextLost()) return;
    for (const p of this.looks.values()) this.dropProgram(p);
    this.dropProgram(this.finish);
    this.worldPass?.dispose();
    this.worldPass = null;
    this.touch = null;
    this.looks.clear();
    this.uniforms.clear();
    for (const t of [this.tA, this.tB, this.tS, this.art, this.finished]) this.freeTarget(t);
    this.tA = this.tB = this.tS = this.art = this.finished = null;
    gl.deleteTexture(this.lutA);
    gl.deleteTexture(this.lutB);
    gl.deleteTexture(this.image);
    gl.deleteVertexArray(this.vao);
    if (!opts.keepContext) this.release();
  }

  /** Gives the GPU context back (after `dispose({ keepContext: true })`, once the canvas is gone). */
  release(): void {
    if (!this.disposed || this.released) return;
    this.released = true;
    const gl = this.gl;
    if (gl.isContextLost()) return;
    (gl.getExtension("WEBGL_lose_context") as { loseContext?: () => void } | null)?.loseContext?.();
  }
}
