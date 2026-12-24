// Lens Buddy: what the theme looks like right now. The Buddy is drawn in WebGL, so it cannot use
// the theme's CSS variables directly: this reads what it needs (the scheme, the accent, and the
// colours of a Windows contrast theme while one is on) and reads them again whenever they change.
import { useEffect, useState } from "react";
import { brightness, parseColour, type ContrastColours, type RGB } from "./looks";

export interface LensLook {
  /** The theme is a light one. */
  light: boolean;
  /** The accent as controls show it (`--lens-accent-ui`): white, black or grey when there is no colour. */
  accent: RGB;
  /** The colours of the contrast theme Windows is using, or null when there is none. */
  contrast: ContrastColours | null;
}

const INK_ON_DARK: RGB = [0.98, 0.98, 0.98];
const INK_ON_LIGHT: RGB = [0.035, 0.035, 0.043];

const CONTRAST = "(forced-colors: active)";
const matching = (query: string): MediaQueryList | null => (typeof matchMedia === "function" ? matchMedia(query) : null);

/** The page, words and picked colours of a contrast theme, as an element that asks for them by name gets them. */
function readContrast(probe: HTMLElement): ContrastColours | null {
  if (!matching(CONTRAST)?.matches) return null;
  const { backgroundColor, color, borderTopColor } = getComputedStyle(probe);
  const back = parseColour(backgroundColor), text = parseColour(color);
  return back && text ? { back, text, mark: parseColour(borderTopColor) ?? text } : null;
}

function read(accentProbe: HTMLElement | null, contrastProbe: HTMLElement | null): LensLook {
  const contrast = contrastProbe && readContrast(contrastProbe);
  // A contrast theme paints every page in its own colour, so that says what is light, not Lens's theme.
  const light = contrast ? brightness(contrast.back) > 0.5 : document.documentElement.dataset.scheme === "light";
  // The variable can be another variable or a color-mix(); a real element resolves it to a colour.
  const seen = accentProbe ? parseColour(getComputedStyle(accentProbe).color) : null;
  return { light, accent: seen ?? (light ? INK_ON_LIGHT : INK_ON_DARK), contrast };
}

const sameColour = (a: RGB, b: RGB): boolean => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const sameContrast = (a: ContrastColours | null, b: ContrastColours | null): boolean =>
  a === b || (!!a && !!b && sameColour(a.back, b.back) && sameColour(a.text, b.text) && sameColour(a.mark, b.mark));
const same = (a: LensLook, b: LensLook): boolean => a.light === b.light && sameColour(a.accent, b.accent) && sameContrast(a.contrast, b.contrast);

/** An element nobody sees, for asking what a colour's name comes to. */
function probeOf(className: string): HTMLElement {
  const el = document.createElement("span");
  el.className = `buddy-probe ${className}`;
  el.setAttribute("aria-hidden", "true");
  document.body.appendChild(el);
  return el;
}

/** The theme's scheme and accent, and a contrast theme's colours, kept up to date. */
export function useLensLook(): LensLook {
  const [look, setLook] = useState<LensLook>(() => read(null, null));
  useEffect(() => {
    const accentProbe = probeOf("is-accent"), contrastProbe = probeOf("is-contrast");
    const update = () =>
      setLook((old) => {
        const next = read(accentProbe, contrastProbe);
        return same(old, next) ? old : next;
      });
    update();
    // Lens changes themes by rewriting attributes and inline variables on <html>.
    const watch = new MutationObserver(update);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-scheme", "data-preset", "style", "class"] });
    // From one contrast theme to another only the colours change, which nothing announces: they are
    // read again when the person comes back from Windows' settings.
    const contrast = matching(CONTRAST);
    contrast?.addEventListener("change", update);
    window.addEventListener("focus", update);
    return () => {
      watch.disconnect();
      contrast?.removeEventListener("change", update);
      window.removeEventListener("focus", update);
      accentProbe.remove();
      contrastProbe.remove();
    };
  }, []);
  return look;
}
