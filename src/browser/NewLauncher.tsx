// Rest the pointer on + (or right-click it) for everything you can start: a tab, a chat with Lens,
// Lens's own apps first (your websites stay in the pane's tiles: 2026-12-07, Campton wants the
// apps here to be Lens's own productivity tools), a split, a note, a folder, a space, the tab you just closed, the link you
// copied, or the Lens Store (2026-12-05, Campton; 2026-12-07: open on hover instead of a hold, Lens
// apps first, and never blank the page). A click on + still opens a new tab straight away. Items
// are pure (launcherItems) and tested in src/__tests__/browserLauncher.test.ts.
import React, { useEffect, useRef } from "react";
import type { BrowserState } from "./api";
import { hostOf, sidebarModel } from "./model";
import { AppWindow, BookOpen, ClipboardPaste, Columns2, FolderPlus, History, LayoutGrid, Plus, Search, SquarePen, Store, StickyNote } from "lucide-react";

export type LaunchId = "tab" | "chat" | "lens" | "paste" | "reopen" | "note" | "split" | "reader" | "folder" | "space" | "app" | "find" | "store";

export interface LaunchItem {
  id: LaunchId;
  /** Rows of the same group sit together; a thin line separates groups. */
  group: number;
  label: string;
  line: string;
  keys?: string;
  /** "Your apps" rows: the pinned tab to switch to, or the page to open. */
  tabId?: string;
  url?: string;
  /** An installed store app, and whether it opens in its own window. */
  appId?: string;
  window?: boolean;
  /** A Lens app (src/coreapps/registry.ts) and its icon, drawn as a tile in the Lens apps grid. */
  coreId?: string;
  icon?: string;
  /** A stable key (apps share the id "app"). */
  key: string;
}

/** One of your apps: a pinned tab or a pinned bookmark, as the pane's tiles show them. */
export interface LaunchApp {
  title: string;
  url: string;
  tabId?: string;
  /** A Lens Store app you installed. */
  appId?: string;
  /** It opens in its own window (a desktop app), not in a tab (a web app). */
  window?: boolean;
}

/** The store apps Lens installed, as rows: web apps open in a tab, desktop apps in their own window. */
export function installedLaunchApps(ids: string[], catalog: { apps: { id: string; name: string; homepage: string; install: { method: string; url?: string } }[] }): LaunchApp[] {
  const out: LaunchApp[] = [];
  for (const id of ids) {
    const a = catalog.apps.find((x) => x.id === id);
    if (!a) continue;
    const web = a.install.method === "web" && !!a.install.url;
    out.push({ title: a.name, url: web ? a.install.url! : a.homepage, appId: a.id, window: !web });
  }
  return out;
}

/** Your apps for the list: pinned tabs first, then pinned sites not already open (the pane's tiles). */
export function launchApps(s: BrowserState, installed: LaunchApp[] = []): LaunchApp[] {
  const m = sidebarModel(s);
  const open = new Set(m.pinned.map((t) => t.url));
  const pinned: LaunchApp[] = [
    ...m.pinned.map((t) => ({ title: t.title || hostOf(t.url), url: t.url, tabId: t.id })),
    ...s.bookmarks.filter((b) => !open.has(b.url)).map((b) => ({ title: b.title || hostOf(b.url), url: b.url })),
  ];
  // Keep room for up to three installed apps when you have them.
  const room = Math.min(installed.length, 3);
  return [...pinned.slice(0, MAX_APPS - room), ...installed].slice(0, MAX_APPS);
}

/** Up to this many of your apps in the list; the rest are in the pane's tiles and the Store. */
export const MAX_APPS = 6;

/**
 * What the list offers right now, grouped: open, make, organise, your apps, more (a Fable pass,
 * 2026-12-05). Lens chat only with Lens on; a note on the page, split and reader only with a page
 * open; your apps only when you have some pinned.
 */
/** Lens's own apps offered first, in this order (2026-12-07, Campton: "prefer our built-in apps"). */
export const LENS_LAUNCH_APPS = ["notes", "timer", "calculator", "color", "clipboard", "feeds", "monitor"] as const;

