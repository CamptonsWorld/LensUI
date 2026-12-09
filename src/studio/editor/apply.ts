// Reading the live look into a Studio draft, and Apply: the difference goes through Lens Control's
// own writer (`control_apply` with `lens_set`, as "you"), which checks every value against the
// catalogue, writes each store once, records one undo and logs it. The Lens Chat look goes through
// Lens Chat's own storage (chatLook.ts). Nothing else in Studio writes settings.
import { invoke } from "@tauri-apps/api/core";
import { oops } from "../../ui/oops";
import { LOOK_PATHS } from "./catalogue";
import { changesBetween, type Change, type Values } from "./model";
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

/** Applies what changed from `base` to `present`. Throws with Lens's own words when refused. */
export async function applyDraft(base: Values, present: Values): Promise<ApplyResult> {
  const changes = changesBetween(base, present);
  const settings = changes.filter((c) => !c.path.startsWith("chat."));
  const chat = changes.filter((c) => c.path.startsWith("chat."));
  const undoIds: string[] = [];
  for (let i = 0; i < settings.length; i += BATCH) {
    const batch: Record<string, unknown> = {};
    for (const c of settings.slice(i, i + BATCH)) batch[c.path] = c.to;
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
