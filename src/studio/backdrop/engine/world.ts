/**
 * Draws a world in front of a look (docs/plans/splat-worlds.md).
 *
 * Everything happens on a small picture, the art, that is made larger by whole pixels. The discs that
 * never move are drawn once and kept for as long as the view and the light stay the same, so on most
 * frames only the smoke, the water and the like are drawn again.
 */
import { hexToRgb } from "./color";
import { TAU } from "./clock";
import { FULLSCREEN_VS } from "./glsl";
import type { BackdropState, WorldState } from "./state";
import { LIGHTS, PALETTE_ROWS, PALETTE_TONES, mistColour, worldPalette, type Daylight } from "./world-colours";
import { DISC_BYTES, SURFACES, WORLD_LIMITS, type World } from "./world-file";
import { COMPOSE_FS, ENLARGE_FS, SAMPLES, WORLD_FS, WORLD_VS } from "./world-glsl";
import { carried, type Pose, type WorldTouch } from "./world-touch";
import { CLIMATES, GRASS_ROW, TREE_ROW, airOf, seasonColours, weatherIn, type Air, type Weather } from "./world-weather";
import { DRIFT, onPicture, viewWorld, type WorldView } from "./world-view";

/** What the renderer lends: its context, and its way of building programs without making the page wait. */
export interface Gpu {
  gl: WebGL2RenderingContext;
  link(vs: string, fs: string, wait: boolean): WebGLProgram;
  ready(p: WebGLProgram): boolean;
  check(p: WebGLProgram): void;
  loc(p: WebGLProgram, name: string): WebGLUniformLocation | null;
  drop(p: WebGLProgram): void;
}

/** A picture of what is where: surfaces and light, and how far away. */
interface Scan {
  fb: WebGLFramebuffer;
  what: WebGLTexture;
  depth: WebGLTexture;
}

interface Discs {
  buffer: WebGLBuffer;
  vaos: WebGLVertexArrayObject[];
}

interface Mesh extends Discs {
  /** What the weather has in the air, made the first time it is on show. */
  air: Map<Weather, (Discs & Air) | null>;
  usedAt: number;
}

/** The light a world stands in, with its weather. */
type Light = (typeof LIGHTS)[Daylight];

/** The rows of 4 × 4 matrices that say what x, y and z become. The fourth says nothing the shader needs. */
const threeRows = (matrices: Float32Array): Float32Array => Float32Array.from({ length: (matrices.length / 16) * 12 }, (_, i) => matrices[Math.floor(i / 12) * 16 + (i % 4) * 4 + (Math.floor(i / 4) % 3)]);
/** One bit for each of the 32 parts from `first` on: somebody carries it (world-touch.ts says so in its matrix). */
const carriedIn = (parts: Float32Array, first: number): number => Array.from({ length: 32 }, (_, i) => (parts[(first + i) * 16 + 3] > 0.5 ? 2 ** i : 0)).reduce((sum, bit) => sum + bit, 0);

/** Discs of a world nobody has looked at for this many frames are given back to the graphics card. */
const KEEP_FRAMES = 300;

export interface WorldFrame {
  world: World;
  s: BackdropState;
  place: WorldState;
  light: Daylight;
  /** The look and its second look, drawn at the art's size. */
  a: WebGLTexture;
  b: WebGLTexture;
  to: WebGLFramebuffer | null;
  width: number;
  height: number;
  /** 0 to a full turn over the loop. */
  phase: number;
  pulse: number;
  touch: WorldTouch;
  /** Real time in seconds, for what a touch started. */
  now: number;
}

export class WorldPass {
  private discs: WebGLProgram | null = null;
  private compose: WebGLProgram | null = null;
  private enlarge: WebGLProgram | null = null;
  private checked = false;
  private readonly meshes = new Map<World, Mesh>();
  private frame = 0;
  private scan: Scan | null = null;
  /** The discs that never move, as they were last drawn. */
  private kept: Scan | null = null;
  private keptKey = "";
  private lastKey = "";
  private width = 0;
  private height = 0;
  private palette: WebGLTexture | null = null;
  private paletteKey = "";
  private readonly blank: WebGLVertexArrayObject;

