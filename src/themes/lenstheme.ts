import type { LensConfig } from "../types/lens";
import { applyThemePack, customPackDefinition, frameWithTheme, packById, registerCustomPack } from "./packs";

/**
 * `.lenstheme` — a small, shareable JSON snapshot of how Lens looks.
 * Files live in %APPDATA%\LensUI\themes (see win_themes.rs). Importing never trusts the file:
 * every field is type-checked and clamped to the same safe ranges the Control Center enforces
 * (opacity 40–100%, roundness 0–20px). Custom CSS is deliberately not part of the format.
 */
export interface LensThemeFile {
  lenstheme: 1;
  name: string;
  /** The desktop look. A file may carry only other parts (a Dock, a browser look) and leave it out. */
  theme?: {
    preset: string;
    accentMode: string;
    customAccent: string;
    glassOpacity: number;
    blurPx: number;
    borderRadius: number;
    accentTintStrength: number;
    fontFamily?: string;
    uiScale?: number;
  };
  iconStyle?: { theme: string; shape: string };
  windowControls?: {
    style: string;
    order: string;
    position: string;
    frameStyle?: string;
    frameBorderEnabled?: boolean;
  };
  folderTheme?: string;
  /**
   * Optional custom pack (its own surface color, accent, radius, light/dark scheme).
   * Validated by validateCustomPack and registered under a "custom-…" id on import.
   */
  pack?: Record<string, unknown>;
  /** Optional Backdrop Lab code ("LBG1.…"): the living wallpaper made with this theme (docs/BACKDROP_LAB.md). */
  backdrop?: string;
  /** The Dock's shape and material (no pins, no position): see dockPart. */
  dock?: DockPart;
  /** A Lens Browser look (src/browser/lookFile.ts): applied through the browser's own settings. */
  browser?: Record<string, unknown>;
  /** A Lens Chat look (src/chat/themes/chatThemes.ts `chatPart`): applied through Lens Chat's own settings. */
  chat?: Record<string, unknown>;
  /**
   * A whole Lens Studio desk (src/studio/editor/desks.ts): every look setting by catalogue path, plus
   * `chat.*` for the Lens Chat look. Opened in Lens Studio as a draft; values are checked one by one.
   */
  desk?: { v: 1; values: Record<string, unknown> };
  /** Who made it, under which licence, and which AI helped: read with readCredit (src/contrib/credit.ts). Never applied to settings. */
  by?: string | { name?: string; lensId?: string; url?: string };
  licence?: string;
  madeWith?: string;
}

/** A theme file made from the desktop: it always has the desktop part. */
export type DesktopThemeFile = LensThemeFile & { theme: NonNullable<LensThemeFile["theme"]> };

export type ThemePart = "desktop" | "dock" | "browser" | "wallpaper" | "chat" | "desk";

/** What a theme file carries, for its card ("Desktop · Dock · Browser"). */
export function themeParts(raw: unknown): ThemePart[] {
  if (!isObj(raw)) return [];
  const out: ThemePart[] = [];
  if (isObj(raw.theme)) out.push("desktop");
  if (isObj(raw.dock)) out.push("dock");
  if (isObj(raw.browser)) out.push("browser");
  if (typeof raw.backdrop === "string") out.push("wallpaper");
  if (isObj(raw.chat)) out.push("chat");
  if (isObj(raw.desk)) out.push("desk");
  return out;
}

export interface DockPart {
  style?: string;
  finish?: string;
  edge?: string;
  alignment?: string;
  iconSize?: number;
  magnification?: string;
  magnificationRange?: number;
  iconSpacing?: string;
  indicator?: string;
  showLabels?: boolean;
}

/** The Dock's look from a config: shape and material only, never pins or which edge it sits on. */
export function dockPart(config: LensConfig): DockPart {
  const d = config.dock;
  return {
    style: d.style,
    finish: d.finish,
    edge: d.edge,
    alignment: d.alignment,
    iconSize: d.iconSize,
    magnification: d.magnification,
    magnificationRange: d.magnificationRange,
    iconSpacing: d.iconSpacing,
    indicator: d.indicator,
    showLabels: d.showLabels,
  };
}

export function exportLensTheme(config: LensConfig, name: string): DesktopThemeFile {
  const t = config.theme;
  return {
    lenstheme: 1,
    name,
    theme: {
      preset: t.preset,
      accentMode: t.accentMode,
      customAccent: t.customAccent,
      glassOpacity: t.glassOpacity,
      blurPx: t.blurPx,
      borderRadius: t.borderRadius,
      accentTintStrength: t.accentTintStrength,
      fontFamily: t.fontFamily,
      uiScale: t.uiScale,
    },
    iconStyle: config.iconStyle,
    windowControls: {
      style: config.windowControls.style,
      order: config.windowControls.order,
      position: config.windowControls.position,
      frameStyle: config.windowControls.frameStyle,
      frameBorderEnabled: config.windowControls.frameBorderEnabled,
    },
    folderTheme: config.folderStyle?.theme,
    dock: dockPart(config),
    // If the active look is a custom pack, carry its definition so the file works anywhere.
    ...(packById(t.preset)?.tier === "Custom"
      ? { pack: customPackDefinition(packById(t.preset)!) }
      : {}),
  };
}

/**
 * Exports the current look as a NEW custom pack with its own surface color.
 * `packDef` needs at least { label, base }; accent and radius default to the current ones.
 * Throws if the definition is invalid (bad hex, unreadable light/dark combination).
 */
