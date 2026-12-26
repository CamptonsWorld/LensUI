// Lens Browser setup (first open, re-run from Settings › Lens Magic › Lens Browser): what each step offers and
// what Done writes. Pure, tested in src/__tests__/browserSetup.test.ts.
//
// Rules (same as the Lens setup, src/setup/flow.ts):
//   * Nothing changes while you look around: choices live in a draft.
//   * Done writes the draft once (and runs the import you picked, which leaves an undo receipt).
//   * Skip, on any step, writes only "seen".
import type { Appearance, BrowserSettings } from "./api";
import { DEFAULT_APPEARANCE, DEFAULT_BROWSER_AI } from "./api";
import { validStyle, type TabStyle } from "./tabModes";
import { applyTheme, STOCK_THEMES } from "./themes";
import { GOOGLE_APPS, googlePrefs, turnOn } from "./googleApps";

// One decision per screen, full screen (2026-12-03, Campton: "less information at the start"):
// tabs and theme are separate steps, and the theme shows on the whole setup as it is picked.
// 2026-12-07, Campton: everything that shapes the look is offered here too (layout and its parts,
// pinned tabs, colours, keys and lines, backdrop, the new tab page), each behind "More" so the
// first choice on every screen stays the simple one.
export const STEPS = ["welcome", "import", "look", "theme", "newtab", "privacy", "ai", "done"] as const;
export type SetupStep = (typeof STEPS)[number];

/** Search engines, in alphabetical order: Lens doesn't recommend one. The setup shows each
 * engine's real icon once Lens has it (BrowserSetup EngineMark), never a letter tile. */
export const SEARCH_ENGINES: { id: string; url: string; name: string; note: string }[] = [
  { id: "bing", url: "https://www.bing.com/search?q={q}", name: "Bing", note: "Microsoft" },
  { id: "brave", url: "https://search.brave.com/search?q={q}", name: "Brave Search", note: "Own index, no profiling" },
  { id: "duckduckgo", url: "https://duckduckgo.com/?q={q}", name: "DuckDuckGo", note: "No search history kept" },
  { id: "ecosia", url: "https://www.ecosia.org/search?q={q}", name: "Ecosia", note: "Plants trees with ad income" },
  { id: "google", url: "https://www.google.com/search?q={q}", name: "Google", note: "Google account features" },
  { id: "startpage", url: "https://www.startpage.com/do/search?q={q}", name: "Startpage", note: "Google results, private" },
];

export type TabRowPlace = "below" | "above" | "off";

export interface SetupDraft {
  /** Import from this browser profile on Done (null: nothing). */
  importFrom: { browser: string; profile: string; label: string } | null;
  tabsLayout: "vertical" | "horizontal";
  tabStyle: TabStyle;
  /** With tabs in the sidebar: the thin row of tabs under or above the address bar, or none. */
  tabRow: TabRowPlace;
  blockTrackers: boolean;
  searchUrl: string;
  aiEnabled: boolean;
  /** A stock theme (src/browser/themes.ts). */
  theme: string;
  /** A passwords file picked on the import step (Chrome, Edge, Firefox, Bitwarden, 1Password…),
   *  sealed into Lens on Done. Only its path and name: the file is read by the backend. */
  /** `remove`: delete the file once the passwords are sealed in Lens (on unless unticked). */
  passwordsFile: { path: string; name: string; remove?: boolean } | null;
  /** Google apps in the + list (googleApps.ts), offered beside the import because it's about the
   *  accounts you bring along. Off unless you turn it on. */
  googleApps: boolean;
  /** The rest of the look picked under "More": layout parts, pinned tabs, sidebar shape, density,
   *  colours/keys/lines, backdrop and the new tab page. Written on Done, over the theme. */
  extra: Partial<Pick<Appearance, LookField>>;
}

/** Appearance fields setup can set beyond tabs and theme. */
export const LOOK_FIELDS = ["layout", "sidebar", "density", "look", "backdrop", "newtab", "newtabWidgets"] as const;
type LookField = (typeof LOOK_FIELDS)[number];
/** Fields a theme sets that a later pick of your own wins over until the theme changes again. */
export const THEME_OWNED: LookField[] = ["backdrop"];

export function initialDraft(s: BrowserSettings): SetupDraft {
  const a = { ...DEFAULT_APPEARANCE, ...(s.appearance ?? {}) };
  return {
    importFrom: null,
    tabsLayout: a.tabsLayout === "horizontal" ? "horizontal" : "vertical",
    tabStyle: validStyle(a.tabStyle),
    tabRow: a.tabRow === false ? "off" : a.tabRowAbove ? "above" : "below",
    blockTrackers: s.blockTrackers,
    searchUrl: s.searchUrl,
    aiEnabled: { ...DEFAULT_BROWSER_AI, ...(s.ai ?? {}) }.enabled,
    theme: a.theme && STOCK_THEMES.some((t) => t.id === a.theme) ? a.theme : "lens",
    passwordsFile: null,
    googleApps: !!s.googleApps?.on,
    extra: {},
  };
}

