// The command palette's brain (Ctrl+K or Ctrl+E) and the keyboard shortcuts list (Ctrl+/).
// One catalogue of actions feeds both, so a shortcut is written down once. The palette finds open
// tabs in every space, recently closed and archived tabs, bookmarks, history and the actions, and
// scopes with "@tabs ", "@bookmarks ", "@history " or "> " (actions only).
// Pure, so it is unit-tested (src/__tests__/browserCommands.test.ts); CommandPalette.tsx draws it.
// Research and design: docs/plans/command-palette.md.
import type { ArchivedTab, BrowserState, HistoryEntry, Tab } from "./api";
import { classifyAddress, hostOf } from "./model";
import { matchScore, orderedTabs } from "./nav";
import { frecency, frecencyBoost } from "./omni/rank";
import { PANES, type PaneId } from "./settings/panes";

// ---- What the actions can see ----

/** Facts about the moment an action is offered in (an action that can't run isn't listed). */
export interface CommandCtx {
  hasTab: boolean;
  /** Open tabs in the active space. */
  tabs: number;
  muted: boolean;
  pinned: boolean;
  bookmarked: boolean;
  split: boolean;
  aiOn: boolean;
  /** Unpinned tabs under the active one in the row. */
  below: number;
  /** Unpinned tabs in the active space other than the active one. */
  others: number;
  /** Other tabs playing sound (in any space). */
  audibleOthers: number;
  /** Other tabs in the active space that are awake. */
  awakeOthers: number;
  closed: number;
  /** The tab used before this one, for "Go to last used tab". */
  lastUsed: string | null;
}

export type CommandGroup = "Tabs" | "Side by side" | "Spaces" | "Page" | "Lists" | "Lens" | "Settings" | "Keyboard";
export const GROUP_ORDER: CommandGroup[] = ["Tabs", "Side by side", "Spaces", "Page", "Lists", "Lens", "Settings", "Keyboard"];

export interface Command {
  id: string;
  label: string;
  group: CommandGroup;
  /** Extra words people search with, beyond the label. */
  words?: string;
  /** How Windows writes the keys, for the palette row and the shortcuts list. */
  keys?: string[];
  /** The frame's own shortcut handler runs it (BrowserSurface `combo`). */
  combo?: string;
  /** Offered only when this holds. */
  when?: (c: CommandCtx) => boolean;
  /** Listed when the palette opens with nothing typed. */
  suggest?: boolean;
  /** Shortcuts list only (not something to run from the palette). */
  listOnly?: boolean;
  /** Left out of the shortcuts list (a twin of another row with the same keys). */
  unlisted?: boolean;
}

const hasTab = (c: CommandCtx) => c.hasTab;
const many = (c: CommandCtx) => c.hasTab && c.tabs > 1;

