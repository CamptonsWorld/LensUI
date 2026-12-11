/**
 * Builds a Playground scene from a fragment shader plus optional extra passes. Every interactive
 * wallpaper goes through here, so they all share the same rules:
 *
 * - Internal resolution from `Quality` (scales down on slow GPUs), canvas upscaled by CSS.
 * - Standard uniforms: uTime, uRes, uMouse (0..1, y up), uMouseVel, uPresence, uDown,
 *   uClicks[4] (x, y, age), uLevel and uBeat (music, 0 unless "Move to the music" is on).
 * - Respects the runner: it only draws when asked, and the runner already stops the loop when
 *   the wallpaper is covered, in fullscreen apps, on battery, with Calm or reduced motion.
 */
import type { InputState, SceneContext, SceneInstance, SceneModule, SceneOptions, SettingField } from "../types";
import { normaliseOptions } from "../types";
import { Gpu, Pointer, Quality, type Program } from "./gpu";
import { listenToMusic, stepMusic } from "./music";

export interface WonderMeta {
  /** "lens" for Lens's own, otherwise the project it comes from. */
  origin: "lens" | "community";
  /** Who made it and where it came from (shown in the picker and in docs/licenses). */
  credit?: { name: string; url: string; licence: "MIT" | "Apache-2.0" };
  /** Colours for the picker card and the store art, darkest first. */
  swatch: string[];
}

export interface FrameState {
  t: number;
  dt: number;
  w: number;
  h: number;
  pointer: Pointer;
  level: number;
  beat: number;
  opts: SceneOptions;
  seed: number;
  preview: boolean;
}

export interface WonderHooks {
  /** Set up programs and targets. Called again after a resize or a quality change. */
  init(gpu: Gpu, w: number, h: number, f: FrameState): void;
  /** Optional simulation step (ping-pong passes). */
  step?(gpu: Gpu, f: FrameState): void;
  /** Draw to the canvas. */
  render(gpu: Gpu, f: FrameState): void;
  /** Free what `init` made (before a re-init). */
  free?(gpu: Gpu): void;
  /** Optional: only the internal resolution changed (a quality step), the screen didn't. Scenes
   *  that keep a simulation on their own grid use it to keep their state instead of re-init. */
  rescale?(gpu: Gpu, w: number, h: number, f: FrameState): void;
  reset?(gpu: Gpu, f: FrameState): void;
}

export interface WonderSpec {
  id: string;
  name: string;
  blurb: string;
  meta: WonderMeta;
  settings: SettingField[];
  /** Internal resolution relative to CSS pixels on a 1x screen. */
  scale?: number;
  maxFps?: number;
  warmup?: number;
  calm?: boolean;
  /** Fresh hooks per instance (each instance owns its own state). */
  hooks(): WonderHooks;
}

export type WonderModule = SceneModule & { meta: WonderMeta };

/** Every wonder gets "Move to the music" as its last setting. */
export const MUSIC_FIELD: SettingField = {
  key: "music",
  label: "Move to the music",
  type: "toggle",
  default: false,
  hint: "Reads the speaker level only. Turn on Audio-reactive scene in Settings › Music.",
};

const CLICKS = new Float32Array(12);

/** Sets the standard uniforms on the bound program. */
export function setCommon(gpu: Gpu, p: Program, f: FrameState, w: number, h: number) {
  const gl = gpu.gl;
  gl.uniform1f(p.u("uTime"), f.t);
  gl.uniform2f(p.u("uRes"), w, h);
  gl.uniform2f(p.u("uMouse"), f.pointer.x, f.pointer.y);
  gl.uniform2f(p.u("uMouseVel"), f.pointer.vx, f.pointer.vy);
  gl.uniform1f(p.u("uPresence"), f.pointer.presence);
  gl.uniform1f(p.u("uDown"), f.pointer.down ? 1 : 0);
  gl.uniform1f(p.u("uLevel"), f.level);
  gl.uniform1f(p.u("uBeat"), f.beat);
  gl.uniform1f(p.u("uSeed"), (f.seed % 1000) / 1000);
  const loc = p.u("uClicks");
  if (loc) {
    const arr = CLICKS;
    const cl = f.pointer.clicks.slice(-4);
    for (let i = 0; i < 4; i++) {
      const c = cl[i];
      arr[i * 3] = c ? c.x / Math.max(1, f.w) : -9;
      arr[i * 3 + 1] = c ? 1 - c.y / Math.max(1, f.h) : -9;
      arr[i * 3 + 2] = c ? c.age : 99;
    }
    gl.uniform3fv(loc, arr);
  }
}

