// Toolbar state for the active tab, and the words for a page that failed to load.
// Pure, so it is unit-tested (src/__tests__/browserNav.test.ts) and drawn by the parity scenes.
import type { BrowserState, Bookmark, HistoryEntry, Tab } from "./api";
import { classifyAddress, hostOf } from "./model";
import { instantAnswer, type InstantAnswer } from "./omni/answers";
import { frecency, frecencyBoost, fuzzyMatch, knownSites } from "./omni/rank";
import { parseBang } from "./omni/sites";

/** What the page agent's `status` reports (src-tauri/src/browser/page_agent.js). */
export interface PageStatus {
  canBack?: boolean;
  canForward?: boolean;
  ready?: string;
  error?: string;
  hasVideo?: boolean;
  hasLogin?: boolean;
  /** Something on the page is playing (audio or video, muted or not). */
  playing?: boolean;
  url?: string;
}

export interface NavState {
  canBack: boolean;
  canForward: boolean;
  loading: boolean;
  /** Chromium net error code ("ERR_NAME_NOT_RESOLVED"), or "" when the page loaded. */
  error: string;
  hasVideo: boolean;
  /** The page shows a password box (the key button appears when Lens has a sign-in for it). */
  hasLogin: boolean;
  /** A video on the page is playing right now: the toolbar's picture-in-picture key shows. */
  videoPlaying: boolean;
}

export const IDLE_NAV: NavState = { canBack: false, canForward: false, loading: false, error: "", hasVideo: false, hasLogin: false, videoPlaying: false };

export function navFromStatus(s: PageStatus | null | undefined): NavState {
  if (!s) return IDLE_NAV;
  const error = (s.error || "").trim();
  return {
    canBack: !!s.canBack,
    canForward: !!s.canForward,
    loading: !error && !!s.ready && s.ready !== "complete",
    error,
    hasVideo: !!s.hasVideo,
    hasLogin: !!s.hasLogin,
    videoPlaying: !!s.hasVideo && !!s.playing,
  };
}

/** How long to wait before asking a page for its status again, `sinceChange` ms after it last said
 *  something new or was still loading: often at first, and less for a page that is only being read. */
export function statusEvery(sinceChange: number): number {
  return sinceChange < 10_000 ? 600 : 1500;
}

/** Whether an address or search opens a new tab instead of replacing the open page: asked for
 *  (Alt/Ctrl+Enter), started from "Search anything", typed on the new tab page over an open tab,
 *  or there is no tab yet (the first thing you go to becomes a tab). */
export function goesToNewTab(o: { newTab: boolean; fromSearch: boolean; startOpen: boolean; hasTab: boolean }): boolean {
  return o.newTab || !o.hasTab || o.fromSearch || o.startOpen;
}

export interface ErrorInfo {
  kind: "offline" | "dns" | "refused" | "timeout" | "cert" | "blocked" | "other";
  title: string;
  body: string;
  /** Retrying can't help (a certificate problem): offer Back first. */
  unsafe: boolean;
}

/** Plain words for a Chromium net error. `online` is `navigator.onLine`. */
export function errorInfo(code: string, url: string, online = true): ErrorInfo {
  const host = hostOf(url) || "This page";
  const c = code.toUpperCase();
  if (!online || /INTERNET_DISCONNECTED|NETWORK_CHANGED|ADDRESS_UNREACHABLE|PROXY_CONNECTION_FAILED/.test(c)) {
    return { kind: "offline", title: "You're offline", body: "Check the Wi-Fi or cable, then try again. Your tabs are kept as they are.", unsafe: false };
  }
  if (/NAME_NOT_RESOLVED|NAME_RESOLUTION_FAILED|DNS_/.test(c)) {
    return { kind: "dns", title: "That address wasn't found", body: `${host} doesn't seem to exist. Check the spelling, or search for it instead.`, unsafe: false };
  }
  if (/CERT_|SSL_|INSECURE_RESPONSE|BAD_SSL/.test(c)) {
    return { kind: "cert", title: "This connection isn't private", body: `${host} couldn't prove who it is. Lens won't open it, because someone could be reading what you send.`, unsafe: true };
  }
  if (/CONNECTION_REFUSED|CONNECTION_RESET|CONNECTION_CLOSED|CONNECTION_FAILED|EMPTY_RESPONSE/.test(c)) {
    return { kind: "refused", title: "The site didn't answer", body: `${host} refused the connection or closed it. It may be down for a moment.`, unsafe: false };
  }
  if (/TIMED_OUT|TIMEOUT/.test(c)) {
    return { kind: "timeout", title: "The site took too long", body: `${host} didn't respond in time. It may be busy, or your connection may be slow.`, unsafe: false };
  }
  if (/BLOCKED_BY/.test(c)) {
    return { kind: "blocked", title: "This page was blocked", body: `Something on this PC blocked ${host}: a filter, an administrator rule or security software.`, unsafe: false };
  }
  return { kind: "other", title: "This page didn't load", body: `${host} couldn't be opened.`, unsafe: false };
}