export function launcherItems(o: { ai: boolean; hasTab: boolean; store: boolean; split?: boolean; apps?: LaunchApp[]; lens?: { id: string; short: string; blurb: string; icon?: string }[] }): LaunchItem[] {
  const row = (x: Omit<LaunchItem, "key">): LaunchItem => ({ ...x, key: x.id });
  const all: (LaunchItem | false)[] = [
    row({ id: "tab", group: 0, label: "New tab", line: "A blank page to search or type an address", keys: "Ctrl T" }),
    o.ai && row({ id: "chat", group: 0, label: "Chat with Lens", line: "A new chat: ask anything, about this page or not" }),
    // Lens apps: a grid of tiles, the Store last.
    ...(o.lens ?? []).map((a): LaunchItem => ({ id: "lens", group: 1, key: `lens-${a.id}`, label: a.short, line: a.blurb, coreId: a.id, icon: a.icon })),
    o.store && row({ id: "store", group: 1, label: "Store", line: "Apps, games and themes in the Lens Store" }),
    o.hasTab && row({ id: "note", group: 2, label: "Note on this page", line: "Notes kept with this page" }),
    o.hasTab && row(o.split ? { id: "split", group: 2, label: "Close split view", line: "Back to one page", keys: "Ctrl Shift S" } : { id: "split", group: 2, label: "Split view", line: "This page beside your last one", keys: "Ctrl Shift S" }),
    o.hasTab && row({ id: "reader", group: 2, label: "Reader view", line: "Just the words of this page" }),
    row({ id: "paste", group: 3, label: "Paste and go", line: "Open the link you copied" }),
    row({ id: "reopen", group: 3, label: "Reopen closed tab", line: "Bring back the tab you just closed", keys: "Ctrl Shift T" }),
    row({ id: "folder", group: 3, label: "Folder", line: "Group tabs in this space" }),
    row({ id: "space", group: 3, label: "Space", line: "A fresh set of tabs for something else" }),
    ...(o.apps ?? []).slice(0, MAX_APPS).map((a, i): LaunchItem => ({ id: "app", group: 4, key: `app-${i}-${a.url}`, label: a.title, line: a.appId ? (a.window ? "Opens in its own window" : "Opens in a tab") : a.tabId ? "Your pinned tab" : "Your pinned site", tabId: a.tabId, url: a.url, appId: a.appId, window: a.window })),
    row({ id: "find", group: 5, label: "Find a tab", line: "Search your open tabs", keys: "Ctrl Shift A" }),
  ];
  return all.filter((x): x is LaunchItem => !!x);
}

const ICONS: Record<Exclude<LaunchId, "app">, React.ReactNode> = {
  tab: <Plus size={16} />,
  chat: <SquarePen size={16} />,
  paste: <ClipboardPaste size={16} />,
  reopen: <History size={16} />,
  note: <StickyNote size={16} />,
  split: <Columns2 size={16} />,
  reader: <BookOpen size={16} />,
  folder: <FolderPlus size={16} />,
  space: <LayoutGrid size={16} />,
  find: <Search size={16} />,
  store: <Store size={18} />,
  lens: null,
};

/** How long the pointer rests on + before the list opens, ms (the Top Bar's hover intent). */
export const HOVER_MS = 350;
/** How long the list waits for the pointer to come back before it folds away, ms. */
export const GRACE_MS = 300;

/**
 * Rest the pointer on + for HOVER_MS (or right-click it, or press the menu key) and `onOpen` runs.
 * A click is an ordinary click: a new tab. Leaving before then cancels.
 */
export function useHold(onOpen: (el: HTMLElement, hover: boolean) => void) {
  const timer = useRef(0);
  // After a click on +, resting there again doesn't pop the list up until the pointer has left.
  const clicked = useRef(false);
  // Opened once on this visit: closing it (Escape, a pick) doesn't bring it straight back.
  const shown = useRef(false);
  // Always the latest handler: a timer set before a re-render calls today's, not a stale one.
  const open = useRef(onOpen);
  open.current = onOpen;
  const stop = () => {
    window.clearTimeout(timer.current);
    timer.current = 0;
  };
  useEffect(() => stop, []);
  const arm = (el: HTMLElement) => {
    stop();
    timer.current = window.setTimeout(() => {
      timer.current = 0;
      // The + can be redrawn while the pointer rests on it (a tab opens, the row reflows): only a
      // button still on screen opens the list, else the next move over the new one does.
      if (el.isConnected) { shown.current = true; open.current(el, true); }
    }, HOVER_MS);
  };
  return {
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === "touch") return;
      clicked.current = false;
      shown.current = false;
      arm(e.currentTarget);
    },
    // A + drawn under a resting pointer gets no pointerenter (Campton, 2026-12-07: "in some cases
    // hovering over new tab does not reveal its window"): the first move over it starts the wait.
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === "touch" || clicked.current || shown.current || timer.current) return;
      arm(e.currentTarget);
    },
    onPointerLeave: () => {
      clicked.current = false;
      shown.current = false;
      stop();
    },
    onPointerDown: () => {
      clicked.current = true;
      stop();
    },
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
      e.preventDefault();
      e.stopPropagation();
      stop();
      open.current(e.currentTarget, false);
    },
  };
}

/** The pointer is still on the list or on the + that opened it (with a small bridge between). */
export function nearLauncher(x: number, y: number, box: DOMRect | null, anchor: { left: number; right: number; top: number; bottom: number } | null, pad = 10): boolean {
  const inside = (r: { left: number; right: number; top: number; bottom: number }) => x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
  if (box && inside(box)) return true;
  if (!anchor) return false;
  if (inside(anchor)) return true;
  // The gap between the button and the list.
  return !!box && x >= Math.min(anchor.left, box.left) - pad && x <= Math.max(anchor.right, box.right) + pad && y >= Math.min(anchor.bottom, box.top) - pad && y <= Math.max(anchor.top, box.bottom) + pad && (y <= box.top || y >= box.bottom);
}

/** The list's width, px (four Lens app tiles across). */
export const LAUNCH_W = 280;

