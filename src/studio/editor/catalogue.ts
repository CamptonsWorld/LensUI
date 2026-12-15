// Lens Studio's list of look settings (docs/plans/lens-studio.md). It is the settings catalogue
// that Lens Control already describes (src/control/catalogue.json, generated from
// src-tauri/src/control/catalogue.rs): every entry with the "change_look" capability, sorted into
// Studio's parts. The Advanced list, Lens Magic and outside AIs all read this one list, so a new
// look setting shows up in all three at once (studioCatalogue.test.ts fails if one has no part).
import catalogueJson from "../../control/catalogue.json";

export type PartId = "looks" | "desktop" | "dock" | "windows" | "chat" | "icons" | "colour" | "motion" | "buddy" | "share";

export interface Schema {
  type?: "string" | "integer" | "number" | "boolean" | "object" | "array";
  enum?: (string | number)[];
  minimum?: number;
  maximum?: number;
  maxLength?: number;
  format?: string;
  pattern?: string;
}

export interface LookSetting {
  path: string;
  label: string;
  description: string;
  part: PartId;
  /** Shown under "More" in Advanced only: retired, internal, or a whole object/list. */
  hidden: boolean;
  /** Changes Lens beyond looks or needs care (custom CSS): Studio asks before Apply. */
  careful: boolean;
  schema: Schema;
  default: unknown;
}

interface RawEntry {
  path: string;
  label: string;
  description: string;
  capability: string;
  schema: Schema;
  default?: unknown;
  risk?: string;
}

/** Paths that sit in a part other than their store's (first match wins). */
const PART_RULES: [RegExp, PartId][] = [
  [/^theme\.preset$|^themeSchedule$/, "looks"],
  [/^theme\.motion$|^dock\.(launchAnimation|minimizeFeedback|magnification|magnificationRange|hoverScale|hoverLift)$/, "motion"],
  [/^wallpaper\./, "desktop"],
  [/^(dock|topBar)\./, "dock"],
  [/^(windowControls|windowStyling)\./, "windows"],
  [/^(iconStyle|folderStyle|cursorFx)\./, "icons"],
  [/^theme\./, "colour"],
];

export function partOf(path: string): PartId | null {
  if (path.startsWith("chat.")) return "chat";
  for (const [re, part] of PART_RULES) if (re.test(path)) return part;
  return null;
}

/** Settings that only make sense as a whole object, are retired, or are machine bookkeeping. */
function isHidden(e: RawEntry): boolean {
  return (
    /\(retired\)/i.test(e.label) ||
    e.schema.type === "object" ||
    e.schema.type === "array" ||
    /^(wallpaper\.(file|screens|perScreen|sceneOptions|workspaceScenes)|theme\.surfaceHex|theme\.writeWindowsAccent|dock\.iconSizes)$/.test(e.path)
  );
}

const RAW = (catalogueJson as { entries: RawEntry[] }).entries;

export const LOOK_SETTINGS: LookSetting[] = RAW.filter((e) => e.capability === "change_look")
  .map((e) => {
    const part = partOf(e.path);
    return part
      ? {
          path: e.path,
          label: e.label,
          description: e.description,
          part,
          hidden: isHidden(e),
          careful: e.path === "theme.customCss",
          schema: e.schema,
          default: e.default,
        }
      : null;
  })
  .filter((s): s is LookSetting => s !== null);

const BY_PATH = new Map(LOOK_SETTINGS.map((s) => [s.path, s]));

export function lookSetting(path: string): LookSetting | undefined {
  return BY_PATH.get(path);
}

/** Every catalogue look path, for reading the current values in one call. */
export const LOOK_PATHS = LOOK_SETTINGS.map((s) => s.path);

/**
 * Checks one value against its setting's schema. Returns the value to use (numbers clamped,
 * rounded for integers) or null when it can't be used. Never throws: drafts come from people,
 * Lens Magic and outside AIs alike.
 */
export function cleanValue(path: string, value: unknown): unknown | null {
  const s = BY_PATH.get(path);
  if (!s) return null;
  const sc = s.schema;
  if (sc.enum) return sc.enum.some((v) => v === value) ? value : null;
  switch (sc.type) {
    case "boolean":
      return typeof value === "boolean" ? value : null;
    case "integer":
    case "number": {
      if (typeof value !== "number" || !Number.isFinite(value)) return null;
      let n = sc.type === "integer" ? Math.round(value) : value;
      if (sc.minimum !== undefined) n = Math.max(sc.minimum, n);
      if (sc.maximum !== undefined) n = Math.min(sc.maximum, n);
      return n;
    }
    case "string": {
      if (typeof value !== "string") return null;
      if (sc.maxLength !== undefined && value.length > sc.maxLength) return null;
      if (sc.format === "hex-color" && !/^#[0-9a-fA-F]{6}$/.test(value)) return null;
      if (sc.format === "hex-color-or-empty" && value !== "" && !/^#[0-9a-fA-F]{6}$/.test(value)) return null;
      return value;
    }
    default:
      return value === undefined ? null : value;
  }
}
