/**
 * Quick looks: a few curated Dock looks at the top of Settings › Dock & Bar, so a new user can pick a
 * whole Dock in one click before meeting the detailed choices below. Each one sets only the Dock's
 * style (with that style's icon size), finish and rim; nothing else changes.
 */
import type { LensConfig } from "../types/lens";
import { configForStyle } from "./useStylePick";
import { dockEdgeOf, dockFinishOf, withDockEdge, withDockFinish } from "./finishes";
import { DOCK_STYLES, dockStyleOf } from "./styles";

export interface DockPreset {
  id: string;
  label: string;
  /** One short line under the name. */
  line: string;
  style: string;
  finish: string;
  edge: string;
}

export const DOCK_PRESETS: readonly DockPreset[] = [
  { id: "lens", label: "Lens", line: "The default: floating and matte", style: "floating", finish: "matte", edge: "none" },
  { id: "glass", label: "Glass", line: "Clear liquid glass over your wallpaper", style: "floating", finish: "liquid", edge: "none" },
  { id: "taskbar", label: "Taskbar", line: "Full width, like Windows", style: "taskbar", finish: "shelf", edge: "none" },
  { id: "minimal", label: "Minimal", line: "Just your icons", style: "minimal", finish: "bare", edge: "none" },
] as const;

/** The config a quick look produces. */
export function applyDockPreset(config: LensConfig, id: string): LensConfig {
  const p = DOCK_PRESETS.find((x) => x.id === id);
  if (!p) return config;
  return withDockEdge(withDockFinish(configForStyle(config, p.style), p.finish), p.edge);
}

/**
 * The quick look the Dock wears right now, or null when it has been customised. The icon size
 * counts too: a quick look sets its style's size, so a Dock at another size (an older default, or
 * one the person picked) isn't shown as that look, and picking another and coming back can't
 * quietly change the size.
 */
export function activeDockPreset(config: LensConfig): string | null {
  const style = dockStyleOf(config), finish = dockFinishOf(config), edge = dockEdgeOf(config);
  const size = config.dock.iconSize;
  return (
    DOCK_PRESETS.find(
      (p) => p.style === style && p.finish === finish && p.edge === edge && DOCK_STYLES.find((d) => d.id === p.style)?.recommendedIconSize === size,
    )?.id ?? null
  );
}
