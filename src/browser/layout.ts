// Lens Browser layouts (Make it yours › Layout). Presets for the common browser shapes, and every
// part of them as its own switch. Every field defaults to what Lens does today, so the default look
// and settings saved before this existed are untouched. Pure; tested in
// src/__tests__/browserLayout.test.ts. Plan: docs/plans/browser-layouts.md.
import type { Appearance, SidebarPrefs } from "./api";

export type PresetId = "lens" | "top" | "side" | "sidebar" | "compact" | "rail" | "custom";

export interface LayoutPrefs {
  /** The preset last picked; "custom" once anything is changed by hand. */
  preset: PresetId;
  /** Back, forward, reload and the address live at the top of the left pane (no top row while it's open). */
  addressInSidebar: boolean;
  /** The page sits in a framed card with a gap around it. */
  pageFrame: boolean;
  /** Gap around the framed page, px. */
  frameGap: number;
  /** Frame corner radius, px. */
  frameRadius: number;
  /** Where the window buttons sit in the pane's top row when the address is in the pane. */
  lights: "start" | "end";
  /** The pane's + opens a menu (new tab, folder, space, chat) instead of opening a tab. */
  newMenu: boolean;
  showBack: boolean;
  showForward: boolean;
  showReload: boolean;
  showBookmark: boolean;
  showReader: boolean;
  /** Pinned app tiles in the pane. */
  showTiles: boolean;
  /** The pane's foot keys (you, start page, store, settings). Off by default: they live in the
   *  menu under your picture at the top of the pane (2026-12-05, Campton). */
  showFoot: boolean;
  /** The top left of the pane: your picture (opens the You menu) or the Lens mark. */
  badge: "you" | "lens";
  /** The words beside that picture: the space you're in (default), your name, or nothing. */
  badgeLabel: "space" | "name" | "none";
  /** Where pinned tabs sit with side tabs and a tab row: as icons at the start of the row (default,
   *  2026-12-07, Campton) or at the top of the pane. Tabs on top always keep them in the strip.
   *  "hidden": nowhere until one is open (it shows while it's open, with its ×); they stay pinned and
   *  Search tabs (Ctrl Shift A) still finds them (2026-12-11, ORION: "where pinned tabs are … or off"). */
  pins: "row" | "pane" | "hidden";
  /** Which end of the tab row pinned tabs sit at: the start (default) or the end (2026-12-09,
   *  Campton: "pinned can be on one side or the other"). */
  pinSide: "start" | "end";
  /** A row of your bookmarks under the address bar: off (default), always, or only on the new tab
   *  page, like the bookmarks bar in Chrome and Edge (2026-12-11, ORION). */
  bookmarksBar: "off" | "always" | "newtab";
  /** Shows every control in Make it yours. */
  advanced: boolean;
}

export const FRAME_GAP = { min: 0, max: 20 } as const;
export const FRAME_RADIUS = { min: 0, max: 20 } as const;

export const DEFAULT_LAYOUT: LayoutPrefs = {
  preset: "lens",
  addressInSidebar: false,
  pageFrame: false,
  frameGap: 8,
  frameRadius: 10,
  lights: "end",
  newMenu: false,
  showBack: true,
  showForward: true,
  showReload: true,
  showBookmark: true,
  showReader: true,
  showTiles: true,
  showFoot: false,
  badge: "you",
  badgeLabel: "space",
  pins: "row",
  pinSide: "start",
  bookmarksBar: "off",
  advanced: false,
};

const PRESET_IDS: PresetId[] = ["lens", "top", "side", "sidebar", "compact", "rail", "custom"];

const clamp = (v: unknown, r: { min: number; max: number }, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(r.max, Math.max(r.min, v))) : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

