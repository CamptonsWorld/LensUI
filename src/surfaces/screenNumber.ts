/** Which screen a wallpaper window is on, for a backdrop that shows another world on each. */
import { invoke } from "@tauri-apps/api/core";
import { givenWorlds } from "../studio/backdrop/scene";
import type { WallpaperScreen, WallpaperState } from "./wallpaperTypes";

/** 0 for the main screen, and for any window that isn't a screen's. The others count from the left. */
export function screenNumber(label: string, screens: Pick<WallpaperScreen, "key" | "main">[]): number {
  return screens.filter((s) => !s.main).findIndex((s) => label === `wallpaper-${s.key}`) + 1;
}

/** `state` with this window's screen in the backdrop's options, when another world shows on each:
 *  its number, and the world somebody gave it. */
export async function forThisScreen(state: WallpaperState, label: string): Promise<WallpaperState> {
  const { sceneOptions } = state.settings;
  if (!sceneOptions?.backdrop?.worldsEach || !label.startsWith("wallpaper-")) return state;
  const screens = await invoke<WallpaperScreen[]>("wallpaper_screens_cmd").catch(() => []);
  const backdrop = {
    ...sceneOptions.backdrop,
    screen: String(screenNumber(label, screens)),
    screenWorld: givenWorlds(sceneOptions.backdrop)[label.replace("wallpaper-", "")] ?? "",
  };
  return { ...state, settings: { ...state.settings, sceneOptions: { ...sceneOptions, backdrop } } };
}
