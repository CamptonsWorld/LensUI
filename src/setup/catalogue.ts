// Everything Lens offers, as the setup offers it (docs/SETUP_PATTERN.md). Pure, so it is
// unit-tested (src/__tests__/setupCatalogue.test.ts), and the test checks it against the feature
// list in guide/features.json so a new feature can't ship without a place in setup.
//
// Every choice in any Lens setup wears one of four tags, and the tag decides how it starts:
//   * recommended: ticked on a first setup. Only things that stay inside Lens, touch no network,
//     camera or microphone, take no key from Windows and are one switch to undo.
//   * optional: off until you tick it. Says in one line what it does.
//   * windows: off until you tick it. Says what it changes on Windows and how it comes back.
//   * own-setup: needs a few steps of its own (a camera, a microphone, an AI key, a phone). Ticking
//     it here queues its own setup to open after Finish (src/setup/queue.ts); nothing turns on yet.
// Features that need no choice are listed under FIND_LATER with where they live.
// Hidden features (Desktop Pets, behind LENS_PETS) are never listed.
import type { LensConfig } from "../types/lens";
import { DEFAULT_COMMAND_SETTINGS } from "../command/settings";
import { withBar } from "../magic/selection/model";
import type { LaterStep } from "./queue";
import { ARCADE_ON, BUDDY_ON } from "../features";

export type ChoiceTag = "recommended" | "optional" | "windows" | "own-setup";

export const TAG_LABEL: Record<ChoiceTag, string> = {
  recommended: "Recommended",
  optional: "Optional",
  windows: "Changes Windows",
  "own-setup": "Its own setup",
};

export type FeatureId = "music" | "command" | "magicMouse" | "selectionBar" | "hotCorners" | "magicStart" | "gestures" | "voice" | "social" | "ai" | "mobile" | "windowStyling" | "buddy";

export interface SetupFeature {
  id: FeatureId;
  /** The guide/features.json id it stands for. */
  guide: string;
  label: string;
  /** What it does, in one line. */
  desc: string;
  tag: ChoiceTag;
  /** With tag "windows": what it changes on Windows and how it comes back. */
  windows?: string;
  /** Where it lives later, as people see it. */
  where: string;
  /** First Lens version that offers it in setup; an update shows only newer ones. */
  since: string;
  /** With tag "own-setup": what opens after Finish. */
  later?: LaterStep;
}

/**
 * Lens Buddy, as an optional part of setting Lens up: tick it and its studio opens after Finish, to
 * name it and make it yours. Only offered in a build that has the Buddy in it
 * (src/features.ts): hidden stays hidden (docs/SETUP_PATTERN.md, rule 10).
 */
export const BUDDY_FEATURE: SetupFeature = {
  id: "buddy",
  guide: "buddy",
  label: "Lens Buddy",
  desc: "A figure for Lens that looks at you, moves, and answers when you talk to it. Name it and make it yours.",
  tag: "own-setup",
  where: "Settings › Lens Buddy",
  since: "0.7.2",
  later: { kind: "buddy" },
};

