// Living notes (src-tauri/src/ai/living.rs): a short note in the person's own words that Lens
// Magic reads before it answers, while "Keep my notes in mind" (AiConfig.living_context) is on.
// Off by default. Lens never writes the notes on its own; only the person's Save and Clear do.
// Tested in src/__tests__/livingContext.test.ts.
import { invoke } from "@tauri-apps/api/core";

/** The most a note can hold, in bytes of UTF-8 (living.rs MAX_BYTES). */
export const LIVING_MAX_BYTES = 8 * 1024;
export const LIVING_FILE = "%APPDATA%\\LensUI\\living.md";

export const livingGet = () => invoke<string>("ai_living_get");
export const livingSet = (text: string) => invoke<string>("ai_living_set", { text });
export const livingReset = () => invoke<void>("ai_living_reset");

/** Bytes the note takes once saved (UTF-8, `\r` dropped, ends trimmed, like living.rs). */
export function livingBytes(text: string): number {
  return new TextEncoder().encode(text.replace(/\r/g, "").trim()).length;
}

export interface SizeMeter {
  bytes: number;
  /** "2.1 KB of 8 KB" */
  label: string;
  /** 0 to 1, for the bar. */
  fraction: number;
  over: boolean;
}

const kb = (b: number) => (b / 1024).toFixed(1).replace(/\.0$/, "");

export function sizeMeter(text: string, max = LIVING_MAX_BYTES): SizeMeter {
  const bytes = livingBytes(text);
  return { bytes, label: `${kb(bytes)} KB of ${kb(max)} KB`, fraction: Math.min(1, bytes / max), over: bytes > max };
}

/** Cuts a note to `max` bytes at the end of a whole line (or a character boundary when there is
 *  no line break), the same way living.rs does. */
export function trimToLines(text: string, max = LIVING_MAX_BYTES): string {
  const enc = new TextEncoder();
  if (enc.encode(text).length <= max) return text;
  let head = "";
  let used = 0;
  for (const ch of text) {
    const n = enc.encode(ch).length;
    if (used + n > max) break;
    head += ch;
    used += n;
  }
  const nl = head.lastIndexOf("\n");
  return (nl > 0 ? head.slice(0, nl) : head).trimEnd();
}
