// Lens's own apps and Settings pages in search, so "music" finds Lens Music and Settings › Music,
// and "snip" finds Lens Snip ahead of Windows' Snipping Tool (0.7.3 clean-PC check). Hand-kept and
// small on purpose: the full Settings index (src/guide) is too big to load in every search page.
import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { lensAppIconUrl } from "../icons/lensApps";
import { quiet } from "../failsafe/calls";
import type { SearchItem } from "./engine";

/** Opens Lens Settings on one page (the same event Settings' own links use). */
export function openLensSettings(tab: string): Promise<void> {
  return invoke("open_surface", { label: "settings" })
    .then(() => emit("lens://settings-tab", tab))
    .then(() => {
      // A Settings window built just now may not be listening yet: say it once more.
      window.setTimeout(() => void emit("lens://settings-tab", tab).catch(quiet), 700);
    });
}

interface LensApp {
  id: string;
  title: string;
  subtitle: string;
  keywords: string;
  icon?: Parameters<typeof lensAppIconUrl>[0];
  open: () => Promise<unknown>;
}

const surface = (label: string) => () => invoke("open_surface", { label });

/** Lens's own apps, as search shows them. */
export const LENS_APPS: LensApp[] = [
  { id: "music", title: "Lens Music", subtitle: "What's playing, lyrics and your music", keywords: "music player now playing song songs lyrics playlist album artist my music", icon: "music", open: surface("nowplaying") },
  { id: "snip", title: "Lens Snip", subtitle: "Snip part of the screen", keywords: "snip snipping screenshot screen shot capture grab print screen", open: () => invoke("snip_start", { mode: null, delay: null }) },
  { id: "browser", title: "Lens Browser", subtitle: "Lens's web browser", keywords: "browser web internet tabs website chrome edge", icon: "browser", open: () => invoke("launch_app_cmd", { path: "lens-surface:browser" }) },
  { id: "apps", title: "Lens Apps", subtitle: "Get apps, themes and wallpapers", keywords: "apps store get install add-ons plugins themes wallpapers games", icon: "apps", open: surface("apps") },
  { id: "studio", title: "Lens Studio", subtitle: "Backdrop Lab, wallpapers and your look", keywords: "studio backdrop lab live wallpaper animated editor look", open: surface("studio") },
  { id: "cleaner", title: "Lens Cleaner", subtitle: "Free up space, nothing goes until you say", keywords: "clean cleanup cleaner tidy junk disk space free up temp", icon: "cleaner", open: surface("cleaner") },
];

/** Lens Settings pages (page ids from src/settings/registry.ts), with the words people type for them. */
export const LENS_SETTINGS_PAGES: { tab: string; title: string; keywords: string }[] = [
  { tab: "appearance", title: "Appearance", keywords: "theme themes look colours colors accent dark light mode wallpaper pointer cursor font" },
  { tab: "dock", title: "Dock & Bar", keywords: "dock top bar taskbar icons size style material auto hide search pill clock" },
  { tab: "desktop", title: "Desktop", keywords: "desktop workspaces virtual desktops sessions widgets folder icons" },
  { tab: "keys", title: "Windows & Keys", keywords: "windows keys shortcuts hotkeys keyboard performance light balanced full snap tiling" },
  { tab: "ai", title: "Lens Magic", keywords: "ai lens magic command ask assistant claude local model privacy" },
  { tab: "music", title: "Music", keywords: "music lens music player now playing lyrics visualizer" },
  { tab: "mobile", title: "Lens Mobile", keywords: "phone mobile android iphone pair remote" },
  { tab: "handsfree", title: "Hands-free", keywords: "voice speech gestures camera hands free dictation" },
  { tab: "store", title: "Lens Apps", keywords: "apps store plugins add-ons" },
  { tab: "display", title: "Display", keywords: "display screen monitor brightness night light resolution scale" },
  { tab: "sound", title: "Sound", keywords: "sound audio volume speakers microphone mixer" },
  { tab: "network", title: "Network & Bluetooth", keywords: "network wifi wi-fi internet ethernet bluetooth" },
  { tab: "power", title: "Power & Battery", keywords: "power battery sleep energy saver" },
  { tab: "apps", title: "Apps & Startup", keywords: "apps startup start with windows installed uninstall" },
  { tab: "storage", title: "Storage", keywords: "storage disk space drives cleanup" },
  { tab: "focus", title: "Focus & Notifications", keywords: "focus notifications do not disturb dnd messages feeds" },
  { tab: "privacy", title: "Privacy & Security", keywords: "privacy security safety permissions data" },
  { tab: "update", title: "Update", keywords: "update updates version upgrade backup restore uninstall" },
  { tab: "time", title: "Time & Language", keywords: "time date clock language region" },
  { tab: "accessibility", title: "Accessibility", keywords: "accessibility contrast motion text size reduce motion" },
  { tab: "gaming", title: "Gaming", keywords: "gaming games controller game mode" },
  { tab: "tasks", title: "System & Tasks", keywords: "system tasks monitor processes cpu memory ram task manager" },
  { tab: "about", title: "Help & Feedback", keywords: "help feedback report a problem about support" },
];

/** Search items for Lens's own apps and Settings pages. */
export function lensFeatureItems(): SearchItem[] {
  const apps: SearchItem[] = LENS_APPS.map((a) => ({
    key: `lens-app:${a.id}`,
    kind: "app",
    title: a.title,
    subtitle: a.subtitle,
    keywords: a.keywords,
    alias: a.title.replace(/^Lens /, ""),
    iconUrl: a.icon ? lensAppIconUrl(a.icon) : null,
    badge: "Lens",
    run: () => void a.open().catch(quiet),
  }));
  const pages: SearchItem[] = LENS_SETTINGS_PAGES.map((p) => ({
    key: `lens-settings:${p.tab}`,
    kind: "setting",
    title: `${p.title} settings`,
    subtitle: `Lens Settings › ${p.title}`,
    keywords: p.keywords,
    run: () => void openLensSettings(p.tab).catch(quiet),
  }));
  return [...apps, ...pages];
}
