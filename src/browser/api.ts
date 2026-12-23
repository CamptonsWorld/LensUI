// Typed wrappers for the Lens Browser commands (src-tauri/src/commands/browser.rs).
import { invoke } from "@tauri-apps/api/core";
import { DEFAULT_GOOGLE_PREFS, type GoogleAppsPrefs } from "./googleApps";
import type { LayoutPrefs } from "./layout";
import type { NewTabPrefs } from "./newTabPrefs";
import type { LookPrefs } from "./look";

export type TabLife = "live" | "sleeping";

export interface Space {
  id: string;
  name: string;
  icon?: string | null;
  color?: string | null;
  profile: string;
  locked?: boolean;
}

export interface Folder {
  id: string;
  spaceId: string;
  name: string;
  collapsed: boolean;
}

export interface Tab {
  id: string;
  spaceId: string;
  folderId?: string | null;
  url: string;
  title: string;
  favicon?: string | null;
  pinned: boolean;
  muted: boolean;
  audible: boolean;
  life: TabLife;
  lastActiveMs: number;
  order: number;
  zoom: number;
  scrollY: number;
  badge?: string | null;
  archivedMs?: number | null;
  busy?: boolean;
  /** A name the person gave the tab (Rename tab); missing or null shows the page's title. */
  customTitle?: string | null;
  /** The tab's volume in percent, 0–300 (missing = 100). */
  volume?: number;
  /** A pinned tab's own page: closing it puts the tab away here, asleep and still pinned. */
  pinUrl?: string | null;
  pinTitle?: string | null;
}

export interface Bookmark {
  id: string;
  url: string;
  title: string;
  createdMs: number;
  folder?: string | null;
}

export interface Appearance {
  scheme: "auto" | "light" | "dark";
  accent: string | null;
  dither: number;
  grain: number;
  tabsLayout: "vertical" | "horizontal";
  /** Horizontal tab style (src/browser/tabModes.ts); missing in settings saved before it existed. */
  tabStyle?: "curved" | "joined" | "compact" | "dynamic" | "merged";
  density: "compact" | "comfortable";
  typeface: "lens" | "system" | "mono" | "serif";
  /** The new-tab backdrop (src/browser/themes.ts BACKDROPS); missing in settings saved before it existed. */
  backdrop?: string;
  /** The stock theme last picked (src/browser/themes.ts), for showing it as chosen. */
  theme?: string;
  /** Tint each tab with its site's colour. */
  tabTint?: boolean;
  /** The Dashboard's widgets on the new-tab page (on by default). */
  newtabWidgets?: boolean;
  /** Sites hidden from the new tab's "Most used" row, by host (missing = none). */
  newtabHidden?: string[];
  /** With tabs in the left pane, also a thin row of tabs under the address bar (missing = on). */
  tabRow?: boolean;
  /** The tab row sits above the address bar instead of under it. */
  tabRowAbove?: boolean;
  /** The vertical tab sidebar (missing in settings saved before it existed). */
  sidebar?: SidebarPrefs;
  /** The reader view's text (missing in settings saved before it existed). */
  reader?: ReaderPrefs;
  /** The window frame (src/browser/windowFrame.ts): Lens's traffic lights in one top row, or the
   * Windows title bar. Missing in settings saved before it existed (= "unified"). */
  frame?: "unified" | "windows";
  /** Layout presets and parts (src/browser/layout.ts); missing = today's layout. */
  layout?: Partial<LayoutPrefs>;
  /** The new tab page's sections and widgets (src/browser/newTabPrefs.ts); missing = today's page. */
  newtab?: Partial<NewTabPrefs>;
  /** Your colours, key style and lines (src/browser/look.ts); missing = the theme's own. */
  look?: Partial<LookPrefs>;
}

export interface ReaderPrefs {
  /** Text size in px, 14–26. */
  size: number;
  width: "narrow" | "medium" | "wide";
  face: "serif" | "sans";
}
export const DEFAULT_READER: ReaderPrefs = { size: 18, width: "medium", face: "serif" };

export interface SidebarPrefs {
  /** 200–440 px, full mode only (drag the pane edge or use the slider). */
  width: number;
  /** Full list, or a narrow stack of icons. */
  mode: "full" | "stack";
  side: "left" | "right";
  /** Today / Earlier, by site, or one list. */
  group: "time" | "site" | "none";
  showChats: boolean;
  showMedia: boolean;
  showSpaces: boolean;
  /** Retired: the one left-pane layout is always on (kept so older settings still load). */
  home?: boolean;
}

export const DEFAULT_SIDEBAR: SidebarPrefs = { width: 272, mode: "full", side: "left", group: "time", showChats: true, showMedia: true, showSpaces: true, home: false };
export const SIDEBAR_WIDTH = { min: 200, max: 440 } as const;

export interface BrowserAi {
  enabled: boolean;
  agentInNewTabs: boolean;
  pageSummaries: boolean;
  askInAddressBar: boolean;
  transcripts: boolean;
  /** Which AI answers in Lens Browser: "" follows Lens Magic; else a row of "Use your AI"
   *  (src/browser/hookups.ts). */
  engine?: string;
  /** What a task on a page may do (Settings › AI › Tasks on pages); missing = DEFAULT_CAPS.
   *  Lens Core never lets a task do more (gating.rs `within`). */
  taskCaps?: Capabilities;
}

