/**
 * Paper Shaders (https://github.com/paper-design/shaders, Apache License 2.0, Copyright 2026
 * Paper) as Lens wallpapers. The fragment and vertex shaders in ./vendor are Paper's own files,
 * unchanged apart from removed source-map comments; their LICENSE and NOTICE sit beside them.
 *
 * Lens's part is the mount: our frame loop and pause rules instead of Paper's, the desktop
 * cursor (the picture leans towards it and quickens when you move), clicks that kick the motion,
 * and the music level. Presets are Lens's picks.
 */
import { hexSrgb, type Gpu, type Program } from "../../gpu";
import { makeWonder, type FrameState, type WonderModule } from "../../scene";
import type { SettingField } from "../../../types";
import { vertexShaderSource } from "./vendor/vertex-shader.js";
import { getShaderNoiseTexture } from "./vendor/get-shader-noise-texture.js";
import { meshGradientFragmentShader } from "./vendor/shaders/mesh-gradient.js";
import { smokeRingFragmentShader } from "./vendor/shaders/smoke-ring.js";
import { godRaysFragmentShader } from "./vendor/shaders/god-rays.js";
import { warpFragmentShader } from "./vendor/shaders/warp.js";
import { gemSmokeFragmentShader } from "./vendor/shaders/gem-smoke.js";
import { liquidMetalFragmentShader } from "./vendor/shaders/liquid-metal.js";

const CREDIT = { name: "Paper Shaders by Paper", url: "https://github.com/paper-design/shaders", licence: "Apache-2.0" as const };

type Uniforms = Record<string, number | number[] | number[][] | boolean>;

interface PaperPreset {
  label: string;
  /** Colour list for u_colors (hex). */
  colors?: string[];
  uniforms: Uniforms;
}

interface PaperSpec {
  id: string;
  name: string;
  blurb: string;
  fs: string;
  presets: Record<string, PaperPreset>;
  fit?: number;
  scale?: number;
  /** How far the picture leans towards the cursor (in Paper's offset units). */
  lean?: number;
  swatch: string[];
  extra?: SettingField[];
  extraUniforms?: (f: FrameState) => Uniforms;
  /** Render scale (these are cheap; most draw at 0.6). */
  quality?: number;
}

const rgba = (hex: string) => [...hexSrgb(hex), 1];

function setUniforms(gl: WebGL2RenderingContext, p: Program, u: Uniforms) {
  for (const [k, v] of Object.entries(u)) {
    const loc = p.u(k);
    if (!loc) continue;
    if (typeof v === "boolean") gl.uniform1i(loc, v ? 1 : 0);
    else if (typeof v === "number") gl.uniform1f(loc, v);
    else if (Array.isArray(v[0])) gl.uniform4fv(loc, (v as number[][]).flat());
    else if ((v as number[]).length === 4) gl.uniform4fv(loc, v as number[]);
    else if ((v as number[]).length === 2) gl.uniform2fv(loc, v as number[]);
  }
}

let noiseImg: HTMLImageElement | null = null;
function noise(): HTMLImageElement | null {
  if (typeof window === "undefined") return null;
  if (!noiseImg) noiseImg = getShaderNoiseTexture() ?? null;
  return noiseImg && noiseImg.complete && noiseImg.naturalWidth ? noiseImg : null;
}

