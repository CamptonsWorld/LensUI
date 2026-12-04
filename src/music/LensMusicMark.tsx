import React from "react";

/** Lens Music's mark: the Lens app-icon tile with a note (brand kit › icons › lens-music). Small and
 *  flat; the tile stays near-black with a white note on every theme, like the other Lens app icons. */
export const LensMusicMark: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg className="lm-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <rect x="2" y="2" width="60" height="60" rx="15" fill="#18181B" />
    <rect x="2.5" y="2.5" width="59" height="59" rx="14.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.14" />
    <g transform="translate(12.5 12.5) scale(1.625)" fill="none" stroke="#FAFAFA" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18V5.5l11-2V16M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM20 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z" />
    </g>
  </svg>
);