/** The whole look the draft describes: what you had, the picked theme, your own picks, the tabs. */
export function draftAppearance(s: BrowserSettings, d: SetupDraft): Appearance {
  const base = { ...DEFAULT_APPEARANCE, ...(s.appearance ?? {}) };
  const themed = d.theme !== (s.appearance?.theme ?? "lens") ? applyTheme(base, d.theme) : base;
  return { ...themed, ...(d.extra ?? {}), tabsLayout: d.tabsLayout, tabStyle: d.tabStyle, tabRow: d.tabRow !== "off", tabRowAbove: d.tabRow === "above" };
}

/** A look edited with the Make it yours controls, back into the draft (tabs included, since a
 *  layout preset sets them). */
export function draftFrom(d: SetupDraft, a: Appearance): SetupDraft {
  const extra: SetupDraft["extra"] = {};
  for (const k of LOOK_FIELDS) (extra as Record<string, unknown>)[k] = a[k];
  return {
    ...d,
    extra,
    tabsLayout: a.tabsLayout === "horizontal" ? "horizontal" : "vertical",
    tabStyle: validStyle(a.tabStyle),
    tabRow: a.tabRow === false ? "off" : a.tabRowAbove ? "above" : "below",
  };
}

/** A new theme: its own backdrop comes back, the rest of your picks stay. */
export function withTheme(d: SetupDraft, theme: string): SetupDraft {
  const extra = { ...(d.extra ?? {}) };
  for (const k of THEME_OWNED) delete extra[k];
  return { ...d, theme, extra };
}

/** The settings Done writes: the draft's choices, marked seen. Everything else is kept. */
export function applyDraft(s: BrowserSettings, d: SetupDraft): BrowserSettings {
  // A theme only rewrites its own fields, and only when the person picked a different one.
  const appearance = draftAppearance(s, d);
  const ai = { ...DEFAULT_BROWSER_AI, ...(s.ai ?? {}), enabled: d.aiEnabled };
  const searchUrl = SEARCH_ENGINES.some((e) => e.url === d.searchUrl) || d.searchUrl === s.searchUrl ? d.searchUrl : s.searchUrl;
  // Google apps change only when the switch on the import step changed; what you'd picked stays.
  const googleApps = !!d.googleApps === !!s.googleApps?.on ? s.googleApps : d.googleApps ? turnOn(s.googleApps) : { ...googlePrefs(s.googleApps), on: false };
  return { ...s, appearance, ai, blockTrackers: d.blockTrackers, searchUrl, setupSeen: true, ...(googleApps ? { googleApps } : {}) };
}

/** What setup shows while it is open: the current look with the picked theme, so colours change
 * the moment a theme is clicked. Tabs stay as they are behind the setup; Done writes both. */
export function previewAppearance(s: BrowserSettings, d: SetupDraft): Appearance {
  const a = { ...DEFAULT_APPEARANCE, ...(s.appearance ?? {}) };
  const themed = d.theme !== (s.appearance?.theme ?? "lens") ? applyTheme(a, d.theme) : a;
  // Colours, keys, lines and backdrop show at once too; tabs and layout wait for Done.
  const { look, backdrop } = d.extra ?? {};
  return { ...themed, ...(look ? { look } : {}), ...(backdrop ? { backdrop } : {}) };
}

/** Skip: only "seen" changes. */
export function skipSettings(s: BrowserSettings): BrowserSettings {
  return { ...s, setupSeen: true };
}

/** One line per choice for the Done step, in plain words. */
export function summary(d: SetupDraft, original: BrowserSettings): string[] {
  const engine = SEARCH_ENGINES.find((e) => e.url === d.searchUrl)?.name ?? "your current search engine";
  const style = d.tabsLayout === "vertical" ? (d.tabRow === "off" ? "Tabs in the sidebar" : `Tabs in the sidebar and a row ${d.tabRow === "above" ? "above" : "under"} the address bar`) : `Tabs on top, ${d.tabStyle} style`;
  return [
    d.importFrom ? `Bring over bookmarks, history and tabs from ${d.importFrom.label} (you can remove the import in one step)` : "Nothing imported",
    ...(d.passwordsFile ? [`Bring over your passwords from ${d.passwordsFile.name}, locked to your Windows account`] : []),
    ...(d.googleApps ? [`Google apps in the + list: ${googlePrefs(turnOn(original.googleApps)).apps.map((id) => GOOGLE_APPS.find((a) => a.id === id)!.name).join(", ")}`] : []),
    style,
    `${STOCK_THEMES.find((t) => t.id === d.theme)?.label ?? "Lens"} theme`,
    ...(Object.keys(d.extra ?? {}).length ? ["Your layout, colours and new tab as you set them"] : []),
    d.blockTrackers ? "Lens blocks ads and trackers" : "Ads and trackers are not blocked",
    `Search with ${engine}${d.searchUrl === original.searchUrl ? " (unchanged)" : ""}`,
    d.aiEnabled ? "AI panel on: ask about any page, or hand Lens a task" : "AI off: no AI features in Lens Browser",
  ];
}