function paperWonder(spec: PaperSpec): WonderModule {
  const presetOptions = Object.entries(spec.presets).map(([id, p]) => ({ id, label: p.label }));
  return makeWonder({
    id: spec.id,
    name: spec.name,
    blurb: spec.blurb,
    meta: { origin: "community", credit: CREDIT, swatch: spec.swatch },
    scale: spec.quality ?? 0.6,
    maxFps: 30,
    warmup: 4,
    settings: [
      { key: "preset", label: "Look", type: "choice", options: presetOptions, default: presetOptions[0].id },
      { key: "speed", label: "Speed", type: "range", min: 0, max: 2, step: 0.1, default: 1 },
      ...(spec.extra ?? []),
    ],
    hooks: () => {
      let p: Program | null = null;
      let vao: WebGLVertexArrayObject | null = null;
      let buf: WebGLBuffer | null = null;
      let tex: WebGLTexture | null = null;
      let w = 1, h = 1;
      let clock = 0;
      let kick = 0;
      let lx = 0, ly = 0;
      return {
        init(gpu: Gpu, bw: number, bh: number) {
          const gl = gpu.gl;
          w = bw;
          h = bh;
          if (!p) {
            p = gpu.program(spec.fs, vertexShaderSource);
            vao = gl.createVertexArray();
            gl.bindVertexArray(vao);
            buf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buf);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
            const loc = gl.getAttribLocation(p.prog, "a_position");
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
            gl.bindVertexArray(null);
          }
        },
        step(_gpu: Gpu, f: FrameState) {
          // Motion: steady clock, quickened by cursor speed, clicks and the music.
          const sp = Math.min(1.5, Math.hypot(f.pointer.vx, f.pointer.vy) * 3);
          for (const c of f.pointer.clicks) if (c.age <= f.dt + 1e-6) kick = Math.min(3, kick + 1.5);
          kick = Math.max(0, kick - f.dt * 1.2);
          clock += f.dt * Number(f.opts.speed) * (1 + sp * 0.8 + kick + f.level * 1.2 + f.beat * 0.8);
          const lean = spec.lean ?? 0.08;
          lx += ((f.pointer.x - 0.5) * lean - lx) * Math.min(1, f.dt * 2);
          ly += ((f.pointer.y - 0.5) * lean - ly) * Math.min(1, f.dt * 2);
        },
        render(gpu: Gpu, f: FrameState) {
          const gl = gpu.gl;
          if (!tex) {
            const img = noise();
            if (img) {
              tex = gl.createTexture();
              gl.activeTexture(gl.TEXTURE0);
              gl.bindTexture(gl.TEXTURE_2D, tex);
              gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
              gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            }
          }
          const preset = spec.presets[String(f.opts.preset)] ?? Object.values(spec.presets)[0];
          gl.useProgram(p!.prog);
          const colors = preset.colors ?? [];
          setUniforms(gl, p!, {
            u_time: clock,
            u_resolution: [w, h],
            u_pixelRatio: w / Math.max(1, f.w),
            u_fit: spec.fit ?? 2,
            u_scale: (spec.scale ?? 1) * (1 + f.beat * 0.03),
            u_rotation: 0,
            u_offsetX: lx,
            u_offsetY: ly,
            u_originX: 0.5,
            u_originY: 0.5,
            u_worldWidth: 0,
            u_worldHeight: 0,
            u_imageAspectRatio: 1,
            u_isImage: false,
            ...(colors.length ? { u_colors: colors.map(rgba), u_colorsCount: colors.length } : {}),
            ...preset.uniforms,
            ...(spec.extraUniforms?.(f) ?? {}),
          });
          if (tex) gpu.bindTex(p!.u("u_noiseTexture"), tex, 0);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, w, h);
          gl.bindVertexArray(vao);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
          gl.bindVertexArray(null);
        },
        free(gpu: Gpu) {
          void gpu;
        },
      };
    },
  });
}

export const meshGradientWonder = paperWonder({
  id: "wonder-paper-mesh",
  name: "Mesh Gradient",
  blurb: "Soft colour that flows like silk and leans towards your cursor.",
  fs: meshGradientFragmentShader,
  fit: 1,
  scale: 0.9,
  swatch: ["#0A0B1E", "#241D9A", "#9F50D3", "#F75092", "#E0EAFF"],
  presets: {
    dusk: { label: "Dusk", colors: ["#E0EAFF", "#241D9A", "#F75092", "#9F50D3"], uniforms: { u_distortion: 0.8, u_swirl: 0.1, u_grainMixer: 0, u_grainOverlay: 0 } },
    obsidian: { label: "Obsidian", colors: ["#0B0B10", "#1E1B3A", "#3C2F6E", "#0F2A3A", "#6C5CE7"], uniforms: { u_distortion: 0.9, u_swirl: 0.4, u_grainMixer: 0.2, u_grainOverlay: 0.15 } },
    lagoon: { label: "Lagoon", colors: ["#03222B", "#0D6E6E", "#7FE3C4", "#F1F7D8", "#167EC0"], uniforms: { u_distortion: 0.7, u_swirl: 0.6, u_grainMixer: 0, u_grainOverlay: 0.08 } },
    peach: { label: "Peach", colors: ["#FFD8C2", "#FF8E72", "#F4E3FF", "#B8A1FF"], uniforms: { u_distortion: 1, u_swirl: 0.25, u_grainMixer: 0.3, u_grainOverlay: 0.2 } },
  },
});

