// Pure helpers for the Lens Browser sidebar and address bar (unit-tested in src/__tests__/browser.test.ts).
import type { Bookmark, BrowserState, BrowserView, Folder, Tab, TabChange } from "./api";

/** Spaces whose tabs nobody sees: locked, and not opened since. */
export const hiddenSpaces = (s: BrowserState, unlocked: string[] = []) => new Set(s.spaces.filter((sp) => sp.locked && !unlocked.includes(sp.id)).map((sp) => sp.id));

/**
 * What the window shows and works from: no tab, folder or split view of a locked space, and none of
 * its tabs as the open one or among the recently closed. Titles and addresses in there stay out of the panes, the address bar,
 * the lists and what the chat is told, wherever those are drawn from.
 */
export function shownView(v: BrowserView): BrowserView {
  const s = v.state;
  const hide = hiddenSpaces(s, v.unlocked);
  if (!hide.size) return v;
  const gone = new Set(s.tabs.filter((t) => hide.has(t.spaceId)).map((t) => t.id));
  const shown = (id?: string | null) => (id && gone.has(id) ? null : id);
  return {
    ...v,
    bookmarked: !!shown(s.activeTab) && v.bookmarked,
    pip: shown(v.pip),
    state: {
      ...s,
      tabs: s.tabs.filter((t) => !gone.has(t.id)),
      folders: s.folders.filter((f) => !hide.has(f.spaceId)),
      splits: s.splits?.filter((x) => ![x.left, x.right, ...(x.more ?? [])].some((id) => gone.has(id))),
      activeTab: shown(s.activeTab) ?? null,
      closed: s.closed?.filter((c) => !hide.has(c.tab.spaceId)),
    },
  };
}

export interface SidebarFolder {
  folder: Folder;
  tabs: Tab[];
  badges: number;
}

export interface SidebarModel {
  pinned: Tab[];
  folders: SidebarFolder[];
  loose: Tab[];
  count: number;
  awaiting: number;
}

/** The view with one tab's news in it (EVT_BROWSER_TAB); the same object when it says nothing new. */
export function withTab(view: BrowserView, news: TabChange): BrowserView {
  const { tab } = news;
  const at = view.state.tabs.findIndex((t) => t.id === tab.id);
  if (at < 0) return view;
  const old = view.state.tabs[at];
  const same = (Object.keys(tab) as (keyof Tab)[]).every((k) => old[k] === tab[k]);
  const front = view.state.activeTab === tab.id && news.bookmarked !== null;
  const bookmarked = front ? news.bookmarked === true : view.bookmarked;
  if (same && bookmarked === view.bookmarked) return view;
  const tabs = same ? view.state.tabs : view.state.tabs.map((t, i) => (i === at ? tab : t));
  return { ...view, bookmarked, state: { ...view.state, tabs } };
}

/** Tabs of the active space, grouped the way the sidebar draws them. */
export function sidebarModel(s: BrowserState): SidebarModel {
  const tabs = s.tabs.filter((t) => t.spaceId === s.activeSpace && !t.archivedMs).sort((a, b) => a.order - b.order);
  const pinned = tabs.filter((t) => t.pinned);
  const rest = tabs.filter((t) => !t.pinned);
  const folders = s.folders
    .filter((f) => f.spaceId === s.activeSpace)
    .map((folder) => {
      const ft = rest.filter((t) => t.folderId === folder.id);
      return { folder, tabs: ft, badges: ft.filter((t) => !!t.badge).length };
    });
  const known = new Set(folders.map((f) => f.folder.id));
  const loose = rest.filter((t) => !t.folderId || !known.has(t.folderId));
  return { pinned, folders, loose, count: tabs.length, awaiting: tabs.filter((t) => t.badge === "approve").length };
}

/**
 * Pinned tabs that get a row in the pane's Tabs list. With the tab row on, pinned tabs live there as
 * icons; one you open from its pin (it came on screen) also lists in Tabs until you close it with its
 * X, which puts it back to sleep on its pin (2026-12-10, Campton: "the pinned tabs in browser, when
 * opened, dont show in the left pane tabs" and "should only be open in the left pane after it has
 * opened from its pin spot, and it should also have an X"). A pinned tab that's merely loaded in the
 * background, never opened, stays an icon only.
 */
