// Lens Buddy studio: a small picture of a set of colours, crown to chest. Drawn as a tiny SVG, so
// the colours are data (they come from the look, and from the person's accent) and nothing is
// styled inline.
import React, { useId } from "react";
import { paletteStops, type RGB } from "../looks";
import type { BuddyPalette, OwnColours } from "../types";

const css = (c: RGB): string => `rgb(${Math.round(c[0] * 255)} ${Math.round(c[1] * 255)} ${Math.round(c[2] * 255)})`;
/** Where the four colours sit along the sweep from the upper left to the lower right. */
const AT = [0, 0.38, 0.68, 1] as const;

export const Swatch: React.FC<{ palette: BuddyPalette; accent: RGB; own?: OwnColours | null; className?: string }> = ({ palette, accent, own = null, className }) => {
  // An id of plain letters and digits, so it is safe inside url(#…) whatever React hands out.
  const id = `bst-sw-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const stops = paletteStops(palette, accent, own);
  return (
    <svg className={className} viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0.16" y1="0" x2="0.84" y2="1">
          {stops.map((c, i) => (
            <stop key={i} offset={AT[i]} stopColor={css(c)} />
          ))}
        </linearGradient>
      </defs>
      <rect width="1" height="1" fill={`url(#${id})`} />
    </svg>
  );
};
