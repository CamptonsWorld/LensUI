/** Which screen a wallpaper window is on, for worlds that go on from screen to screen or are another on each. */
import { invoke } from "@tauri-apps/api/core";
import { WORLDS_ON } from "../features";
import type { OwnDesk } from "../studio/backdrop/scene";
import type { WallpaperScreen, WallpaperState } from "./wallpaperTypes";

/** 0 for the main screen, and for any window that isn't a screen's. The others count from the left. */
export function screenNumber(label: string, screens: Pick<WallpaperScreen, "key" | "main">[]): number {
  return screens.filter((s) => !s.main).findIndex((s) => label === `wallpaper-${s.key}`) + 1;
}

/** Where a wallpaper window's screen stands among `screens` (from left to right), or null when it is the only one. */
export function deskFor(label: string, screens: WallpaperScreen[]): OwnDesk | null {
  const main = screens.findIndex((s) => s.main);
  const at = label === "wallpaper" ? main : screens.findIndex((s) => label === `wallpaper-${s.key}`);
  if (screens.length < 2 || at < 0 || main < 0) return null;
  // Every screen shows the sky from top to bottom, so it meets the land at the same height on all of them.
  const shapes = screens.map((s) => s.width / s.height);
  const long = (count: number) => shapes.slice(0, count).reduce((a, b) => a + b, 0) / shapes[at];
  return { at, main, of: screens.length, key: screens[at].key, sky: [long(at), long(screens.length)] };
}

/** `state` with this window's screen in the backdrop's options, when there are several. */
export async function forThisScreen(state: WallpaperState, label: string): Promise<WallpaperState> {
  const { sceneOptions } = state.settings;
  if (!WORLDS_ON || !sceneOptions?.backdrop) return state;
  const desk = deskFor(label, await invoke<WallpaperScreen[]>("wallpaper_screens_cmd").catch(() => []));
  if (!desk) return state;
  const backdrop = { ...sceneOptions.backdrop, desk: JSON.stringify(desk) };
  return { ...state, settings: { ...state.settings, sceneOptions: { ...sceneOptions, backdrop } } };
}
