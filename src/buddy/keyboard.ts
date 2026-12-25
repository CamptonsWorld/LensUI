// Whether the keyboard has gone to another window (src/surfaces/DeskBuddySurface.tsx).
//
// While Windows hands the keyboard to a Lens window, its page is without it for a moment: the click gives it to the page,
// then the window comes to the front and takes it, then the page gets it back. A page that closed its box in that moment
// could never be typed in.

/** Without it for this long, it is in another window. */
export const GONE_MS = 400;

type Page = Pick<Window, "addEventListener" | "removeEventListener" | "setTimeout" | "clearTimeout"> & { document: Pick<Document, "hasFocus"> };

/** Calls `gone` once the keyboard is in another window, and `back` when this page has it again. Answers with the way to stop. */
export function watchKeyboard(gone: () => void, back: () => void, page: Page = window): () => void {
  let timer = 0;
  const onBlur = () => {
    page.clearTimeout(timer);
    timer = page.setTimeout(() => {
      if (!page.document.hasFocus()) gone();
    }, GONE_MS);
  };
  const onFocus = () => {
    page.clearTimeout(timer);
    back();
  };
  page.addEventListener("blur", onBlur);
  page.addEventListener("focus", onFocus);
  return () => {
    page.clearTimeout(timer);
    page.removeEventListener("blur", onBlur);
    page.removeEventListener("focus", onFocus);
  };
}
