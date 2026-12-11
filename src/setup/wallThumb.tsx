/**
 * Still wallpaper thumbnails for setup, without a GPU context per tile (docs/SAFETY_STANDARDS.md S2).
 *
 * One small shared renderer draws each look once and copies the frame into the tile's 2D canvas,
 * the same way Backdrop Lab's gallery does (studio/backdrop/engine/thumbs.ts). Tiles are drawn one
 * at a time when the page is idle, so opening the wallpaper step never blocks a frame on eight
 * shader builds. Until a tile is drawn (or when WebGL2 is missing) it shows the look's gradient.
 */
import React, { useEffect, useRef } from "react";
import { BackdropRenderer, HERO_PRESET_ID, cssGradient, presetById, type BackdropState } from "../studio/backdrop/engine";

/** Scene time of the still frame: where the wallpaper's own preview starts (studio/backdrop/scene.ts). */
export const THUMB_TIME = 3;

type Job = () => void;
type Schedule = (run: () => void) => void;

/** Runs queued jobs one per scheduled slot, in order. `cancel` drops a job that hasn't run. */
export function createThumbQueue(schedule: Schedule): { add(job: Job): () => void; readonly size: number } {
  const jobs: Job[] = [];
  let waiting = false;
  const pump = () => {
    waiting = false;
    const job = jobs.shift();
    try {
      job?.();
    } finally {
      if (jobs.length) arm();
    }
  };
  const arm = () => {
    if (waiting) return;
    waiting = true;
    schedule(pump);
  };
  return {
    add(job) {
      jobs.push(job);
      arm();
      return () => {
        const i = jobs.indexOf(job);
        if (i >= 0) jobs.splice(i, 1);
      };
    },
    get size() {
      return jobs.length;
    },
  };
}

const whenIdle: Schedule = (run) => {
  const w = window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 500 });
  else window.setTimeout(run, 32);
};

const queue = createThumbQueue(whenIdle);

// The shared renderer lives while any thumbnail is on screen and is freed with the last one.
let shared: { gl: HTMLCanvasElement; renderer: BackdropRenderer } | null = null;
let failed = false;
let users = 0;

function renderer(): typeof shared {
  if (shared || failed) return shared;
  try {
    const gl = document.createElement("canvas");
    shared = { gl, renderer: new BackdropRenderer(gl, { preserve: true }) };
  } catch {
    failed = true; // no WebGL2: tiles keep their gradient
  }
  return shared;
}

function release(): void {
  if (--users > 0 || !shared) return;
  shared.renderer.dispose();
  // Give the context back now instead of waiting for garbage collection.
  shared.gl.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
  shared = null;
}

/** Draws one warmed-up frame of `state` into `target`. False when it could not be drawn. */
function paint(target: HTMLCanvasElement, state: BackdropState): boolean {
  const s = renderer();
  const ctx = target.getContext("2d");
  if (!s || !ctx) return false;
  try {
    if (s.gl.width !== target.width) s.gl.width = target.width;
    if (s.gl.height !== target.height) s.gl.height = target.height;
    s.renderer.replace(state);
    if (!s.renderer.render(THUMB_TIME)) return false;
    ctx.drawImage(s.gl, 0, 0, target.width, target.height);
    return true;
  } catch {
    return false;
  }
}

/** A still thumbnail of a Lens wallpaper look (a Backdrop Lab preset id). */
export const WallThumb: React.FC<{ preset: string; className?: string }> = ({ preset, className }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const state = (presetById(preset) ?? presetById(HERO_PRESET_ID)!).state;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    users++;
    canvas.style.background = cssGradient(state);
    const cancel = queue.add(() => {
      // CSS pixels are enough for a tile this small (as before: device pixel ratio capped at 1).
      canvas.width = Math.max(1, Math.round(canvas.clientWidth || 160));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight || 100));
      paint(canvas, state);
    });
    return () => {
      cancel();
      release();
    };
  }, [state]);
  return <canvas ref={ref} className={`setup-wall-thumb ${className ?? ""}`} aria-hidden="true" />;
};
