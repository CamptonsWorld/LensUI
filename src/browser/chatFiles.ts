// Files you've added to Lens chats, listed under Files on the chat page so you can add them to
// another ask (2026-12-07, Campton: files and media "local only, never sent to a server unless asked
// for by their own model"). Kept in the frame's storage on this PC. A file goes to an AI only as part
// of an ask you send, to the AI you picked. Pure helpers; tests in browserChatProjects.test.ts.

export interface ChatFile {
  name: string;
  text: string;
  /** Last added (ms). */
  at: number;
}

const KEY = "lens.browser.chatFiles.v1";
export const MAX_FILES = 40;
/** The list's whole size on this PC, so it never crowds the chats out of storage. */
export const MAX_FILES_CHARS = 1_500_000;

/** Adds files newest first; the same name replaces the older copy; the oldest go past the caps. */
export function addFiles(list: ChatFile[], files: { name: string; text: string }[], now = Date.now()): ChatFile[] {
  const names = new Set(files.map((f) => f.name));
  let next = [...files.map((f) => ({ name: f.name, text: f.text, at: now })), ...list.filter((f) => !names.has(f.name))].slice(0, MAX_FILES);
  let total = next.reduce((n, f) => n + f.text.length, 0);
  while (next.length > 1 && total > MAX_FILES_CHARS) {
    total -= next[next.length - 1].text.length;
    next = next.slice(0, -1);
  }
  return next;
}

export const removeFile = (list: ChatFile[], name: string) => list.filter((f) => f.name !== name);

/** "12 KB", "840 B". */
export function sizeOf(text: string): string {
  const b = new Blob([text]).size;
  return b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${Math.round(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`;
}

export function loadFiles(): ChatFile[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((f): f is ChatFile => !!f && typeof f.name === "string" && typeof f.text === "string").slice(0, MAX_FILES) : [];
  } catch {
    return [];
  }
}

export function saveFiles(list: ChatFile[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage full or blocked: the list lasts this session.
  }
}
