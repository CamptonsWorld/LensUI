// Desks: a whole Lens Studio look saved under a name, as a `.lenstheme` file with a `desk` part
// (src/themes/lenstheme.ts) in %APPDATA%\LensUI\themes. One file format for every look in Lens: the
// same file also carries a `chat` part, so Lens Chat's theme maker can open it too. A desk is data
// only (settings, never programs) and is checked value by value when it is opened (model.ts).
import { invoke } from "@tauri-apps/api/core";
import { oops } from "../../ui/oops";
import type { LensThemeFile } from "../../themes/lenstheme";
import { withChanges, type Values } from "./model";

export interface DeskInfo {
  name: string;
  /** The desk's wallpaper-ish colours for its thumbnail: accent and surface. */
  accent?: string;
  preset?: string;
}

export const MAX_DESK_BYTES = 256 * 1024;

/** The file for a desk: catalogue values and the chat look, nothing else. */
export function deskFile(name: string, values: Values): LensThemeFile {
  const chat: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values)) if (k.startsWith("chat.")) chat[k.slice(5)] = v;
  return {
    lenstheme: 1,
    name: name.slice(0, 60),
    desk: { v: 1, values: { ...values } },
    ...(Object.keys(chat).length ? { chat } : {}),
  };
}

/** Opens a desk file's values over `current`: unknown or bad values are left out, never trusted. */
export function deskValues(raw: unknown, current: Values): { values: Values; skipped: number } | null {
  if (!raw || typeof raw !== "object") return null;
  const desk = (raw as { desk?: { values?: unknown } }).desk;
  if (!desk || typeof desk !== "object" || !desk.values || typeof desk.values !== "object" || Array.isArray(desk.values)) return null;
  const m = withChanges(current, desk.values as Record<string, unknown>);
  return { values: m.values, skipped: m.refused.length };
}

export async function listDesks(): Promise<DeskInfo[]> {
  const files =
    (await invoke<{ name: string; path: string }[] | null>("list_theme_files_cmd").catch((e) => {
      oops("list your desks")(e);
      return [];
    })) ?? [];
  const out: DeskInfo[] = [];
  for (const f of (files ?? []).slice(0, 80)) {
    const text = await invoke<string>("read_theme_file_cmd", { name: f.name }).catch(() => "");
    if (!text || text.length > MAX_DESK_BYTES) continue;
    try {
      const raw = JSON.parse(text);
      const values = raw?.desk?.values;
      if (!values || typeof values !== "object") continue;
      out.push({
        name: f.name,
        accent: typeof values["theme.customAccent"] === "string" ? values["theme.customAccent"] : undefined,
        preset: typeof values["theme.preset"] === "string" ? values["theme.preset"] : undefined,
      });
    } catch {
      /* not JSON: not a desk */
    }
  }
  return out;
}

export async function saveDesk(name: string, values: Values): Promise<string> {
  const json = JSON.stringify(deskFile(name, values));
  if (json.length > MAX_DESK_BYTES) throw new Error("This desk is too big to save.");
  return invoke<string>("save_theme_file_cmd", { name, json });
}

export async function openDesk(name: string, current: Values): Promise<{ values: Values; skipped: number }> {
  const text = await invoke<string>("read_theme_file_cmd", { name });
  const got = deskValues(JSON.parse(text), current);
  if (!got) throw new Error(`"${name}" isn't a Lens Studio desk.`);
  return got;
}

export async function deleteDesk(name: string): Promise<void> {
  await invoke("delete_theme_file_cmd", { name });
}
