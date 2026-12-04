// The pet chat (docs/plans/pets.md §10.3): the pure parts. Messages mirror src-tauri/src/pets/chat.rs; the words
// Lens is asked with; and what the chat says when nobody can answer yet. Unit-tested in src/__tests__/petsChat.test.ts.

export type ChatFrom = "you" | "lens" | "app";
export type ChatTo = "lens" | "apps";

export interface ChatMessage {
  id: number;
  from: ChatFrom;
  to?: ChatTo | null;
  /** The app's name for messages from a connected app. */
  who: string;
  text: string;
  at: number;
}

/** How many earlier messages Lens sees with a new one. */
export const CONTEXT_MESSAGES = 12;
/** Longest message the composer takes (Rust keeps the same cap). */
export const MAX_TEXT = 600;

export function isChatMessage(v: unknown): v is ChatMessage {
  if (!v || typeof v !== "object") return false;
  const m = v as Record<string, unknown>;
  return typeof m.id === "number" && typeof m.text === "string" && (m.from === "you" || m.from === "lens" || m.from === "app");
}

/** Add a message once, in id order (an event and a history load can both bring it). */
export function addMessage(list: readonly ChatMessage[], m: ChatMessage): ChatMessage[] {
  if (list.some((x) => x.id === m.id)) return list as ChatMessage[];
  return [...list, m].sort((a, b) => a.id - b.id);
}

/** The ask Lens answers in the pet chat: who it is talking to, the recent conversation with Lens, and the new
 *  message. Messages to and from connected apps are left out (they aren't Lens's conversation). */
export function lensAsk(petName: string, history: readonly ChatMessage[], text: string): string {
  const mine = history.filter((m) => m.from === "lens" || (m.from === "you" && m.to !== "apps")).slice(-CONTEXT_MESSAGES);
  const lines = mine.map((m) => `${m.from === "you" ? "Person" : "Lens"}: ${m.text}`);
  return [
    `You are Lens, answering in a small chat window that opens from the person's desktop pet, ${petName}.`,
    "Answer in plain, friendly words, usually one to four sentences. No headings or tables.",
    "You can't change anything on the PC from this chat. If they want something done on the PC, tell them to ask Lens Magic (the orb), in one line.",
    lines.length ? `\nThe conversation so far:\n${lines.join("\n")}` : "",
    `\nPerson: ${text}`,
    "Lens:",
  ]
    .filter(Boolean)
    .join("\n");
}

/** One line under the composer when the chosen side can't answer yet; null when it can. */
export function cantAnswerLine(to: ChatTo, aiOn: boolean, mcpOn: boolean): string | null {
  if (to === "lens" && !aiOn) return "Pick an AI in Settings › Lens Magic and Lens answers here.";
  if (to === "apps" && !mcpOn) return "Turn on Allow AI apps to connect in Settings › Lens Magic › AI apps, then connect Claude Code or another app.";
  return null;
}

/** The empty chat, before anything is said. */
export function emptyLine(to: ChatTo, petName: string): string {
  return to === "apps"
    ? "What you write here goes to the apps you connected to Lens, like Claude Code. They answer when they next check in."
    : `Say hi to ${petName}. Lens answers here.`;
}

/** Enter sends; Shift+Enter is a new line; nothing sends while composing (IME). */
export function sendsOnKey(e: { key: string; shiftKey: boolean; isComposing?: boolean }): boolean {
  return e.key === "Enter" && !e.shiftKey && !e.isComposing;
}