export const smokeRingWonder = paperWonder({
  id: "wonder-paper-smoke-ring",
  name: "Smoke Ring",
  blurb: "A ring of glowing smoke that turns faster when you move and leans after your cursor.",
  fs: smokeRingFragmentShader,
  fit: 1,
  scale: 0.9,
  swatch: ["#000000", "#120A2A", "#5B2BE0", "#FF3D7F", "#FFFFFF"],
  presets: {
    halo: { label: "Halo", colors: ["#FFFFFF"], uniforms: { u_colorBack: rgba("#000000"), u_thickness: 0.65, u_radius: 0.25, u_innerShape: 0.7, u_noiseScale: 3, u_noiseIterations: 8 } },
    eclipse: { label: "Eclipse", colors: ["#FFB347", "#FF5E62", "#6A0DAD"], uniforms: { u_colorBack: rgba("#07040D"), u_thickness: 0.45, u_radius: 0.32, u_innerShape: 0.2, u_noiseScale: 2.4, u_noiseIterations: 8 } },
    aurora: { label: "Aurora", colors: ["#7CFFCB", "#2BB3FF", "#7B5CFF"], uniforms: { u_colorBack: rgba("#020812"), u_thickness: 0.8, u_radius: 0.28, u_innerShape: 1, u_noiseScale: 3.5, u_noiseIterations: 7 } },
  },
});

export const godRaysWonder = paperWonder({
  id: "wonder-paper-god-rays",
  name: "God Rays",
  blurb: "Light pouring through from behind the desktop, shifting as your cursor moves.",
  fs: godRaysFragmentShader,
  lean: 0.25,
  swatch: ["#000000", "#2A1A00", "#FFB347", "#FFE4B5", "#FFFFFF"],
  presets: {
    dawn: { label: "Dawn", colors: ["#FFE4B5", "#FFB347", "#FF7F50"], uniforms: { u_colorBack: rgba("#08060A"), u_colorBloom: rgba("#FFB46B"), u_bloom: 0.4, u_intensity: 0.8, u_density: 0.3, u_spotty: 0.3, u_midSize: 0.2, u_midIntensity: 0.4 } },
    abyss: { label: "Abyss", colors: ["#9BE7FF", "#2D9CDB", "#5B5BD6"], uniforms: { u_colorBack: rgba("#01040B"), u_colorBloom: rgba("#3BA4FF"), u_bloom: 0.5, u_intensity: 0.7, u_density: 0.45, u_spotty: 0.25, u_midSize: 0.3, u_midIntensity: 0.5 } },
    cathedral: { label: "Cathedral", colors: ["#FFFFFF", "#FFE9A8", "#C8A2FF"], uniforms: { u_colorBack: rgba("#0B0A10"), u_colorBloom: rgba("#FFFFFF"), u_bloom: 0.25, u_intensity: 0.9, u_density: 0.2, u_spotty: 0.5, u_midSize: 0.1, u_midIntensity: 0.2 } },
  },
});

export const warpWonder = paperWonder({
  id: "wonder-paper-warp",
  name: "Warp",
  blurb: "Stripes and checks bent into liquid shapes, stirred faster as you move.",
  fs: warpFragmentShader,
  swatch: ["#121212", "#3B1F6E", "#F2545B", "#F7B32B", "#FFFFFF"],
  presets: {
    candy: { label: "Candy", colors: ["#F2545B", "#F7B32B", "#3B1F6E", "#FFF4E0"], uniforms: { u_proportion: 0.45, u_softness: 1, u_shape: 0, u_shapeScale: 0.1, u_distortion: 0.25, u_swirl: 0.8, u_swirlIterations: 10 } },
    marble: { label: "Marble", colors: ["#F4F1EA", "#B9B4AA", "#2E2B28"], uniforms: { u_proportion: 0.5, u_softness: 0.6, u_shape: 1, u_shapeScale: 0.4, u_distortion: 0.6, u_swirl: 1.2, u_swirlIterations: 12 } },
    ink: { label: "Night ink", colors: ["#0A0A12", "#2C2A6B", "#6E5CF6", "#F2F0FF"], uniforms: { u_proportion: 0.4, u_softness: 0.8, u_shape: 2, u_shapeScale: 0.3, u_distortion: 0.4, u_swirl: 0.9, u_swirlIterations: 14 } },
  },
});

