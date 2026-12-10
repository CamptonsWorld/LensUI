// The desktop row (docs/plans/desktop-row.md): what the row shows, and where it sits. Pure, so it
// is unit-tested (src/__tests__/deskRow.test.ts).
//
// The row is only a view. Nothing here moves, renames or deletes a file: the row reads the desktop
// list Lens already has (list_desktop_items_cmd), sorts it into five kinds, and leaves out what the
// person pinned to stay on the desktop. Pins are paths in config.func.desktopRowPins.
import type { LensConfig } from "../types/lens";
import { kindOf, type DItem } from "../surfaces/desktop/organiseModel";
import type { DesktopItemLike } from "../utils/desktopGroups";
import type { LensItem } from "../magic/lensPanModel";

export type RowKind = "folders" | "apps" | "images" | "documents" | "other";

export interface RowKindDef {
  id: RowKind;
  label: string;
  /** One item, for the screen reader ("3 images"). */
  one: string;
  many: string;
}

/** The row's order, left to right. */
export const ROW_KINDS: readonly RowKindDef[] = [
  { id: "folders", label: "Folders", one: "folder", many: "folders" },
  { id: "apps", label: "Apps", one: "app", many: "apps" },
  { id: "images", label: "Images", one: "image", many: "images" },
  { id: "documents", label: "Documents", one: "document", many: "documents" },
  { id: "other", label: "Other", one: "item", many: "items" },
];

/** Files that start a program, so they belong with the apps. */
const APP_EXTS = new Set(["exe", "url", "appref-ms", "website"]);
/** An .exe named like an installer ("SteamSetup.exe", "OBS-Installer.exe") isn't an app yet. */
const INSTALLER_NAME = /setup|install/i;

/** Which of the row's five kinds an item goes in. */
export function rowKindOf(item: DItem): RowKind {
  if (item.isDir) return "folders";
  const ext = item.ext.toLowerCase();
  if (item.isShortcut || (APP_EXTS.has(ext) && !(ext === "exe" && INSTALLER_NAME.test(item.name)))) return "apps";
  const k = kindOf(item).id;
  if (k === "images") return "images";
  if (k === "documents" || k === "code") return "documents";
  return "other";
}

const byName = (a: DItem, b: DItem) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });

/** Pins compare without case, like Windows paths. */
const pinKey = (p: string) => p.toLowerCase();

export interface RowGroup {
  kind: RowKindDef;
  items: DItem[];
}

/**
 * The row: every kind that has something in it, in the row's order, each sorted by name. Pinned
 * items stay on the desktop, so they're left out. An empty kind isn't shown.
 */
export function rowGroups(items: DItem[], pins: string[] = []): RowGroup[] {
  const pinned = new Set(pins.map(pinKey));
  const out = new Map<RowKind, DItem[]>();
  for (const it of items) {
    if (pinned.has(pinKey(it.path))) continue;
    const k = rowKindOf(it);
    const list = out.get(k);
    if (list) list.push(it);
    else out.set(k, [it]);
  }
  return ROW_KINDS.filter((k) => out.has(k.id)).map((k) => ({ kind: k, items: out.get(k.id)!.sort(byName) }));
}

/** The pinned items that are still on the desktop, in the order they were pinned. */
export function pinnedItems(items: DItem[], pins: string[] = []): DItem[] {
  const byPath = new Map(items.map((i) => [pinKey(i.path), i]));
  const seen = new Set<string>();
  const out: DItem[] = [];
  for (const p of pins) {
    const k = pinKey(p);
    const it = byPath.get(k);
    if (it && !seen.has(k)) {
      seen.add(k);
      out.push(it);
    }
  }
  return out;
}

/** Pins whose item is no longer on the desktop. */
export function stalePins(items: DItem[], pins: string[] = []): string[] {
  const here = new Set(items.map((i) => pinKey(i.path)));
  return pins.filter((p) => !here.has(pinKey(p)));
}

/** Pins after pinning (`on`) or putting back one path. Never duplicates; keeps the order. */
export function setPinned(pins: string[] = [], path: string, on: boolean): string[] {
  const k = pinKey(path);
  const rest = pins.filter((p) => pinKey(p) !== k);
  return on ? [...rest, path] : rest;
}

/** "3 images", "1 folder". */
export function countLabel(kind: RowKindDef, n: number): string {
  return `${n} ${n === 1 ? kind.one : kind.many}`;
}

// ---- where it sits ----------------------------------------------------------------------------

/** Gap from the screen edge, and under the Top Bar (CSS px). */
export const ROW_MARGIN = 14;
/** The row's height (CSS px): what widgets leave free above them while the row is on. */
export const ROW_HEIGHT = 44;
/** A pinned tile and the gap between tiles (CSS px). */
export const PIN_W = 84;
export const PIN_H = 92;
export const PIN_GAP = 6;

/**
 * The row's top-left inside the desktop host window (the work area): below the Top Bar, and clear
 * of a Dock on the left or top edge.
 */
export function rowOrigin(cfg: Pick<LensConfig, "topBar" | "dock"> | null | undefined): { x: number; y: number } {
  const tb = cfg?.topBar;
  const barOn = !!tb && tb.enabled !== false && tb.autoHide !== "always";
  const bar = barOn ? (tb!.height ?? 34) + (tb!.floating ? 10 : 0) : 0;
  const pos = cfg?.dock?.position ?? "bottom";
  const dock = (cfg?.dock?.iconSize ?? 48) + 28;
  return {
    x: ROW_MARGIN + (pos === "left" ? dock : 0),
    y: ROW_MARGIN + bar + (pos === "top" ? dock : 0),
  };
}

/** Where pinned tiles go: a column under the row, wrapping to the next column at the bottom. */
export function pinRects(n: number, origin: { x: number; y: number }, viewH: number): { x: number; y: number; w: number; h: number }[] {
  const top = origin.y + ROW_HEIGHT + ROW_MARGIN;
  const perCol = Math.max(1, Math.floor((viewH - top - ROW_MARGIN + PIN_GAP) / (PIN_H + PIN_GAP)));
  return Array.from({ length: n }, (_, i) => ({
    x: origin.x + Math.floor(i / perCol) * (PIN_W + PIN_GAP),
    y: top + (i % perCol) * (PIN_H + PIN_GAP),
    w: PIN_W,
    h: PIN_H,
  }));
}

/** How far right the widgets grid starts while pinned tiles take the left (CSS px). */
export function pinsWidth(n: number, origin: { x: number; y: number }, viewH: number): number {
  if (n <= 0) return 0;
  const r = pinRects(n, origin, viewH);
  return Math.max(...r.map((p) => p.x + p.w)) + ROW_MARGIN;
}

/** What the menu's Lens section acts on: an app for a shortcut or program, else the file or folder. */
export function lensItem(it: DesktopItemLike): LensItem {
  const app = !it.isDir && (it.isShortcut || /^(exe|lnk|url|appref-ms)$/i.test(it.ext.replace(/^\./, "")));
  return { kind: it.isDir ? "folderItem" : app ? "dockItem" : "fileItem", id: it.path, label: it.name, path: it.path };
}
