// Lens Chat's chats on disk (`%APPDATA%\LensUI\chat\chats.json`, src-tauri/src/commands/lens_chat.rs).
// The window's storage (store.ts) still draws the list at once; this file is the copy that lasts.
// Kept apart from store.ts so the pure helpers there can be tested without Tauri.
import { invoke } from "@tauri-apps/api/core";
import type { Chat } from "./model";
import { oops } from "../ui/oops";

export function readDiskChats(): Promise<unknown> {
  // On a failure the answer is `undefined`: the list stays as the window's copy drew it, nothing is
  // written over a file that may be fine, and the person is told.
  return invoke<unknown>("lens_chat_load").catch((e: unknown) => {
    oops("load your saved chats")(e);
    return undefined;
  });
}

let timer: ReturnType<typeof setTimeout> | undefined;
let pending: Chat[] | null = null;

function flush() {
  timer = undefined;
  const chats = pending;
  pending = null;
  if (chats) void invoke("lens_chat_save", { chats }).catch(oops("save your chats"));
}

/** Saves to disk a moment after the last change, so typing doesn't write the file on every key. */
export function writeDiskChats(chats: Chat[], now = false) {
  pending = chats.filter((c) => c.contact.kind !== "bridge");
  if (timer) clearTimeout(timer);
  if (now) flush();
  else timer = setTimeout(flush, 400);
}

// A closing window still gets its last change onto disk.
if (typeof window !== "undefined") window.addEventListener("beforeunload", () => pending && flush());