/** Every action, in the order the shortcuts list shows them inside each group. */
export const COMMANDS: Command[] = [
  // Tabs
  { id: "new-tab", label: "New tab", group: "Tabs", keys: ["Ctrl+T", "Ctrl+N"], combo: "ctrl+t", words: "open blank page window", suggest: true },
  { id: "close-tab", label: "Close tab", group: "Tabs", keys: ["Ctrl+W"], combo: "ctrl+w", when: hasTab },
  { id: "close-window", label: "Close the window", group: "Tabs", keys: ["Ctrl+Shift+W"], combo: "ctrl+shift+w", words: "quit exit window", listOnly: true },
  { id: "reopen-closed", label: "Reopen closed tab", group: "Tabs", keys: ["Ctrl+Shift+T"], combo: "ctrl+shift+t", words: "undo restore recently closed bring back", when: (c) => c.closed > 0, suggest: true },
  { id: "last-tab", label: "Go to last used tab", group: "Tabs", keys: ["Ctrl+Tab"], words: "previous recent switch back toggle", when: (c) => !!c.lastUsed },
  { id: "cycle-back", label: "Go the other way through recent tabs", group: "Tabs", keys: ["Ctrl+Shift+Tab"], listOnly: true },
  { id: "next-tab", label: "Next tab in the row", group: "Tabs", keys: ["Ctrl+PgDn"], combo: "ctrl+pagedown", words: "right down", when: many },
  { id: "prev-tab", label: "Previous tab in the row", group: "Tabs", keys: ["Ctrl+PgUp"], combo: "ctrl+pageup", words: "left up", when: many },
  { id: "tab-n", label: "Go to tab 1 to 8", group: "Tabs", keys: ["Ctrl+1 to 8"], listOnly: true },
  { id: "tab-end", label: "Go to the last tab in the row", group: "Tabs", keys: ["Ctrl+9"], listOnly: true },
  { id: "duplicate", label: "Duplicate tab", group: "Tabs", words: "copy clone twin", when: hasTab },
  { id: "pin", label: "Pin tab", group: "Tabs", words: "keep stick", when: (c) => c.hasTab && !c.pinned },
  { id: "unpin", label: "Unpin tab", group: "Tabs", words: "keep stick", when: (c) => c.hasTab && c.pinned },
  { id: "mute", label: "Mute tab", group: "Tabs", words: "sound audio silence quiet volume", when: (c) => c.hasTab && !c.muted },
  { id: "unmute", label: "Unmute tab", group: "Tabs", words: "sound audio volume", when: (c) => c.hasTab && c.muted },
  { id: "mute-others", label: "Mute other tabs", group: "Tabs", words: "sound audio silence quiet volume playing", when: (c) => c.audibleOthers > 0 },
  { id: "sleep", label: "Put this tab to sleep", group: "Tabs", words: "memory unload discard suspend rest", when: many },
  { id: "sleep-others", label: "Put other tabs to sleep", group: "Tabs", words: "memory unload discard suspend free up", when: (c) => c.awakeOthers > 0 },
  { id: "copy-link", label: "Copy link", group: "Tabs", words: "url address share clipboard", when: hasTab },
  { id: "close-below", label: "Close tabs below", group: "Tabs", words: "under after", when: (c) => c.below > 0 },
  { id: "close-others", label: "Close other tabs", group: "Tabs", words: "all except", when: (c) => c.others > 0 },
  { id: "tidy", label: "Tidy tabs", group: "Tabs", keys: ["Ctrl+Shift+K"], combo: "ctrl+shift+k", words: "clean up duplicates organise archive old" },
  { id: "bookmark", label: "Bookmark this page", group: "Tabs", keys: ["Ctrl+D"], combo: "ctrl+d", words: "save favourite favorite star", when: (c) => c.hasTab && !c.bookmarked },
  { id: "unbookmark", label: "Remove bookmark", group: "Tabs", keys: ["Ctrl+D"], combo: "ctrl+d", words: "unsave favourite favorite star", when: (c) => c.hasTab && c.bookmarked, unlisted: true },
  { id: "search-tabs", label: "Search tabs in the sidebar", group: "Tabs", keys: ["Ctrl+Shift+A"], combo: "ctrl+shift+a", words: "find filter" },
  // Side by side
  { id: "split-with", label: "Side by side with…", group: "Side by side", words: "split view two pane tile", when: (c) => many(c) && !c.split, suggest: true },
  { id: "split-last", label: "Side by side with last used tab", group: "Side by side", keys: ["Ctrl+Shift+S"], combo: "ctrl+shift+s", words: "split view two pane", when: (c) => many(c) && !c.split },
  { id: "split-close", label: "Close side by side", group: "Side by side", keys: ["Ctrl+Shift+S"], combo: "ctrl+shift+s", words: "split view end single", when: (c) => c.split, unlisted: true },
  { id: "split-swap", label: "Swap sides", group: "Side by side", keys: ["Ctrl+Shift+X"], combo: "ctrl+shift+x", words: "split view flip", when: (c) => c.split },
  // Spaces (each space also gets its own "Go to" row, see spaceCommands)
  { id: "new-space", label: "New space", group: "Spaces", words: "workspace separate sign-ins profile add" },
  // Page
  { id: "reload", label: "Reload page", group: "Page", keys: ["Ctrl+R", "F5"], combo: "ctrl+r", words: "refresh", when: hasTab },
  { id: "hard-reload", label: "Reload without the cache", group: "Page", keys: ["Ctrl+F5", "Ctrl+Shift+R"], combo: "ctrl+shift+r", words: "refresh hard force clear cache", when: hasTab },
  { id: "back", label: "Back", group: "Page", keys: ["Alt+Left"], combo: "alt+left", words: "previous page", when: hasTab },
  { id: "forward", label: "Forward", group: "Page", keys: ["Alt+Right"], combo: "alt+right", words: "next page", when: hasTab },
  { id: "address", label: "Edit the address", group: "Page", keys: ["Ctrl+L", "Alt+D", "F6"], combo: "ctrl+l", words: "url location bar search box" },
  { id: "find", label: "Find in page", group: "Page", keys: ["Ctrl+F"], combo: "ctrl+f", words: "search text words", when: hasTab },
  { id: "find-next", label: "Next match", group: "Page", keys: ["F3", "Ctrl+G"], listOnly: true },
  { id: "find-prev", label: "Previous match", group: "Page", keys: ["Shift+F3", "Ctrl+Shift+G"], listOnly: true },
  { id: "reader", label: "Reader view", group: "Page", words: "read article clean text", when: hasTab },
  { id: "print", label: "Print", group: "Page", keys: ["Ctrl+P"], words: "paper pdf", when: hasTab },
  { id: "zoom-in", label: "Zoom in", group: "Page", keys: ["Ctrl+="], combo: "ctrl+=", words: "bigger larger text size", when: hasTab },
  { id: "zoom-out", label: "Zoom out", group: "Page", keys: ["Ctrl+-"], combo: "ctrl+-", words: "smaller text size", when: hasTab },
  { id: "zoom-reset", label: "Reset zoom", group: "Page", keys: ["Ctrl+0"], combo: "ctrl+0", words: "actual size 100", when: hasTab },
  { id: "fullscreen", label: "Full screen", group: "Page", keys: ["F11"], combo: "f11", words: "whole screen" },
  { id: "home", label: "New tab page", group: "Page", keys: ["Alt+Home"], combo: "alt+home", words: "home start" },
  { id: "devtools", label: "Developer tools", group: "Page", keys: ["F12", "Ctrl+Shift+I"], combo: "f12", words: "inspect console debug elements source", when: hasTab },
  // Lists
  { id: "downloads", label: "Downloads", group: "Lists", keys: ["Ctrl+J"], combo: "ctrl+j", words: "files saved" },
  { id: "history", label: "History", group: "Lists", keys: ["Ctrl+H"], combo: "ctrl+h", words: "visited past pages" },
  { id: "bookmarks", label: "Bookmarks", group: "Lists", keys: ["Ctrl+Shift+O"], words: "favourites favorites saved stars" },
  { id: "notes", label: "Notes for this page", group: "Lists", words: "write jot", when: hasTab },
  { id: "sidebar", label: "Show or hide the sidebar", group: "Lists", words: "pane tabs panel collapse" },
  // Lens
  { id: "site-studio", label: "Site studio", group: "Lens", words: "website web page site designer builder template landing html make a site" },
  { id: "ask", label: "Ask Lens", group: "Lens", keys: ["Ctrl+Shift+L"], combo: "ctrl+shift+l", words: "chat question ai", when: (c) => c.aiOn },
  // Settings (each pane also gets its own row, see PANE_COMMANDS)
  { id: "settings", label: "Settings", group: "Settings", words: "preferences options", suggest: true },
  { id: "clear-data", label: "Clear browsing data", group: "Settings", keys: ["Ctrl+Shift+Delete"], combo: "ctrl+shift+delete", words: "history cookies cache privacy delete" },
  // Keyboard
  { id: "palette", label: "Command palette", group: "Keyboard", keys: ["Ctrl+K", "Ctrl+E"], listOnly: true },
  { id: "palette-switch", label: "Switch to an open tab from the palette", group: "Keyboard", keys: ["Ctrl+Enter"], listOnly: true },
  { id: "shortcuts", label: "Keyboard shortcuts", group: "Keyboard", keys: ["Ctrl+/"], words: "keys hotkeys help list", suggest: true },
];

