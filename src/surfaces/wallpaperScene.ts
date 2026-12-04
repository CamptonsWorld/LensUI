import { sceneById } from "../playground/registry";
import type { WallpaperSettings } from "./wallpaperTypes";

/**
 * The person's own scene as this Lens can show it. A scene this build doesn't have (chosen in a
 * newer or dev build) falls back to the last one it does have, then to their Backdrop Lab look,
 * never to an empty desktop (docs/plans/follow-through.md, "Follow-through").
 */
export function ownScene(s: Pick<WallpaperSettings, "scene" | "recentScenes" | "sceneOptions">): string {
  if (!s.scene) return "";
  if (sceneById(s.scene)) return s.scene;
  const earlier = (s.recentScenes ?? []).find((id) => !!sceneById(id));
  if (earlier) return earlier;
  return s.sceneOptions?.backdrop && sceneById("backdrop") ? "backdrop" : "";
}