export const DEFAULT_APPEARANCE: Appearance = { scheme: "auto", accent: null, dither: 40, grain: 20, tabsLayout: "vertical", tabStyle: "dynamic", density: "comfortable", typeface: "lens", backdrop: "halo", theme: "lens", tabTint: false, sidebar: DEFAULT_SIDEBAR, reader: DEFAULT_READER, frame: "unified", newtabWidgets: true, tabRow: true };
export const DEFAULT_BROWSER_AI: BrowserAi = { enabled: true, agentInNewTabs: false, pageSummaries: true, askInAddressBar: true, transcripts: true };

export interface BrowserSettings {
  appearance?: Appearance;
  ai?: BrowserAi;
  archiveAfterDays?: number;
  downloadRules?: { ext: string; folder: string }[];
  sleepAfterMin: number;
  maxLiveTabs: number;
  searchUrl: string;
  blockTrackers: boolean;
  lensContextMenu: boolean;
  /** Magic snip: hold the right button on a page, then drag over anything (on by default). */
  magicHold?: boolean;
  /** Mini player: a playing video pops out when you switch tabs (on by default). */
  autoPip?: boolean;
  /** Site buttons on YouTube, X and Reddit (on by default), apart from the right-click menu. */
  siteButtons?: boolean;
  pageMarks?: boolean;
  defaultZoom: number;
  /** Zoom remembered per site (host → factor). */
  siteZoom?: Record<string, number>;
  /** Sites where "Lens blocks ads and trackers" is off. */
  blockingAllow?: string[];
  /** Fetch real site icons (once per site, from the site). */
  favicons?: boolean;
  /** The first-open setup was finished or skipped. */
  setupSeen?: boolean;
  /** "Send links from <app or site> to <space>". */
  linkRules?: LinkRule[];
  /** Search suggestions from the search engine as you type (off by default: what you type goes to that engine). */
  searchSuggest?: boolean;
  /** After closing the open tab: "beside" (the next tab, else the one before; default) or "recent"
   *  (the tab used last). A tab you just opened always goes back to where you were. */
  afterClose?: "beside" | "recent";
  /** Closing a pinned tab puts it back on its own page (default) or keeps the page it was on. */
  pinCloseResets?: boolean;
  // Settings panes (src-tauri/src/browser/prefs.rs). Missing in settings saved before they existed.
  /** Engine tracking prevention. "strict" also blocks most third-party cookies. */
  trackingLevel?: TrackingLevel;
  /** Send Do Not Track and Global Privacy Control. */
  doNotTrack?: boolean;
  /** Open http addresses over https (not local ones). */
  httpsFirst?: boolean;
  /** Check pages and downloads against the unsafe-site list. */
  safeBrowsing?: boolean;
  javascript?: boolean;
  savePasswords?: boolean;
  autofill?: boolean;
  /** "" = the Windows Downloads folder. */
  downloadFolder?: string;
  askWhereToSave?: boolean;
  /** Show the downloads pop-out for a moment when files are in. */
  downloadsOpenPanel?: boolean;
  /** File types that open by themselves once downloaded. */
  autoOpenTypes?: string[];
  startup?: StartupMode;
  startupPages?: string[];
  /** Address bar suggestions from history, bookmarks and open tabs. */
  suggestions?: boolean;
  pageAccess?: PageAccess;
  statusBar?: boolean;
  pinchZoom?: boolean;
  swipeNav?: boolean;
  /** Permission kind → "block" (missing = sites ask). */
  permissionDefaults?: Partial<Record<PermissionKind, "ask" | "block">>;
  /** Settings › Languages: learning words while you browse, and translating pages. */
  learn?: LearnPrefs;
  /** Settings › Profile › Google apps: Google tiles and recent Google files in the + list (googleApps.ts). Off by default. */
  googleApps?: GoogleAppsPrefs;
}

export type TrackingLevel = "off" | "basic" | "balanced" | "strict";
export type StartupMode = "continue" | "newtab" | "pages";
export interface PageAccess {
  focusRings: boolean;
  underlineLinks: boolean;
  calmMotion: boolean;
}

/** The defaults the Rust side uses for each settings-pane field (prefs.rs `BrowserPrefs::default`). */
/** A word saved from a page's card (Settings › Languages › Your words). */
export interface SavedWord {
  word: string;
  tr: string;
  lang: string;
  url: string;
  at: number;
}

/** Settings › Languages (src-tauri/src/browser/learn.rs, docs/plans/language-learning.md). */
export interface LearnPrefs {
  on: boolean;
  lang: string;
  level: 1 | 2 | 3;
  density: "few" | "some" | "lots";
  look: "underline" | "tint" | "plain";
  speak: boolean;
  skipSites: string[];
  known: string[];
  saved: SavedWord[];
  translate: "off" | "offer" | "always";
  to: string;
  layout: "replace" | "side";
  neverLangs: string[];
  engine: "auto" | "device" | "magic";
}

