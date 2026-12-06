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
  label: string;
  line: string;
  keys?: string;
}

/** What the window offers right now: Lens chat only with Lens on, a split only with a page open. */
export function launcherItems(o: { ai: boolean; hasTab: boolean; store: boolean }): LaunchItem[] {
  const all: (LaunchItem | false)[] = [
    { id: "tab", label: "New tab", line: "A blank page to search or type an address", keys: "Ctrl T" },
    o.ai && { id: "chat", label: "Chat with Lens", line: "Ask anything, about this page or not", keys: "Ctrl Shift L" },
    o.hasTab && { id: "split", label: "Split view", line: "This page beside your last one", keys: "Ctrl Shift S" },
    { id: "note", label: "Note", line: "Jot something down beside your tabs" },
    { id: "folder", label: "Folder", line: "Group tabs in this space" },
    { id: "space", label: "Space", line: "A fresh set of tabs for something else" },
    { id: "reopen", label: "Reopen closed tab", line: "Bring back the tab you just closed", keys: "Ctrl Shift T" },
    { id: "paste", label: "Paste and go", line: "Open the link you copied" },
    o.store && { id: "store", label: "Lens Store", line: "Apps, games and themes" },
  ];
  return all.filter((x): x is LaunchItem => !!x);
}

const ICONS: Record<LaunchId, React.ReactNode> = {
  tab: <Plus size={18} />,
  chat: <SquarePen size={18} />,
  split: <Columns2 size={18} />,
  note: <StickyNote size={18} />,
  folder: <FolderPlus size={18} />,
  space: <LayoutGrid size={18} />,
  reopen: <History size={18} />,
  paste: <ClipboardPaste size={18} />,
  store: <Store size={18} />,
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
    onPointerUp: stop,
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
      stop();
      onHold(e.currentTarget);
    },
  };
}

/** Where the window opens: under the button, kept inside the window. */
export function launcherAt(r: { left: number; right: number; bottom: number; top: number }, vw: number, vh: number, w = 360, h = 420): { x: number; y: number } {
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
    window.addEventListener("pointerdown", away, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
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
    // Arrows move through the grid: left and right by one, up and down by a row of three.
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 }[e.key];
    if (!step) return;
    e.preventDefault();
    const els = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]")];
    const i = els.indexOf(document.activeElement as HTMLElement);
    const j = i < 0 ? 0 : Math.min(els.length - 1, Math.max(0, i + step));
    els[j]?.focus();
  };
  return (
    <div ref={box} className="lb-launch" role="menu" aria-label="Start something new" style={{ left: at.x, top: at.y }} onKeyDown={keys}>
      <p className="lb-launch-head">Start something new</p>
      <div className="lb-launch-grid">
        {items.map((it) => (
          <button data-weight="light" key={it.id} role="menuitem" className="lb-launch-item" aria-description={it.line} onClick={() => onPick(it.id)}>
            <span className="lb-launch-icon" aria-hidden>{ICONS[it.id]}</span>
            <span className="lb-launch-label">{it.label}</span>
            {it.keys ? <kbd className="lb-kbd">{it.keys}</kbd> : null}
          </button>
        ))}
      </div>
      <p className="lb-launch-foot">Tap + for a new tab. Hold it, or right-click it, for this.</p>
    </div>
  );
}