/** One row per Settings pane ("Settings › Privacy"). */
export const PANE_COMMANDS: Command[] = PANES.map((p) => ({ id: `settings:${p.id}`, label: `Settings › ${p.label}`, group: "Settings" as const, words: p.words }));

const byId = new Map([...COMMANDS, ...PANE_COMMANDS].map((c) => [c.id, c]));
export const commandById = (id: string) => byId.get(id);

/** The facts the actions need, from the browser's state. */
export function commandCtx(s: BrowserState, o: { bookmarked?: boolean; aiOn?: boolean; lastUsed?: string | null } = {}): CommandCtx {
  const row = orderedTabs(s);
  const active = s.tabs.find((t) => t.id === s.activeTab && !t.archivedMs) ?? null;
  const at = active ? row.findIndex((t) => t.id === active.id) : -1;
  const split = !!active && (s.splits ?? []).some((p) => p.left === active.id || p.right === active.id || !!p.more?.includes(active.id));
  return {
    hasTab: !!active,
    tabs: row.length,
    muted: !!active?.muted,
    pinned: !!active?.pinned,
    bookmarked: !!o.bookmarked,
    split,
    aiOn: !!o.aiOn,
    below: at < 0 ? 0 : row.slice(at + 1).filter((t) => !t.pinned).length,
    others: closeOthersIds(s).length,
    audibleOthers: muteOthersIds(s).length,
    awakeOthers: sleepOthersIds(s).length,
    closed: s.closed?.length ?? 0,
    lastUsed: o.lastUsed && o.lastUsed !== s.activeTab && s.tabs.some((t) => t.id === o.lastUsed && !t.archivedMs) ? o.lastUsed : null,
  };
}