export const LEARN_DEFAULTS: LearnPrefs = {
  on: false, lang: "es", level: 1, density: "some", look: "underline", speak: true, skipSites: [], known: [], saved: [],
  translate: "offer", to: "", layout: "replace", neverLangs: [], engine: "auto",
};

export const PREF_DEFAULTS = {
  trackingLevel: "balanced" as TrackingLevel,
  doNotTrack: true,
  httpsFirst: false,
  safeBrowsing: true,
  javascript: true,
  savePasswords: true,
  autofill: true,
  downloadFolder: "",
  askWhereToSave: false,
  downloadsOpenPanel: true,
  autoOpenTypes: [] as string[],
  startup: "continue" as StartupMode,
  startupPages: [] as string[],
  suggestions: true,
  pageAccess: { focusRings: false, underlineLinks: false, calmMotion: false } as PageAccess,
  statusBar: true,
  pinchZoom: true,
  swipeNav: true,
  learn: LEARN_DEFAULTS,
  googleApps: DEFAULT_GOOGLE_PREFS,
};

/** A setting's value, or its default when the saved settings predate it. */
export function pref<K extends keyof typeof PREF_DEFAULTS>(s: BrowserSettings, k: K): (typeof PREF_DEFAULTS)[K] {
  const v = (s as unknown as Record<string, unknown>)[k];
  return (v === undefined || v === null ? PREF_DEFAULTS[k] : v) as (typeof PREF_DEFAULTS)[K];
}

/** What "Clear browsing data" clears. */
export interface ClearKinds {
  history?: boolean;
  cookies?: boolean;
  cache?: boolean;
  downloads?: boolean;
  passwords?: boolean;
  autofill?: boolean;
  permissions?: boolean;
}

export interface LinkRule {
  id: string;
  when: "domain" | "contains" | "app";
  value: string;
  spaceId: string;
}

/** Two tabs side by side; `left` takes `ratio` of the width. */
export interface Split {
  left: string;
  right: string;
  ratio: number;
  /** The third and fourth tabs of a split (up to four on one page). */
  more?: string[];
}

export interface BrowserState {
  version: number;
  spaces: Space[];
  folders: Folder[];
  tabs: Tab[];
  activeSpace: string;
  activeTab?: string | null;
  bookmarks: Bookmark[];
  settings: BrowserSettings;
  nextId: number;
  /** Recently closed tabs, newest last (Ctrl+Shift+T reopens the last). */
  closed?: { tab: Tab; closedMs: number }[];
  /** Site permissions answered "on this site" or "Block". */
  sitePermissions?: SitePermissions;
  /** Split views (two tabs side by side). */
  splits?: Split[];
}

export interface Download {
  id: number;
  url: string;
  path?: string | null;
  state: "downloading" | "done" | "failed";
  startedMs: number;
  /** 0–1 while Lens knows how far along it is (video saves through yt-dlp). */
  progress?: number | null;
  /** Why it failed, when the tool said. */
  error?: string | null;
  /** Bytes so far, and in all when the site said. */
  received?: number;
  total?: number | null;
  /** Bytes a second while it runs. */
  speed?: number | null;
  /** Waiting to be resumed (`state` stays "downloading"). */
  paused?: boolean;
  /** Pause works on it (not on a video or a saved link, which Lens fetches itself). */
  pausable?: boolean;
  /** You stopped it (`state` is "failed"). */
  canceled?: boolean;
  /** It stopped by itself and can carry on from where it was. */
  resumable?: boolean;
  openWhenDone?: boolean;
  /** Lens fetched it itself: "link" or "video"; "" when the engine did. */
  by?: string;
  endedMs?: number | null;
}

/** Where a frame pop-out shows through the page, in the frame's own pixels; `r` rounds its corners. */
export interface Hole { x: number; y: number; w: number; h: number; r: number }

export interface BrowserView {
  state: BrowserState;
  bookmarked: boolean;
  live: string[];
  downloads: Download[];
  unlocked?: string[];
  glance?: string | null;
  /** The tab playing in the mini player (Lens popped its video out when you switched tabs). */
  pip?: string | null;
}

export interface HistoryEntry {
  url: string;
  title: string;
  lastVisitMs: number;
  visits: number;
}

/** What the page agent reports about an element (src-tauri/src/browser/gating.rs `Target`). */
export interface Target {
  tag: string;
  role: string;
  inputType: string;
  name: string;
  label: string;
  text: string;
  autocomplete: string;
  href: string;
  inForm: boolean;
  formHasPassword: boolean;
  formHasCard: boolean;
  isCaptcha: boolean;
}

export interface PageElement extends Target {
  ref: number;
  rect: [number, number, number, number];
}

export interface PageSnapshot {
  url: string;
  title: string;
  lang: string;
  text: string;
  elements: PageElement[];
  notes: string[];
  hasPasswordField: boolean;
  captcha: boolean;
  scrollY: number;
}