/** Next/previous step, clamped. */
export function stepAfter(step: SetupStep, dir: 1 | -1): SetupStep {
  const i = STEPS.indexOf(step) + dir;
  return STEPS[Math.max(0, Math.min(STEPS.length - 1, i))];
}

/** What Lens Browser sends on its own (shown on the privacy step and in Settings). */
/** Where each app saves its passwords file. Shown on the import step and in Settings › Import. */
export const PASSWORD_EXPORTS: { app: string; where: string }[] = [
  { app: "Chrome", where: "Settings › Passwords and autofill › Google Password Manager › Settings › Download file" },
  { app: "Edge", where: "Settings › Passwords › the ⋯ menu › Export passwords" },
  { app: "Firefox", where: "Passwords › the ⋯ menu › Export passwords" },
  { app: "Safari", where: "File › Export › Passwords" },
  { app: "Bitwarden, 1Password, LastPass, Proton Pass, Dashlane", where: "Export your vault as a .csv file" },
];

export const SENDS: { what: string; to: string; when: string }[] = [
  { what: "Ad and tracker lists (EasyList, EasyPrivacy)", to: "easylist.to", when: "Once a week, only while blocking is on" },
  { what: "Site icons", to: "the site you visited", when: "Once per site, refreshed monthly; off with Site icons" },
  { what: "Unsafe-site check (the address of a page or download)", to: "Microsoft", when: "When you open one; off with Warn about unsafe sites and downloads" },
  { what: "Update check", to: "github.com (Lens releases)", when: "As set in Settings › About; same as the rest of Lens" },
];

/** What is new in Lens Browser, for the welcome (one line each, in plain words). */
export const NOVEL: { id: string; title: string; line: string }[] = [
  { id: "ai", title: "Ask about any page", line: "Get the short version, compare tabs, or hand Lens a task. Bookings and payments wait for you." },
  { id: "magic", title: "Magic right-click", line: "Right-click anything, on a page or your desktop, to explain, translate or save it." },
  { id: "brain", title: "Context that keeps up", line: "Add pages, files and notes to Lens's context, so answers fit what you're doing." },
  { id: "agents", title: "Bring your own agents", line: "Claude Code, Codex or a local model can drive Lens through MCP, with approvals." },
  { id: "colour", title: "Make it yours", line: "Stock themes, your own accent, backdrops, tab colours, density and type." },
];

/** The tour: one slide per idea, each with what to try. */
export const TOUR: { id: string; title: string; body: string; tries: string[] }[] = [
  { id: "ai", title: "Ask the page", body: "Press Ctrl+Shift+L, or start the address bar with \"ask\". Lens reads the page you're on and answers in the sidebar.", tries: ["Summarise a long article in five lines", "Ask a question the page doesn't answer directly", "Let it fill a form, then approve before it submits"] },
  { id: "magic", title: "Magic right-click", body: "Right-click a word, an image or a link to explain, translate, rewrite or keep it on your Shelf. The same menu works on files in Explorer.", tries: ["Right-click a sentence and pick Explain", "Right-click an image and save it to your Shelf"] },
  { id: "brain", title: "Context and the living brain", body: "Add a page, a file or a note to Lens's context and answers take it into account, in the browser, in Command and on the desktop. You decide what goes in, and you can clear it any time.", tries: ["Right-click a page and pick Add to context", "Ask a question that needs two pages at once"] },
  { id: "agents", title: "Connect your own agents", body: "Lens speaks MCP. Point Claude Code, Codex or your own agent at Lens and it can open tabs, read pages and act, always through Lens's approval card.", tries: ["Lens Settings › Lens Magic › AI apps (MCP)", "Every agent action shows who asked and what it will do"] },
  { id: "colour", title: "Colour and themes", body: "Pick a stock theme or make your own: accent, light or dark, backdrop, dither and grain, tab colours by site, density and typeface.", tries: ["Open Make it yours from the address bar menu", "Turn on tab colours to tell sites apart at a glance"] },
];
