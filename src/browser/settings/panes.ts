// Lens Browser settings: the panes, in the order the list shows them, and the pure helpers the
// page uses (docs/plans/browser-settings.md). Unit-tested in src/__tests__/browserSettings.test.ts.
import type { BrowserSettings, ClearedSpaces, ClearKinds, PermissionKind, StartupMode, TrackingLevel } from "../api";

export type PaneId =
  | "you" | "look" | "import" | "search" | "privacy" | "sites" | "passwords" | "downloads"
  | "startup" | "tabs" | "access" | "languages" | "pages" | "extras" | "ai" | "system" | "reset" | "about";

export interface Pane {
  id: PaneId;
  label: string;
  /** Extra words people search with, beyond the row labels. */
  words: string;
}

export const PANES: Pane[] = [
  { id: "you", label: "Profile", words: "you profiles sign-ins accounts spaces setup sync colour name google apps docs sheets slides drive gmail" },
  { id: "look", label: "Appearance", words: "look make it yours follow lens more options your own your colours frame pages cards text quiet lines texture theme colour color colours dark light auto scheme accent tabs tab position vertical horizontal tab row tab style curved joined compact dynamic merged sidebar pane side left right icons only icon rail width group layout preset address in the pane frame corners gap pinned tabs window buttons title bar density comfortable font type typeface backdrop new tab clock note widgets most used lens mark dither grain buttons raised flat lines now playing chats foot your looks reset" },
  { id: "import", label: "Import", words: "bookmarks history tabs spaces passwords csv chrome edge arc firefox brave opera vivaldi safari bring move switch" },
  { id: "search", label: "Search", words: "search engine address bar suggestions google duckduckgo bing" },
  { id: "privacy", label: "Privacy", words: "trackers ads blocking cookies do not track gpc https secure safe browsing clear data history icons" },
  { id: "sites", label: "Site settings", words: "permissions camera microphone location notifications clipboard javascript zoom" },
  { id: "passwords", label: "Passwords and forms", words: "passwords autofill addresses forms save" },
  { id: "downloads", label: "Downloads", words: "download folder save location ask rules" },
  { id: "startup", label: "Start-up", words: "start open pages continue new tab launch" },
  { id: "tabs", label: "Tabs and memory", words: "sleep memory performance archive mini player picture links rules" },
  { id: "access", label: "Accessibility", words: "zoom text size focus outline underline links motion animation status pinch swipe touch" },
  { id: "languages", label: "Languages", words: "language learn learning translate translation foreign words vocabulary study spanish french german italian portuguese japanese korean chinese anki" },
  { id: "pages", label: "Lens on pages", words: "right-click menu magic snip hold buttons" },
  { id: "extras", label: "Extras", words: "extensions add-ons plugins ad blocker ublock picture in picture pip pop out mini player sponsorblock dislikes speed dark reader cookie banners bitwarden" },
  { id: "ai", label: "AI", words: "ai lens model summaries transcripts ask address bar agent new tabs claude chatgpt gemini local your own ai turn off tasks task can permissions submit book send pay buy payments passwords sign in ask first blocked" },
  { id: "system", label: "System", words: "default browser windows language spelling autocorrect typing" },
  { id: "reset", label: "Reset", words: "reset restore defaults" },
  { id: "about", label: "About", words: "version about update engine" },
];

/** The old three settings tabs open on their pane. */
export function paneFor(panel: string | null | undefined): PaneId {
  if (panel === "import") return "import";
  if (panel === "ai") return "ai";
  if (panel && PANES.some((p) => p.id === panel)) return panel as PaneId;
  return "look";
}

/** Lower-cased words of a query, so "Do not track" finds "do-not-track" rows too. */
export function queryWords(q: string): string[] {
  return q.toLowerCase().replace(/[-_]/g, " ").split(/\s+/).filter(Boolean);
}

/** Whether a row (its label, description and extra words) answers the search. Empty query: yes. */
export function matches(query: string, ...texts: (string | undefined)[]): boolean {
  const words = queryWords(query);
  if (!words.length) return true;
  const hay = texts.filter(Boolean).join(" ").toLowerCase().replace(/[-_]/g, " ");
  return words.every((w) => hay.includes(w));
}

export const ENGINES: [string, string][] = [
  ["https://duckduckgo.com/?q={q}", "DuckDuckGo"],
  ["https://www.google.com/search?q={q}", "Google"],
  ["https://www.bing.com/search?q={q}", "Bing"],
  ["https://search.brave.com/search?q={q}", "Brave Search"],
  ["https://www.startpage.com/do/search?q={q}", "Startpage"],
  ["https://www.ecosia.org/search?q={q}", "Ecosia"],
  ["https://kagi.com/search?q={q}", "Kagi"],
];

