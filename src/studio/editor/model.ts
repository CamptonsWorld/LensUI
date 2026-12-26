// Lens Studio's draft values: a flat map of setting path → value (catalogue paths, plus `chat.*`
// for the Lens Chat look). The draft (../v2/draft.ts) holds these maps with undo and redo; nothing
// here touches the live desktop. Apply (apply.ts) sends the difference through Lens's one settings
// writer.
import { cleanValue, lookSetting } from "./catalogue";
import { frameWithTheme, packById } from "../../themes/packs";
import { SIMPLE } from "./parts";

export type Values = Record<string, unknown>;

export interface Change {
  path: string;
  from: unknown;
  to: unknown;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What differs between two drafts, in catalogue order then chat keys. */
export function changesBetween(base: Values, present: Values): Change[] {
  const out: Change[] = [];
  for (const path of new Set([...Object.keys(base), ...Object.keys(present)])) {
    if (!(path in present)) continue;
    if (!same(base[path], present[path])) out.push({ path, from: base[path], to: present[path] });
  }
  return out;
}

/** Hook for the Lens Chat look's own checks (chatPart.ts registers it). */
let chatCleaner: (key: string, value: unknown) => unknown | null = () => null;
export function setChatCleaner(fn: (key: string, value: unknown) => unknown | null) {
  chatCleaner = fn;
}

/** One value, checked: a catalogue setting by its schema, a chat key by the chat look's rules. */
export function clean(path: string, value: unknown): unknown | null {
  if (path.startsWith("chat.")) return chatCleaner(path.slice(5), value);
  return cleanValue(path, value);
}

export interface Merge {
  values: Values;
  /** Paths that were refused, with why, for the person (and the AI that asked). */
  refused: { path: string; why: string }[];
}

/** Lays changes over a draft, keeping only what passes the checks. Never throws. */
export function withChanges(values: Values, changes: Record<string, unknown>, opts: { fromAI?: boolean } = {}): Merge {
  const next: Values = { ...values };
  const refused: Merge["refused"] = [];
  for (const [path, raw] of Object.entries(changes ?? {})) {
    if (typeof path !== "string" || path.length > 120) continue;
    const s = path.startsWith("chat.") ? null : lookSetting(path);
    if (!path.startsWith("chat.") && !s) {
      refused.push({ path, why: "not a look setting Lens Studio edits" });
      continue;
    }
    if (opts.fromAI && s?.careful) {
      refused.push({ path, why: "only you can change this one, in Advanced" });
      continue;
    }
    const v = clean(path, raw);
    if (v === null) {
      refused.push({ path, why: "that value isn't allowed" });
      continue;
    }
    next[path] = v;
  }
  return { values: next, refused };
}

/** What an AI suggested, cut down to what an AI may suggest (never a careful setting such as custom CSS). */
export function fromAI(changes: Record<string, unknown>): Record<string, unknown> {
  const kept = withChanges({}, changes, { fromAI: true });
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(changes ?? {})) if (k in kept.values) out[k] = kept.values[k];
  return out;
}

/** The frame other apps' windows have in a draft ("windows" is Windows' own). */
export function frameOf(values: Values): string | null {
  const frame = values["windowControls.frameStyle"];
  return typeof frame === "string" ? frame : null;
}

/**
 * The settings a theme pack sets together, as draft changes (the same parts as applyThemePack:
 * surface, accent, roundness, icons, folders, window frame and buttons). It never touches the
 * Dock's shape, size or place: a look may offer a Dock, never apply one (DESIGN §2.1). `values` is
 * the draft it goes on: other apps' windows with Windows' own frames keep them.
 */
