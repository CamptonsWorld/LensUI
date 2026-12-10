// Pure helpers for the Lens Browser sidebar and address bar (unit-tested in src/__tests__/browser.test.ts).
import type { BrowserState, Folder, Tab } from "./api";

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