  constructor(private readonly gpu: Gpu) {
    this.blank = gpu.gl.createVertexArray()!;
  }

  /** Starts building the programs. True once they are built, so drawing won't wait for them. */
  ready(): boolean {
    this.discs ??= this.gpu.link(WORLD_VS, WORLD_FS, false);
    this.compose ??= this.gpu.link(FULLSCREEN_VS, COMPOSE_FS, false);
    return [this.discs, this.compose].every((p) => this.gpu.ready(p));
  }

  /** Builds the programs now and reports what is wrong with them. */
  check(): void {
    this.ready();
    if (this.checked) return;
    this.gpu.check(this.discs!);
    this.gpu.check(this.compose!);
    this.checked = true;
  }

  private texture(width: number, height: number, format: number): WebGLTexture {
    const { gl } = this.gpu;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return t;
  }

  private makeScan(): Scan {
    const { gl } = this.gpu;
    const what = this.texture(this.width * SAMPLES, this.height * SAMPLES, gl.RGBA8);
    const depth = this.texture(this.width * SAMPLES, this.height * SAMPLES, gl.DEPTH_COMPONENT24);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, what, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    return { fb, what, depth };
  }

  private freeScans(): void {
    const { gl } = this.gpu;
    for (const s of [this.scan, this.kept]) {
      if (!s) continue;
      gl.deleteFramebuffer(s.fb);
      gl.deleteTexture(s.what);
      gl.deleteTexture(s.depth);
    }
    this.scan = this.kept = null;
    this.keptKey = this.lastKey = "";
  }