/**
 * A search address someone typed, as the `{q}` form Lens stores: `%s` (Chrome's way) and `{q}`
 * both mark the query. Null when it isn't a web address with a place for the query.
 */
export function customEngine(input: string): string | null {
  const t = input.trim().replace(/%s/g, "{q}");
  if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(t) || !t.includes("{q}") || /\s/.test(t)) return null;
  return t;
}

export const TRACKING: { id: TrackingLevel; label: string; sub: string }[] = [
  { id: "off", label: "Off", sub: "Sites see everything a normal browser shows them." },
  { id: "basic", label: "Basic", sub: "Blocks known harmful trackers. Sites work as they always do." },
  { id: "balanced", label: "Balanced", sub: "Blocks trackers from sites you haven't visited. Most sites work as usual." },
  { id: "strict", label: "Strict", sub: "Blocks most trackers and third-party cookies. A few sites may not work." },
];

export const STARTUP: { id: StartupMode; label: string }[] = [
  { id: "continue", label: "Where you left off" },
  { id: "newtab", label: "A new tab" },
  { id: "pages", label: "These pages" },
];

export const PERMISSION_LABELS: Record<PermissionKind, string> = {
  camera: "Camera",
  microphone: "Microphone",
  location: "Location",
  notifications: "Notifications",
  clipboard: "Read what you copied",
  downloads: "Several downloads at once",
};

/** Clear browsing data: time ranges, newest first. */
export const CLEAR_RANGES: { id: string; label: string; ms: number }[] = [
  { id: "hour", label: "Last hour", ms: 3600_000 },
  { id: "day", label: "Last 24 hours", ms: 86400_000 },
  { id: "week", label: "Last 7 days", ms: 7 * 86400_000 },
  { id: "month", label: "Last 4 weeks", ms: 28 * 86400_000 },
  { id: "all", label: "All time", ms: 0 },
];

/** Where a range starts (0 = the beginning). */
export function rangeStart(id: string, now = Date.now()): number {
  const r = CLEAR_RANGES.find((x) => x.id === id);
  return !r || r.ms === 0 ? 0 : Math.max(0, now - r.ms);
}

/** What Lens says after clearing. It names every space that still has its data, and what to do. */
export function clearedLine(r: ClearedSpaces, kinds: ClearKinds): string {
  const left = [...r.locked, ...r.missed];
  if (!left.length) return "Cleared.";
  // Lens's own lists (history, downloads, site answers) clear whatever the spaces do.
  const some = r.spaces > 0 || !!(kinds.history || kinds.downloads || kinds.permissions);
  const steps = [r.locked.length ? `unlock ${names(r.locked)}` : "", r.missed.length ? `open a tab in ${names(r.missed)}` : ""].filter(Boolean).join(", ");
  return `${some ? "Cleared, except in" : "Nothing was cleared in"} ${names(left)}. ${steps[0].toUpperCase()}${steps.slice(1)}, then clear again.`;
}