export function openPinned(pinned: Tab[], activeTab: string | null | undefined, opened: ReadonlySet<string> = new Set()): Tab[] {
  return pinned.filter((t) => t.id === activeTab || (opened.has(t.id) && t.life !== "sleeping"));
}

/**
 * The tab to show when the open tab `gone` closes: mirrors `BrowserState::next_after` in
 * src-tauri/src/browser/model.rs (the website demo and the harness use this one). Its split
 * partner; the tab it was opened from, if you went straight there and back (`cameFrom`); then the
 * next tab after it, else the one before (same folder first, never inside a closed folder), or the
 * tab used last with `afterClose: "recent"`. Never a pinned tab you weren't just on (2026-12-11,
 * ORION: "closing a browser tab opens a pinned tab accidently"). Null: the new tab page shows.
 */
export function nextAfterClose(s: BrowserState, gone: Tab, cameFrom?: string | null): string | null {
  const split = (s.splits ?? []).find((x) => [x.left, x.right, ...(x.more ?? [])].includes(gone.id));
  const partner = split && [split.left, split.right, ...(split.more ?? [])].find((m) => m !== gone.id && s.tabs.some((t) => t.id === m));
  if (partner) return partner;
  const usable = (t: Tab) => t.id !== gone.id && t.spaceId === gone.spaceId && !t.archivedMs;
  const from = cameFrom ? s.tabs.find((t) => t.id === cameFrom) : undefined;
  if (from && usable(from)) return from.id;
  const closedFolder = (t: Tab) => !!t.folderId && t.folderId !== (gone.folderId ?? null) && s.folders.some((f) => f.id === t.folderId && f.collapsed);
  const pool = s.tabs.filter((t) => usable(t) && !t.pinned && !closedFolder(t)).sort((a, b) => a.order - b.order);
  if (!pool.length) return null;
  if (s.settings.afterClose === "recent") return [...pool].sort((a, b) => b.lastActiveMs - a.lastActiveMs)[0].id;
  const near = (group: Tab[]) => (group.find((t) => t.order > gone.order) ?? [...group].reverse().find((t) => t.order < gone.order) ?? group[0])?.id ?? null;
  return near(pool.filter((t) => (t.folderId ?? null) === (gone.folderId ?? null))) ?? near(pool.filter((t) => !t.folderId)) ?? near(pool);
}

/** Where a dragged tab lands: index among the space's tabs, plus target folder. */
/** Where a dropped tab goes. `moving` is the dragged tab: the backend lists the space without it,
 *  so counting it here put a tab dragged rightwards one place past where it was dropped. */
export function dropIndex(s: BrowserState, beforeTabId: string | null, folder: string | null, moving?: string): { index: number; folder: string | null } {
  const tabs = s.tabs.filter((t) => t.spaceId === s.activeSpace && t.id !== moving).sort((a, b) => a.order - b.order);
  if (!beforeTabId) return { index: tabs.length, folder };
  const i = tabs.findIndex((t) => t.id === beforeTabId);
  return { index: i < 0 ? tabs.length : i, folder };
}

