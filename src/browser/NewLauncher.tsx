// Hold + (or right-click it) for everything you can start: a tab, a chat with Lens, a split, a note,
// a folder, a space, the tab you just closed, the link you copied, or the Lens Store (2026-12-05,
// Campton: "when user holds this tab button, extend a window for types of tabs"). A short tap on +
// still opens a new tab straight away. Items are pure (launcherItems) and tested in
// src/__tests__/browserLauncher.test.ts.
import React, { useEffect, useRef } from "react";
import type { BrowserState } from "./api";
import { hostOf, sidebarModel } from "./model";
import { AppWindow, BookOpen, ClipboardPaste, Columns2, FolderPlus, History, LayoutGrid, Plus, Search, SquarePen, Store, StickyNote } from "lucide-react";

export type LaunchId = "tab" | "chat" | "paste" | "reopen" | "note" | "split" | "reader" | "folder" | "space" | "app" | "find" | "store";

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
export function launcherItems(o: { ai: boolean; hasTab: boolean; store: boolean; split?: boolean; apps?: LaunchApp[] }): LaunchItem[] {
  const row = (x: Omit<LaunchItem, "key">): LaunchItem => ({ ...x, key: x.id });
  const all: (LaunchItem | false)[] = [
    row({ id: "tab", group: 0, label: "New tab", line: "A blank page to search or type an address", keys: "Ctrl T" }),
    o.ai && row({ id: "chat", group: 0, label: "Chat with Lens", line: "A new chat: ask anything, about this page or not" }),
    row({ id: "paste", group: 0, label: "Paste and go", line: "Open the link you copied" }),
    row({ id: "reopen", group: 0, label: "Reopen closed tab", line: "Bring back the tab you just closed", keys: "Ctrl Shift T" }),
    o.hasTab && row({ id: "note", group: 1, label: "Note on this page", line: "Notes kept with this page" }),
    o.hasTab && row(o.split ? { id: "split", group: 1, label: "Close split view", line: "Back to one page", keys: "Ctrl Shift S" } : { id: "split", group: 1, label: "Split view", line: "This page beside your last one", keys: "Ctrl Shift S" }),
    o.hasTab && row({ id: "reader", group: 1, label: "Reader view", line: "Just the words of this page" }),
    row({ id: "folder", group: 2, label: "Folder", line: "Group tabs in this space" }),
    row({ id: "space", group: 2, label: "Space", line: "A fresh set of tabs for something else" }),
    ...(o.apps ?? []).slice(0, MAX_APPS).map((a, i): LaunchItem => ({ id: "app", group: 3, key: `app-${i}-${a.url}`, label: a.title, line: a.appId ? (a.window ? "Opens in its own window" : "Opens in a tab") : a.tabId ? "Your pinned tab" : "Your pinned site", tabId: a.tabId, url: a.url, appId: a.appId, window: a.window })),
    row({ id: "find", group: 4, label: "Find a tab", line: "Search your open tabs", keys: "Ctrl Shift A" }),
    o.store && row({ id: "store", group: 4, label: "Lens Store", line: "Apps, games and themes" }),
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
  store: <Store size={16} />,
};

/** How long a press counts as a hold, ms. */
export const HOLD_MS = 450;

/**
 * Press-and-hold on a button: `onHold` after HOLD_MS (the click that follows is swallowed), and on
 * right-click or the menu key too. A short press is an ordinary click.
 */
export function useHold(onHold: (el: HTMLElement) => void) {
  const timer = useRef(0);
  const held = useRef(false);
  const stop = () => window.clearTimeout(timer.current);
  useEffect(() => stop, []);
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      held.current = false;
      const el = e.currentTarget;
      stop();
      timer.current = window.setTimeout(() => {
        held.current = true;
        onHold(el);
      }, HOLD_MS);
    },
    onPointerUp: () => {
      stop();
      // A hold released off the button fires no click: forget it, so the next Enter still works.
      window.setTimeout(() => (held.current = false), 0);
    },
    onPointerLeave: stop,
    onPointerCancel: stop,
    onClickCapture: (e: React.MouseEvent) => {
      if (!held.current) return;
      held.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
      e.preventDefault();
      e.stopPropagation();
      stop();
      onHold(e.currentTarget);
    },
  };
}

/** Where the window opens: under the button, kept inside the window. */
export function launcherAt(r: { left: number; right: number; bottom: number; top: number }, vw: number, vh: number, w = 260, h = 380): { x: number; y: number } {
  const x = Math.round(Math.min(Math.max(8, r.left), Math.max(8, vw - w - 8)));
  const below = r.bottom + 6;
  const y = Math.round(below + h <= vh - 8 ? below : Math.max(8, r.top - h - 6));
  return { x, y };
}

export function NewLauncher({ at, items, onPick, onClose, appIcon }: { at: { x: number; y: number }; items: LaunchItem[]; onPick(item: LaunchItem): void; onClose(): void; appIcon?(url: string, title: string): React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) close.current();
    };
    // Escape closes it wherever focus is (the page is hidden while it's open).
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
      const step = ({ ArrowDown: 1, ArrowUp: -1 } as Record<string, number>)[e.key];
      if (!step) return;
      j = i < 0 ? 0 : (i + step + els.length) % els.length;
    }
    e.preventDefault();
    els[j]?.focus();
  };
  return (
    <div
      ref={box}
      className="lb-launch"
      role="menu"
      aria-label="Start something new"
      style={{ left: at.x, top: at.y }}
      onKeyDown={keys}
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) close.current(); }}
    >
      {items.map((it, i) => (
        // "Your apps" gets a quiet heading so it reads as yours, not as more things to make.
        <React.Fragment key={it.key}>
          {i > 0 && items[i - 1].group !== it.group ? <div className="lb-launch-rule" role="separator" /> : null}
          {it.id === "app" && items[i - 1]?.id !== "app" ? <p className="lb-launch-sub" aria-hidden>Your apps</p> : null}
          <button data-weight="light" role="menuitem" className="lb-launch-item" aria-description={it.line} onClick={() => onPick(it)}>
            <span className="lb-launch-icon" aria-hidden>{it.id === "app" ? (it.window ? <AppWindow size={16} /> : appIcon?.(it.url ?? "", it.label)) : ICONS[it.id]}</span>
            <span className="lb-launch-label">{it.label}</span>
            {it.window ? <AppWindow size={13} className="lb-launch-win" aria-hidden /> : null}
            {it.keys ? <kbd className="lb-kbd">{it.keys}</kbd> : null}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
}
