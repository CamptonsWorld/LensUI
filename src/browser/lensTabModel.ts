// Lens pages that open as tabs: a chat with Lens (and Lens docs, PR 83) sits in the tab row and the
// left pane like any other tab, belongs to one space, and gives way the moment you pick a page tab
// or switch space. Campton, 2026-12-07: "have the chat be a tab like any other browser tab, have docs
// work this way too." The page tabs live in the Rust state; these live in the frame's own storage,
// so no page view is made for them. Pure functions; tests in src/__tests__/browserLensTabs.test.ts.
import type { StoredChat } from "./chats";

/** A chat with Lens, a Lens doc, or Site studio (one per space, docs/plans/site-studio.md). */
// "app": one of Lens's own apps (src/coreapps/registry.ts ids) or the Lens Store ("store"), opened
// from the Lens apps grid as a tab (2026-12-09, Campton: "all of these should work to open tabs").
// "downloads": the Downloads page (Ctrl+J), one per space, as chrome://downloads is a tab.
export type LensTabKind = "chat" | "doc" | "studio" | "app" | "downloads";

/** The `ref` of the Lens Store's tab. */
export const STORE_TAB = "store";


export interface LensTab {
  /** Its own id (`lt…`), not the chat's. */
  id: string;
  kind: LensTabKind;
  /** The chat's or doc's id, or the app's id. */
  ref: string;
  spaceId: string;
  /** Opened (ms), for order. */
  at: number;
}

/** Each space's Lens tab in front, or none (its page tab shows). */
export type LensFront = Record<string, string | null>;

export interface LensTabsState {
  tabs: LensTab[];
  front: LensFront;
}

export const EMPTY_LENS_TABS: LensTabsState = { tabs: [], front: {} };
const KEY = "lens.browser.lensTabs.v1";
export const MAX_LENS_TABS = 12;

let seq = 0;
const newId = () => `lt${Date.now().toString(36)}${(++seq).toString(36)}`;

/** The space's Lens tabs, oldest first (as they were opened, like page tabs). */
export const inSpace = (st: LensTabsState, spaceId: string) => st.tabs.filter((t) => t.spaceId === spaceId).sort((a, b) => a.at - b.at);

/** The Lens tab in front in this space, if any. */
export function frontOf(st: LensTabsState, spaceId: string): LensTab | null {
  const id = st.front[spaceId];
  return (id && st.tabs.find((t) => t.id === id && t.spaceId === spaceId)) || null;
}

/** Opens (or brings forward) the tab for this chat or doc in the space. One tab per chat per space. */
export function openLensTab(st: LensTabsState, kind: LensTabKind, ref: string, spaceId: string, now = Date.now()): LensTabsState {
  const had = st.tabs.find((t) => t.kind === kind && t.ref === ref && t.spaceId === spaceId);
  if (had) return { ...st, front: { ...st.front, [spaceId]: had.id } };
  const tab: LensTab = { id: newId(), kind, ref, spaceId, at: now };
  // Over the cap, the oldest tab not in front goes (its chat stays under Chats).
  let tabs = [...st.tabs, tab];
  while (tabs.length > MAX_LENS_TABS) {
    const fronts = new Set(Object.values(st.front));
    const drop = [...tabs].sort((a, b) => a.at - b.at).find((t) => !fronts.has(t.id) && t.id !== tab.id);
    if (!drop) break;
    tabs = tabs.filter((t) => t.id !== drop.id);
  }
  return { tabs, front: { ...st.front, [spaceId]: tab.id } };
}

/** Points an open tab at another chat (picking a chat from the chat page's list). */
export function retarget(st: LensTabsState, id: string, ref: string): LensTabsState {
  const t = st.tabs.find((x) => x.id === id);
  if (!t || t.ref === ref) return st;
  const dup = st.tabs.find((x) => x.id !== id && x.kind === t.kind && x.ref === ref && x.spaceId === t.spaceId);
  // That chat already has a tab here: go to it instead of making two.
  if (dup) return { ...st, front: { ...st.front, [t.spaceId]: dup.id } };
  return { ...st, tabs: st.tabs.map((x) => (x.id === id ? { ...x, ref } : x)) };
}

/** Puts the space's page tab back in front (the Lens tab stays open in the row). */
export function leave(st: LensTabsState, spaceId: string): LensTabsState {
  if (!st.front[spaceId]) return st;
  return { ...st, front: { ...st.front, [spaceId]: null } };
}

/** Brings a Lens tab forward. */
export function focus(st: LensTabsState, id: string): LensTabsState {
  const t = st.tabs.find((x) => x.id === id);
  return t ? { ...st, front: { ...st.front, [t.spaceId]: id } } : st;
}

/** Closes a Lens tab. When it was in front, the space's page tab shows again. */
export function closeLensTab(st: LensTabsState, id: string): LensTabsState {
  const t = st.tabs.find((x) => x.id === id);
  if (!t) return st;
  const front = st.front[t.spaceId] === id ? { ...st.front, [t.spaceId]: null } : st.front;
  return { tabs: st.tabs.filter((x) => x.id !== id), front };
}