export interface ElementDescription {
  ok: boolean;
  msg?: string;
  target: Target;
  rect: [number, number, number, number];
  dpr: number;
  look: { bg: string; fg: string; radius: string; font: string; weight: string };
  context: string;
  fields: { label: string; value: string }[];
  notes: string[];
  host: string;
  title: string;
  at: number;
}

export type PageAction =
  | { do: "read_page" }
  | { do: "scroll"; dy: number }
  | { do: "click"; target: Partial<Target> }
  | { do: "type"; target: Partial<Target>; text: string }
  | { do: "select"; target: Partial<Target>; value: string }
  | { do: "submit"; target: Partial<Target> }
  | { do: "navigate"; url: string }
  | { do: "search"; query: string };

export type Risk = "auto" | "ask_first" | "blocked";
export type Category =
  | "read" | "scroll" | "navigate" | "search" | "type" | "click" | "submit"
  | "booking" | "send" | "delete" | "purchase" | "login" | "secret" | "captcha";

export interface Decision {
  risk: Risk;
  category: Category;
  reason: string;
}

export interface Capabilities {
  readPage: boolean;
  search: boolean;
  navigate: boolean;
  fillForms: boolean;
  submit: boolean;
  /** Off (blocked) by default; switching on needs a hold, and the agent still asks first. */
  payments: boolean;
}

export const DEFAULT_CAPS: Capabilities = { readPage: true, search: true, navigate: true, fillForms: true, submit: true, payments: false };

/** What every task starts with: Settings › AI › Tasks on pages, or the defaults. */
export const taskCapsOf = (ai?: Partial<BrowserAi> | null): Capabilities => ({ ...DEFAULT_CAPS, ...(ai?.taskCaps ?? {}) });

export interface ActResult {
  decision: Decision;
  ran: boolean;
  needsOk: boolean;
  message: string;
  /** Why the agent-safety gate made the step wait or refused it. */
  safety?: { code: string; severity: string; detail: string }[];
  /** With `needsOk`: the one-time token for this exact step. Send it back once the person approves. */
  approvalToken?: string;
  /** With `needsOk` after an approval that didn't count: missing | unknown | expired | mismatch. */
  approvalRefused?: string;
}

export interface MenuEvent {
  action: string;
  selection: string;
  linkUrl: string;
  imageUrl: string;
  hasVideo: boolean;
  isYouTube: boolean;
  url: string;
  title: string;
  videoTime: number | null;
  at: number;
  /** Site buttons' "Copy post": whether the page already put it on the clipboard. */
  copied?: boolean;
}

export const EVT_BROWSER_STATE = "lens://browser/state";
export const EVT_BROWSER_DOWNLOADS = "lens://browser/downloads";
/** The window was asked to close with files still coming in; carries how many. */
export const EVT_BROWSER_LEAVING = "lens://browser/downloads-leaving";
/** A page on screen has gone (its renderer or the browser process ended): `{ tab }`. */
/** A shortcut pressed while a page has focus, caught before the page saw it: `{ tab, key }`. */
export const EVT_BROWSER_KEY = "lens://browser/key";
export const EVT_BROWSER_TAB_CRASHED = "lens://browser/tab-crashed";
export const EVT_BROWSER_PERMISSION = "lens://browser/permission";
export const EVT_BROWSER_PERMISSION_DONE = "lens://browser/permission-done";

/** A site permission Lens asks about (see browser/permissions.rs). */
export type PermissionKind = "camera" | "microphone" | "location" | "notifications" | "clipboard" | "downloads";
export const PERMISSION_KINDS: PermissionKind[] = ["camera", "microphone", "location", "notifications", "clipboard", "downloads"];
/** Remembered answers: origin → kind → allowed. */
export type SitePermissions = Record<string, Partial<Record<PermissionKind, boolean>>>;
export interface PermissionAsk {
  id: number;
  tab: string;
  origin: string;
  kind: PermissionKind;
}
export type PermissionAnswer = "once" | "site" | "block";
export const permissionAnswer = (id: number, answer: PermissionAnswer) => invoke<void>("browser_permission_answer", { id, answer });
export const permissionsWaiting = () => invoke<PermissionAsk[]>("browser_permissions_waiting");
export const permissionsList = () => invoke<SitePermissions>("browser_permissions_list");
/** A site with no working secure connection, waiting on the bar (see browser/secure.rs). */
export const EVT_BROWSER_INSECURE = "lens://browser/insecure";
export interface InsecureOffer {
  tab: string;
  host: string;
  url: string;
}
export const insecureWaiting = () => invoke<InsecureOffer[]>("browser_insecure_waiting");
export const insecureAnswer = (tab: string, open: boolean) => invoke<void>("browser_insecure_answer", { tab, open });
export const permissionForget = (origin: string, kind: PermissionKind | null) => invoke<SitePermissions>("browser_permission_forget", { origin, kind });

export const browserOpen = (url?: string) => invoke<BrowserView>("browser_open", { url: url ?? null });
export const browserState = () => invoke<BrowserView>("browser_state");
export const setViewport = (x: number, y: number, w: number, h: number) => invoke<void>("browser_set_viewport", { x, y, w, h });
/** Shows a pop-out through the page while the page stays live. Empty: the page is whole again. */
export const setHoles = (holes: Hole[]) => invoke<void>("browser_set_holes", { holes });
export const setOverlay = (on: boolean) => invoke<void>("browser_set_overlay", { on });
export const navigate = (input: string, newTab = false) =>
  invoke<{ view: BrowserView | null; ask: string | null }>("browser_navigate", { input, newTab });