/** A complete, valid LayoutPrefs from whatever was saved (missing or odd fields take defaults). */
export function layoutOf(a: Pick<Appearance, "layout"> | null | undefined): LayoutPrefs {
  const l = (a?.layout ?? {}) as Partial<LayoutPrefs>;
  const d = DEFAULT_LAYOUT;
  return {
    preset: PRESET_IDS.includes(l.preset as PresetId) ? (l.preset as PresetId) : d.preset,
    addressInSidebar: bool(l.addressInSidebar, d.addressInSidebar),
    pageFrame: bool(l.pageFrame, d.pageFrame),
    frameGap: clamp(l.frameGap, FRAME_GAP, d.frameGap),
    frameRadius: clamp(l.frameRadius, FRAME_RADIUS, d.frameRadius),
    lights: l.lights === "start" ? "start" : "end",
    newMenu: bool(l.newMenu, d.newMenu),
    showBack: bool(l.showBack, d.showBack),
    showForward: bool(l.showForward, d.showForward),
    showReload: bool(l.showReload, d.showReload),
    showBookmark: bool(l.showBookmark, d.showBookmark),
    showReader: bool(l.showReader, d.showReader),
    showTiles: bool(l.showTiles, d.showTiles),
    showFoot: bool(l.showFoot, d.showFoot),
    badge: l.badge === "lens" ? "lens" : "you",
    badgeLabel: l.badgeLabel === "name" || l.badgeLabel === "none" ? l.badgeLabel : "space",
    pins: l.pins === "pane" || l.pins === "hidden" ? l.pins : "row",
    pinSide: l.pinSide === "end" ? "end" : "start",
    bookmarksBar: l.bookmarksBar === "always" || l.bookmarksBar === "newtab" ? l.bookmarksBar : "off",
    advanced: bool(l.advanced, d.advanced),
  };
}

/** What a preset sets. Colours, type and the Advanced keys are never touched. */
interface PresetPatch {
  tabsLayout: Appearance["tabsLayout"];
  tabStyle?: NonNullable<Appearance["tabStyle"]>;
  tabRow?: boolean;
  tabRowAbove?: boolean;
  density?: Appearance["density"];
  sidebar?: Partial<SidebarPrefs>;
  layout: Pick<LayoutPrefs, "addressInSidebar" | "pageFrame" | "newMenu"> & Partial<Pick<LayoutPrefs, "lights">>;
}

export interface Preset {
  id: Exclude<PresetId, "custom">;
  label: string;
  line: string;
  patch: PresetPatch;
}

export const PRESETS: Preset[] = [
  {
    id: "lens",
    label: "Lens",
    line: "Tabs in the pane, plus a slim row under the address bar.",
    patch: { tabsLayout: "vertical", tabRow: true, tabRowAbove: false, density: "comfortable", sidebar: { mode: "full" }, layout: { addressInSidebar: false, pageFrame: false, newMenu: false, lights: "end" } },
  },
  {
    id: "top",
    label: "Tabs on top",
    line: "A strip of tabs across the top, the address bar under it.",
    patch: { tabsLayout: "horizontal", tabStyle: "curved", density: "comfortable", layout: { addressInSidebar: false, pageFrame: false, newMenu: false } },
  },
  {
    id: "side",
    label: "Side tabs",
    line: "Tabs down the side, the address bar across the top.",
    patch: { tabsLayout: "vertical", tabRow: false, density: "comfortable", sidebar: { mode: "full" }, layout: { addressInSidebar: false, pageFrame: false, newMenu: false, lights: "end" } },
  },
  {
    id: "sidebar",
    label: "Sidebar",
    line: "Everything in the pane, the page in a frame beside it.",
    patch: { tabsLayout: "vertical", tabRow: false, density: "comfortable", sidebar: { mode: "full", side: "left" }, layout: { addressInSidebar: true, pageFrame: true, newMenu: true, lights: "start" } },
  },
  {
    id: "compact",
    label: "Compact",
    line: "One slim row: the address, then tab icons.",
    patch: { tabsLayout: "horizontal", tabStyle: "compact", density: "compact", layout: { addressInSidebar: false, pageFrame: false, newMenu: false } },
  },
  {
    id: "rail",
    label: "Icon rail",
    line: "A narrow rail of tab icons, the address bar across the top.",
    patch: { tabsLayout: "vertical", tabRow: false, density: "comfortable", sidebar: { mode: "stack" }, layout: { addressInSidebar: false, pageFrame: false, newMenu: false, lights: "end" } },
  },
];

