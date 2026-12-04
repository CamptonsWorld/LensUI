/**
 * What the 3D scenes tab does to the rest of Lens: play a scene as the live wallpaper. Returns the
 * settings it replaced so the toast can Undo. The Windows wallpaper itself is never changed.
 */
import { invoke } from "@tauri-apps/api/core";
import type { WallpaperSettings, WallpaperState } from "../../surfaces/wallpaperTypes";
import { encodeScene, type ZenScene } from "./engine/spec";
import { ZEN_SCENE_ID } from "./scene";

export function zenLiveSettings(prev: WallpaperSettings, s: ZenScene): WallpaperSettings {
  const old = (prev.sceneOptions?.[ZEN_SCENE_ID] ?? {}) as Record<string, string | number | boolean>;
  return {
    ...prev,
    enabled: true,
    scene: ZEN_SCENE_ID,
    calm: false,
    sceneOptions: { ...(prev.sceneOptions ?? {}), [ZEN_SCENE_ID]: { ...old, preset: "custom", code: encodeScene(s) } },
  };
}

/** Plays `s` as the live wallpaper. Resolves to the settings it replaced (for Undo). */
export async function setLiveZen(s: ZenScene): Promise<WallpaperSettings> {
  const st = await invoke<WallpaperState>("get_wallpaper_state_cmd");
  await invoke("set_wallpaper_settings_cmd", { settings: zenLiveSettings(st.settings, s) });
  return st.settings;
}

export async function restoreZen(prev: WallpaperSettings): Promise<void> {
  await invoke("set_wallpaper_settings_cmd", { settings: prev });
}