export const tabActivate = (id: string) => invoke<BrowserView>("browser_tab_activate", { id });
export const tabClose = (id: string) => invoke<BrowserView>("browser_tab_close", { id });
export const tabMove = (id: string, index: number, folder: string | null) => invoke<BrowserView>("browser_tab_move", { id, index, folder });
export const tabPin = (id: string, on: boolean) => invoke<BrowserView>("browser_tab_pin", { id, on });
export const tabMute = (id: string, on: boolean) => invoke<BrowserView>("browser_tab_mute", { id, on });
export const tabSleep = (id: string) => invoke<BrowserView>("browser_tab_sleep", { id });
export const tabDuplicate = (id: string) => invoke<BrowserView>("browser_tab_duplicate", { id });
// Tab tools (docs/plans/tab-tools.md).
/** Rename tab; an empty name (or null) shows the page's own title again. */
export const tabRename = (id: string, name: string | null) => invoke<BrowserView>("browser_tab_rename", { id, name });
/** Reloads one tab; false when it's asleep (it stays asleep). */
export const tabReload = (id: string) => invoke<boolean>("browser_tab_reload", { id });
/** The tab's volume, 0–300 %. */
export const tabVolume = (id: string, volume: number) => invoke<BrowserView>("browser_tab_volume", { id, volume });
export const tabsToSpace = (ids: string[], space: string) => invoke<BrowserView>("browser_tabs_to_space", { ids, space });
/** Bookmarks the tabs' pages; resolves to how many were new. */
export const tabsBookmark = (ids: string[]) => invoke<number>("browser_tabs_bookmark", { ids });
/** "Save as a folder and close": a new folder of archived tabs, in one step. */
export const tabsSaveFolder = (ids: string[], name: string) => invoke<{ view: BrowserView; folder: string; saved: number }>("browser_tabs_save_folder", { ids, name });
/** Brings a saved folder's tabs back into the pane, asleep. */
export const folderReopen = (id: string) => invoke<BrowserView>("browser_folder_reopen", { id });
/** Read aloud's page side (src-tauri/src/browser/page_agent.js readPrep / readMark / readClear). */
export const readAloudPage = <T = unknown>(op: "readPrep" | "readMark" | "readClear", o: { tab?: string; block?: number; start?: number; end?: number } = {}) =>
  invoke<T>("browser_read_aloud", { op, tab: o.tab ?? null, block: o.block ?? null, start: o.start ?? null, end: o.end ?? null });
export const historyNav = (action: "back" | "forward" | "reload" | "hardReload" | "devtools" | "stop") => invoke<void>("browser_history_nav", { action });
export const setZoom = (zoom: number) => invoke<number>("browser_zoom", { zoom });
/** Find in page: `index` is 1-based (0 with no match); `capped` when there were more than 1000. */
export interface FindResult { found: boolean; total: number; index?: number; capped?: boolean }
/** Refines the highlights for `text`, or with `step` moves to the next (`back`: previous) match. */
export const findInPage = (text: string, o: { back?: boolean; step?: boolean; matchCase?: boolean } = {}) =>
  invoke<FindResult>("browser_find", { text, back: !!o.back, step: !!o.step, matchCase: !!o.matchCase, clear: null, select: null });
