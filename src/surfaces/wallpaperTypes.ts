import type * as Gen from "../types/generated";
/** Mirrors win_wallpaper.rs (serde camelCase). */
export interface WallpaperSettings {
  enabled: boolean;
  file: string;
  fit: "cover" | "contain" | "fill" | "center" | string;
  blur: number;
  dim: number;
  saturation: number;
  pauseWhenCovered: boolean;
  pauseOnBattery: boolean;
  accentHex: string;
  followAccent: boolean;
  /** Playground scene id ("" = show `file`). See src/playground/ and docs/PLAYGROUND.md. */
  scene: string;
  /** Per-scene settings: { [sceneId]: { key: value } }. */
  sceneOptions: Record<string, Record<string, number | string | boolean>>;
  fps: number;
  /** Freeze the scene into a still frame and stop following the pointer. */
  calm: boolean;
  /** Set by the card: some chosen scene reacts to the cursor, so Lens follows it over the desktop. */
  interactive: boolean;
  /** Ripples where you click empty desktop (wallpaper only). */
  ripples: boolean;
  /** Scene per Lens workspace id, used while Lens workspaces are on. */
  workspaceScenes: Record<string, string>;
  idleEnabled: boolean;
  idleMinutes: number;
  /** "" = the wallpaper scene, or Aurora. */
  idleScene: string;
  /** Several screens: "same" (every screen shows it), "span" (one picture across all of them) or "each". */
  screens: "same" | "span" | "each" | string;
  /** "each": what the other screens show, by screen key (the screen's corner, "1920_0"). */
  perScreen: Record<string, Gen.ScreenChoice>;
  /** Scenes shown before `scene`, newest first (kept by Lens, never sent edited). A Lens without
   *  `scene` (a stable build after a dev build added it) shows the first of these it has. */
  recentScenes?: string[];
}

export type ScreenChoice = Gen.ScreenChoice;
export type WallpaperScreen = Gen.WallpaperScreen;

export type WallpaperKind = "image" | "video" | "html";

/** The generated type has `sceneOptions: unknown` (serde_json::Value); use the precise frontend shape. */
export type WallpaperState = Omit<Gen.WallpaperState, "settings"> & { settings: WallpaperSettings };

export type WallpaperFile = Gen.WallpaperFile;

export const FIT_TO_OBJECT_FIT: Record<string, string> = {
  cover: "cover",
  contain: "contain",
  fill: "fill",
  center: "none",
};

/** Pure: the pause a wallpaper window keeps from the pause monitor's reason (win_wallpaper.rs:
 *  "locked", "covered", "idle", "battery-saver", "battery"). The idle-mode window plays through
 *  "idle": it is what shows while nobody uses the PC. */
export function pauseFor(reason: string | null, idleWindow: boolean): string | null {
  return idleWindow && reason === "idle" ? null : reason;
}

/** Pure: what a web page used as the wallpaper is told (src-tauri/src/app/wallpaper_frame.js): how
 *  often it may draw, and whether it holds still where it is. */
export function frameRest(fps: number, paused: string | null): { fps: number; still: boolean } {
  return { fps, still: !!paused };
}

/** Pure: the pauses during which nobody can see the wallpaper. A web page's frame is hidden for these
 *  as well, which also rests what the page's own workers draw. For the others (Calm, battery) it stays
 *  on screen, held still. */
export function outOfSight(paused: string | null): boolean {
  return paused === "covered" || paused === "locked";
}