// ---- Address bar suggestions ----
// The search box's engine (the address bar and the new-tab search share it, SearchBox.tsx).
// Instant answers, bangs and ranking live in ./omni; docs/plans/search-box.md has the research.

export interface Suggestion {
  kind: "tab" | "bookmark" | "history" | "url" | "search" | "ask" | "answer" | "site" | "engine";
  /** Stable key for React and aria-activedescendant. */
  key: string;
  title: string;
  /** Host or hint shown on the right. */
  detail: string;
  /** What Enter does with it: a URL to open, text to search, or a tab id to switch to. */
  value: string;
  url?: string;
  /** kind "answer": the card's content. */
  answer?: InstantAnswer;
  /** A history row: Shift+Delete forgets it. */
  removable?: boolean;
}

export interface SuggestInput {
  /** The box was just opened and nothing is typed yet (or it still shows this page's address):
   *  list where you might go, like Chrome's drop-down on click. */
  zero?: boolean;
  tabs: Tab[];
  bookmarks: Bookmark[];
  history: HistoryEntry[];
  activeTab?: string | null;
  /** The address bar may hand "ask …" to the AI panel. */
  ask?: boolean;
  limit?: number;
  /** Instant answers (sums, units, time, places). On unless false. */
  answers?: boolean;
  /** Suggestions from the person's search engine (only when they turned that on). */
  engine?: string[];
  /** Offer bundled well-known sites ("youtube" → youtube.com). On unless false. */
  known?: boolean;
  now?: number;
  /** Time zone and locale for time answers (tests pin them). */
  here?: string;
  locale?: string;
  /** What the person typed, when the box shows more (an inline completion): rows match this. */
  typed?: string;
}

const norm = (s: string) => s.toLowerCase();
const STOP = new Set(["a", "an", "the", "is", "are", "of", "in", "on", "to", "for", "and", "what", "whats", "what's", "where", "where's", "how", "who", "when", "why", "me", "show"]);
const stripScheme = (u: string) => u.replace(/^https?:\/\/(www\.)?/i, "");
const idOf = (u: string) => stripScheme(u).replace(/\/$/, "").toLowerCase();

/**
 * How well `q` matches a page: 3 host starts with it, 2 a word in the title starts with it,
 * 1 contains (or every typed word appears), 0.8 a near miss of a host or title word ("yotube").
 */
export function matchScore(q: string, url: string, title: string): number {
  const n = norm(q.trim());
  if (!n) return 0;
  const u = norm(stripScheme(url));
  const t = norm(title);
  if (u.startsWith(n)) return 3;
  if (t.startsWith(n) || t.includes(` ${n}`)) return 2;
  if (u.includes(n) || t.includes(n)) return 1;
  // Every word that carries meaning appears ("harbor menu", "where is peru" finds the Peru page).
  const words = n.split(/\s+/).filter((w) => w && !STOP.has(w));
  if (words.length && n.includes(" ") && words.every((w) => u.includes(w) || t.includes(w))) return 1;
  return fuzzyMatch(n, hostOf(url) || u, title) ? 0.8 : 0;
}

/** Where the list starts when it opens: the row Enter acts on (the answer card sits above it). */
export const defaultRow = (rows: Suggestion[]) => (rows[0]?.kind === "answer" && rows.length > 1 ? 1 : 0);

/**
 * Rows under the search box, best first:
 * 1. an instant answer card, when the text is a sum, a conversion, a time or a place;
 * 2. what Enter does with the typed text (go, search, ask, or a !bang);
 * 3. open tabs (switching beats opening a copy), bookmarks, history and well-known sites,
 *    ranked by how well they match and by frecency, typos forgiven, one row per URL;
 * 4. the search engine's suggestions after the best three places, when turned on.
 */
