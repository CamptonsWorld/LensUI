// Lens Buddy: six colours (own.ts) from the picture on the desktop. Lens can draw a wallpaper of its
// own over the Windows one (src/surfaces/WallpaperSurface.tsx), so what is showing comes first. All of
// it is read on this PC, and only the six colours are kept.
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { logFail } from "../failsafe/calls";
import { readGlassStill } from "../themes/glass/liquid";
import type { WallpaperState } from "../types/generated";
import { rgbOf, sixAround } from "./own";
import { sixFromAddress } from "./studio/picture";
import type { OwnColours } from "./types";

/**
 * What the desktop shows: a picture Lens draws, something that moves (a scene or a video, read from
 * the still Lens keeps of it for its glass), or Windows' own wallpaper.
 */
export function wallpaperShown(now: { settings: Pick<WallpaperState["settings"], "enabled" | "scene">; path: string | null; kind: string | null } | null): "picture" | "moving" | "windows" {
  if (!now?.settings.enabled) return "windows";
  if (now.settings.scene) return "moving";
  if (!now.path) return "windows";
  return now.kind === "image" ? "picture" : "moving";
}

/** Six colours from the desktop's picture, or null when there is nothing to read. */
export async function lensWallpaper(): Promise<OwnColours | null> {
  try {
    const now = await invoke<WallpaperState | null>("get_wallpaper_state_cmd", { label: null });
    const shown = wallpaperShown(now);
    if (shown === "picture") return await sixFromAddress(convertFileSrc(now!.path!));
    if (shown === "moving") {
      const still = readGlassStill();
      const six = still ? await sixFromAddress(still.url) : null;
      if (six) return six;
      // No still to read: the one strong colour Lens measured in it, and five that go with it.
      if (now!.settings.accentHex) return sixAround([rgbOf(now!.settings.accentHex)]);
    }
    const path = await invoke<string | null>("snapshot_windows_wallpaper_cmd");
    return path ? await sixFromAddress(convertFileSrc(path)) : null;
  } catch (e) {
    logFail("Lens Buddy", "read the wallpaper")(e);
    return null;
  }
}