/** Whether an action can run now. */
export const available = (c: Command, ctx: CommandCtx) => !c.listOnly && (!c.when || c.when(ctx));

// ---- Which tabs the bulk actions touch ----

const inSpace = (s: BrowserState) => s.tabs.filter((t) => t.spaceId === s.activeSpace && !t.archivedMs);
export const closeOthersIds = (s: BrowserState) => inSpace(s).filter((t) => !t.pinned && t.id !== s.activeTab).map((t) => t.id);
export function closeBelowIds(s: BrowserState): string[] {
  const row = orderedTabs(s);
  const at = row.findIndex((t) => t.id === s.activeTab);
  return at < 0 ? [] : row.slice(at + 1).filter((t) => !t.pinned).map((t) => t.id);
}
export const muteOthersIds = (s: BrowserState) => s.tabs.filter((t) => !t.archivedMs && t.audible && !t.muted && t.id !== s.activeTab).map((t) => t.id);
export const sleepOthersIds = (s: BrowserState) => inSpace(s).filter((t) => t.life !== "sleeping" && t.id !== s.activeTab).map((t) => t.id);

// ---- What an action does ----

export type Step =
  | { do: "combo"; key: string }
  | { do: "tab"; op: "activate" | "duplicate" | "pin" | "unpin" | "mute" | "unmute" | "sleep" | "close"; ids: string[] }
  | { do: "copy"; text: string; toast: string }
  | { do: "space"; id: string }
  | { do: "space-add"; name: string }
  | { do: "settings"; pane: PaneId | null }
  | { do: "panel"; panel: "bookmarks" | "notes" }
  | { do: "pick"; mode: "split" }
  | { do: "split"; tab: string; other: string }
  | { do: "reader" }
  | { do: "print" }
  | { do: "sidebar" }
  | { do: "shortcuts" }
  | { do: "studio" };

/** The steps an action takes, in order. Empty when it can't run. */
export function planCommand(id: string, s: BrowserState, ctx: CommandCtx): Step[] {
  if (id.startsWith("space:")) return [{ do: "space", id: id.slice(6) }];
  if (id.startsWith("settings:")) return [{ do: "settings", pane: id.slice(9) as PaneId }];
  const cmd = byId.get(id);
  if (!cmd || !available(cmd, ctx)) return [];
  if (cmd.combo) return [{ do: "combo", key: cmd.combo }];
  const active = s.activeTab ?? "";
  const tab = s.tabs.find((t) => t.id === active);
  switch (id) {
    case "last-tab": return ctx.lastUsed ? [{ do: "tab", op: "activate", ids: [ctx.lastUsed] }] : [];
    case "duplicate": case "pin": case "unpin": case "mute": case "unmute":
      return [{ do: "tab", op: id, ids: [active] }];
    case "mute-others": return [{ do: "tab", op: "mute", ids: muteOthersIds(s) }];
    case "sleep": {
      // The tab you're on can't sleep while it shows, so Lens goes to the one used before it first.
      const to = ctx.lastUsed ?? orderedTabs(s).find((t) => t.id !== active)?.id;
      return to ? [{ do: "tab", op: "activate", ids: [to] }, { do: "tab", op: "sleep", ids: [active] }] : [];
    }
    case "sleep-others": return [{ do: "tab", op: "sleep", ids: sleepOthersIds(s) }];
    case "copy-link": return tab ? [{ do: "copy", text: tab.url, toast: "Link copied" }] : [];
    case "close-below": return [{ do: "tab", op: "close", ids: closeBelowIds(s) }];
    case "close-others": return [{ do: "tab", op: "close", ids: closeOthersIds(s) }];
    case "split-with": return [{ do: "pick", mode: "split" }];
    case "new-space": return [{ do: "space-add", name: `Space ${s.spaces.length + 1}` }];
    case "reader": return [{ do: "reader" }];
    case "print": return [{ do: "print" }];
    case "bookmarks": return [{ do: "panel", panel: "bookmarks" }];
    case "notes": return [{ do: "panel", panel: "notes" }];
    case "sidebar": return [{ do: "sidebar" }];
    case "settings": return [{ do: "settings", pane: null }];
    case "shortcuts": return [{ do: "shortcuts" }];
    case "site-studio": return [{ do: "studio" }];
  }
  return [];
}

