// Lens Buddy: the picture on the desktop, for six colours (own.ts) or to stand in front of in a clip
// (clip.ts). Lens can draw a wallpaper of its own over the Windows one
// (src/surfaces/WallpaperSurface.tsx), so what is showing comes first. All of it is read on this PC,
// and only the six colours are kept.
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

/** Where this window can open the picture on the desktop, and the one strong colour Lens measured in it, where it has them. */
async function onDesktop(): Promise<{ url: string | null; colour: string | null }> {
  const now = await invoke<WallpaperState | null>("get_wallpaper_state_cmd", { label: null });
  const shown = wallpaperShown(now);
  if (shown === "picture") return { url: convertFileSrc(now!.path!), colour: null };
  if (shown === "moving") {
    const url = readGlassStill()?.url ?? null, colour = now!.settings.accentHex || null;
    if (url || colour) return { url, colour };
  }
  const path = await invoke<string | null>("snapshot_windows_wallpaper_cmd");
  return { url: path ? convertFileSrc(path) : null, colour: null };
}

/** Six colours from the desktop's picture, or null when there is nothing to read. */
export async function lensWallpaper(): Promise<OwnColours | null> {
  try {
    const { url, colour } = await onDesktop();
    const six = url ? await sixFromAddress(url) : null;
    // No still to read: the one strong colour, and five that go with it.
    return six ?? (colour ? sixAround([rgbOf(colour)]) : null);
  } catch (e) {
    logFail("Lens Buddy", "read the wallpaper")(e);
    return null;
  }
}

/** The desktop's picture itself, for this window to open. Null when there is none to show. */
export async function lensWallpaperPicture(): Promise<string | null> {
  try {
    return (await onDesktop()).url;
  } catch (e) {
    logFail("Lens Buddy", "open the wallpaper")(e);
    return null;
  }
}
