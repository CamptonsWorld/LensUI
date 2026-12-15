// Lens Buddy: what the theme looks like right now. The Buddy is drawn in WebGL, so it cannot use
// the theme's CSS variables directly: this reads the two it needs (the scheme and the accent) and
// reads them again whenever the theme changes.
import { useEffect, useState } from "react";
import { parseColour, type RGB } from "./looks";

export interface LensLook {
  /** The theme is a light one. */
  light: boolean;
  /** The accent as controls show it (`--lens-accent-ui`): white, black or grey when there is no colour. */
  accent: RGB;
}

const INK_ON_DARK: RGB = [0.98, 0.98, 0.98];
const INK_ON_LIGHT: RGB = [0.035, 0.035, 0.043];

function read(probe: HTMLElement | null): LensLook {
  const light = document.documentElement.dataset.scheme === "light";
  // The variable can be another variable or a color-mix(); a real element resolves it to a colour.
  const seen = probe ? parseColour(getComputedStyle(probe).color) : null;
  return { light, accent: seen ?? (light ? INK_ON_LIGHT : INK_ON_DARK) };
}

const same = (a: LensLook, b: LensLook): boolean =>
  a.light === b.light && a.accent[0] === b.accent[0] && a.accent[1] === b.accent[1] && a.accent[2] === b.accent[2];

/** The theme's scheme and accent, kept up to date. */
export function useLensLook(): LensLook {
  const [look, setLook] = useState<LensLook>(() => read(null));
  useEffect(() => {
    const probe = document.createElement("span");
    probe.className = "buddy-accent-probe";
    probe.setAttribute("aria-hidden", "true");
    document.body.appendChild(probe);
    const update = () =>
      setLook((old) => {
        const next = read(probe);
        return same(old, next) ? old : next;
      });
    update();
    // Lens changes themes by rewriting attributes and inline variables on <html>.
    const watch = new MutationObserver(update);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-scheme", "data-preset", "style", "class"] });
    return () => {
      watch.disconnect();
      probe.remove();
    };
  }, []);
  return look;
}
