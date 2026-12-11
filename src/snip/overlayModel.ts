// The Snip window's decisions that carry no React: what to do when the page finds nothing to
// show, when a snip fails while the editor is open, and whose text reading may be shown.

export type PhaseKind = "idle" | "select" | "busy" | "studio" | "error";

/** What the page does once it found no selection to run. A snip can finish between the page's
 *  first look and this moment, while its event was not listened for yet: `pending` is a second
 *  look, and a snip found there opens. Closing is only for a window that shows nothing. */
export function afterNoSession<T>(phase: PhaseKind, pending: T | null): { do: "open"; snip: T } | { do: "close" } | { do: "stay" } {
  if (phase !== "idle") return { do: "stay" };
  return pending ? { do: "open", snip: pending } : { do: "close" };
}

/** Whether a failure message may take the screen. An open editor holds work that is not saved
 *  yet (marks, a crop), and the message closes the window after a few seconds: the editor stays. */
export function errorTakesTheScreen(phase: PhaseKind): boolean {
  return phase !== "studio";
}

/** Whether a finished text reading belongs to the snip on screen. A reading of the snip before
 *  can land after the next snip opened. */
export function readingIsCurrent(readId: string, shownId: string | null): boolean {
  return readId === shownId;
}