/** Closes find: the highlights go, and the current match stays selected (Ctrl+C copies it). */
export const findClear = () => invoke<FindResult>("browser_find", { text: "", back: false, step: null, matchCase: null, clear: true, select: true });
/** Ctrl+P from the frame: the open page prints. */
export const printPage = () => invoke<null>("browser_print");
export const spaceAdd = (name: string) => invoke<BrowserView>("browser_space_add", { name });
export const spaceRemove = (id: string) => invoke<BrowserView>("browser_space_remove", { id });
export const spaceSwitch = (id: string) => invoke<BrowserView>("browser_space_switch", { id });
/** Settings › Profile: rename a space and set its colour (#rrggbb, or null for none). */
export const spaceSet = (id: string, name: string, color: string | null) => invoke<BrowserView>("browser_space_set", { id, name, color });
export const folderAdd = (space: string, name: string) => invoke<BrowserView>("browser_folder_add", { space, name });
export const folderRemove = (id: string) => invoke<BrowserView>("browser_folder_remove", { id });
export const folderToggle = (id: string) => invoke<BrowserView>("browser_folder_toggle", { id });
export const bookmarkToggle = () => invoke<boolean>("browser_bookmark_toggle");
export const historySearch = (query: string, limit = 20) => invoke<HistoryEntry[]>("browser_history_search", { query, limit });
export const historyClear = (sinceMs: number) => invoke<void>("browser_history_clear", { sinceMs });
export const historyRemove = (url: string) => invoke<void>("browser_history_remove", { url });
/** Search suggestions from the person's engine; empty unless they turned them on (`searchSuggest`). */
export const searchSuggest = (query: string) => invoke<string[]>("browser_search_suggest", { query });
/** Clears finished downloads from the list (files stay). With `id`, removes only that one. */
export const downloadsClear = (id?: number) => invoke<Download[]>("browser_downloads_clear", { id: id ?? null });
export const downloadControl = (id: number, act: "pause" | "resume" | "cancel") => invoke<void>("browser_download_control", { id, act });
/** Opens a finished download; on a running one, turns Open when done on or off. */
export const downloadOpen = (id: number) => invoke<void>("browser_download_open", { id });
/** Hands a finished file to Windows' own drag, while the button is held. */
export const downloadDrag = (id: number) => invoke<void>("browser_download_drag", { id });
/** Finished downloads whose file was moved or deleted since. */
export const downloadsMissing = () => invoke<number[]>("browser_downloads_missing");
export const downloadsFolder = () => invoke<void>("browser_downloads_folder");
/** Closes the window although files are still coming in. */
export const leaveDownloads = () => invoke<void>("browser_leave_downloads");
/** Saves a whole copy of the settings. Only for setup's Done; everything else sends its change with `settingsPatch`. */
export const settingsSet = (settings: BrowserSettings) => invoke<BrowserView>("browser_settings_set", { settings });
/** Saves only the fields in `patch`, merged into the current settings (src/browser/settingsSave.ts). */
export const settingsPatch = (patch: Record<string, unknown>) => invoke<BrowserView>("browser_settings_patch", { patch });
export const settingsReset = () => invoke<BrowserView>("browser_settings_reset");
/** Clears browsing data since `sinceMs` (0 = all time); resolves to how many spaces had engine data cleared. */
export const clearData = (kinds: ClearKinds, sinceMs: number) => invoke<number>("browser_clear_data", { kinds, sinceMs });
export const pickFolder = (start?: string) => invoke<string | null>("browser_pick_folder", { start: start ?? null });
// Saved sign-ins (src-tauri/src/browser/passwords.rs). Only user names and counts ever come back:
// a password goes from Lens's sealed store straight into the page it belongs to.
export interface PasswordsImported { source: string; added: number; updated: number; skipped: number; total: number; sites: number }
export interface PasswordsSummary { total: number; sites: number; file: string }
/** Windows' Open box for a passwords file (.csv). The path, or null when cancelled. */
export const passwordsPick = () => invoke<string | null>("browser_passwords_pick");
export const passwordsImport = (path: string) => invoke<PasswordsImported>("browser_passwords_import", { path });
/** Counts in a picked file before anything is saved (setup shows them; Done saves). */
export const passwordsPreview = (path: string) => invoke<PasswordsImported>("browser_passwords_preview", { path });
export const passwordsSummary = () => invoke<PasswordsSummary>("browser_passwords_summary");
/** Opens that browser on its own "save passwords as a file" page (src-tauri/src/browser/bring.rs). False: its program wasn't found. */
export const passwordsOpenExport = (browser: string) => invoke<boolean>("browser_passwords_open_export", { browser });
/** The newest passwords file saved to Downloads, Documents or the Desktop since `sinceMs`, or null. */
export const passwordsWatch = (sinceMs: number) => invoke<string | null>("browser_passwords_watch", { sinceMs });
/** Deletes a passwords file Lens was given in this run (anyone who opens it can read the passwords). */
export const passwordsRemoveFile = (path: string) => invoke<void>("browser_passwords_remove_file", { path });
/** User names saved for the open page's site. */
export const passwordsFor = () => invoke<string[]>("browser_passwords_for");
/** Fills a saved sign-in into the open page: "filled", "user" (a user name step) or "none". */
export const passwordsFill = (username: string) => invoke<"filled" | "user" | "none">("browser_passwords_fill", { username });
export const passwordsRemove = (username: string) => invoke<number>("browser_passwords_remove", { username });
export const passwordsClear = () => invoke<void>("browser_passwords_clear");
export const browserAbout = () => invoke<{ version: string; engine?: string | null }>("browser_about");
export interface BrowserAccount { name: string; initials: string; picture?: string | null }
/** The Windows account's name and picture, for the profile row. */
export const browserAccount = () => invoke<BrowserAccount>("browser_account");
/** A still of the open page (PNG data URL) for the pane's hover preview; null with no page. */
export const pageStill = () => invoke<string | null>("browser_page_still");
/** A tab's address when Lens may hand it to an outside AI app (Claude Code): null for banking
 *  pages, private Spaces and locked Spaces. Lens decides (MemoryPolicy::may_share). */
export const shareableUrl = (tab: string) => invoke<string | null>("browser_shareable_url", { tab });
export const pageRead = <T = PageSnapshot>(op: "snapshot" | "readable" | "status", tab?: string) => invoke<T>("browser_page", { op, tab: tab ?? null });
/** The page's own print dialog (the command palette's Print; Ctrl+P inside the page does the same). */
export const pagePrint = () => invoke<boolean>("browser_page", { op: "print", tab: null });
export const pageEvents = () => invoke<MenuEvent[]>("browser_events");
/** Language learning: a translation for the page that asked, or "translate" / "original". */
export const learnSend = (p: { tab?: string | null; reply?: unknown; act?: "translate" | "original" }) =>
  invoke<void>("browser_learn", { tab: p.tab ?? null, reply: p.reply ?? null, act: p.act ?? null });