const SHIPPED_FEATURES: readonly SetupFeature[] = [
  {
    id: "music",
    guide: "music",
    label: "Lens Music",
    desc: "What's playing in Spotify, your browser or any player, with lyrics and a card on the Dock.",
    tag: "recommended",
    where: "Settings › Music",
    since: "0.7.0",
  },
  {
    id: "command",
    guide: "command",
    label: "Lens Command",
    desc: "Ctrl+Alt+Space opens one box that does what you type: sums like 12*7, \"open spotify\", \"timer 5 minutes\", \"dark mode\", or / for commands like /notes. With Lens Magic on, it answers questions too.",
    tag: "recommended",
    where: "Settings › Lens Magic › Lens Command",
    since: "0.7.0",
  },
  {
    id: "magicMouse",
    guide: "magicmenu",
    label: "Magic Mouse",
    desc: "Hold the left button a moment and let go: the Magic menu opens where you are. Hold and drag: that part of the screen opens in Lens Snip to copy, read the text from, save or ask about. A click is still a click, and it steps aside in games and full-screen apps.",
    windows: "Swaps your mouse pointer for the Lens pointer while it's on; turning it off puts yours back.",
    tag: "windows",
    where: "Settings › Help & Feedback › Magic",
    since: "0.7.0",
  },
  {
    id: "selectionBar",
    guide: "selectionbar",
    label: "Selection bar",
    desc: "Select text anywhere and a small bar offers Copy, Search, Ask Lens and your actions.",
    tag: "recommended",
    where: "Settings › Lens Magic › Selection bar",
    since: "0.7.0",
  },
  {
    id: "hotCorners",
    guide: "windows",
    label: "Hot corner",
    desc: "Push the pointer into the top-left corner to see all your windows.",
    tag: "optional",
    where: "Settings › Windows & Keys › Keys, corners & monitors",
    since: "0.7.0",
  },
  {
    id: "magicStart",
    guide: "magicstart",
    label: "Magic Start",
    desc: "A tap of the Windows key opens Lens Magic Start: search, your apps and Ask Lens.",
    tag: "windows",
    windows: "Ctrl+Esc still opens Windows Start, and turning this off gives the key back.",
    where: "Settings › Lens Magic",
    since: "0.7.0",
  },
  {
    id: "gestures",
    guide: "gestures",
    label: "Camera gestures",
    desc: "Pause, skip and change the volume with a wave of your hand. Pick your camera and try each move first.",
    tag: "own-setup",
    where: "Settings › Hands-free › Camera gestures",
    since: "0.7.0",
    later: { kind: "flow", flow: "gestures" },
  },
  {
    id: "voice",
    guide: "voice",
    label: "Voice",
    desc: "Hold a key and say what you want: “open Notepad”, “show all windows”. Works offline once its speech engine is in.",
    tag: "own-setup",
    where: "Settings › Hands-free › Voice",
    since: "0.7.0",
    later: { kind: "flow", flow: "voice" },
  },
  {
    id: "social",
    guide: "feeds",
    label: "Feeds & Messages",
    desc: "One feed for the people and sites you follow, and one inbox for your messengers. Pick your channels and sign in to each yourself.",
    tag: "own-setup",
    where: "Settings › Focus & Notifications",
    since: "0.7.0",
    later: { kind: "flow", flow: "social" },
  },
  {
    id: "ai",
    guide: "lensmagic",
    label: "Lens Magic AI",
    desc: "Ask Lens in plain words. Pick a model on this PC or your own key; every step shows first.",
    tag: "own-setup",
    where: "Settings › Lens Magic › AI engine",
    since: "0.7.0",
    later: { kind: "settings", target: "ai#engine" },
  },
  {
    id: "mobile",
    guide: "mobile",
    label: "Lens Mobile",
    desc: "Your phone as a trackpad, keyboard and music remote, paired once with a QR code. Nothing goes through the internet.",
    tag: "own-setup",
    where: "Settings › Lens Mobile",
    since: "0.7.0",
    later: { kind: "flow", flow: "mobile" },
  },
  {
    id: "windowStyling",
    guide: "windowstyling",
    label: "Window styling",
    desc: "Lens colours and buttons on other apps' windows, through Windhawk. Leave it off if you play online games with anti-cheat.",
    tag: "own-setup",
    where: "Settings › Windows & Keys › Window styling",
    since: "0.7.0",
    later: { kind: "settings", target: "keys#styling" },
  },
  // Slot for Lens Buddy (0.7.3; held from 0.7.2 by Campton, 2026-12-10): its own short setup (pick a figure, a voice, where it sits) goes
  // here as tag "own-setup" with `later` pointing at the Buddy setup window, once Buddy ships
  // (plan: thread "Lens Buddy"). Until then Buddy is not listed, like other unfinished features.
];

export const FEATURES: readonly SetupFeature[] = BUDDY_ON ? [...SHIPPED_FEATURES, BUDDY_FEATURE] : SHIPPED_FEATURES;

/** The order groups show in, and their headings. */
export const GROUPS: readonly { tag: ChoiceTag; title: string; line: string }[] = [
  { tag: "recommended", title: "Recommended", line: "Ticked for you. Each stays inside Lens and is one switch to undo." },
  { tag: "optional", title: "Optional", line: "Off until you tick it." },
  // Not "off until you tick it": Hide the Windows taskbar is a Lens default and arrives ticked
  // (setup/flow.ts ON_BY_DEFAULT; 0.7.3 clean-PC check).
  { tag: "windows", title: "Changes Windows", line: "Each says what it changes and how it comes back. Untick any you don't want." },
  { tag: "own-setup", title: "Set up after this", line: "Each has a short setup of its own. Tick it and it opens when you finish, one at a time." },
];

/**
 * Lens's parts that need no choice: where they are. Shown on the Your Lens page so the setup
 * names everything Lens offers (guide/features.json is the full list; the test checks it).
 */
