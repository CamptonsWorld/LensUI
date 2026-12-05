// The right-click menu in Lens's own windows (docs/plans/context-menu.md, wave 2). Installed once
// per window by main.tsx. Listens on the window in the bubble phase, so a surface with its own menu
// (the Dock, the launcher, the desktop row: they cancel the event) keeps it. A text field or
// selected text gets the shared menu; anywhere else there is nothing that fits, so in a release
// build no menu opens at all (WebView2's own Back / Refresh / Print don't belong in an app).
// Shift+right-click still shows WebView2's menu (spelling suggestions). The React part loads on the
// first right-click, so it costs nothing at start-up.
import { invoke } from "@tauri-apps/api/core";
import { oops } from "../ui/oops";
import { appMenu, type AppFacts, type MenuRow } from "./appMenuModel";

const TEXT_INPUTS = /^(text|search|email|url|tel|password|number)$/i;

/** What the open menu was opened on: the field and its selection, to put back before a row runs. */
export interface MenuTarget {
  field: HTMLElement | null;
  isInput: boolean;
  start: number;
  end: number;
  range: Range | null;
}

export function fieldOf(t: EventTarget | null): HTMLElement | null {
  const el = t as HTMLElement | null;
  if (!el || el.nodeType !== 1) return null;
  if (el.tagName === "TEXTAREA") return el;
  if (el.tagName === "INPUT" && TEXT_INPUTS.test((el as HTMLInputElement).type || "text")) return el;
  if (el.isContentEditable) {
    let root = el;
    while (root.parentElement && root.parentElement.isContentEditable) root = root.parentElement;
    return root;
  }
  return null;
}

function onSelection(x: number, y: number): boolean {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return false;
  for (let i = 0; i < sel.rangeCount; i++) {
    for (const r of Array.from(sel.getRangeAt(i).getClientRects())) {
      if (x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2) return true;
    }
  }
  return false;
}

/** Measures what a right-click landed on. */
export function measure(e: MouseEvent): { facts: AppFacts; target: MenuTarget; x: number; y: number } {
  const t = (e.composedPath?.()[0] as HTMLElement) || (e.target as HTMLElement);
  let x = e.clientX, y = e.clientY;
  if (!x && !y && t?.getBoundingClientRect) {
    const b = t.getBoundingClientRect();
    x = Math.max(4, b.left + 8);
    y = Math.max(4, b.top + Math.min(b.height, 24));
  }
  const field = fieldOf(t);
  const target: MenuTarget = { field, isInput: false, start: 0, end: 0, range: null };
  let selection = "";
  let facts: AppFacts["field"] = null;
  if (field) {
    const isInput = field.tagName === "INPUT" || field.tagName === "TEXTAREA";
    const f = field as HTMLInputElement;
    let has = false;
    if (isInput) {
      try {
        target.start = f.selectionStart ?? 0;
        target.end = f.selectionEnd ?? 0;
      } catch {
        /* number inputs have no selection */
      }
      has = target.end > target.start;
      if (has) selection = f.value.slice(target.start, target.end);
    } else {
      const s = window.getSelection();
      has = !!(s && !s.isCollapsed && s.anchorNode && field.contains(s.anchorNode));
      if (has && s) {
        selection = String(s);
        target.range = s.getRangeAt(0).cloneRange();
      }
    }
    target.isInput = isInput;
    facts = { password: field.tagName === "INPUT" && /^password$/i.test(f.type), readOnly: !!(f.readOnly || f.disabled), hasSelection: has };
  } else if (onSelection(x, y)) {
    const s = window.getSelection()!;
    selection = String(s);
    target.range = s.getRangeAt(0).cloneRange();
  }
  return { facts: { selection: selection.slice(0, 20000), field: facts }, target, x, y };
}

/** Puts the field and its selection back the way they were when the menu opened. */
export function restore(t: MenuTarget): HTMLElement | null {
  if (t.field && t.field.isConnected) {
    t.field.focus({ preventScroll: true });
    if (t.isInput) {
      try {
        (t.field as HTMLInputElement).setSelectionRange(t.start, t.end);
      } catch {
        /* ignore */
      }
    } else if (t.range) {
      const s = window.getSelection();
      s?.removeAllRanges();
      s?.addRange(t.range);
    }
    return t.field;
  }
  if (t.range) {
    const s = window.getSelection();
    s?.removeAllRanges();
    s?.addRange(t.range);
  }
  return null;
}

/** Runs a row. `text` is the selection the menu was opened on. */
export async function runRow(row: MenuRow, t: MenuTarget, text: string, deps: { flash: (msg: string) => void }): Promise<void> {
  const exec = (cmd: string, value?: string) => {
    try {
      return document.execCommand(cmd, false, value);
    } catch {
      return false;
    }
  };
  switch (row.id) {
    case "undo":
    case "redo":
    case "cut":
      restore(t);
      exec(row.id);
      return;
    case "copy":
      restore(t);
      if (!exec("copy")) await navigator.clipboard?.writeText(text).catch(oops("Couldn't copy that. Try again."));
      return;
    case "select_all": {
      const el = restore(t);
      if (el && t.isInput) (el as HTMLInputElement).select();
      else if (el) window.getSelection()?.selectAllChildren(el);
      return;
    }
    case "paste": {
      let clip: string | null = null;
      try {
        clip = await invoke<string | null>("menu_clipboard_text");
      } catch {
        return deps.flash("Couldn't read the clipboard. Try again.");
      }
      if (!clip) return deps.flash("There's no text on the clipboard to paste.");
      const el = restore(t);
      if (!el) return;
      // The field's own paste handling first, then the text goes in where the caret was.
      let taken = false;
      try {
        const dt = new DataTransfer();
        dt.setData("text/plain", clip);
        taken = !el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
      } catch {
        /* older engines */
      }
      if (!taken) exec("insertText", clip);
      return;
    }
    case "search_web":
      await invoke("browser_open", { url: `https://duckduckgo.com/?q=${encodeURIComponent(text.replace(/\s+/g, " ").trim().slice(0, 200))}`, source: "Lens" }).catch(() =>
        deps.flash("Couldn't open Lens Browser. Try again.")
      );
      return;
    case "shelf_add": {
      const { shelfAdd } = await import("../shelf/contract");
      await shelfAdd({ kind: "selection", title: text.trim().slice(0, 80), text, source_app: "Lens" }).then(
        () => deps.flash("Added to Shelf."),
        () => deps.flash("Couldn't add that to Shelf. Try again.")
      );
      return;
    }
  }
}

let installed = false;

/** Starts the menu in this window (once). `nativeElsewhere`: where nothing fits, leave WebView2's own
 *  menu (dev builds, for Inspect); otherwise no menu opens there. */
export function installAppMenu(opts: { nativeElsewhere?: boolean } = {}): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("contextmenu", (e) => {
    if (e.defaultPrevented || e.shiftKey) return;
    const m = measure(e);
    const menu = appMenu(m.facts);
    if (!menu && opts.nativeElsewhere) return;
    e.preventDefault();
    if (menu) void import("./AppMenuView").then((v) => v.openAppMenu(menu, m.target, m.facts.selection, m.x, m.y, !e.clientX && !e.clientY));
  });
}