export const agentCheck = (action: PageAction, caps?: Capabilities, url?: string) =>
  invoke<Decision>("browser_agent_check", { action, caps: caps ?? null, url: url ?? null });
export const agentDescribe = (element: number, tab?: string) => invoke<ElementDescription>("browser_agent_describe", { element, tab: tab ?? null });
/** The request `browser_agent_act` takes. There is no "approved" flag: a step that needs your OK
 *  runs only when the token Lens Core issued for that exact step comes back with it. */
export function actRequest(req: { tab?: string; element?: number; action: PageAction; caps?: Capabilities; approvalToken?: string | null }) {
  return { tab: req.tab ?? null, element: req.element ?? null, action: req.action, caps: req.caps ?? null, approvalToken: req.approvalToken || null };
}
export const agentAct = (req: Parameters<typeof actRequest>[0]) => invoke<ActResult>("browser_agent_act", { req: actRequest(req) });
export const untrusted = (url: string, text: string) => invoke<string>("browser_untrusted", { url, text });
export const captions = (lang?: string, tab?: string) => invoke<CaptionReply>("browser_captions", { lang: lang ?? null, tab: tab ?? null });
export const seek = (seconds: number) => invoke<void>("browser_seek", { seconds });
/** Pops the playing video out: the open page's, or `tab`'s when another tab is the one playing. */
export const pip = (tab?: string) => invoke<boolean>("browser_pip", { tab: tab ?? null });
/** Magic snip: hand the area (page CSS px) to Snip. "capture" returns the picture; "studio" and
 *  "record" open Snip's own studio or stop bar. */
export const magicCapture = (rect: { x: number; y: number; w: number; h: number }, dpr: number, action: "studio" | "record" | "capture") =>
  invoke<import("../snip/api").SnipInfo | null>("browser_magic_capture", { rect, dpr, action });
export const downloadReveal = (id: number) => invoke<void>("browser_download_reveal", { id });
/** Saves text files ([ext, text] pairs: txt, srt or md) into Downloads and lists them there. */
export const saveTexts = (stem: string, url: string, files: [string, string][]) => invoke<string[]>("browser_save_texts", { stem, url, files });
/** Site studio's .zip (base64) into Downloads as `<stem>.zip`; only from the person's press. Returns the path. */
export const saveSiteZip = (stem: string, b64: string) => invoke<string>("browser_save_site_zip", { stem, b64 });
/** Saves the open page's (or a post's) video into Downloads with yt-dlp. Progress comes with the downloads event. */
export const mediaDownload = (url: string) => invoke<number>("browser_media_download", { url });

export interface CaptionReply {
  done: boolean;
  error?: "no_captions" | "not_youtube" | "bad_track" | "captions_blocked" | "ad_playing" | string;
  video?: { id: string; title: string; author: string; seconds: number } | null;
  track?: { lang: string; name: string; auto: boolean };
  tracks?: { lang: string; name: string; auto: boolean }[];
  body?: string;
}

// ---- Import ("Bring everything with you") ----
export type Engine = "chromium" | "firefox" | "arc";
export interface ImportProfile { id: string; label: string }
export interface ImportSource { browser: string; label: string; engine: Engine; profiles: ImportProfile[] }
export interface ImportKinds { bookmarks: boolean; history: boolean; tabs: boolean; spaces: boolean }
export interface ImportCounts { bookmarks: number; history: number; openTabs: number; pinnedTabs: number; spaces: number; folders?: number; splits?: number; rules?: number; notes: string[] }
export interface ImportApplied { bookmarks: number; history: number; tabs: number; spaces: number; rules?: number }
export interface ImportProgress { browser: string; step: "bookmarks" | "history" | "tabs" | "spaces" | "done"; state: "running" | "done" | "skipped" | "failed"; count: number; note?: string | null }
export const EVT_BROWSER_IMPORT = "lens://browser/import";
export const importDetect = () => invoke<ImportSource[]>("browser_import_detect");
export const importPreview = (browser: string, profile: string, kinds: ImportKinds) => invoke<ImportCounts>("browser_import_preview", { browser, profile, kinds });
export interface ImportItem { url: string; title: string; folder: string; pinned: boolean }
/** What the other browser was set to: its search engine (as a Lens search address when usable) and home page. */
export interface ImportDefaults { searchName?: string | null; searchUrl?: string | null; homepage?: string | null }
export interface ImportItems { bookmarks: ImportItem[]; tabs: ImportItem[]; truncated: boolean; defaults: ImportDefaults }
/** One past import: what it added, so it can be removed in one step. */
export interface ImportReceipt { id: string; label: string; atMs: number; bookmarks: number; tabs: number; spaces: number; history: number; searchChanged: boolean }
export const importItems = (browser: string, profile: string) => invoke<ImportItems>("browser_import_items", { browser, profile });
/** `skip`: URLs of bookmarks and tabs left unticked. `adoptSearch`: also use that browser's search engine. */
export const importRun = (browser: string, profile: string, kinds: ImportKinds, skip: string[] = [], adoptSearch = false) =>
  invoke<ImportApplied>("browser_import_run", { browser, profile, kinds, skip, adoptSearch });