export function suggestions(input: string, src: SuggestInput): Suggestion[] {
  if (src.zero) return zeroSuggestions(src);
  const q = input.trim();
  const limit = src.limit ?? 8;
  const now = src.now ?? Date.now();
  const out: Suggestion[] = [];
  const answer = src.answers === false ? null : instantAnswer(q, { now, here: src.here, locale: src.locale });
  if (answer) out.push({ kind: "answer", key: "answer", title: answer.title, detail: answer.detail, value: answer.copy ?? answer.title, url: answer.map, answer });
  const bang = parseBang(q);
  const kind = classifyAddress(q);
  if (bang) {
    out.push({ kind: "url", key: "bang", title: bang.query ? `Search ${bang.bang.name} for ${bang.query}` : bang.bang.name, detail: `!${bang.bang.bang}`, value: bang.url, url: bang.url });
  } else if (kind) {
    if (kind.kind === "url") out.push({ kind: "url", key: "go", title: stripScheme(kind.value), detail: "Go", value: kind.value, url: kind.value });
    else if (kind.kind === "ask" && src.ask) out.push({ kind: "ask", key: "ask", title: kind.value, detail: "Ask about this page", value: q });
    else out.push({ kind: "search", key: "search", title: kind.kind === "ask" ? q : kind.value, detail: "Search", value: kind.kind === "ask" ? q : kind.value });
  }
  if (!q || bang) return out;
  // With an inline completion showing, places match what was typed, and searching for it stays
  // one row away (Chrome does the same).
  const m = (src.typed ?? q).trim() || q;
  if (m !== q && classifyAddress(m)?.kind !== "url") out.push({ kind: "search", key: "search-typed", title: m, detail: "Search", value: m });
  const seen = new Set<string>(out.filter((o) => o.url && o.kind !== "answer").map((o) => idOf(o.url!)));
  const rows: { score: number; s: Suggestion }[] = [];
  const push = (bonus: number, s: Suggestion, base = matchScore(m, s.url ?? "", s.title)) => {
    const id = idOf(s.url ?? "");
    if (!base || seen.has(id)) return;
    seen.add(id);
    rows.push({ score: base + bonus, s });
  };
  for (const t of src.tabs) {
    if (t.id === src.activeTab || t.archivedMs) continue;
    push(1.5, { kind: "tab", key: `tab-${t.id}`, title: t.title || hostOf(t.url), detail: "Switch to tab", value: t.id, url: t.url });
  }
  const visited = new Map(src.history.map((h) => [idOf(h.url), h]));
  for (const b of src.bookmarks) {
    const h = visited.get(idOf(b.url));
    push(0.5 + (h ? frecencyBoost(frecency(h.visits, h.lastVisitMs, now)) : 0), { kind: "bookmark", key: `bm-${b.id}`, title: b.title || hostOf(b.url), detail: hostOf(b.url), value: b.url, url: b.url });
  }
  src.history.forEach((h, i) => {
    // History arrives in frecency order: keep that order among equal matches.
    push(frecencyBoost(frecency(h.visits, h.lastVisitMs, now)) - i * 0.001, { kind: "history", key: `h-${h.url}`, title: h.title || hostOf(h.url), detail: hostOf(h.url), value: h.url, url: h.url, removable: true });
  });
  // Well-known sites, for a fresh install: below anything the person has been to.
  if (src.known !== false && !/\s/.test(m)) {
    const mine = new Set([...seen].map((id) => id.split("/")[0]));
    knownSites(m, 2).forEach((host, i) => {
      if (mine.has(host)) return;
      const url = `https://${host}`;
      push(0.2 - i * 0.01, { kind: "site", key: `site-${host}`, title: host, detail: "Go", value: url, url }, Math.max(1.5, matchScore(m, url, "")));
    });
  }
  rows.sort((a, b) => b.score - a.score);
  const nav = rows.map((r) => r.s);
  const typed = norm(m);
  const engine = (src.engine ?? [])
    .map((e) => e.trim())
    .filter((e) => e && norm(e) !== typed)
    .slice(0, 4)
    .map((e): Suggestion => ({ kind: "engine", key: `sg-${e}`, title: e, detail: "Search", value: e }));
  const room = Math.max(0, limit - out.length);
  const head = nav.slice(0, Math.min(3, room));
  const mid = engine.slice(0, Math.max(0, room - head.length));
  // The answer card doesn't count against the limit.
  return [...out, ...head, ...mid, ...nav.slice(head.length)].slice(0, limit + (answer ? 1 : 0));
}

