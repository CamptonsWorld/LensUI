// The Lens Chat part of Lens Studio. The chat look belongs to Lens Chat (src/chat/themes/chatThemes.ts,
// docs/CHAT_THEMES.md): Studio edits the look every chat wears (`all`) as draft keys `chat.<key>`,
// reads its options from LOOK_CONTROLS, and saves through the same storage Lens Chat reads
// (`lens.chat.looks.v1`). Per-chat looks stay in Lens Chat's own theme maker.
import { emit } from "@tauri-apps/api/event";
import { quiet } from "../../ui/oops";
import { CHAT_THEMES, LOOK_CONTROLS, LOOK_GROUPS, DEFAULT_LOOK, chatFromPart, looksFrom, setLook, type ChatLook, type LookControl } from "../../chat/themes/chatThemes";
import { setChatCleaner, type Values } from "./model";

export const CHAT_LOOKS_KEY = "lens.chat.looks.v1";
/** Sent after Studio saves the chat look, so an open Lens Chat takes it in at once. */
export const CHAT_LOOKS_EVENT = "lens://chat-looks-changed";

/** One chat look option as Lens Chat describes it (LOOK_CONTROLS). */
export type ChatControl = LookControl;

export const CHAT_CONTROLS: readonly ChatControl[] = LOOK_CONTROLS;
export const CHAT_GROUPS: readonly string[] = LOOK_GROUPS;
export const CHAT_THEME_LIST = CHAT_THEMES;

function readLooks() {
  try {
    return looksFrom(JSON.parse(localStorage.getItem(CHAT_LOOKS_KEY) ?? "null"));
  } catch {
    return looksFrom(null);
  }
}

/** The look all chats wear, as draft values (`chat.theme`, `chat.bubbles`, …). */
export function readChatValues(): Values {
  const all = readLooks().all as unknown as Record<string, unknown>;
  const out: Values = { "chat.theme": all.theme, "chat.follow": all.follow };
  for (const c of CHAT_CONTROLS) if (c.key in all) out[`chat.${c.key}`] = all[c.key];
  return out;
}

/** Saves the chat draft values as the look all chats wear (per-chat looks are kept). */
export function writeChatValues(values: Values): void {
  const looks = readLooks();
  const raw: Record<string, unknown> = { ...(looks.all as unknown as Record<string, unknown>) };
  for (const [k, v] of Object.entries(values)) if (k.startsWith("chat.")) raw[k.slice(5)] = v;
  let look: ChatLook;
  try {
    look = chatFromPart(raw, looks.all);
  } catch {
    return;
  }
  const next = setLook(looks, look);
  try {
    localStorage.setItem(CHAT_LOOKS_KEY, JSON.stringify(next));
  } catch {
    /* storage full or private: the event below still updates an open Lens Chat */
  }
  // Only an open Lens Chat listens; it reads storage when it next opens anyway.
  emit(CHAT_LOOKS_EVENT, next).catch(quiet);
}

/** A chat value is allowed when Lens Chat's own check keeps it as given. */
function cleanChat(key: string, value: unknown): unknown | null {
  if (key !== "theme" && key !== "follow" && !CHAT_CONTROLS.some((c) => c.key === key)) return null;
  try {
    const kept = (chatFromPart({ [key]: value }, DEFAULT_LOOK) as unknown as Record<string, unknown>)[key];
    return JSON.stringify(kept) === JSON.stringify(value) ? value : null;
  } catch {
    return null;
  }
}

setChatCleaner(cleanChat);