export const gemSmokeWonder = paperWonder({
  id: "wonder-paper-gem-smoke",
  name: "Gem Smoke",
  blurb: "Coloured smoke curling around a glowing shape. It leans after your cursor and swirls when you click.",
  fs: gemSmokeFragmentShader,
  fit: 1,
  scale: 0.8,
  lean: 0.12,
  swatch: ["#000000", "#16052B", "#8A2BE2", "#00E0FF", "#FFFFFF"],
  presets: {
    amethyst: { label: "Amethyst", colors: ["#8A2BE2", "#FF4FD8", "#00E0FF"], uniforms: { u_colorBack: rgba("#05020A"), u_colorInner: rgba("#FFFFFF"), u_innerDistortion: 0.7, u_outerDistortion: 0.5, u_outerGlow: 0.7, u_innerGlow: 0.6, u_offset: 0, u_angle: 0, u_size: 0.6, u_shape: 4 } },
    ember: { label: "Ember", colors: ["#FF6A00", "#FFD166", "#EF233C"], uniforms: { u_colorBack: rgba("#0A0503"), u_colorInner: rgba("#FFF1D6"), u_innerDistortion: 0.8, u_outerDistortion: 0.6, u_outerGlow: 0.8, u_innerGlow: 0.5, u_offset: -0.1, u_angle: 90, u_size: 0.55, u_shape: 1 } },
    jade: { label: "Jade", colors: ["#00C9A7", "#C4FCEF", "#4D8076"], uniforms: { u_colorBack: rgba("#020A08"), u_colorInner: rgba("#E8FFF8"), u_innerDistortion: 0.6, u_outerDistortion: 0.4, u_outerGlow: 0.6, u_innerGlow: 0.7, u_offset: 0.1, u_angle: 180, u_size: 0.6, u_shape: 2 } },
  },
});

export const liquidMetalWonder = paperWonder({
  id: "wonder-paper-liquid-metal",
  name: "Liquid Metal",
  blurb: "Polished chrome that ripples and flows, quickening under your cursor.",
  fs: liquidMetalFragmentShader,
  fit: 1,
  scale: 1.25,
  lean: 0.1,
  swatch: ["#0A0A0C", "#3A3D44", "#A7ADB8", "#E9EDF2", "#FFFFFF"],
  presets: {
    chrome: { label: "Chrome", uniforms: { u_colorBack: rgba("#0A0A0C"), u_colorTint: rgba("#FFFFFF"), u_repetition: 4, u_softness: 0.3, u_shiftRed: 0.3, u_shiftBlue: 0.3, u_distortion: 0.1, u_contour: 0.6, u_angle: 70, u_shape: 4 } },
    gold: { label: "Gold", uniforms: { u_colorBack: rgba("#0B0805"), u_colorTint: rgba("#FFC66B"), u_repetition: 3, u_softness: 0.4, u_shiftRed: 0.2, u_shiftBlue: -0.2, u_distortion: 0.15, u_contour: 0.5, u_angle: 45, u_shape: 1 } },
    oil: { label: "Oil slick", uniforms: { u_colorBack: rgba("#050608"), u_colorTint: rgba("#9AD7FF"), u_repetition: 5, u_softness: 0.2, u_shiftRed: 0.8, u_shiftBlue: -0.8, u_distortion: 0.2, u_contour: 0.8, u_angle: 120, u_shape: 2 } },
  },
});

export const PAPER_WONDERS: WonderModule[] = [meshGradientWonder, liquidMetalWonder, gemSmokeWonder, smokeRingWonder, godRaysWonder, warpWonder];
