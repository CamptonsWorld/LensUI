/** Goes to a part of a Settings page and stays there while the page fills in. A page asks Lens Core
 *  for lists and numbers after it is drawn: when they arrive it grows, and one scroll made before that
 *  ends in the wrong place. The person's own scroll, click or key after that ends it at once. */

/** How long a page gets to fill in after the section is found. */
export const SETTLE_MS = 3000;
const TRY_EVERY_MS = 80;
const TRIES = 40;
const OWN_MOVE = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/** Returns the way to stop. */
export function goToSection(page: () => HTMLElement | null, section: string): () => void {
  let tries = TRIES;
  let grows: ResizeObserver | null = null;
  const stop = () => {
    window.clearTimeout(timer);
    grows?.disconnect();
    OWN_MOVE.forEach((e) => window.removeEventListener(e, stop, true));
  };
  const go = () => {
    const root = page();
    const el = root?.querySelector<HTMLElement>(`#sec-${CSS.escape(section)}`);
    if (!root || !el) {
      // A page opened for the first time is still loading.
      if (tries-- > 0) timer = window.setTimeout(go, TRY_EVERY_MS);
      return;
    }
    const there = () => el.scrollIntoView({ block: "start", behavior: "smooth" });
    there();
    OWN_MOVE.forEach((e) => window.addEventListener(e, stop, true));
    grows = new ResizeObserver(there);
    // What is above or below the section stretches one of the boxes around it.
    for (let box: HTMLElement | null = el; box && box !== root; box = box.parentElement) grows.observe(box);
    timer = window.setTimeout(stop, SETTLE_MS);
  };
  let timer = window.setTimeout(go, TRY_EVERY_MS);
  return stop;
}