export function hostOf(url: string): string {
  const m = /^https?:\/\/(?:[^@/?#]*@)?([^/:?#]+)/i.exec(url.trim());
  return m ? m[1].toLowerCase().replace(/^www\./, "") : "";
}

/** A letter avatar instead of a remote favicon (the frame UI never loads page images). */
export function avatar(url: string, title = ""): { letter: string; hue: number } {
  const h = hostOf(url) || title || "?";
  let n = 0;
  for (const c of h) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return { letter: (h.replace(/^[^a-z0-9]+/i, "")[0] || "?").toUpperCase(), hue: n % 360 };
}

/** A tab's name: the one the person gave it (Rename tab), else the page's title, else its site. */
export function tabLabel(t: Tab): string {
  return t.customTitle?.trim() || t.title.trim() || hostOf(t.url) || t.url;
}

/** Breadcrumb for the address pill: "opentable.com / saltgrass" style. */
export function breadcrumb(url: string): string[] {
  const host = hostOf(url);
  if (!host) return [url];
  const path = url.replace(/^https?:\/\/[^/]+/i, "").split(/[?#]/)[0];
  const parts = path.split("/").filter(Boolean).slice(0, 3).map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  return [host, ...parts];
}

export type AddressKind = { kind: "url"; value: string } | { kind: "search"; value: string } | { kind: "ask"; value: string };

/** Mirrors `classify_address` in model.rs so the UI can label the Enter action as you type. */
export function classifyAddress(input: string): AddressKind | null {
  const t = input.trim();
  if (!t) return null;
  const l = t.toLowerCase();
  if (l === "ask" || l === "/ask" || l === "?") return null;
  for (const p of ["ask ", "/ask ", "? "]) if (l.startsWith(p)) return t.slice(p.length).trim() ? { kind: "ask", value: t.slice(p.length).trim() } : null;
  if (/^https?:\/\//i.test(t)) return { kind: "url", value: t };
  if (/^localhost(:\d+)?([/?#]|$)/i.test(t)) return { kind: "url", value: `http://${t}` };
  if (!/\s/.test(t)) {
    const m = /^([^/?#]+?)(:\d+)?([/?#].*)?$/.exec(t);
    const host = (m?.[1] ?? "").toLowerCase();
    const ip = isIPv4(host);
    const named = /^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(host) && !(isFileName(host) && !m?.[2] && !m?.[3]);
    if (m && (ip || named)) return { kind: "url", value: `${isLocalHost(host) ? "http" : "https"}://${t}` };
  }
  return { kind: "search", value: t };
}

/** Four numbers, each 0-255 (3.14 and v1.2.3 are not addresses). */
export function isIPv4(host: string): boolean {
  const p = host.split(".");
  return p.length === 4 && p.every((x) => /^\d{1,3}$/.test(x) && Number(x) <= 255);
}

/** Home network and this PC: routers, NAS boxes and dev servers rarely have https. */
export function isLocalHost(host: string): boolean {
  if (host === "localhost" || /\.(local|lan|internal|home\.arpa)$/.test(host)) return true;
  if (!isIPv4(host)) return false;
  const [a, b] = host.split(".").map(Number);
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254);
}

/** Bare file names (readme.md, node.js, notes.txt) are searched, not opened as sites. */
const FILE_ENDINGS = new Set(["md", "js", "mjs", "ts", "tsx", "jsx", "txt", "json", "py", "css", "html", "htm", "pdf", "png", "jpg", "jpeg", "gif", "svg", "webp", "zip", "exe", "dll", "csv", "log", "yml", "yaml", "toml", "mp3", "mp4", "mov", "docx", "xlsx", "pptx", "bat", "ps1", "ini", "cfg", "lock", "java", "cpp", "go", "rb", "php", "sql"]);
export function isFileName(host: string): boolean {
  const parts = host.split(".");
  return parts.length === 2 && FILE_ENDINGS.has(parts[1]);
}

export function relTime(ms: number, now = Date.now()): string {
  const d = Math.max(0, now - ms) / 1000;
  if (d < 60) return `${Math.round(d)}s`;
  if (d < 3600) return `${Math.round(d / 60)}m`;
  const date = new Date(ms);
  if (d < 86400) return date.toTimeString().slice(0, 5);
  return date.toLocaleDateString(undefined, { weekday: "short" });
}

export function elapsed(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
}

/** The open (not archived) tab in the active space showing `url`, ignoring a trailing slash and
 *  the #part, so a bookmark tile can switch to it instead of opening a second copy. */
export function openTabFor(s: BrowserState, url: string): string | null {
  const key = (u: string) => {
    try {
      const x = new URL(u.trim());
      return `${x.protocol}//${x.host}${x.pathname.replace(/\/$/, "")}${x.search}`;
    } catch {
      return u.trim();
    }
  };
  const want = key(url);
  const hit = s.tabs.filter((t) => t.spaceId === s.activeSpace && !t.archivedMs && key(t.url) === want).sort((a, b) => b.lastActiveMs - a.lastActiveMs)[0];
  return hit?.id ?? null;
}

/** The bookmarks bar's order: what you saved yourself (no folder) and what another browser kept on
 *  its own bar ("Bookmarks bar", "Favorites bar", "Bookmarks Toolbar"), oldest first, as they were
 *  saved; everything else waits under All bookmarks. With none of those, the first saved ones. */
export function barBookmarks(all: Bookmark[], max = 40): Bookmark[] {
  const onBar = (b: Bookmark) => {
    const f = (b.folder ?? "").trim().toLowerCase();
    return !f || /^(bookmarks bar|favorites bar|favourites bar|bookmarks toolbar|favorites)$/.test(f);
  };
  const pick = all.filter(onBar);
  return (pick.length ? pick : all).slice().sort((a, b) => a.createdMs - b.createdMs).slice(0, max);
}