const names = (list: string[]) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`);

export const ZOOMS = [0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
export const SLEEP_AFTER = [0, 5, 15, 30, 60, 240];
export const AWAKE_AT_MOST = [2, 4, 6, 10, 20];
export const ARCHIVE_AFTER = [0, 1, 7, 14, 30, 90];

export function minutesLabel(m: number): string {
  return m === 0 ? "Never" : m < 60 ? `${m} min` : `${m / 60} h`;
}

export function daysLabel(d: number): string {
  return d === 0 ? "Never" : d === 1 ? "1 day" : `${d} days`;
}

/** A start-up page someone typed: a full web address, or null. */
export function startupUrl(input: string): string | null {
  const t = input.trim();
  if (!t || /\s/.test(t)) return null;
  const u = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  try {
    const p = new URL(u);
    return p.hostname.includes(".") || p.hostname === "localhost" ? p.toString() : null;
  } catch {
    return null;
  }
}

/** File types for a download rule: "pdf", ".PDF" and "*.pdf" are all "pdf". */
export function cleanExt(input: string): string | null {
  const e = input.trim().toLowerCase().replace(/^\*?\./, "");
  return /^[a-z0-9]{1,16}$/.test(e) ? e : null;
}

/** A patch that changes one setting, typed against BrowserSettings. */
export type Patch = Partial<BrowserSettings>;

/** Settings › Languages: what each choice is called (docs/plans/language-learning.md). */
export const LEARN_LANGS: [string, string][] = [
  ["es", "Spanish"], ["fr", "French"], ["de", "German"], ["it", "Italian"], ["pt", "Portuguese"], ["nl", "Dutch"],
  ["pl", "Polish"], ["tr", "Turkish"], ["ja", "Japanese"], ["ko", "Korean"], ["zh", "Chinese"],
];
export const TO_LANGS: [string, string][] = [["", "Your Windows language"], ["en", "English"], ...LEARN_LANGS];
export const LEARN_LEVELS: { id: "1" | "2" | "3"; label: string }[] = [
  { id: "1", label: "First words" }, { id: "2", label: "Everyday" }, { id: "3", label: "Stretch" },
];
export const LEARN_DENSITY: { id: "few" | "some" | "lots"; label: string }[] = [
  { id: "few", label: "A few" }, { id: "some", label: "Some" }, { id: "lots", label: "Lots" },
];
export const LEARN_LOOKS: { id: "underline" | "tint" | "plain"; label: string }[] = [
  { id: "underline", label: "Underline" }, { id: "tint", label: "Tint" }, { id: "plain", label: "Nothing" },
];
export const TRANSLATE_MODES: { id: "off" | "offer" | "always"; label: string }[] = [
  { id: "off", label: "Never" }, { id: "offer", label: "Offer" }, { id: "always", label: "Always" },
];
export const TRANSLATE_LAYOUTS: { id: "replace" | "side"; label: string }[] = [
  { id: "replace", label: "In place" }, { id: "side", label: "Side by side" },
];
export const TRANSLATE_ENGINES: { id: "auto" | "device" | "magic"; label: string }[] = [
  { id: "auto", label: "Best available" }, { id: "device", label: "This PC only" }, { id: "magic", label: "Lens Magic" },
];

/** A site someone typed for "Not on these sites", as the host Lens keeps, or null. */
export function learnSite(input: string): string | null {
  let t = input.trim().toLowerCase();
  if (!t) return null;
  try {
    if (/^https?:\/\//.test(t)) t = new URL(t).hostname;
  } catch {
    return null;
  }
  t = t.replace(/^www\./, "").replace(/\/.*$/, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(t) ? t : null;
}

/** The add-ons people install in other browsers, as Lens's own extras (docs/plans/browser-extras.md).
 *  `setting` = a switch that works today; without it the row says it's coming. */
export interface Extra {
  id: string;
  label: string;
  line: string;
  /** Usually an extension like… (for search and the "Instead of" note). */
  like: string;
  setting?: "blockTrackers" | "siteButtons" | "autoPip";
  /** What it sends, when it sends anything. */
  sends?: string;
}

export const EXTRAS: Extra[] = [
  { id: "block", label: "Block ads and trackers", line: "Ads and trackers never load. Turn it off for one site from the shield.", like: "uBlock Origin", setting: "blockTrackers" },
  { id: "buttons", label: "Pop-out and post buttons", line: "Pop out any video. On YouTube, save the transcript; on X and Reddit, copy a post or save its video.", like: "picture-in-picture and video saver add-ons", setting: "siteButtons" },
  { id: "mini", label: "Mini player", line: "Switch tabs and the video you're watching keeps playing in a small window.", like: "Opera's video pop-out", setting: "autoPip" },
  { id: "speed", label: "Video speed on any site", line: "Faster or slower on any video, remembered per site.", like: "Video Speed Controller" },
  { id: "dark", label: "Dark pages", line: "Every site in dark, using its own dark look where it has one.", like: "Dark Reader" },
  { id: "cookies", label: "Close cookie banners", line: "Cookie pop-ups answered with no for you.", like: "Consent-O-Matic" },
  { id: "links", label: "Clean link copy", line: "Copied links lose their tracking bits.", like: "ClearURLs" },
  { id: "sponsors", label: "Skip sponsors", line: "Jump past sponsor segments in YouTube videos.", like: "SponsorBlock", sends: "Sends the video's id to SponsorBlock" },
  { id: "dislikes", label: "Show dislikes", line: "The dislike count back under YouTube videos.", like: "Return YouTube Dislike", sends: "Sends the video's id to Return YouTube Dislike" },
  { id: "outside", label: "Chosen extensions", line: "Add uBlock Origin Lite, Dark Reader or Bitwarden themselves.", like: "Chrome extensions" },
];