/** Where the list opens: always under the +, unfolding from it (2026-12-07, Campton: "extend from
 *  the mouse and button, not outside it and upwards"). It hangs from the button's left edge, or from
 *  its right edge when there's no room to the right, and scrolls when it's taller than the room. */
export function launcherAt(r: { left: number; right: number; bottom: number; top: number }, vw: number, vh: number, w = 260, h = 380): { x: number; y: number; maxH: number; from: "left" | "right" } {
  const right = r.left + w > vw - 8;
  const x = Math.round(Math.max(8, right ? r.right - w : r.left));
  const y = Math.round(r.bottom + 6);
  return { x, y, maxH: Math.max(160, Math.min(h, vh - y - 8)), from: right ? "right" : "left" };
}

export function NewLauncher({ at, items, onPick, onClose, appIcon, boxRef, leaving, onHover }: { at: { x: number; y: number; maxH?: number; from?: "left" | "right" }; items: LaunchItem[]; onPick(item: LaunchItem): void; onClose(): void; appIcon?(url: string, title: string): React.ReactNode; boxRef?: React.Ref<HTMLDivElement>; leaving?: boolean; onHover?(inside: boolean): void }) {
  const box = useRef<HTMLDivElement | null>(null);
  const setBox = (el: HTMLDivElement | null) => {
    box.current = el;
    if (typeof boxRef === "function") boxRef(el);
    else if (boxRef) (boxRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
  };
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    // Opened by hovering, focus stays put; opened from the keyboard or a right-click, the first row
    // takes it.
    if (!onHover) box.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) close.current();
    };
    // Escape closes it wherever focus is.
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", esc);
      // Back to the + that opened it, unless the pick moved focus somewhere on purpose.
      if (back && (document.activeElement === document.body || !document.activeElement)) back.focus();
    };
  }, []);
  const keys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    // Up and Down move through the list, wrapping; Home and End go to the first and last.
    const els = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]")];
    const i = els.indexOf(document.activeElement as HTMLElement);
    let j: number | null = null;
    if (e.key === "Home") j = 0;
    else if (e.key === "End") j = els.length - 1;
    else {
      const step = ({ ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[e.key];
      if (!step) return;
      j = i < 0 ? 0 : (i + step + els.length) % els.length;
    }
    e.preventDefault();
    els[j]?.focus();
  };
  const tiles = items.filter((it) => it.group === 1);
  const rows = items.filter((it) => it.group !== 1);
  const row = (it: LaunchItem, i: number, list: LaunchItem[]) => (
    // "Your apps" gets a quiet heading so it reads as yours, not as more things to make.
    <React.Fragment key={it.key}>
      {i > 0 && list[i - 1].group !== it.group ? <div className="lb-launch-rule" role="separator" /> : null}
      {it.id === "app" && list[i - 1]?.id !== "app" ? <p className="lb-launch-sub" aria-hidden>Your apps</p> : null}
      <button data-weight="light" role="menuitem" className="lb-launch-item" aria-description={it.line} onClick={() => onPick(it)}>
        <span className="lb-launch-icon" aria-hidden>{it.id === "app" ? (it.window ? <AppWindow size={16} /> : appIcon?.(it.url ?? "", it.label)) : ICONS[it.id as Exclude<LaunchId, "app">]}</span>
        <span className="lb-launch-label">{it.label}</span>
        {it.window ? <AppWindow size={13} className="lb-launch-win" aria-hidden /> : null}
        {it.keys ? <kbd className="lb-kbd">{it.keys}</kbd> : null}
      </button>
    </React.Fragment>
  );
  const head = rows.filter((it) => it.group === 0);
  const rest = rows.filter((it) => it.group !== 0);
  return (
    <div
      ref={setBox}
      className={`lb-launch${leaving ? " is-leaving" : ""}`}
      role="menu"
      aria-label="Start something new"
      style={{ left: at.x, top: at.y, maxHeight: at.maxH, transformOrigin: at.from === "right" ? "top right" : "top left" }}
      onKeyDown={keys}
      onPointerEnter={onHover ? () => onHover(true) : undefined}
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) close.current(); }}
    >
      {head.map((it, i) => row(it, i, head))}
      {tiles.length ? (
        <>
          <div className="lb-launch-rule" role="separator" />
          <p className="lb-launch-sub" aria-hidden>Lens apps</p>
          <div className="lb-launch-tiles" role="group" aria-label="Lens apps">
            {tiles.map((it) => (
              <button key={it.key} data-weight="medium" role="menuitem" className="lb-launch-tile" aria-label={it.id === "store" ? "Lens Store" : `Lens ${it.label}`} aria-description={it.line} onClick={() => onPick(it)}>
                <span className="lb-launch-tile-icon" aria-hidden>{it.icon ? <img src={it.icon} alt="" draggable={false} /> : ICONS[it.id as Exclude<LaunchId, "app">]}</span>
                <span className="lb-launch-tile-name">{it.label}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}
      {rest.length ? <div className="lb-launch-rule" role="separator" /> : null}
      {rest.map((it, i) => row(it, i, rest))}
    </div>
  );
}
