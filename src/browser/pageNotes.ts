// The Notes panel's draft: which page it belongs to, what is saved, and what is typed.
//
// Notes are written when the box loses focus. Closing the panel with a key, or the page changing
// under it, takes the box away without a blur, so what was typed since the last save has to be
// written then too. `unsavedNotes` says what that is.

export interface NotesDraft {
  /** The page the draft was loaded for ("" until its saved text has arrived). */
  url: string;
  /** The text on disk. */
  saved: string;
  /** The text in the box. */
  text: string;
}

export const NO_DRAFT: NotesDraft = { url: "", saved: "", text: "" };

/** The saved text has arrived for `url`. */
export const loadedNotes = (url: string, saved: string): NotesDraft => ({ url, saved, text: saved });

/** The person typed in the box that shows `url`. A draft for another page is left alone. */
export const typedNotes = (d: NotesDraft, url: string, text: string): NotesDraft => (d.url && d.url === url ? { ...d, text } : d);

/** The draft was written to disk as it stands. */
export const savedNotes = (d: NotesDraft): NotesDraft => ({ ...d, saved: d.text });

/** What still has to be written for the draft's page, or null when the box and the disk agree. */
export const unsavedNotes = (d: NotesDraft): { url: string; text: string } | null => (d.url && d.text !== d.saved ? { url: d.url, text: d.text } : null);
