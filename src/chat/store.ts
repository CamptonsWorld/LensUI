// Lens Chat's own chats (agents, your pet, notes to self) kept on this PC. Wave 1 keeps them in
// the window's storage; wave 2 moves them to %APPDATA%\LensUI\chat\ (docs/plans/lens-chat.md).
import type { Chat } from "./model";

const KEY = "lens.chat.v1";

/** A first chat with Lens itself, so the list is never empty and Lens's built-in answers work. */
export function starterChats(now: number): Chat[] {
  return [
    {
      id: "lens",
      contact: { id: "lens", kind: "agent", name: "Lens", ai: "lens", avatar: { kind: "icon", icon: "bot", color: "#3f3f46" }, presence: "online" },
      messages: [{ id: "hello", from: "lens", at: now, text: "Ask me anything, or add ChatGPT, Claude, Gemini or a model on this PC with the + button, then give it a name and a face." }],
      unread: 0,
      mentions: 0,
      lastAt: now,
      pinned: true,
    },
  ];
}

export function loadChats(now: number): Chat[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as Chat[]) : null;
    return Array.isArray(list) && list.length ? list : starterChats(now);
  } catch {
    return starterChats(now);
  }
}

export function saveChats(chats: Chat[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(chats.filter((c) => c.contact.kind !== "bridge")));
  } catch {
    /* storage can be off (private window); the chat still works for this session */
  }
}

/**
 * Which chats to show once the file on disk (`%APPDATA%\LensUI\chat\chats.json`, read by
 * `lens_chat_load`) has answered. The file wins when it holds chats. When there is no file yet, the
 * window's own copy is kept and written to disk once (`migrate`), so chats made before 0.7.5 move
 * over by themselves.
 */
export function chooseChats(disk: unknown, local: Chat[]): { chats: Chat[]; migrate: boolean } {
  const list = Array.isArray(disk) ? (disk as Chat[]).filter((c) => c && typeof c === "object" && typeof c.id === "string" && c.contact && Array.isArray(c.messages)) : null;
  if (list && list.length) return { chats: list.filter((c) => c.contact.kind !== "bridge"), migrate: false };
  return { chats: local, migrate: true };
}