// ---- Tabs by keyboard ----

/** The active space's tabs in the order the sidebar draws them (pinned first). */
export function orderedTabs(s: BrowserState): Tab[] {
  return s.tabs
    .filter((t) => t.spaceId === s.activeSpace && !t.archivedMs)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.order - b.order);
}

/** Ctrl+Tab / Ctrl+Shift+Tab: wraps around. */
export function cycleTab(s: BrowserState, dir: 1 | -1): string | null {
  const tabs = orderedTabs(s);
  if (tabs.length < 2) return null;
  const i = tabs.findIndex((t) => t.id === s.activeTab);
  return tabs[(i + dir + tabs.length) % tabs.length].id;
}

/** Ctrl+1…8 picks by position; Ctrl+9 is always the last tab. */
export function tabAt(s: BrowserState, n: number): string | null {
  const tabs = orderedTabs(s);
  if (!tabs.length) return null;
  const t = n >= 9 ? tabs[tabs.length - 1] : tabs[n - 1];
  return t && t.id !== s.activeTab ? t.id : null;
}

// ---- Zoom ----

export const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];

/** The next browser zoom level up or down from `z`. */
export function zoomStep(z: number, dir: 1 | -1): number {
  if (dir > 0) return ZOOM_STEPS.find((s) => s > z + 0.005) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
  return [...ZOOM_STEPS].reverse().find((s) => s < z - 0.005) ?? ZOOM_STEPS[0];
}

// ---- History and the start page ----

export interface DayGroup {
  label: string;
  items: HistoryEntry[];
}

/** History newest first, under "Today", "Yesterday", then the date. */
export function groupByDay(entries: HistoryEntry[], now = Date.now()): DayGroup[] {
  const day = (ms: number) => {
    const d = new Date(ms);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  const today = day(now);
  const groups = new Map<number, HistoryEntry[]>();
  for (const e of [...entries].sort((a, b) => b.lastVisitMs - a.lastVisitMs)) {
    const k = day(e.lastVisitMs);
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  return [...groups.entries()].map(([k, items]) => ({
    label: k === today ? "Today" : k === today - 86_400_000 ? "Yesterday" : new Date(k).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }),
    items,
  }));
}

/** Most visited sites, one per host, for the start page. */
export function topSites(history: HistoryEntry[], n = 8): { host: string; url: string; title: string; visits: number }[] {
  const by = new Map<string, { host: string; url: string; title: string; visits: number; best: number }>();
  for (const h of history) {
    const host = hostOf(h.url);
    if (!host) continue;
    const cur = by.get(host);
    if (!cur) by.set(host, { host, url: h.url, title: h.title, visits: h.visits, best: h.visits });
    else {
      cur.visits += h.visits;
      if (h.visits > cur.best) {
        cur.best = h.visits;
        cur.url = h.url;
        cur.title = h.title;
      }
    }
  }
  return [...by.values()].sort((a, b) => b.visits - a.visits).slice(0, n).map(({ best: _best, ...r }) => r);
}

/** One tile in the new tab's "Most used" row. `key` is the host (or the URL for a page with no host). */
export interface UsedSite {
  key: string;
  url: string;
  name: string;
  visits: number;
  bookmarked: boolean;
}

const SHORT_TLDS = new Set(["com", "org", "net", "io", "app", "dev", "co", "ai"]);
/** First labels that only say "the site's front door", so "dashboard.stripe.com" is just "stripe". */
const NOISE_LABELS = new Set(["www", "app", "m", "news", "dashboard"]);
/** Shared hosting endings: every site under them is someone else's, so the name is the label before. */
const SHARED_HOSTS = new Set(["github.io", "gitlab.io", "vercel.app", "netlify.app", "pages.dev", "workers.dev", "web.app", "firebaseapp.com", "herokuapp.com", "onrender.com", "glitch.me", "surge.sh"]);

/** A host as a short tile name: "github.com" reads "github", "dashboard.stripe.com" reads "stripe"
 *  (the full host was cut off on the tile as "dashboard.…"). Other subdomains stay, so Google's
 *  services keep apart ("mail.google", "docs.google"), and a site on shared hosting reads as itself
 *  ("lens.github.io" reads "lens"). Unknown endings stay whole: "docs.rs". */
