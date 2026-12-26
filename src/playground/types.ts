/**
 * Playground: artistic, interactive scenes drawn as the Lens wallpaper (behind desktop icons).
 * Each scene is a small module with a settings schema; the runner (runner.ts) owns the frame
 * loop, frame cap, pausing, reduced motion and the budget meter. See docs/PLAYGROUND.md.
 */

export interface RGB {
  r: number;
  g: number;
  b: number;
}

/** Colours read from the active Lens theme (CSS variables), as 0..255 RGB. */
export interface Palette {
  accent: RGB;
  base: RGB;
  elevated: RGB;
  fg: RGB;
  dark: boolean;
}

export type SettingValue = number | string | boolean;
export type SceneOptions = Record<string, SettingValue>;

export type SettingField =
  | { key: string; label: string; type: "range"; min: number; max: number; step: number; default: number; unit?: string }
  | { key: string; label: string; type: "choice"; options: { id: string; label: string }[]; default: string }
  | { key: string; label: string; type: "toggle"; default: boolean; hint?: string }
  /** Free text kept with the scene's settings (e.g. a Backdrop Lab share code). Not shown in the card. */
  | { key: string; label: string; type: "text"; default: string; maxLength: number };

/** A pointer event in canvas CSS pixels. */
export interface PointerSample {
  kind: "move" | "down" | "up" | "wheel" | "leave";
  x: number;
  y: number;
  /** 0 left, 1 middle, 2 right; -1 when not a button event. */
  button: number;
  /** Held buttons bitmask: 1 left, 2 right, 4 middle. */
  buttons: number;
  delta: number;
  alt: boolean;
}

/** What a scene sees of the cursor each step. */
export interface InputState {
  x: number;
  y: number;
  /** Cursor is over the bare desktop (or the preview canvas). */
  inside: boolean;
  buttons: number;
  alt: boolean;
  /** Events since the previous step, oldest first. */
  events: PointerSample[];
}

export interface SceneContext {
  canvas: HTMLCanvasElement;
  /** CSS pixels. */
  width: number;
  height: number;
  /** Device pixel ratio the runner chose for this canvas (already capped). */
  dpr: number;
  palette: Palette;
  options: SceneOptions;
  /** Deterministic seed (tests and screenshots); random otherwise. */
  seed: number;
  /** Small previews (gallery thumbnails): scenes should use fewer particles. */
  preview: boolean;
  /** The GPU is software here (a preview only): a scene that can should skip WebGL and draw its
   *  light 2D stand-in, since building a GL context alone takes seconds on such a machine. */
  noGpu?: boolean;
  /** Milliseconds between frames at the rate the runner is asked for now. A scene that watches its
   *  own pace compares with this: on a light PC 67 ms is on time, not slow. */
  frameMs?: () => number;
}

export interface SceneInstance {
  /** Advance the simulation by `dt` seconds (clamped by the runner to ≤ 1/15 s). */
  step(dt: number, input: InputState): void;
  render(): void;
  resize(width: number, height: number, dpr: number): void;
  setPalette?(p: Palette): void;
  setOptions?(o: SceneOptions): void;
  /** Optional persistence (falling sand). `dirty` tells the runner a save is worthwhile. */
  save?(): Uint8Array | null;
  load?(data: Uint8Array): void;
  dirty?: boolean;
  /** Clear button in the card. */
  reset?(): void;
  dispose(): void;
}

export interface SceneModule {
  id: string;
  name: string;
  /** One line shown in the gallery. */
  blurb: string;
  /** Reacts to the pointer over the bare desktop, which Lens only follows for these. */
  interactive: boolean;
  /** For a scene that reacts with some of its settings only: true when it does with these. */
  reacts?(o: SceneOptions): boolean;
  /** Calm scenes are slow and quiet. */
  calm?: boolean;
  /** Highest frame rate worth drawing (slow ambient scenes look the same at 30). */
  maxFps?: number;
  /** How the scene would like to be warmed up before a still frame (reduced motion), in steps. */
  warmup?: number;
  settings: SettingField[];
  create(ctx: SceneContext): SceneInstance;
}

/** Payload of lens://desktop-input (win_desktop_input.rs). x/y are 0..1 of the window's own screen. */
export interface DesktopInputEvent {
  kind: "move" | "down" | "up" | "leave";
  x: number;
  y: number;
  button: number;
  buttons: number;
  alt: boolean;
  ctrl: boolean;
  shift: boolean;
}

export function defaultOptions(module: SceneModule): SceneOptions {
  const out: SceneOptions = {};
  for (const f of module.settings) out[f.key] = f.default;
  return out;
}

/** Fills missing / wrong-typed values from the schema defaults and clamps ranges. */
export function normaliseOptions(module: SceneModule, raw: unknown): SceneOptions {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: SceneOptions = {};
  for (const f of module.settings) {
    const v = src[f.key];
    if (f.type === "range") {
      const n = typeof v === "number" && Number.isFinite(v) ? v : f.default;
      out[f.key] = Math.max(f.min, Math.min(f.max, n));
    } else if (f.type === "choice") {
      out[f.key] = typeof v === "string" && f.options.some((o) => o.id === v) ? v : f.default;
    } else if (f.type === "text") {
      out[f.key] = typeof v === "string" && v.length <= f.maxLength ? v : f.default;
    } else {
      out[f.key] = typeof v === "boolean" ? v : f.default;
    }
  }
  return out;
}