/** The appearance with a preset applied: tabs, tab row, density, sidebar shape and layout parts. */
export function applyPreset(a: Appearance, id: string, sidebarDefaults: SidebarPrefs): Appearance {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) return a;
  const cur = layoutOf(a);
  const { layout, sidebar, ...rest } = p.patch;
  return {
    ...a,
    ...rest,
    sidebar: sidebar ? { ...sidebarDefaults, ...(a.sidebar ?? {}), ...sidebar } : a.sidebar,
    layout: { ...cur, ...layout, preset: p.id },
  };
}

/** Which preset the appearance matches right now, or "custom". */
export function matchingPreset(a: Appearance): PresetId {
  const l = layoutOf(a);
  const hit = PRESETS.find((p) => {
    const x = p.patch;
    if (x.tabsLayout !== a.tabsLayout) return false;
    if (x.tabsLayout === "horizontal" && x.tabStyle !== (a.tabStyle ?? "dynamic")) return false;
    if (x.tabsLayout === "vertical") {
      if (x.tabRow !== undefined && x.tabRow !== (a.tabRow !== false)) return false;
      if (x.sidebar?.mode && x.sidebar.mode !== (a.sidebar?.mode ?? "full")) return false;
    }
    return x.layout.addressInSidebar === l.addressInSidebar && x.layout.pageFrame === l.pageFrame;
  });
  return hit?.id ?? "custom";
}

/** The appearance with some layout fields changed by hand (the preset becomes whatever matches). */
export function setLayout(a: Appearance, patch: Partial<LayoutPrefs>): Appearance {
  const next = { ...a, layout: { ...layoutOf(a), ...patch } };
  return { ...next, layout: { ...next.layout, preset: matchingPreset(next) } };
}

/** The address and keys move into the pane: only with the full pane on show, tabs vertical. */
export function addressInPane(a: Appearance, o: { sideOpen: boolean; horizontal: boolean; stack: boolean }): boolean {
  return layoutOf(a).addressInSidebar && o.sideOpen && !o.horizontal && !o.stack;
}

/** The narrowest the pane gets while it holds the address, keys and window buttons (logical px). */
export const PANE_ADDRESS_MIN = 300;

/**
 * The pane's drawn width: the saved width, but never so narrow that the address squeezes below the
 * Search anything box it replaces (2026-12-08, Campton: "too squashed"). The saved width is kept, so
 * turning the address back off returns the pane to it.
 */
export function paneWidth(width: number, addressInPane: boolean): number {
  return addressInPane ? Math.max(width, PANE_ADDRESS_MIN) : width;
}

/**
 * The page frame, in px: the gap around it, its radius, and how far the native page sits inside the
 * frame's edge. Native child webviews are square, so the page is inset by ceil(0.3 × radius) (a
 * square corner in a circle of radius r clears it at r(1 − 1/√2) ≈ 0.29r) plus the 1 px border.
 */
export function frameBox(l: LayoutPrefs): { gap: number; radius: number; inset: number } | null {
  if (!l.pageFrame) return null;
  return { gap: l.frameGap, radius: l.frameRadius, inset: 1 + Math.ceil(l.frameRadius * 0.3) };
}

/** CSS variables for the frame (written on the browser root). */
export function frameVars(l: LayoutPrefs): Record<string, string> {
  const f = frameBox(l);
  return f ? { "--lb-frame-gap": `${f.gap}px`, "--lb-frame-radius": `${f.radius}px`, "--lb-frame-inset": `${f.inset - 1}px` } : {};
}

/** Where pinned tabs show for this layout (BrowserSurface): in the tab row, in the pane, or only
 *  while one is open. Tabs on top always draw them in the strip unless hidden. */
export function pinsWhere(l: LayoutPrefs, o: { horizontal: boolean; tabRow: boolean }): { inRow: boolean; hidden: boolean; stripHides: boolean } {
  const hidden = l.pins === "hidden";
  const inRow = !o.horizontal && o.tabRow && l.pins === "row";
  return { inRow, hidden, stripHides: hidden || (!o.horizontal && o.tabRow && !inRow) };
}

/** The bookmarks bar is up: always, or on the new tab page only. */
export function bookmarksBarOn(l: LayoutPrefs, onNewTab: boolean): boolean {
  return l.bookmarksBar === "always" || (l.bookmarksBar === "newtab" && onNewTab);
}
