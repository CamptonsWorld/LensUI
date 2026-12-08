// The right-click menu in Lens's own windows (docs/plans/context-menu.md, wave 2). Same rows,
// labels, icons and order as Lens Browser's menu: both come from page_menu.js. Lens's windows only
// keep the rows that make sense in an app: a text field's Undo…Select all, selected text's Copy and
// Search the web, and the Shelf row. Anywhere else there is nothing that fits, so no menu at all
// (not WebView2's Back / Refresh / Print).
// @ts-ignore — classic script; attaches globalThis.LensPageMenu
import "../../src-tauri/src/browser/page_menu.js";

export interface MenuRow {
  id: string;
  label: string;
  icon: string;
  kbd?: string;
  disabled?: boolean;
}

export interface AppMenu {
  title: string;
  groups: MenuRow[][];
  lens: MenuRow[];
}

export interface AppFacts {
  /** The selected text (in the field, or on the page when the click was on it). */
  selection: string;
  field: { password: boolean; readOnly: boolean; hasSelection: boolean; pasteGo?: "go" | "search" | null } | null;
}

/** Rows Lens's windows can run (appMenu.ts runRow). */
export const APP_ROWS = ["undo", "redo", "cut", "copy", "paste", "paste_go", "select_all", "search_web"] as const;
export const APP_LENS_ROWS = ["shelf_add"] as const;

const PM = (globalThis as any).LensPageMenu as {
  read: (f: unknown) => any;
  build: (ctx: unknown, flags: unknown) => { title: string; groups: any[][]; lens: any[] };
};

const plain = (r: any): MenuRow => ({ id: r.id, label: r.label, icon: r.icon, kbd: r.kbd, disabled: r.disabled || undefined });

/** The menu for a right-click in a Lens window, or null when nothing fits. */
export function appMenu(facts: AppFacts): AppMenu | null {
  const ctx = PM.read({ selection: facts.selection, field: facts.field });
  if (!ctx.kinds.includes("field") && !ctx.kinds.includes("selection")) return null;
  // The AI rows need a page to read; Lens's windows offer the Shelf row only (for now).
  const set = PM.build(ctx, { ai: false, transcripts: false });
  const keep = (ids: readonly string[]) => (r: any) => ids.includes(r.id);
  const groups = set.groups.map((g) => g.filter(keep(APP_ROWS)).map(plain)).filter((g) => g.length);
  // Only text that's really selected goes to the Shelf (a field's selection too).
  const hasText = !!facts.selection.trim() && !(facts.field && facts.field.password);
  const lens = set.lens.filter(keep(APP_LENS_ROWS)).map(plain);
  if (hasText && !lens.length) lens.push({ id: "shelf_add", label: "Add to Shelf", icon: "shelf" });
  return groups.length ? { title: set.title, groups, lens: hasText ? lens : [] } : null;
}

/** Keeps a menu of size w×h inside the window, opening down-right of the pointer when it fits. */
export function placeAt(x: number, y: number, w: number, h: number, vw: number, vh: number, margin = 6): { left: number; top: number; fromLeft: boolean; fromTop: boolean } {
  const left = x + w + margin > vw ? Math.max(margin, x - w) : x;
  const top = y + h + margin > vh ? Math.max(margin, y - h) : y;
  return {
    left: Math.max(margin, Math.min(left, vw - w - margin)),
    top: Math.max(margin, Math.min(top, vh - h - margin)),
    fromLeft: left >= x - 1,
    fromTop: top >= y - 1,
  };
}