export function packChanges(packId: string, values: Values): Record<string, unknown> {
  const pack = packById(packId);
  if (!pack) return {};
  const out: Record<string, unknown> = {
    "theme.preset": pack.id,
    "theme.accentMode": pack.accentMode,
    "theme.accentTintStrength": pack.tint,
    "theme.borderRadius": pack.radius,
    "iconStyle.theme": pack.iconTheme,
    "iconStyle.shape": pack.iconShape,
    "windowControls.style": pack.controlStyle,
    "windowControls.frameStyle": frameWithTheme(frameOf(values), pack.frameStyle),
    "folderStyle.theme": pack.folderTheme,
  };
  if (pack.accentMode === "custom") out["theme.customAccent"] = pack.accent;
  if (typeof pack.glass === "number") out["theme.glassOpacity"] = pack.glass;
  if (typeof pack.blur === "number") out["theme.blurPx"] = pack.blur;
  return out;
}

/**
 * Changes for a draft, with all that a new theme in them sets. An AI suggests a theme by its name alone. What was
 * given together with it wins: a colour also over a theme that follows Windows' accent.
 */
export function withTheme(values: Values, changes: Record<string, unknown>): Record<string, unknown> {
  const id = changes["theme.preset"];
  if (typeof id !== "string" || id === values["theme.preset"]) return changes;
  const own = changes["theme.customAccent"] && !("theme.accentMode" in changes) ? { "theme.accentMode": "custom" } : {};
  return { ...packChanges(id, values), ...own, ...changes };
}

/** Changes that put one setting back as it was. A theme takes along all that is still as it set it. */
export function putBack(base: Values, present: Values, path: string): Record<string, unknown> {
  const out: Record<string, unknown> = { [path]: base[path] };
  if (path !== "theme.preset") return out;
  // On an empty draft a theme gives its own frame, so Windows' own frames picked by hand stay.
  const theirs = packChanges(String(present[path]), {});
  for (const [k, v] of Object.entries(theirs)) if (same(present[k], v)) out[k] = base[k];
  // An accent colour picked by hand stays in use, also on a desktop that follows Windows' accent.
  const accent = present["theme.customAccent"];
  if (!same(accent, theirs["theme.customAccent"]) && !same(accent, base["theme.customAccent"])) delete out["theme.accentMode"];
  return out;
}

/** The Dock a look was drawn with, offered as a button next to the look (never applied by it). */
export function packDockOffer(packId: string): Record<string, unknown> | null {
  const pack = packById(packId);
  const finish = pack?.look?.dock?.finish;
  const style = pack?.dockStyle;
  const out: Record<string, unknown> = {};
  if (style && lookSetting("dock.style")?.schema.enum?.includes(style)) out["dock.style"] = style;
  if (typeof finish === "string" && lookSetting("dock.finish")?.schema.enum?.includes(finish)) out["dock.finish"] = finish;
  return Object.keys(out).length ? out : null;
}

/** A value in words for lists and change cards ("Bottom", "40 px", "On"). */
export function valueWords(path: string, value: unknown): string {
  if (value === undefined || value === null || value === "") {
    if (path === "wallpaper.scene") return "None";
    return "Not set";
  }
  if (typeof value === "boolean") return value ? "On" : "Off";
  for (const list of Object.values(SIMPLE)) {
    const c = list?.find((x) => x.path === path);
    const o = c?.options?.find((x) => x.value === value);
    if (o) return o.label;
    if (c?.unit && typeof value === "number") return `${round(value)} ${c.unit}`;
  }
  if (path === "theme.preset") return packById(String(value))?.label ?? String(value);
  if (typeof value === "number") return String(round(value));
  if (typeof value === "string") {
    if (value.length > 40) return `${value.slice(0, 40)}…`;
    const words = value.replace(/-/g, " ");
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  return "Custom";
}

const round = (n: number) => (Number.isInteger(n) ? n : Math.round(n * 100) / 100);

/** The setting's name for a path ("Dock style"), or the chat key in words. */
export function pathWords(path: string): string {
  if (path.startsWith("chat.")) return `Chat: ${path.slice(5).replace(/([A-Z])/g, " $1").toLowerCase()}`;
  return lookSetting(path)?.label ?? path;
}