const ALL_FIND_LATER: readonly { guide: string; label: string; where: string }[] = [
  { guide: "dashboard", label: "Dashboard", where: "Click the Lens orb, far left of the Top Bar" },
  { guide: "palette", label: "Palette", where: "Alt+Space, from anywhere" },
  { guide: "shelf", label: "Shelf", where: "The tab on the screen edge, or inside Lens Command" },
  { guide: "snip", label: "Lens Snip", where: "Ctrl+Alt+X" },
  { guide: "chat", label: "Lens Chat", where: "Launcher › Lens Chat" },
  { guide: "arcade", label: "Lens Arcade", where: "Lens Apps › Games" },
  { guide: "cleaner", label: "Lens Cleaner", where: "Settings › Storage" },
  { guide: "backdrop", label: "Backdrop Lab", where: "Settings › Appearance › Creator" },
  { guide: "pointers", label: "Mouse pointers", where: "Settings › Appearance › Mouse pointer" },
  { guide: "notifications", label: "Notifications", where: "The bell in the Top Bar" },
  { guide: "updates", label: "Updates", where: "The Update pill in the Top Bar, or Settings › Update" },
  { guide: "studio", label: "Lens Studio", where: "Settings › Appearance › Make your own in Lens Studio" },
];

/** What the Your Lens page lists in this build: the Arcade only while it is shown (src/features.ts). */
export const FIND_LATER: readonly { guide: string; label: string; where: string }[] = ALL_FIND_LATER.filter((f) => f.guide !== "arcade" || ARCADE_ON);

/**
 * Features the setup covers on other pages, or on purpose leaves out, with why. Together with
 * FEATURES and FIND_LATER this names every id in guide/features.json.
 */
export const COVERED_ELSEWHERE: Readonly<Record<string, string>> = {
  dock: "Make your desktop",
  topbar: "Make your desktop and the Top Bar tour",
  orb: "How Lens works",
  lensmenu: "How Lens works",
  quicksettings: "The Top Bar tour",
  settings: "How Lens works",
  "windows-settings": "How Lens works (Settings)",
  guide: "How Lens works",
  launcher: "How Lens works",
  lensmagic: "The AI tour and Lens Magic AI",
  browser: "The Lens Browser tour",
  "browser-tab-tools": "Lens Browser's own tips",
  "browser-read-aloud": "Lens Browser's own tips",
  "browser-find-share": "Lens Browser's own tips",
  "browser-languages": "Lens Browser's own tips",
  "browser-palette": "Lens Browser's own tips",
  widgets: "Make your desktop",
  desktop: "Make your desktop",
  deskrow: "Make your desktop",
  themes: "Colours",
  wallpaper: "Make your desktop",
  store: "Lens Apps",
  coreapps: "Your apps",
  help: "How Lens works",
  startask: "Optional extras (Start Lens with Windows)",
  setup: "This is it",
  testerhub: "Optional extras (Tester mode)",
  pets: "Hidden until Desktop Pets are finished and tested",
  "pc-control": "Hidden until Pause and Undo work with it (docs/plans/fast-pc-control.md)",
  forum: "Hidden until the Lens server is live (builds with LENS_COMMUNITY=1)",
  ...(ARCADE_ON ? {} : { arcade: "Hidden for now (builds with LENS_ARCADE=1)" }),
};

/** Whether a feature is already on in this config (on features aren't offered again). Music and
 *  the own-setup ones keep their state elsewhere, so the setup window asks for them separately. */
export function featureIsOn(config: LensConfig, id: FeatureId): boolean {
  switch (id) {
    case "command":
      return !!config.command?.enabled;
    case "magicMouse":
      return !!config.magicWaves?.mouse;
    case "selectionBar":
      return !!(config as { selectionBar?: { enabled?: boolean } }).selectionBar?.enabled;
    case "hotCorners":
      return !!config.hotCorners?.enabled;
    case "magicStart":
      return !!config.magicWaves?.startButton;
    case "gestures":
      return !!(config.gestures as { enabled?: boolean } | undefined)?.enabled;
    case "ai":
      return !!(config as { ai?: { enabled?: boolean } }).ai?.enabled;
    case "mobile":
      return !!(config.mobile as { enabled?: boolean } | undefined)?.enabled;
    default:
      return false;
  }
}

/** Features to offer: all of them on a first setup; after an update, only the ones added since
 *  the last setup. Ones already on are never offered; `alsoOn` adds ids known on from elsewhere. */
export function featuresFor(
  reason: "first" | "update" | "forced",
  seenVersion: string,
  config: LensConfig,
  alsoOn: readonly FeatureId[] = [],
  cmp: (a: string, b: string) => number,
  features: readonly SetupFeature[] = FEATURES,
): SetupFeature[] {
  return features.filter((f) => !alsoOn.includes(f.id) && !featureIsOn(config, f.id) && (reason !== "update" || !seenVersion || cmp(f.since, seenVersion) > 0));
}

