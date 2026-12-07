// Notes for Lens: short things you tell Lens to keep in mind in Lens Browser ("I'm vegetarian",
// "prices in euros"). You write every note; nothing is learned from what you browse. Notes stay in
// the frame's storage on this PC and go with an ask only to the AI you picked.
// Pure logic, unit-tested in src/__tests__/browserAsk.test.ts. Study plan: docs/plans/dia-parity.md.

export interface LensNote {
  id: string;
  text: string;
  at: number;
}

export const MAX_NOTES = 30;
export const NOTE_MAX = 200;
const KEY = "lens.browser.notes.v1";

let seq = 0;
const noteId = () => `n${Date.now().toString(36)}${(++seq).toString(36)}`;

/** "Remember that I'm vegetarian" → "I'm vegetarian". Null for anything else. */
export function rememberText(ask: string): string | null {
  const m = /^\s*(?:please\s+)?(?:remember|keep in mind|note)(?:\s+that)?[\s:,]+([\s\S]{3,})$/i.exec(ask);
  if (!m) return null;
  const t = m[1].replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  return t ? t.slice(0, NOTE_MAX) : null;
}

/** Adds a note (an exact repeat is moved to the top instead of kept twice). Newest first. */
export function addNote(list: LensNote[], text: string, now = Date.now()): LensNote[] {
  const t = text.replace(/\s+/g, " ").trim().slice(0, NOTE_MAX);
  if (!t) return list;
  const rest = list.filter((n) => n.text.toLowerCase() !== t.toLowerCase());
  return [{ id: noteId(), text: t, at: now }, ...rest].slice(0, MAX_NOTES);
}

export function removeNote(list: LensNote[], id: string): LensNote[] {
  return list.filter((n) => n.id !== id);
}

/** The lines an ask carries, or "" with no notes. Said as the person's own words. */
export function notesPreamble(list: LensNote[]): string {
  if (!list.length) return "";
  return `Things the person asked you to keep in mind (their own notes):\n${list.map((n) => `- ${n.text}`).join("\n")}`;
}

const valid = (n: unknown): n is LensNote =>
  !!n && typeof n === "object" && typeof (n as LensNote).id === "string" && typeof (n as LensNote).text === "string" && typeof (n as LensNote).at === "number";

export function loadNotes(): LensNote[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(valid).slice(0, MAX_NOTES) : [];
  } catch {
    return [];
  }
}

export function saveNotes(list: LensNote[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_NOTES)));
  } catch {
    // Storage full or blocked: notes still apply this session.
  }
}
