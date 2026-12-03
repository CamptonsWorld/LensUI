/**
 * Typing settings (config.typing). The backend stores this object as it is; this file owns its
 * shape and fills in defaults, so older configs and hand-edited ones always read cleanly.
 */
import { DEFAULT_OPTIONS, type AutocorrectOptions } from "./engine";

export interface TypingSettings extends AutocorrectOptions {
  /** Correct in Lens Browser tabs too (web pages). */
  browser: boolean;
  /** Also correct in one-line boxes (names, titles). Search boxes and addresses are never corrected. */
  singleLine: boolean;
}

export const DEFAULT_TYPING: TypingSettings = { ...DEFAULT_OPTIONS, browser: true, singleLine: true };

const BOOL_KEYS = ["on", "twoCaps", "sentenceCaps", "dayNames", "capsLock", "replace", "smartQuotes", "dashes", "fractions", "browser", "singleLine"] as const;

/** Reads config.typing (anything, from any version) into full settings. */
export function readTyping(raw: unknown): TypingSettings {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: TypingSettings = { ...DEFAULT_TYPING, custom: {}, keep: [], abbreviations: [] };
  for (const k of BOOL_KEYS) if (typeof r[k] === "boolean") out[k] = r[k] as boolean;
  // Saved as [from, to] pairs (a settings patch replaces arrays whole, so a removed entry stays
  // removed); an object of from → to is read too.
  const pairs: [string, unknown][] = Array.isArray(r.custom)
    ? (r.custom as unknown[]).filter((p): p is [string, unknown] => Array.isArray(p) && typeof p[0] === "string")
    : r.custom && typeof r.custom === "object" ? Object.entries(r.custom as Record<string, unknown>) : [];
  for (const [from, to] of pairs) {
    const key = from.trim().toLowerCase();
    if (key && typeof to === "string" && key.length <= 40 && to.length <= 200) out.custom[key] = to;
  }
  const words = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim()).slice(0, 500) : []);
  out.keep = words(r.keep);
  out.abbreviations = words(r.abbreviations);
  return out;
}

/** The patch that saves typing settings (custom as pairs; see readTyping). */
export function typingPatch(next: TypingSettings): { typing: Record<string, unknown> } {
  return { typing: { ...next, custom: Object.entries(next.custom) } };
}