export function makeWonder(spec: WonderSpec): WonderModule {
  const settings = [...spec.settings, MUSIC_FIELD];
  const mod: WonderModule = {
    id: spec.id,
    name: spec.name,
    blurb: spec.blurb,
    interactive: true,
    calm: spec.calm,
    maxFps: spec.maxFps ?? 30,
    warmup: spec.warmup ?? 30,
    settings,
    meta: spec.meta,
    create(ctx: SceneContext): SceneInstance {
      const gpu = new Gpu(ctx.canvas);
      let hooks = spec.hooks();
      let generation = gpu.generation;
      let opts = normaliseOptions(mod, ctx.options);
      let cssW = ctx.width, cssH = ctx.height, dpr = ctx.dpr;
      const start = (spec.scale ?? 0.5) * (ctx.preview ? 1 : Math.min(1.5, Math.max(1, dpr)));
      const quality = new Quality(start, mod.maxFps ?? 30);
      const pointer = new Pointer(ctx.seed);
      let stopMusic: (() => void) | null = null;
      const music = () => {
        const want = !!opts.music && !ctx.preview;
        if (want && !stopMusic) stopMusic = listenToMusic();
        if (!want && stopMusic) {
          stopMusic();
          stopMusic = null;
        }
      };
      const quiet = () => {
        stopMusic?.();
        stopMusic = null;
      };
      music();
      const f: FrameState = { t: 0, dt: 0, w: cssW, h: cssH, pointer, level: 0, beat: 0, opts, seed: ctx.seed, preview: ctx.preview };
      let bw = 1, bh = 1;
      const size = (rescaleOnly = false) => {
        bw = Math.max(32, Math.round(cssW * quality.scale));
        bh = Math.max(18, Math.round(cssH * quality.scale));
        ctx.canvas.width = bw;
        ctx.canvas.height = bh;
        f.w = cssW;
        f.h = cssH;
        if (rescaleOnly && hooks.rescale) return hooks.rescale(gpu, bw, bh, f);
        hooks.free?.(gpu);
        hooks.init(gpu, bw, bh, f);
      };
      // A scene that can't start (no float targets, a shader the driver rejects) gives its context
      // back and throws, so the host shows the still instead of a black canvas.
      try {
        size();
      } catch (e) {
        quiet();
        gpu.dispose();
        throw e;
      }
      // Set when a rebuild fails later (after a context loss or a resize): the scene stops drawing
      // and hides its canvas, so the still behind it shows.
      let broken = false;
      const safeSize = () => {
        try {
          size();
        } catch {
          broken = true;
          ctx.canvas.style.visibility = "hidden";
          quiet();
        }
      };

      return {
        step(dt: number, input: InputState) {
          f.dt = dt;
          f.t += dt;
          pointer.step(dt, input, cssW, cssH);
          if (stopMusic) {
            const m = stepMusic(dt);
            f.level = m.level;
            f.beat = m.beat;
          } else {
            f.level *= 0.9;
            f.beat *= 0.9;
          }
          f.opts = opts;
          if (!gpu.lost && !broken) hooks.step?.(gpu, f);
        },
        render() {
          if (gpu.lost || broken) return;
          if (gpu.generation !== generation) {
            // The context came back after a loss: everything the hooks made is gone, start fresh.
            generation = gpu.generation;
            hooks = spec.hooks();
            safeSize();
            if (broken) return;
          }
          if (!ctx.preview && quality.tick(performance.now())) size(true);
          hooks.render(gpu, f);
        },
        resize(width: number, height: number, d: number) {
          cssW = width;
          cssH = height;
          dpr = d;
          if (!broken) safeSize();
        },
        setOptions(o: SceneOptions) {
          opts = normaliseOptions(mod, o);
          f.opts = opts;
          if (!broken) music();
        },
        reset() {
          hooks.reset?.(gpu, f);
        },
        dispose() {
          stopMusic?.();
          stopMusic = null;
          hooks.free?.(gpu);
          gpu.dispose();
        },
      };
    },
  };
  return mod;
}

/** The common single-pass case: one fragment shader, plus per-frame uniforms from options. */
export function shaderHooks(fs: string, uniforms?: (gpu: Gpu, p: Program, f: FrameState) => void): () => WonderHooks {
  return () => {
    let p: Program | null = null;
    let w = 1, h = 1;
    return {
      init(gpu, bw, bh) {
        if (!p) p = gpu.program(fs);
        w = bw;
        h = bh;
      },
      render(gpu, f) {
        const gl = gpu.gl;
        gl.useProgram(p!.prog);
        setCommon(gpu, p!, f, w, h);
        uniforms?.(gpu, p!, f);
        gpu.draw(null);
      },
    };
  };
}
