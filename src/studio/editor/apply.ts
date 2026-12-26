// Reading the live look into a Studio draft, and Apply: the difference goes through Lens Control's
// own writer (`control_apply` with `lens_set`, as "you"), which checks every value against the
// catalogue, writes each store once, records one undo and logs it. The Lens Chat look goes through
// Lens Chat's own storage (chatLook.ts). Nothing else in Studio writes settings.
import { invoke } from "@tauri-apps/api/core";
import { oops } from "../../ui/oops";
import { LOOK_PATHS } from "./catalogue";
import { changesBetween, packChanges, type Change, type Values } from "./model";
import { readChatValues, writeChatValues } from "./chatLook";

/** The live values of every look setting, plus the Lens Chat look. */
export async function readLiveValues(): Promise<Values> {
  const got = await invoke<{ values?: Record<string, unknown> } | null>("control_get", { paths: LOOK_PATHS }).catch((e) => {
    oops("read your desktop's look")(e);
    return null;
  });
  return { ...(got?.values ?? {}), ...readChatValues() };
}

export interface ApplyResult {
  /** Undo ids from Lens Control, newest last (one per batch of up to 100 settings). */
  undoIds: string[];
  applied: number;
  chatChanged: boolean;
}

const BATCH = 100;

const FRAME = "windowControls.frameStyle";

/**
 * The settings to send, in batches. A theme brings all it sets along, so with one in the draft every one of
 * those goes with it as the draft has it, also a value put back to what the desktop has now. The frame it gives
 * other apps' windows doesn't: Studio read that when it opened, and Windows' own may have been picked since. The
 * Dock lays the theme on and knows (`frameWithTheme`).
 */
export function batches(base: Values, present: Values): Record<string, unknown>[] {
  const changed = changesBetween(base, present).map((c) => c.path).filter((path) => !path.startsWith("chat."));
  const theme = changed.includes("theme.preset") ? packChanges(String(present["theme.preset"]), base) : {};
  const paths = [...new Set([...Object.keys(theme), ...changed])].filter((path) => path in present && !(path === FRAME && theme[path] === present[path]));
  const out: Record<string, unknown>[] = [];
  for (let i = 0; i < paths.length; i += BATCH) out.push(Object.fromEntries(paths.slice(i, i + BATCH).map((path) => [path, present[path]])));
  return out;
}

/** Applies what changed from `base` to `present`. Throws with Lens's own words when refused. */
export async function applyDraft(base: Values, present: Values): Promise<ApplyResult> {
  const changes = changesBetween(base, present);
  const chat = changes.filter((c) => c.path.startsWith("chat."));
  const undoIds: string[] = [];
  for (const batch of batches(base, present)) {
    const res = await invoke<{ undoId?: string | null } | null>("control_apply", { tool: "lens_set", args: { changes: batch } });
    if (res?.undoId) undoIds.push(res.undoId);
  }
  if (chat.length) writeChatValues(present);
  return { undoIds, applied: changes.length, chatChanged: chat.length > 0 };
}

/** Undoes an Apply: Lens Control's undo for each batch, newest first, and the chat look put back. */
export async function undoApply(result: ApplyResult, before: Values): Promise<void> {
  for (const id of [...result.undoIds].reverse()) await invoke("control_undo", { id });
  if (result.chatChanged) writeChatValues(before);
}

export type { Change };
