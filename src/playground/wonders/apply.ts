/**
 * Plays an interactive wallpaper on the desktop. Every picker (Settings › Creator, the wallpaper
 * picker, setup, Command and voice) goes through here so they all turn the cursor input on, which
 * these scenes need, and all hand back what they replaced for Undo.
 */
import { invoke } from "@tauri-apps/api/core";
import type { WallpaperSettings, WallpaperState } from "../../surfaces/wallpaperTypes";

/** The wallpaper settings with interactive wallpaper `id` playing (pure; the rest stay). */
export function wonderSettings<T extends Pick<WallpaperSettings, "enabled" | "scene" | "interactive"> & { calm?: boolean }>(prev: T, id: string): T {
  return { ...prev, enabled: true, scene: id, calm: false, interactive: true };
}

/** Plays `id` as the live wallpaper. Resolves to the settings it replaced (for Undo). */
export async function playWonder(id: string): Promise<WallpaperSettings> {
  const prev = (await invoke<WallpaperState>("get_wallpaper_state_cmd")).settings;
  await invoke("set_wallpaper_settings_cmd", { settings: wonderSettings(prev, id) });
  return prev;
}

export async function restoreWonder(prev: WallpaperSettings): Promise<void> {
  await invoke("set_wallpaper_settings_cmd", { settings: prev });
}
