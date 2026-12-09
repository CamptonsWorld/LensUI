/**
 * Desktop layouts (docs/DESKTOP_LAYOUTS.md): where the Dock, the Top Bar, the clock and the window
 * buttons sit, picked as a whole in one click. A layout is the second axis next to a theme: a theme
 * changes colours and materials, a layout moves things. Picking a theme never moves anything; a
 * look only offers its layout as a button (Settings › Appearance, "drawn with"), with Undo.
 *
 * Each layout sets the same short list of settings (LAYOUT_KEYS) and nothing else, so the person's
 * pinned apps, icon size choices, finish and theme stay as they are, and "which layout is on" is a
 * plain comparison (activeLayout). The looks are evoked with Lens's own parts only: no OS artwork,
 * logos or fonts.
 */
import type { LensConfig } from "../types/lens";
import { configForStyle } from "../dock/useStylePick";
import { dockStyleOf } from "../dock/styles";

export type LayoutId = "lens" | "mac" | "windows" | "windows-classic" | "linux" | "linux-panel";

export interface DesktopLayout {
  id: LayoutId;
  label: string;
  /** One short line under the name. */
  line: string;
  /** What it is like, for the card's tooltip and the docs. */
  description: string;
  /** The family it evokes, for the theme card's "drawn with" offer. */
  family: "Lens" | "Mac" | "Windows" | "Linux";
  topBar: boolean;
  dock: {
    style: string;
    position: "bottom" | "left" | "right" | "top";
    alignment: "center" | "left";
    systemArea: "auto" | "dock" | "topbar";
    magnification: "off" | "subtle" | "classic";
    indicator: "line" | "dot" | "none";
    showLabels: boolean;
    autoHide: "never" | "smart" | "always";
  };
  /** Window buttons: which side and in which order. Their look stays the theme's. */
  buttons: { position: "top-right" | "top-left"; order: "yellow-green-red" | "red-yellow-green" };
}

export const DESKTOP_LAYOUTS: readonly DesktopLayout[] = [
  {
    id: "lens",
    label: "Lens",
    line: "Top Bar and a floating Dock",
    description: "The Lens default: a Top Bar with the clock and quick settings, a floating Dock at the bottom and window buttons on the right.",
    family: "Lens",
    topBar: true,
    dock: { style: "floating", position: "bottom", alignment: "center", systemArea: "auto", magnification: "off", indicator: "line", showLabels: false, autoHide: "smart" },
    buttons: { position: "top-right", order: "yellow-green-red" },
  },
  {
    id: "mac",
    label: "Mac-style",
    line: "Menu bar on top, Dock below",
    description: "A bar across the top holds the clock and status icons, a centred Dock grows under the pointer and marks open apps with a dot, and window buttons sit on the left, close first.",
    family: "Mac",
    topBar: true,
    dock: { style: "floating", position: "bottom", alignment: "center", systemArea: "topbar", magnification: "subtle", indicator: "dot", showLabels: false, autoHide: "never" },
    buttons: { position: "top-left", order: "red-yellow-green" },
  },
  {
    id: "windows",
    label: "Windows-style",
    line: "One taskbar, apps centred",
    description: "No top bar. A full-width taskbar at the bottom with the Launcher and apps in the middle and the clock, tray and notifications on the right. Window buttons on the right.",
    family: "Windows",
    topBar: false,
    dock: { style: "taskbar", position: "bottom", alignment: "center", systemArea: "dock", magnification: "off", indicator: "line", showLabels: false, autoHide: "never" },
    buttons: { position: "top-right", order: "yellow-green-red" },
  },
  {
    id: "windows-classic",
    label: "Classic Windows",
    line: "Taskbar with names, from the left",
    description: "The taskbar of older Windows: the Launcher at the far left, open apps after it with their names, the clock and tray on the right and no top bar.",
    family: "Windows",
    topBar: false,
    dock: { style: "taskbar", position: "bottom", alignment: "left", systemArea: "dock", magnification: "off", indicator: "line", showLabels: true, autoHide: "never" },
    buttons: { position: "top-right", order: "yellow-green-red" },
  },
  {
    id: "linux",
    label: "Linux-style",
    line: "Top bar, Dock that steps aside",
    description: "A calm Linux desk: a bar across the top with the clock and status icons, and a Dock that moves out of the way of windows and comes back when you point at the bottom.",
    family: "Linux",
    topBar: true,
    dock: { style: "floating", position: "bottom", alignment: "center", systemArea: "topbar", magnification: "off", indicator: "dot", showLabels: false, autoHide: "smart" },
    buttons: { position: "top-right", order: "yellow-green-red" },
  },
  {
    id: "linux-panel",
    label: "Linux panel",
    line: "One panel, apps from the left",
    description: "A classic Linux desk: one full-width panel at the bottom with the Launcher and apps on the left and the clock and tray on the right.",
    family: "Linux",
    topBar: false,
    dock: { style: "studio", position: "bottom", alignment: "left", systemArea: "dock", magnification: "off", indicator: "line", showLabels: false, autoHide: "never" },
    buttons: { position: "top-right", order: "yellow-green-red" },
  },
];

/** The settings a layout owns, for the docs and the tests. */
export const LAYOUT_KEYS = [
  "topBar.enabled",
  "dock.style",
  "dock.position",
  "dock.alignment",
  "dock.systemArea",
  "dock.magnification",
  "dock.indicator",
  "dock.showLabels",
  "dock.autoHide",
  "windowControls.position",
  "windowControls.order",
] as const;

export function layoutById(id: string | undefined | null): DesktopLayout | undefined {
  return DESKTOP_LAYOUTS.find((l) => l.id === id);
}

/** The config a layout produces. Only LAYOUT_KEYS change (plus the style's own icon size when the
 *  Dock style changes, as picking that style in Dock & Bar does). */
export function applyLayout(config: LensConfig, id: string): LensConfig {
  const l = layoutById(id);
  if (!l) return config;
  const styled = dockStyleOf(config) === l.dock.style ? config : configForStyle(config, l.dock.style);
  return {
    ...styled,
    topBar: { ...styled.topBar, enabled: l.topBar },
    dock: { ...styled.dock, ...l.dock },
    windowControls: { ...styled.windowControls, position: l.buttons.position, order: l.buttons.order },
  };
}

const dockValue = (config: LensConfig, key: keyof DesktopLayout["dock"]): unknown => {
  const d = config.dock as unknown as Record<string, unknown>;
  const defaults: DesktopLayout["dock"] = { style: "floating", position: "bottom", alignment: "center", systemArea: "auto", magnification: "off", indicator: "line", showLabels: false, autoHide: "never" };
  if (key === "style") return dockStyleOf(config);
  return d[key] ?? defaults[key];
};

/** The layout the desktop matches right now, or null when it has been arranged by hand. */
export function activeLayout(config: LensConfig): LayoutId | null {
  const wc = config.windowControls;
  const found = DESKTOP_LAYOUTS.find(
    (l) =>
      !!config.topBar?.enabled === l.topBar &&
      (Object.keys(l.dock) as (keyof DesktopLayout["dock"])[]).every((k) => dockValue(config, k) === l.dock[k]) &&
      (wc?.position || "top-right") === l.buttons.position &&
      (wc?.order || "yellow-green-red") === l.buttons.order,
  );
  return found?.id ?? null;
}