export const importReceipts = () => invoke<ImportReceipt[]>("browser_import_receipts");
export const importUndo = (id: string) => invoke<BrowserView>("browser_import_undo", { id });

// ---- Sessions, tidy, archive, bookmarks, glance, media, locks, notes ----
export interface ArchivedTab { id: string; url: string; title: string; archivedMs: number; space: string }
export const reopenClosed = () => invoke<BrowserView>("browser_reopen_closed");
export const tidy = () => invoke<{ duplicatesClosed: number; archived: number }>("browser_tidy");
export const archived = (query?: string) => invoke<ArchivedTab[]>("browser_archived", { query: query ?? null });
export const unarchive = (id: string) => invoke<BrowserView>("browser_unarchive", { id });
export const openBackground = (url: string) => invoke<BrowserView>("browser_open_background", { url });
export const bookmarkUpdate = (id: string, title?: string, folder?: string) => invoke<BrowserView>("browser_bookmark_update", { id, title: title ?? null, folder: folder ?? null });
export const bookmarkRemove = (id: string) => invoke<BrowserView>("browser_bookmark_remove", { id });
export const glance = (action: "open" | "close" | "promote" | "read", url?: string) => invoke<string | null>("browser_glance", { action, url: url ?? null });
export const media = (tab: string, action: "status" | "toggle") => invoke<{ ok: boolean; playing?: boolean; title?: string }>("browser_media", { tab, action });
export const spaceLock = (id: string, lock: boolean) => invoke<string>("browser_space_lock", { id, lock });
export const spaceUnlockForever = (id: string) => invoke<void>("browser_space_unlock_forever", { id });
export const notesGet = (url: string) => invoke<string>("browser_notes_get", { url });
export const notesSet = (url: string, text: string) => invoke<void>("browser_notes_set", { url, text });
export const focusPage = () => invoke<void>("browser_focus_page");

/** Rough memory saved by sleeping tabs (a WebView2 renderer for a typical page is ~60–120 MB). */
export const SLEEP_SAVING_MB = 80;

// ---- Split view, ads and trackers, favicons, privacy ----
export const split = (action: "with" | "add" | "leave" | "close" | "swap" | "ratio", o: { tab?: string; other?: string; ratio?: number } = {}) =>
  invoke<BrowserView>("browser_split", { action, tab: o.tab ?? null, other: o.other ?? null, ratio: o.ratio ?? null });
export interface Shield { on: boolean; site: string; allowed: boolean; blocked: number }
export const shield = (tab?: string) => invoke<Shield>("browser_shield", { tab: tab ?? null });
export const shieldAllow = (site: string, allow: boolean) => invoke<Shield>("browser_shield_allow", { site, allow });
export interface ListStatus { id: string; name: string; licence: string; home: string; fetchedMs: number; failedMs: number; bytes: number }
export interface BlockingStatus { on: boolean; rules: number; skipped: number; lists: ListStatus[]; updating: boolean }
export const blockingStatus = () => invoke<BlockingStatus>("browser_blocking_status");
export const blockingUpdate = () => invoke<BlockingStatus>("browser_blocking_update");
export const EVT_BROWSER_ICONS = "lens://browser/icons";
export const favicons = () => invoke<Record<string, string>>("browser_favicons");
export const faviconsClear = () => invoke<void>("browser_favicons_clear");
export interface SentRequest { purpose: "filter_list" | "favicon" | "search_suggest"; host: string; atMs: number; ok: boolean }
export const sentRequests = () => invoke<SentRequest[]>("browser_sent");
/** The colour the frame painted, so the next window opens in it (browser/boot_paint.rs). */
export const reportPaint = (page: string, tone: "light" | "dark") => invoke<void>("browser_paint", { page, tone });
export const linkRuleAdd = (when: LinkRule["when"], value: string, space: string) => invoke<BrowserView>("browser_link_rule_add", { when, value, space });
export const linkRuleRemove = (id: string) => invoke<BrowserView>("browser_link_rule_remove", { id });

/** Lens Browser as a Windows browser (src-tauri/src/browser/default_browser.rs). */
export interface DefaultBrowserStatus { registered: boolean; isDefault: boolean }
export const defaultBrowserStatus = () => invoke<DefaultBrowserStatus>("browser_default_status");
/** Registers Lens Browser with Windows and opens Default apps on it; the person picks it there. */
export const makeDefaultBrowser = () => invoke<DefaultBrowserStatus>("browser_make_default");
export const unregisterDefaultBrowser = () => invoke<string>("browser_unregister_default");
/** Fetch the real icons of pages not opened yet (bookmarks, pinned tiles); they arrive as icon events. */
export const faviconsFetch = (urls: string[]) => invoke<void>("browser_favicons_fetch", { urls });