/** Drops tabs whose chat or doc is gone, or whose space is gone. */
export function prune(st: LensTabsState, spaces: string[], alive: (kind: LensTabKind, ref: string) => boolean): LensTabsState {
  const keep = st.tabs.filter((t) => spaces.includes(t.spaceId) && alive(t.kind, t.ref));
  if (keep.length === st.tabs.length) return st;
  const ids = new Set(keep.map((t) => t.id));
  const front: LensFront = {};
  for (const [k, v] of Object.entries(st.front)) front[k] = v && ids.has(v) ? v : null;
  return { tabs: keep, front };
}

/** A tab's name: the chat's title ("New chat" before its first message), the doc's, or "Site studio". */
export function lensTabTitle(t: LensTab, chats: StoredChat[], docTitle?: (id: string) => string | undefined, appTitle?: (id: string) => string | undefined): string {
  if (t.kind === "doc") return docTitle?.(t.ref) || "Untitled doc";
  if (t.kind === "studio") return "Site studio";
  if (t.kind === "downloads") return "Downloads";
  if (t.kind === "app") return t.ref === STORE_TAB ? "Lens Store" : appTitle?.(t.ref) || "Lens app";
  return chats.find((c) => c.id === t.ref)?.title || "New chat";
}

/** Shortcuts that act on the open page: with a Lens tab in front that page is hidden, so they do
 *  nothing then (reloading, going back, bookmarking, printing or finding in a page you can't see). */
export const PAGE_KEYS: ReadonlySet<string> = new Set([
  "f5", "ctrl+r", "ctrl+f5", "ctrl+shift+r", "alt+left", "alt+right", "ctrl+d", "ctrl+p", "f12", "ctrl+shift+i", "ctrl+shift+j", "ctrl+shift+c",
  "ctrl+f", "f3", "shift+f3", "ctrl+g", "ctrl+shift+g", "ctrl+=", "ctrl++", "ctrl+shift++", "ctrl+shift+=", "ctrl+-", "ctrl+shift+_", "ctrl+0",
  "ctrl+shift+s", "ctrl+shift+x", "ctrl+shift+u",
]);

/** What a shortcut does with a Lens tab in front: Ctrl+W closes that tab (not the page hidden behind
 *  it), page shortcuts do nothing, the rest work as always. */
export function lensKey(key: string): "close" | "skip" | "pass" {
  if (key === "ctrl+w") return "close";
  return PAGE_KEYS.has(key) ? "skip" : "pass";
}

// ---- The chat page's list, sorted like other AI chat apps: Today, Yesterday, Previous 7 days,
// Previous 30 days, then by month.

export interface ChatGroup {
  label: string;
  chats: StoredChat[];
}

const DAY = 86_400_000;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Groups chats newest first. `query` keeps chats whose title or words match. Pure. */
export function chatGroups(chats: StoredChat[], now = Date.now(), query = ""): ChatGroup[] {
  const q = query.trim().toLowerCase();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const today = start.getTime();
  const groups = new Map<string, StoredChat[]>();
  const add = (label: string, c: StoredChat) => groups.set(label, [...(groups.get(label) ?? []), c]);
  for (const c of [...chats].sort((a, b) => b.at - a.at)) {
    if (q && !c.title.toLowerCase().includes(q) && !c.items.some((i) => (i.kind === "user" || i.kind === "answer") && i.text.toLowerCase().includes(q))) continue;
    if (c.at >= today) add("Today", c);
    else if (c.at >= today - DAY) add("Yesterday", c);
    else if (c.at >= today - 7 * DAY) add("Previous 7 days", c);
    else if (c.at >= today - 30 * DAY) add("Previous 30 days", c);
    else {
      const d = new Date(c.at);
      add(d.getFullYear() === start.getFullYear() ? MONTHS[d.getMonth()] : `${MONTHS[d.getMonth()]} ${d.getFullYear()}`, c);
    }
  }
  return [...groups].map(([label, list]) => ({ label, chats: list }));
}

// ---- Storage (this PC only)

export function loadLensTabs(): LensTabsState {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as LensTabsState | null;
    if (!raw || !Array.isArray(raw.tabs)) return EMPTY_LENS_TABS;
    const tabs = raw.tabs.filter((t) => t && typeof t.id === "string" && (t.kind === "chat" || t.kind === "doc" || t.kind === "studio" || t.kind === "app" || t.kind === "downloads") && typeof t.ref === "string" && typeof t.spaceId === "string");
    return { tabs: tabs.slice(-MAX_LENS_TABS), front: raw.front && typeof raw.front === "object" ? raw.front : {} };
  } catch {
    return EMPTY_LENS_TABS;
  }
}

export function saveLensTabs(st: LensTabsState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(st));
  } catch {
    // Storage full or blocked: the tabs last this session only.
  }
}
