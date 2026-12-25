// "Teach me": after Command has done something, say where that setting lives so the person can
// find it themselves next time ("Settings › Dock & Bar › Dock style", with a link). Command
// becomes the fastest way to learn Lens's settings. Pure; the names come from the Settings
// registry, so a renamed page or section can't leave a stale label here (teach.test.ts).
import type { Intent } from "../ai/contract";
import { placeOf } from "../guide/settingPlaces";
import { getPage, resolveTarget } from "../settings/registry";

/** Offline intent action (src-tauri/src/ai/intent.rs ACTIONS) → its home in Settings
 *  (`page#section`). Actions that change no setting (open an app, a calculation, lock the
 *  screen) are left out on purpose: there is nothing to learn a place for. */
export const SETTING_HOMES: Record<string, string> = {
  set_color_mode: "appearance#current",
  set_theme_pack: "appearance#choose",
  set_accent: "appearance#current",
  set_dock_style: "dock#style",
  next_wallpaper: "appearance#customise",
  set_wallpaper_scene: "appearance#customise",
  set_calm_mode: "appearance#customise",
  make_backdrop: "appearance#creator",
  set_focus_mode: "focus",
  set_dnd: "focus",
  set_volume: "sound#mixer",
  change_volume: "sound#mixer",
  set_mute: "sound#mixer",
  set_brightness: "display",
  change_brightness: "display",
  set_night_light: "display",
  switch_workspace: "desktop#sessions",
  virtual_desktop: "keys#desktops",
  snap_window: "keys#input",
  arrange_windows: "keys#input",
  app_volume: "sound#mixer",
  switch_sound: "sound#devices",
  hide_taskbar: "dock#behaviour",
  show_taskbar: "dock#behaviour",
};

/**
 * Where each of Lens's own settings lives that a sentence can change (src-tauri/src/ai/said.rs), by
 * the start of its path; the longest one that fits wins. A setting with no place of its own is "".
 */
export const SAID_HOMES: Record<string, string> = {
  dock: "dock#behaviour",
  "dock.position": "dock#style",
  "dock.iconSize": "dock#style",
  "dock.iconSpacing": "dock#style",
  "dock.systemArea": "dock#style",
  "dock.finish": "dock#style",
  "dock.launchAnimation": "dock#advanced",
  "dock.showLabels": "dock#advanced",
  topBar: "dock#topbar",
  theme: "appearance#current",
  "theme.uiScale": "appearance#customise",
  "theme.fontFamily": "appearance#customise",
  "theme.motion": "appearance",
  "theme.contrast": "appearance",
  "theme.locale": "appearance",
  iconStyle: "appearance#customise",
  windowControls: "appearance#customise",
  "windowControls.position": "keys#styling",
  windowStyling: "keys#styling",
  wallpaper: "appearance#customise",
  cursorFx: "appearance#pointer",
  "live.nightLight": "display",
  tiling: "desktop#sessions",
  altDrag: "keys#input",
  hotCorners: "keys#input",
  "func.altTabOverview": "keys#input",
  "func.targetMonitor": "keys#input",
  "func.desktopRow": "",
  "func.keepIconsClear": "",
  dndSchedule: "focus",
  settingsMode: "",
};

export interface SettingHome {
  /** Deep link for `openSettingsAt` (`page#section`). */
  target: string;
  /** "Settings › Dock & Bar › Dock style". */
  path: string;
  /** The Guide's entry for the control itself, for the ring around it. */
  place?: string;
}

/** The home of one of Lens's own settings, by its path. */
function homeOf(setting: string): string | undefined {
  const starts = Object.keys(SAID_HOMES).filter((start) => setting.startsWith(start));
  return SAID_HOMES[starts.sort((a, b) => b.length - a.length)[0]];
}

/** Where the setting an action changed lives, or null when the action changes no setting. */
export function whereItLives(action: string | null | undefined, args?: Intent["args"]): SettingHome | null {
  const setting = action === "change_setting" ? args?.setting : undefined;
  const target = typeof setting === "string" ? homeOf(setting) : action ? SETTING_HOMES[action] : undefined;
  if (!target) return null;
  const hit = resolveTarget(target);
  if (!hit) return null;
  const page = getPage(hit.page);
  const section = hit.section ? page.sections.find((s) => s.id === hit.section) : undefined;
  return { target, path: ["Settings", page.label, section?.label].filter(Boolean).join(" › "), place: action ? placeOf(action, args) : undefined };
}