/** The ticks a setup starts with: Recommended ones on a first setup, nothing after an update. */
export function startingTicks(offered: readonly SetupFeature[], firstEver: boolean): Partial<Record<FeatureId, boolean>> {
  if (!firstEver) return {};
  return Object.fromEntries(offered.filter((f) => f.tag === "recommended").map((f) => [f.id, true]));
}

/** Writes the ticked config-backed features. Music lives in its own settings and own-setup ones
 *  open their own setup, so neither is written here. */
export function applyFeatures(base: LensConfig, ticks: Partial<Record<FeatureId, boolean>>): LensConfig {
  let next = base;
  const on = (id: FeatureId) => ticks[id] === true;
  if (on("command")) next = { ...next, command: { ...DEFAULT_COMMAND_SETTINGS, ...next.command, enabled: true } };
  if (on("magicMouse") || on("magicStart")) {
    const mw = { dashboard: false, widgets: false, mouse: false, mouseHoldMs: 400, startButton: false, shelfNotes: false, studioV2: false, learn: false, desktopWidgets: false, ...next.magicWaves };
    next = { ...next, magicWaves: { ...mw, ...(on("magicMouse") ? { mouse: true } : {}), ...(on("magicStart") ? { startButton: true } : {}) } };
  }
  if (on("selectionBar")) next = withBar(next, { enabled: true });
  if (on("hotCorners")) {
    const hc = { enabled: false, topLeft: "overview", topRight: "none", bottomLeft: "none", bottomRight: "none", dwellMs: 250, sizePx: 3, allMonitors: true, ...next.hotCorners };
    // Only fill the top-left corner when nothing was put there.
    next = { ...next, hotCorners: { ...hc, enabled: true, topLeft: hc.topLeft && hc.topLeft !== "none" ? hc.topLeft : "overview" } };
  }
  return next;
}

/** The own-setup steps to open after Finish, in catalogue order. */
export function laterSteps(ticks: Partial<Record<FeatureId, boolean>>, features: readonly SetupFeature[] = FEATURES): LaterStep[] {
  return features.filter((f) => f.tag === "own-setup" && ticks[f.id] && f.later).map((f) => f.later as LaterStep);
}

/** One line per ticked feature, for the Done page. */
export function describeFeatures(ticks: Partial<Record<FeatureId, boolean>>, features: readonly SetupFeature[] = FEATURES): string[] {
  // Settings is one window, so only the first Settings-page setup opens by itself (see startLater).
  let pageOpens = false;
  return features
    .filter((f) => ticks[f.id])
    .map((f) => {
      if (f.tag !== "own-setup") return `${f.label}: on`;
      if (f.later?.kind === "flow") return `${f.label}: its setup opens next`;
      if (f.later?.kind === "buddy") return `${f.label}: its studio opens next`;
      if (!pageOpens) {
        pageOpens = true;
        return `${f.label}: Settings opens there next`;
      }
      return `${f.label}: set it up in ${f.where}`;
    });
}

// ── How Lens works ─────────────────────────────────────────────────────────────────────────────
// The orientation page: the few places that lead to everything else, and the promises that make
// it safe to try things. Kept short on purpose: one line each.

export interface MapPlace {
  id: string;
  label: string;
  /** Where it is on screen, or its keys. */
  where: string;
  /** What you go there for. */
  line: string;
}

export const LENS_MAP: readonly MapPlace[] = [
  { id: "orb", label: "The Lens orb", where: "Far left of the Top Bar", line: "Click for the Dashboard. Right-click for the Lens menu." },
  { id: "settings", label: "Settings", where: "The gear on the Dock or the Top Bar", line: "Everything Lens does, in one place, with search at the top." },
  { id: "guide", label: "The Guide", where: "The ? at the top of Settings", line: "Ask how to do anything. It shows you where, step by step." },
  { id: "search", label: "Search and Palette", where: "Alt+Space, or the Dock's search key", line: "Find apps, settings and files, do sums, run any Lens action." },
  { id: "help", label: "Help & Feedback", where: "Settings › Help & Feedback, or /report", line: "Report a bug or share an idea in a sentence." },
  { id: "setup", label: "This setup", where: "Settings › Help & Feedback › Setup, or type setup", line: "Run it again any time. Each feature's own setup is on its page too." },
];

export const LENS_PROMISES: readonly { title: string; line: string }[] = [
  { title: "Nothing changes until you say so", line: "Setup writes only when you press Finish. Lens starts with Windows only if you turn that on, and then it asks first." },
  { title: "Windows stays underneath", line: "Close Lens and Windows is exactly as it was. Remove all Lens changes in Settings undoes everything." },
  { title: "Private by default", line: "No telemetry. AI, the camera and the microphone stay off until you turn them on." },
];