// ---- The keyboard shortcuts list ----

export interface ShortcutGroup {
  group: CommandGroup;
  items: { id: string; label: string; keys: string[] }[];
}

/** Every shortcut, grouped, from the same catalogue the palette runs (one source of truth). */
export function shortcutGroups(filter = ""): ShortcutGroup[] {
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (c: Command) => {
    const hay = `${c.label} ${c.words ?? ""} ${(c.keys ?? []).join(" ")}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  };
  return GROUP_ORDER.map((group) => ({
    group,
    items: COMMANDS.filter((c) => c.group === group && c.keys?.length && !c.unlisted && hit(c)).map((c) => ({ id: c.id, label: c.label, keys: c.keys! })),
  })).filter((g) => g.items.length);
}

// ---- Scopes ----

export type Scope = "all" | "tabs" | "bookmarks" | "history" | "actions";
export const SCOPES: { id: Exclude<Scope, "all">; word: string; label: string; hint: string }[] = [
  { id: "tabs", word: "@tabs", label: "Tabs", hint: "Search open, closed and archived tabs" },
  { id: "bookmarks", word: "@bookmarks", label: "Bookmarks", hint: "Search bookmarks" },
  { id: "history", word: "@history", label: "History", hint: "Search history" },
  { id: "actions", word: ">", label: "Actions", hint: "Search actions" },
];

/**
 * A scope typed at the start: "@tabs ", "@bookmarks ", "@history " (or the start of one, like
 * "@b ") or ">" for actions. Returns null when the text doesn't start with a finished scope.
 */
export function parseScope(input: string): { scope: Exclude<Scope, "all">; rest: string } | null {
  const t = input.replace(/^\s+/, "");
  if (t.startsWith(">")) return { scope: "actions", rest: t.slice(1).replace(/^\s+/, "") };
  const m = /^@([a-z]+)\s(.*)$/is.exec(t);
  if (!m) return null;
  const w = m[1].toLowerCase();
  const hit = SCOPES.find((s) => s.word !== ">" && s.word.slice(1).startsWith(w));
  return hit ? { scope: hit.id, rest: m[2].replace(/^\s+/, "") } : null;
}

// ---- Rows ----

export type RowKind = "tab" | "closed" | "archived" | "bookmark" | "history" | "action" | "scope" | "go";

export interface PaletteRow {
  kind: RowKind;
  /** Stable key for React and aria-activedescendant. */
  key: string;
  title: string;
  /** Shown on the right: what Enter does, the site, or the space. */
  detail: string;
  url?: string;
  /** A tab, archived tab or action id; a scope's id; the typed text for "go". */
  id: string;
  /** The tab's space, when it isn't the active one. */
  spaceId?: string;
  keys?: string[];
  /** A heading drawn above the row (the lists shown before anything is typed). */
  section?: string;
}

export interface PaletteSource {
  state: BrowserState;
  history: HistoryEntry[];
  archived?: ArchivedTab[];
  ctx: CommandCtx;
  /** Tab ids, last used first (tabOrder.ts). Falls back to `lastActiveMs`. */
  recent?: string[];
  /** Locked spaces opened this session (their tabs can be listed). */
  unlocked?: string[];
  /** "split": picking the tab to put side by side with this one. */
  mode?: "split";
  limit?: number;
  now?: number;
}

const norm = (s: string) => s.toLowerCase().trim();
/** Frecency at half the address bar's weight: in the palette an open tab that matches stays above
 *  a page you visit often (you came here to switch). */
const visitBoost = (h: HistoryEntry, now: number) => frecencyBoost(frecency(h.visits, h.lastVisitMs, now)) / 2;
const urlId = (u: string) => u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "").toLowerCase();

/** How well `q` matches an action: label start 3, a later word starts with it 2.5, any search word
 *  starts with it 2, inside the label 1.5, every typed word starts a word somewhere 1.2. */
export function actionScore(q: string, c: Pick<Command, "label" | "words">): number {
  const n = norm(q);
  if (!n) return 0;
  const label = norm(c.label).replace(/›/g, " ");
  const words = `${label} ${norm(c.words ?? "")}`.split(/[\s,/-]+/).filter(Boolean);
  if (label.startsWith(n)) return 3;
  if (label.includes(` ${n}`)) return 2.5;
  if (words.some((w) => w.startsWith(n))) return 2;
  if (label.includes(n)) return 1.5;
  const typed = n.split(/\s+/).filter(Boolean);
  if (typed.length > 1 && typed.every((t) => words.some((w) => w.startsWith(t)))) return 1.2;
  return 0;
}

/** Spaces you can see, other than the active one, as "Go to <space>" actions. */
export function spaceCommands(s: BrowserState): Command[] {
  return s.spaces
    .filter((sp) => sp.id !== s.activeSpace)
    .map((sp) => ({ id: `space:${sp.id}`, label: `Go to ${sp.name.trim() || "space"}`, group: "Spaces" as const, words: "space switch workspace" }));
}

/** Spaces whose tabs stay out of the list: locked and not opened this session. */
const hiddenSpaces = (s: BrowserState, unlocked: string[] = []) => new Set(s.spaces.filter((sp) => sp.locked && !unlocked.includes(sp.id)).map((sp) => sp.id));

/** Open tabs you can switch to, last used first (the active tab is left out). */
function openTabs(src: PaletteSource): Tab[] {
  const s = src.state;
  const hide = hiddenSpaces(s, src.unlocked);
  const rank = new Map((src.recent ?? []).map((id, i) => [id, i]));
  return s.tabs
    .filter((t) => !t.archivedMs && t.id !== s.activeTab && !hide.has(t.spaceId))
    .sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9) || b.lastActiveMs - a.lastActiveMs);
}

const spaceName = (s: BrowserState, id: string) => s.spaces.find((x) => x.id === id)?.name.trim() || "another space";

function tabRow(s: BrowserState, t: Tab, detail = "Switch to tab"): PaletteRow {
  const away = t.spaceId !== s.activeSpace;
  return { kind: "tab", key: `tab-${t.id}`, title: t.title || hostOf(t.url) || t.url, detail: away ? `${detail} in ${spaceName(s, t.spaceId)}` : detail, url: t.url, id: t.id, spaceId: away ? t.spaceId : undefined };
}

function actionRow(c: Command): PaletteRow {
  return { kind: "action", key: `act-${c.id}`, title: c.label, detail: c.group === "Settings" && c.id !== "settings" ? "Settings" : "", id: c.id, keys: c.keys };
}

/** Actions that can run now, with a row per space and per Settings pane. */
export function liveActions(s: BrowserState, ctx: CommandCtx): Command[] {
  return [...COMMANDS.filter((c) => available(c, ctx)), ...spaceCommands(s), ...PANE_COMMANDS];
}

/** Recently closed tabs, newest first, with no copy of a page that's still open. */
function closedTabs(s: BrowserState): { tab: Tab; closedMs: number }[] {
  const open = new Set(s.tabs.filter((t) => !t.archivedMs).map((t) => urlId(t.url)));
  const seen = new Set<string>();
  return [...(s.closed ?? [])].reverse().filter((c) => {
    const id = urlId(c.tab.url);
    if (open.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/**
 * The palette's rows, best first. `input` is what's typed after any scope chip.
 * - Nothing typed: recent tabs, recently closed tabs, then a few useful actions (or the scope's list).
 * - Typed: tabs in every space (switching beats opening a copy), actions, bookmarks, history, closed
 *   and archived tabs, ranked by how well they match and by frecency, one row per page, then
 *   "Go to" or "Search" for the text itself.
 */
export function paletteRows(input: string, scope: Scope, src: PaletteSource): PaletteRow[] {
  const s = src.state;
  const q = input.trim();
  const now = src.now ?? Date.now();
  const limit = src.limit ?? (scope === "all" ? 12 : 40);

  // Picking the other side of a split: only this space's tabs.
  if (src.mode === "split") {
    const tabs = openTabs(src).filter((t) => t.spaceId === s.activeSpace);
    const rows = tabs.map((t) => tabRow(s, t, "Put side by side"));
    if (!q) return rows.slice(0, limit);
    return rows
      .map((r) => ({ r, n: matchScore(q, r.url ?? "", r.title) }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n)
      .map((x) => x.r)
      .slice(0, limit);
  }

  // "@" and the start of a scope's name: offer the scopes.
  if (scope === "all" && /^@[a-z]*$/i.test(q)) {
    const w = q.slice(1).toLowerCase();
    return SCOPES.filter((sc) => sc.word !== ">" && sc.word.slice(1).startsWith(w)).map((sc) => ({ kind: "scope" as const, key: `scope-${sc.id}`, title: sc.hint, detail: sc.word, id: sc.id }));
  }

  if (!q) return emptyRows(scope, src, limit);

  const rows: { score: number; r: PaletteRow }[] = [];
  // The page you're on isn't offered again (as history or a bookmark).
  const here = s.tabs.find((t) => t.id === s.activeTab);
  const seen = new Set<string>(here ? [urlId(here.url)] : []);
  const page = (bonus: number, r: PaletteRow, base = matchScore(q, r.url ?? "", r.title)) => {
    const id = urlId(r.url ?? "");
    if (!base || (id && seen.has(id))) return;
    if (id) seen.add(id);
    rows.push({ score: base + bonus, r });
  };
  const want = (k: Scope) => scope === "all" || scope === k;

  if (want("tabs")) {
    // Switching beats opening a copy: a tab outranks a page you've visited often.
    for (const t of openTabs(src)) page(t.spaceId === s.activeSpace ? 2 : 1.9, tabRow(s, t));
  }
  if (want("actions")) {
    for (const c of liveActions(s, src.ctx)) {
      const n = actionScore(q, c);
      if (n) rows.push({ score: n + (scope === "actions" ? 0 : 1), r: actionRow(c) });
    }
  }
  const visited = new Map(src.history.map((h) => [urlId(h.url), h]));
  if (want("bookmarks")) {
    for (const b of s.bookmarks) {
      const h = visited.get(urlId(b.url));
      page(0.5 + (h ? visitBoost(h, now) : 0), { kind: "bookmark", key: `bm-${b.id}`, title: b.title || hostOf(b.url) || b.url, detail: hostOf(b.url), url: b.url, id: b.id });
    }
  }
  if (want("tabs")) {
    for (const c of closedTabs(s)) page(0.3, { kind: "closed", key: `closed-${c.tab.id}-${c.closedMs}`, title: c.tab.title || hostOf(c.tab.url), detail: "Recently closed", url: c.tab.url, id: c.tab.id });
    const hide = hiddenSpaces(s, src.unlocked);
    for (const a of src.archived ?? []) if (!hide.has(a.space)) page(0.2, { kind: "archived", key: `arch-${a.id}`, title: a.title || hostOf(a.url), detail: "Archived", url: a.url, id: a.id });
  }
  if (want("history")) {
    src.history.forEach((h, i) => {
      page(visitBoost(h, now) - i * 0.001, { kind: "history", key: `h-${h.url}`, title: h.title || hostOf(h.url) || h.url, detail: hostOf(h.url), url: h.url, id: h.url });
    });
  }
  rows.sort((a, b) => b.score - a.score);
  const out = rows.map((x) => x.r);

  // The text itself: "Go to" first when it's an address, "Search" at the end otherwise.
  if (scope === "all" || scope === "history" || scope === "bookmarks") {
    const k = classifyAddress(q);
    if (k?.kind === "url") return [{ kind: "go" as const, key: "go", title: q, detail: "Go to site", id: k.value, url: k.value }, ...out].slice(0, limit);
    if (scope === "all") return [...out.slice(0, limit - 1), { kind: "go" as const, key: "go", title: q, detail: "Search the web", id: q }];
  }
  return out.slice(0, limit);
}

function emptyRows(scope: Scope, src: PaletteSource, limit: number): PaletteRow[] {
  const s = src.state;
  const tabs = openTabs(src);
  const head = (rows: PaletteRow[], section: string) => rows.map((r, i) => (i === 0 ? { ...r, section } : r));
  const closed = closedTabs(s).map((c): PaletteRow => ({ kind: "closed", key: `closed-${c.tab.id}-${c.closedMs}`, title: c.tab.title || hostOf(c.tab.url), detail: "Recently closed", url: c.tab.url, id: c.tab.id }));
  switch (scope) {
    case "tabs": {
      const hide = hiddenSpaces(s, src.unlocked);
      const arch = (src.archived ?? []).filter((a) => !hide.has(a.space)).map((a): PaletteRow => ({ kind: "archived", key: `arch-${a.id}`, title: a.title || hostOf(a.url), detail: "Archived", url: a.url, id: a.id }));
      return [...head(tabs.map((t) => tabRow(s, t)), "Open tabs"), ...head(closed, "Recently closed"), ...head(arch, "Archived")].slice(0, limit);
    }
    case "bookmarks":
      return [...s.bookmarks].sort((a, b) => b.createdMs - a.createdMs).slice(0, limit).map((b) => ({ kind: "bookmark", key: `bm-${b.id}`, title: b.title || hostOf(b.url) || b.url, detail: hostOf(b.url), url: b.url, id: b.id }));
    case "history":
      return src.history.slice(0, limit).map((h) => ({ kind: "history", key: `h-${h.url}`, title: h.title || hostOf(h.url) || h.url, detail: hostOf(h.url), url: h.url, id: h.url }));
    case "actions": {
      const acts = liveActions(s, src.ctx);
      return GROUP_ORDER.flatMap((g) => head(acts.filter((c) => c.group === g).map(actionRow), g));
    }
    default: {
      const suggested = COMMANDS.filter((c) => c.suggest && available(c, src.ctx)).map(actionRow);
      return [...head(tabs.slice(0, 5).map((t) => tabRow(s, t)), "Recent tabs"), ...head(closed.slice(0, 2), "Recently closed"), ...head(suggested, "Actions")].slice(0, limit);
    }
  }
}

// ---- What picking a row does ----

export type Outcome =
  | { type: "tab"; id: string; spaceId?: string }
  | { type: "open"; text: string }
  | { type: "unarchive"; id: string }
  | { type: "steps"; steps: Step[] }
  | { type: "scope"; scope: Exclude<Scope, "all"> }
  | { type: "split"; other: string }
  | { type: "none" };

/** The open tab showing this page, for Ctrl+Enter (Dia: jump to a tab you already have). */
export function openTabFor(row: PaletteRow, src: Pick<PaletteSource, "state" | "unlocked">): { id: string; spaceId?: string } | null {
  const s = src.state;
  if (row.kind === "tab") return { id: row.id, spaceId: row.spaceId };
  if (!row.url) return null;
  const hide = hiddenSpaces(s, src.unlocked);
  const want = urlId(row.url);
  const t = s.tabs.find((x) => !x.archivedMs && x.id !== s.activeTab && !hide.has(x.spaceId) && urlId(x.url) === want);
  return t ? { id: t.id, spaceId: t.spaceId !== s.activeSpace ? t.spaceId : undefined } : null;
}

/** Enter on a row (or Ctrl+Enter, which switches to an open tab of that page when there is one). */
export function outcomeFor(row: PaletteRow | undefined, src: PaletteSource, o: { switchTab?: boolean } = {}): Outcome {
  if (!row) return { type: "none" };
  if (src.mode === "split") return row.kind === "tab" ? { type: "split", other: row.id } : { type: "none" };
  if (o.switchTab) {
    const t = openTabFor(row, src);
    if (t) return { type: "tab", ...t };
  }
  switch (row.kind) {
    case "tab": return { type: "tab", id: row.id, spaceId: row.spaceId };
    case "archived": return { type: "unarchive", id: row.id };
    case "scope": return { type: "scope", scope: row.id as Exclude<Scope, "all"> };
    case "action": {
      const steps = planCommand(row.id, src.state, src.ctx);
      return steps.length ? { type: "steps", steps } : { type: "none" };
    }
    case "go": return { type: "open", text: row.id };
    default: return row.url ? { type: "open", text: row.url } : { type: "none" };
  }
}