export function exportLensThemeAsCustomPack(
  config: LensConfig,
  name: string,
  packDef: Record<string, unknown>
): DesktopThemeFile {
  const accent =
    config.theme.accentMode === "custom" ? config.theme.customAccent : "#FAFAFA";
  const pack = registerCustomPack({
    id: name,
    label: name,
    accent,
    radius: config.theme.borderRadius,
    iconTheme: config.iconStyle?.theme,
    iconShape: config.iconStyle?.shape,
    folderTheme: config.folderStyle?.theme,
    frameStyle: config.windowControls.frameStyle,
    controlStyle: config.windowControls.style,
    ...packDef,
  });
  if (!pack) throw new Error("That surface color can't be used for a theme.");
  const file = exportLensTheme(config, name);
  return {
    ...file,
    theme: { ...file.theme, preset: pack.id, accentMode: "custom", customAccent: pack.accent },
    pack: customPackDefinition(pack),
  };
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** A short identifier-like string (preset ids, style ids), or the fallback. */
function ident(v: unknown, fallback: string): string {
  return typeof v === "string" && /^[\w -]{1,40}$/.test(v) ? v : fallback;
}

function num(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function hex(v: unknown, fallback: string): string {
  return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toUpperCase() : fallback;
}

/** Returns a new config with the theme file applied. Throws if the file is not a .lenstheme. */
export function importLensTheme(config: LensConfig, raw: unknown): LensConfig {
  if (!isObj(raw) || raw.lenstheme !== 1 || !(isObj(raw.theme) || isObj(raw.dock) || isObj(raw.browser))) {
    throw new Error("Not a Lens theme file.");
  }
  // A file with no desktop part (only a Dock or a browser look) leaves the desktop as it is.
  if (!isObj(raw.theme)) return applyDockPart(config, raw.dock);
  const t = raw.theme;
  // A custom pack travels with the file. Register it first so its "custom-…" id resolves,
  // and start from the pack's own defaults; the explicit fields below then override them.
  const customPack = raw.pack !== undefined ? registerCustomPack(raw.pack) : null;
  if (raw.pack !== undefined && !customPack) {
    throw new Error("This theme file's custom pack is invalid.");
  }
  if (customPack) {
    config = applyThemePack(config, customPack.id);
    t.preset = customPack.id;
  }
  const cur = config.theme;
  const next: LensConfig = {
    ...config,
    theme: {
      ...cur,
      preset: ident(t.preset, cur.preset),
      accentMode: t.accentMode === "windows" ? "windows" : "custom",
      customAccent: hex(t.customAccent, cur.customAccent),
      glassOpacity: num(t.glassOpacity, 0.4, 1, cur.glassOpacity),
      blurPx: Math.round(num(t.blurPx, 0, 60, cur.blurPx)),
      borderRadius: Math.round(num(t.borderRadius, 0, 20, cur.borderRadius)),
      accentTintStrength: num(t.accentTintStrength, 0, 0.5, cur.accentTintStrength),
      fontFamily: ident(t.fontFamily, cur.fontFamily ?? "rounded-arial"),
      uiScale: Math.round(num(t.uiScale, 80, 130, cur.uiScale ?? 100)),
    },
  };
  Object.assign(next, { dock: applyDockPart(next, raw.dock).dock });
  if (isObj(raw.iconStyle)) {
    next.iconStyle = {
      theme: ident(raw.iconStyle.theme, config.iconStyle?.theme ?? "obsidian-squircle"),
      shape: ident(raw.iconStyle.shape, config.iconStyle?.shape ?? "squircle"),
    };
  }
  if (isObj(raw.windowControls)) {
    const w = raw.windowControls;
    const cw = config.windowControls;
    next.windowControls = {
      ...cw,
      style: ident(w.style, cw.style),
      order: ident(w.order, cw.order),
      position: ident(w.position, cw.position),
      frameStyle: frameWithTheme(cw.frameStyle, ident(w.frameStyle, cw.frameStyle ?? "obsidian-hairline")),
      frameBorderEnabled:
        typeof w.frameBorderEnabled === "boolean" ? w.frameBorderEnabled : cw.frameBorderEnabled,
    };
  }
  if (typeof raw.folderTheme === "string") {
    const folderTheme = ident(raw.folderTheme, config.folderStyle?.theme ?? "accent");
    next.folderStyle = {
      ...(config.folderStyle ?? { theme: "accent", globalExplorerOverride: false }),
      theme: folderTheme,
    };
    next.dock = {
      ...config.dock,
      pinnedFolders: config.dock.pinnedFolders.map((f) => ({ ...f, theme: folderTheme })),
    };
  }
  return next;
}

/** The config with a file's Dock part applied (checked field by field; anything odd is skipped). */
export function applyDockPart(config: LensConfig, raw: unknown): LensConfig {
  if (!isObj(raw)) return config;
  const d = config.dock;
  return {
    ...config,
    dock: {
      ...d,
      style: ident(raw.style, d.style ?? "floating"),
      finish: ident(raw.finish, d.finish ?? "matte"),
      edge: ident(raw.edge, d.edge ?? "none"),
      alignment: ident(raw.alignment, d.alignment ?? "center"),
      iconSize: Math.round(num(raw.iconSize, 24, 96, d.iconSize)),
      magnification: ident(raw.magnification, d.magnification ?? "off"),
      magnificationRange: Math.round(num(raw.magnificationRange, 1, 4, d.magnificationRange ?? 2)),
      iconSpacing: ident(raw.iconSpacing, d.iconSpacing ?? "normal"),
      indicator: ident(raw.indicator, d.indicator ?? "line"),
      showLabels: typeof raw.showLabels === "boolean" ? raw.showLabels : d.showLabels,
    },
  };
}