  /** Hands discs to the graphics card, to be drawn from each of these on. */
  private upload(bytes: Uint8Array, ...firsts: number[]): Discs {
    const { gl } = this.gpu;
    const buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.STATIC_DRAW);
    const vaos = firsts.map((first) => {
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_INT, DISC_BYTES, first * DISC_BYTES);
      gl.vertexAttribDivisor(0, 1);
      return vao;
    });
    gl.bindVertexArray(null);
    return { buffer, vaos };
  }

  private mesh(world: World): Mesh {
    for (const [w, m] of this.meshes) if (w !== world && this.frame - m.usedAt > KEEP_FRAMES) this.freeMesh(w, m);
    let m = this.meshes.get(world);
    if (!m) {
      m = { ...this.upload(world.discs, 0, world.header.still), air: new Map(), usedAt: 0 };
      this.meshes.set(world, m);
    }
    m.usedAt = this.frame;
    return m;
  }

  private airIn(world: World, weather: Weather, { air }: Mesh): (Discs & Air) | null {
    let a = air.get(weather);
    if (a === undefined) {
      const made = airOf(world, weather);
      a = made && { ...made, ...this.upload(made.discs, 0) };
      air.set(weather, a);
    }
    return a;
  }

  private freeMesh(world: World, m: Mesh): void {
    const { gl } = this.gpu;
    for (const d of [m, ...m.air.values()]) {
      if (!d) continue;
      for (const vao of d.vaos) gl.deleteVertexArray(vao);
      gl.deleteBuffer(d.buffer);
    }
    this.meshes.delete(world);
  }

  private uploadPalette(o: WorldFrame, weather: Weather, { night }: Light): void {
    const { gl } = this.gpu;
    const own = o.place.colours === "own" ? o.world.header.colours : null;
    const season = own && seasonColours(weather, own);
    const lamp = o.place.lamp ?? o.world.header.lamp;
    const key = JSON.stringify([o.s.stops, own, season, lamp, night]);
    if (this.palette && key === this.paletteKey) return;
    this.paletteKey = key;
    this.palette ??= this.texture(PALETTE_TONES, PALETTE_ROWS, gl.RGBA8);
    gl.bindTexture(gl.TEXTURE_2D, this.palette);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PALETTE_TONES, PALETTE_ROWS, gl.RGBA, gl.UNSIGNED_BYTE, worldPalette({ stops: o.s.stops, own, season, lamp, night }));
  }

  /** Draws the world over the look into `to`, one pixel of the art to one pixel. */
  draw(o: WorldFrame): void {
    this.check();
    this.frame++;
    if (o.width !== this.width || o.height !== this.height) {
      this.freeScans();
      this.width = o.width;
      this.height = o.height;
    }
    const { header } = o.world;
    const weather = weatherIn(o.place);
    const day = this.lightOf(o, weather);
    const drifting = o.place.camera === "drift";
    const see = (lean: [number, number]) =>
      viewWorld(header, o.place, o.width, o.height, {
        turn: drifting ? DRIFT * 0.85 * Math.sin(o.phase) + lean[0] * 0.15 : lean[0],
        tilt: lean[1],
      });
    const power = o.place.lampPower;
    const base = day.lamps.map((l, group) => (o.world.header.out?.includes(group as 0 | 1) ? 0 : l * power)) as [number, number];
    const pose = o.touch.pose({ eye: see([0, 0]).eye, now: o.now, phase: o.phase, loop: o.s.loop, lamps: base });
    const view = see(pose.lean);
    this.uploadPalette(o, weather, day);
    this.drawDiscs(o, weather, view, pose, day);
    this.drawArt(o, weather, view, pose, day);
  }

  private lightOf(o: WorldFrame, weather: Weather): Light {
    const light = LIGHTS[o.light];
    const { key, soft, sky, lamps } = CLIMATES[weather];
    return { ...light, key: light.key * key, soft: light.soft * soft, sky: light.sky * sky, lamps: [Math.max(light.lamps[0], lamps), Math.max(light.lamps[1], lamps)] };
  }

  private drawDiscs(o: WorldFrame, weather: Weather, view: WorldView, pose: Pose, day: Light): void {
    const { gl } = this.gpu;
    const { header } = o.world;
    const { cover, leaves } = CLIMATES[weather];
    const mesh = this.mesh(o.world);
    const air = this.airIn(o.world, weather, mesh);
    const scan = (this.scan ??= this.makeScan());
    const p = this.discs!;
    const u = (name: string) => this.gpu.loc(p, name);
    const width = this.width * SAMPLES;
    const height = this.height * SAMPLES;

    gl.useProgram(p);
    gl.uniformMatrix4fv(u("uView"), false, view.matrix);
    gl.uniform3fv(u("uEye"), view.eye.at);
    gl.uniform3fv(u("uRight"), view.right);
    gl.uniform3fv(u("uUp"), view.up);
    gl.uniform2f(u("uLens"), view.focal, (view.focal * height) / 2);
    gl.uniform3fv(u("uLow"), header.low);
    gl.uniform3fv(u("uSize"), header.size);
    gl.uniform1f(u("uLargest"), header.disc);
    const materials = new Float32Array(WORLD_LIMITS.materials * 4);
    header.materials.forEach((m, i) => {
      // Leaves are a little lighter than the grass they stand on (tools/worlds/kit.ts).
      const row = leaves && m.surface === "grass" ? (m.gain > 0.95 ? TREE_ROW : GRASS_ROW) : SURFACES.indexOf(m.surface);
      materials.set([row + (m.soft ? 16 : 0), m.gain, m.glow, m.group], i * 4);
    });
    gl.uniform4fv(u("uMat"), materials);
    gl.uniformMatrix3x4fv(u("uPart"), false, threeRows(pose.parts));
    gl.uniform2ui(u("uCarried"), carriedIn(pose.parts, 0), carriedIn(pose.parts, 32));
    gl.uniform4fv(u("uBurst"), pose.bursts);
    gl.uniformMatrix3x4fv(u("uThrown"), false, threeRows(pose.thrown));
    gl.uniform1fv(u("uWhole"), Array.from({ length: WORLD_LIMITS.bursts }, (_, i) => (header.bursts[i]?.whole ? 1 : 0)));
    gl.uniform3fv(u("uKey"), header.key);
    gl.uniform2f(u("uDay"), day.key, day.soft);
    gl.uniform2fv(u("uLamps"), pose.lamps);
    gl.uniform1f(u("uPhase"), o.phase % TAU);
    gl.uniform1f(u("uBeat"), o.s.loop / 20);
    gl.uniform3fv(u("uFall"), header.air.fall);
    gl.uniform4fv(u("uDrift"), header.air.drift);
    gl.uniform4fv(u("uRise"), header.air.rise);
    gl.uniform2f(u("uRainWave"), header.air.rain, header.air.wave);
    gl.uniform4f(u("uPointer"), ...pose.pointer, this.width / this.height);
    gl.uniform2f(u("uWeather"), cover, weather === "own" ? 1 : 0);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, width, height);
    const into = (s: Scan) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb);
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    };
    const discs = (vao: WebGLVertexArrayObject, n: number) => {
      if (n <= 0) return;
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    };

    // Kept once the view and the light have stayed the same for two frames: a world that turns all
    // the time never pays for a second picture.
    const key = JSON.stringify([header.id, [...view.matrix], pose.lamps, o.light, weather]);
    if (key === this.lastKey && key !== this.keptKey) {
      into((this.kept ??= this.makeScan()));
      discs(mesh.vaos[0], header.still);
      this.keptKey = key;
    }
    this.lastKey = key;
    if (key === this.keptKey) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.kept!.fb);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scan.fb);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, scan.fb);
    } else {
      into(scan);
      discs(mesh.vaos[0], header.still);
    }
    discs(mesh.vaos[1], header.count - header.still);
    if (air) {
      gl.uniform3fv(u("uLow"), air.low);
      gl.uniform3fv(u("uSize"), air.size);
      gl.uniform1f(u("uLargest"), air.disc);
      gl.uniform4fv(u("uMat"), air.materials);
      gl.uniform4fv(u("uDrift"), air.drift);
      gl.uniform2f(u("uRainWave"), air.rain, header.air.wave);
      gl.uniform2f(u("uWeather"), 0, 1);
      discs(air.vaos[0], air.count);
    }
    gl.disable(gl.DEPTH_TEST);
  }

  private drawArt(o: WorldFrame, weather: Weather, view: WorldView, pose: Pose, day: Light): void {
    const { gl } = this.gpu;
    const { place, s } = o;
    const p = this.compose!;
    const u = (name: string) => this.gpu.loc(p, name);
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, o.to);
    gl.viewport(0, 0, this.width, this.height);
    const pictures: [string, WebGLTexture][] = [["uA", o.a], ["uB", o.b], ["uWhat", this.scan!.what], ["uDepth", this.scan!.depth], ["uPalette", this.palette!]];
    pictures.forEach(([name, tex], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(u(name), i);
    });
    gl.uniform2f(u("uRes"), this.width, this.height);
    gl.uniform1i(u("uLayer"), s.layer ? LAYERS[s.layer.blend] : 0);
    gl.uniform1i(u("uMask"), s.layer ? MASKS[s.layer.mask] : 0);
    gl.uniform1f(u("uAmt"), s.layer ? s.layer.amount : 0);
    gl.uniform2f(u("uNearFar"), view.near, view.far);
    gl.uniform1f(u("uInk"), place.ink);
    gl.uniform1f(u("uDither"), place.dither);
    gl.uniform1f(u("uSkySteps"), place.skyCalm > 0 ? Math.round(24 - 20 * place.skyCalm) : 0);
    gl.uniform1f(u("uSkyLight"), place.skyLight * day.sky);
    gl.uniform2fv(u("uLamps"), pose.lamps);
    const lamp = hexToRgb(place.lamp ?? o.world.header.lamp);
    gl.uniform3f(u("uLampColour"), lamp[0], lamp[1], lamp[2]);
    gl.uniform1f(u("uPulse"), o.pulse);
    const at = new Float32Array(WORLD_LIMITS.lamps * 4);
    const how = new Float32Array(WORLD_LIMITS.lamps * 2);
    const { lamps } = o.world.header;
    lamps.forEach((l, i) => {
      const seen = onPicture(view, carried(pose.parts, l.part, l.at));
      const radius = ((l.reach * 0.75 * view.focal) / seen.far) * this.height * 0.5;
      at.set([(seen.x * 0.5 + 0.5) * this.width, (seen.y * 0.5 + 0.5) * this.height, seen.far, radius], i * 4);
      how.set([l.halo, l.group], i * 2);
    });
    gl.uniform4fv(u("uLampAt"), at);
    gl.uniform2fv(u("uLampHow"), how);
    gl.uniform1i(u("uLampCount"), lamps.length);
    const { eye } = view;
    const along = (k: number) => eye.ahead[k] - eye.across[k] - eye.up[k];
    gl.uniform3fv(u("uEye"), eye.at);
    gl.uniform3f(u("uRay"), along(0), along(1), along(2));
    gl.uniform3fv(u("uRayX"), eye.across.map((v) => (v * 2) / this.width));
    gl.uniform3fv(u("uRayY"), eye.up.map((v) => (v * 2) / this.height));
    // The pointer's light is only a hint by day and on those who come to it, or it would wash out their colours.
    const [x, y, z, strong] = pose.glow;
    const { torch, followers } = o.world.header;
    gl.uniform4f(u("uGlow"), x, y, z, strong * (0.35 + 0.65 * day.night) * (torch ? 0.95 : followers ? 0.4 : 1));
    gl.uniform1f(u("uGlowReach"), torch ?? 1.7);
    gl.uniform4fv(u("uHover"), pose.hover);
    gl.uniform4fv(u("uRings"), pose.rings);
    // Mist is as light as the sky it hangs in.
    const { mist } = CLIMATES[weather];
    const pale = mist ? mistColour(s.stops, day.night) : [0, 0, 0];
    gl.uniform4f(u("uMist"), pale[0], pale[1], pale[2], mist);
    const { low, size } = o.world.header;
    gl.uniform4f(u("uMistOver"), low[0] + size[0] / 2, low[2] + size[2] / 2, Math.max(size[0], size[2]) / 2, o.phase % TAU);
    gl.bindVertexArray(this.blank);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Copies finished art onto a larger picture, `pixel` pixels to one of the art's. */
  enlargeArt(art: WebGLTexture, to: WebGLFramebuffer | null, width: number, height: number, pixel: number): void {
    const { gl } = this.gpu;
    this.enlarge ??= this.gpu.link(FULLSCREEN_VS, ENLARGE_FS, true);
    const p = this.enlarge;
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to);
    gl.viewport(0, 0, width, height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, art);
    gl.uniform1i(this.gpu.loc(p, "uArt"), 0);
    gl.uniform1f(this.gpu.loc(p, "uPixel"), pixel);
    gl.uniform1f(this.gpu.loc(p, "uHeight"), height);
    gl.bindVertexArray(this.blank);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Gives back what is only needed while a world is on show. */
  rest(): void {
    this.freeScans();
    this.width = this.height = 0;
  }

  dispose(): void {
    const { gl } = this.gpu;
    this.freeScans();
    for (const [w, m] of [...this.meshes]) this.freeMesh(w, m);
    for (const p of [this.discs, this.compose, this.enlarge]) if (p) this.gpu.drop(p);
    this.discs = this.compose = this.enlarge = null;
    if (this.palette) gl.deleteTexture(this.palette);
    this.palette = null;
    gl.deleteVertexArray(this.blank);
  }
}

/** How a second look is blended, and its mask, as LAYER_GLSL counts them. */
export const LAYERS = { normal: 1, screen: 2, overlay: 3, "soft-light": 4 } as const;
export const MASKS = { none: 0, radial: 1, linear: 2, noise: 3 } as const;
