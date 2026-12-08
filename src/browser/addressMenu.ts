// Paste and go (docs/plans/find-and-share.md): the address bar's right-click menu is Lens's own text
// field menu (Cut, Copy, Paste, Select all; src/menu) with "Paste and go" after Paste, or "Paste
// and search" when the clipboard holds words rather than an address. Ctrl+Shift+V in the box does
// the same in one key. Used by the toolbar's address box and the new-tab search (SearchBox.tsx).
import type React from "react";
import { invoke } from "@tauri-apps/api/core";
import { measure } from "../menu/appMenu";
import { appMenu } from "../menu/appMenuModel";
import { classifyAddress } from "./model";

/** "go" for an address, "search" for anything else worth searching, null for nothing. */
export function pasteKind(text: string | null | undefined): "go" | "search" | null {
  const k = classifyAddress(String(text ?? "").replace(/\s+/g, " ").trim());
  if (!k) return null;
  return k.kind === "url" ? "go" : "search";
}

/** The clipboard's text, read by Lens (the frame can't read it without asking). */
export async function clipboardText(): Promise<string | null> {
  try {
    const t = await invoke<string | null>("menu_clipboard_text");
    return t && t.trim() ? t.trim().slice(0, 8000) : null;
  } catch {
    return null;
  }
}

export interface AddressMenuDeps {
  /** Goes to (or searches for) the pasted text, as Enter would. */
  go(text: string): void;
  /** The menu opened or closed (Lens Browser hides the page while it's up: it's drawn below the bar). */
  onOpen?(open: boolean): void;
}

/** Right-click on the address box: Lens's field menu with Paste and go. */
export function openAddressMenu(e: React.MouseEvent<HTMLInputElement>, deps: AddressMenuDeps): void {
  if (e.shiftKey) return; // Shift+right-click keeps WebView2's own menu (spelling), as everywhere in Lens
  e.preventDefault();
  const native = e.nativeEvent;
  const m = measure(native);
  const byKey = !native.clientX && !native.clientY;
  void clipboardText().then(async (clip) => {
    const kind = pasteKind(clip);
    const menu = appMenu({ ...m.facts, field: m.facts.field ? { ...m.facts.field, pasteGo: kind } : null });
    if (!menu) return;
    deps.onOpen?.(true);
    const { openAppMenu } = await import("../menu/AppMenuView");
    openAppMenu(menu, m.target, m.facts.selection, m.x, m.y, byKey, {
      run: { paste_go: () => { if (clip) deps.go(clip); } },
      onClose: () => deps.onOpen?.(false),
    });
  });
}

/** Ctrl+Shift+V in the box: paste and go. Returns true when it took the key. */
export function pasteAndGoKey(e: React.KeyboardEvent<HTMLInputElement>, go: (text: string) => void): boolean {
  if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.altKey || e.key.toLowerCase() !== "v") return false;
  e.preventDefault();
  void clipboardText().then((clip) => { if (pasteKind(clip)) go(clip!); });
  return true;
}