export function shortHost(host: string): string {
  const h = host.toLowerCase();
  const parts = h.split(".");
  if (parts.length > 2 && SHARED_HOSTS.has(parts.slice(-2).join("."))) return parts.slice(0, -2).filter((p) => !NOISE_LABELS.has(p)).join(".") || h;
  if (parts.length < 2 || !SHORT_TLDS.has(parts[parts.length - 1])) return host;
  while (parts.length > 2 && NOISE_LABELS.has(parts[0])) parts.shift();
  return parts.slice(0, -1).join(".");
}

/** Two tiles with the same short name ("lens.github.io" and "lens.vercel.app") show their full hosts. */
function distinctNames(sites: UsedSite[]): UsedSite[] {
  const count = new Map<string, number>();
  for (const s of sites) count.set(s.name, (count.get(s.name) ?? 0) + 1);
  return sites.map((s) => ((count.get(s.name) ?? 0) > 1 && s.name === shortHost(s.key) && s.key !== s.name ? { ...s, name: s.key.replace(/^www\./i, "") } : s));
}

/** The new tab's one row: the sites you visit most, topped up with bookmarks, each site once, hidden
 *  ones left out. A bookmark's own title names its site when there is one. */
export function mostUsed(history: HistoryEntry[], bookmarks: Bookmark[], hidden: readonly string[] = [], n = 8): UsedSite[] {
  const skip = new Set(hidden);
  const titles = new Map<string, string>();
  for (const b of bookmarks) {
    const k = hostOf(b.url) || b.url;
    if (b.title.trim() && !titles.has(k)) titles.set(k, b.title.trim());
  }
  const out: UsedSite[] = [];
  const taken = new Set<string>();
  for (const s of topSites(history, n + skip.size)) {
    if (skip.has(s.host) || out.length >= n) continue;
    taken.add(s.host);
    out.push({ key: s.host, url: s.url, name: titles.get(s.host) ?? shortHost(s.host), visits: s.visits, bookmarked: titles.has(s.host) });
  }
  for (const b of bookmarks) {
    if (out.length >= n) break;
    const k = hostOf(b.url) || b.url;
    if (taken.has(k) || skip.has(k)) continue;
    taken.add(k);
    out.push({ key: k, url: b.url, name: b.title.trim() || shortHost(k), visits: 0, bookmarked: true });
  }
  return distinctNames(out);
}

/** A download's file name from its path or URL. */
export function fileName(pathOrUrl: string): string {
  const tail = pathOrUrl.split(/[\\/]/).pop() ?? pathOrUrl;
  const clean = tail.split(/[?#]/)[0];
  try {
    return decodeURIComponent(clean) || pathOrUrl;
  } catch {
    return clean || pathOrUrl;
  }
}

/** What the box lists the moment it opens (2026-12-05, Campton: an immediate drop-down on click):
 *  your other open tabs (most recent first, up to three), then the pages you visit most, then
 *  bookmarks, one row per page. */
export function zeroSuggestions(src: SuggestInput): Suggestion[] {
  const limit = src.limit ?? 8;
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  const add = (s: Suggestion) => {
    const id = idOf(s.url ?? "");
    if (!id || seen.has(id) || out.length >= limit) return;
    seen.add(id);
    out.push(s);
  };
  const active = src.tabs.find((t) => t.id === src.activeTab);
  if (active) seen.add(idOf(active.url));
  src.tabs
    .filter((t) => t.id !== src.activeTab && !t.archivedMs)
    .sort((a, b) => b.lastActiveMs - a.lastActiveMs)
    .slice(0, 3)
    .forEach((t) => add({ kind: "tab", key: `tab-${t.id}`, title: t.title || hostOf(t.url), detail: "Switch to tab", value: t.id, url: t.url }));
  src.history.forEach((h) => add({ kind: "history", key: `h-${h.url}`, title: h.title || hostOf(h.url), detail: hostOf(h.url), value: h.url, url: h.url, removable: true }));
  src.bookmarks.forEach((b) => add({ kind: "bookmark", key: `bm-${b.id}`, title: b.title || hostOf(b.url), detail: hostOf(b.url), value: b.url, url: b.url }));
  return out;
}
