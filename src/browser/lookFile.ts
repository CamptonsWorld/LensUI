// A Lens Browser look in a `.lenstheme` file (src/themes/lenstheme.ts `browser` part): everything
// Make it yours sets, minus what's personal (sites hidden from the new tab). Reading a file never
// trusts it: every field goes through the same checks as saved settings. Tested in
// src/__tests__/browserLookFile.test.ts. Plan: docs/plans/browser-layouts.md.
import { DEFAULT_SIDEBAR, SIDEBAR_WIDTH, type Appearance } from "./api";
import { layoutOf } from "./layout";
import { lookOf } from "./look";
import { newTabOf } from "./newTabPrefs";
import { BACKDROP_IDS } from "./themes";
import { TAB_STYLES } from "./tabModes";

/** The browser part of a theme file. */
export type BrowserPart = Omit<Appearance, "newtabHidden">;

export function browserPart(a: Appearance): BrowserPart {
  const { newtabHidden: _hidden, ...rest } = a;
  return { ...rest, layout: layoutOf(a), newtab: newTabOf(a), look: lookOf(a) };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const one = <T extends string>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const num = (v: unknown, min: number, max: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v))) : d);

/** Your appearance with a file's browser part applied. Keeps what's personal; throws on a non-object. */
export function browserFromPart(raw: unknown, cur: Appearance): Appearance {
  if (!isObj(raw)) throw new Error("This theme file has no Lens Browser look.");
  const sb = isObj(raw.sidebar) ? raw.sidebar : {};
  const cs = { ...DEFAULT_SIDEBAR, ...(cur.sidebar ?? {}) };
  return {
    ...cur,
    scheme: one(raw.scheme, ["auto", "light", "dark"] as const, cur.scheme),
    accent: typeof raw.accent === "string" && /^#[0-9a-f]{6}$/i.test(raw.accent) ? raw.accent : raw.accent === null ? null : cur.accent,
    dither: num(raw.dither, 0, 100, cur.dither),
    grain: num(raw.grain, 0, 100, cur.grain),
    tabsLayout: one(raw.tabsLayout, ["vertical", "horizontal"] as const, cur.tabsLayout),
    tabStyle: one(raw.tabStyle, TAB_STYLES.map((t) => t.id), cur.tabStyle ?? "dynamic"),
    density: one(raw.density, ["compact", "comfortable"] as const, cur.density),
    typeface: one(raw.typeface, ["lens", "system", "mono", "serif"] as const, cur.typeface),
    backdrop: one(raw.backdrop, BACKDROP_IDS, cur.backdrop ?? "halo"),
    tabTint: bool(raw.tabTint, !!cur.tabTint),
    frame: one(raw.frame, ["unified", "windows"] as const, cur.frame ?? "unified"),
    tabRow: bool(raw.tabRow, cur.tabRow !== false),
    tabRowAbove: bool(raw.tabRowAbove, !!cur.tabRowAbove),
    newtabWidgets: bool(raw.newtabWidgets, cur.newtabWidgets !== false),
    sidebar: {
      ...cs,
      width: num(sb.width, SIDEBAR_WIDTH.min, SIDEBAR_WIDTH.max, cs.width),
      mode: one(sb.mode, ["full", "stack"] as const, cs.mode),
      side: one(sb.side, ["left", "right"] as const, cs.side),
      group: one(sb.group, ["time", "site", "none"] as const, cs.group),
      showChats: bool(sb.showChats, cs.showChats),
      showMedia: bool(sb.showMedia, cs.showMedia),
    },
    layout: layoutOf({ layout: isObj(raw.layout) ? raw.layout : cur.layout }),
    newtab: newTabOf({ newtab: isObj(raw.newtab) ? raw.newtab : cur.newtab }),
    look: lookOf({ look: isObj(raw.look) ? raw.look : cur.look }),
  };
}
