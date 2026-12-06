// Hold + (or right-click it) for everything you can start: a tab, a chat with Lens, a split, a note,
// a folder, a space, the tab you just closed, the link you copied, or the Lens Store (2026-12-05,
// Campton: "when user holds this tab button, extend a window for types of tabs"). A short tap on +
// still opens a new tab straight away. Items are pure (launcherItems) and tested in
// src/__tests__/browserLauncher.test.ts.
import React, { useEffect, useRef } from "react";
import { ClipboardPaste, Columns2, FolderPlus, History, LayoutGrid, Plus, SquarePen, Store, StickyNote } from "lucide-react";

export type LaunchId = "tab" | "chat" | "split" | "note" | "folder" | "space" | "reopen" | "paste" | "store";

export interface LaunchItem {
  id: LaunchId;
  /** Rows of the same group sit together; a thin line separates groups. */
  group: number;
  label: string;
  line: string;
  keys?: string;
}

/** What the window offers right now: Lens chat only with Lens on, a split only with a page open. */
export function launcherItems(o: { ai: boolean; hasTab: boolean; store: boolean; split?: boolean }): LaunchItem[] {
  const all: (LaunchItem | false)[] = [
    { id: "tab", group: 0, label: "New tab", line: "A blank page to search or type an address", keys: "Ctrl T" },
    o.ai && { id: "chat", group: 0, label: "Chat with Lens", line: "A new chat: ask anything, about this page or not" },
    o.hasTab && (o.split ? { id: "split", group: 0, label: "Close split view", line: "Back to one page", keys: "Ctrl Shift S" } : { id: "split", group: 0, label: "Split view", line: "This page beside your last one", keys: "Ctrl Shift S" }),
    { id: "note", group: 1, label: "Note", line: "Jot something down beside your tabs" },
    { id: "folder", group: 1, label: "Folder", line: "Group tabs in this space" },
    { id: "space", group: 1, label: "Space", line: "A fresh set of tabs for something else" },
    { id: "reopen", group: 2, label: "Reopen closed tab", line: "Bring back the tab you just closed", keys: "Ctrl Shift T" },
    { id: "paste", group: 2, label: "Paste and go", line: "Open the link you copied" },
    o.store && { id: "store", group: 3, label: "Lens Store", line: "Apps, games and themes" },
  ];
  return all.filter((x): x is LaunchItem => !!x);
}

const ICONS: Record<LaunchId, React.ReactNode> = {
  tab: <Plus size={16} />,
  chat: <SquarePen size={16} />,
  split: <Columns2 size={16} />,
  note: <StickyNote size={16} />,
  folder: <FolderPlus size={16} />,
  space: <LayoutGrid size={16} />,
  reopen: <History size={16} />,
  paste: <ClipboardPaste size={16} />,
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

export function NewLauncher({ at, items, onPick, onClose }: { at: { x: number; y: number }; items: LaunchItem[]; onPick(id: LaunchId): void; onClose(): void }) {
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
        <React.Fragment key={it.id}>
          {i > 0 && items[i - 1].group !== it.group ? <div className="lb-launch-rule" role="separator" /> : null}
          <button data-weight="light" role="menuitem" className="lb-launch-item" aria-description={it.line} onClick={() => onPick(it.id)}>
            <span className="lb-launch-icon" aria-hidden>{ICONS[it.id]}</span>
            <span className="lb-launch-label">{it.label}</span>
            {it.keys ? <kbd className="lb-kbd">{it.keys}</kbd> : null}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
}
