// Small rules the surfaces follow, kept apart from the React files so tests read them without
// loading Tauri (a surface file pulls in @tauri-apps/api, which other tests mock).

/**
 * Pure: may a view switch (drawer <-> Organise) still resize the window once its glide-out is
 * done? Not when the drawer began closing, or closed, meanwhile: the late resize then left the
 * window at the drawer's size, on top, with only the tab drawn in it. Lens Core reads "open" from
 * that size, so the tab sat in the wrong place inside an unseen window that took every click.
 */
export function maySwitchView(s: { expanded: boolean; closing: boolean }): boolean {
  return s.expanded && !s.closing;
}

/** Pure: the CPU, memory and process numbers are read only for the page that draws them, and only while Settings can be seen. */
export function statsWanted(page: string, hidden: boolean): boolean {
  return page === "tasks" && !hidden;
}

/** Pure: the window-level Escape acts only when the root's own handler didn't already (it marks the key handled). */
export function escapeIsForWindow(key: string, handled: boolean): boolean {
  return key === "Escape" && !handled;
}

/** What the person asked Lens to say when the time comes (a timer, an alarm, "tell me when…"), and the answer to a question. */
const ASKED_FOR = ["timer", "alarm", "told", "answer"];

/** Pure: Do not disturb holds back everything but what the person asked for (as win_notifications::popup_allowed). */
export function dndBlocks(dnd: boolean, category: string | undefined): boolean {
  return dnd && !ASKED_FOR.includes(category ?? "");
}

/** Pure: the overlay window stays while a toast is still on it. */
export function keepWindowFor(shown: number): boolean {
  return shown > 0;
}
