import React from "react";

interface TrafficLightsProps {
  styleVariant?: string;
  order?: string; // "yellow-green-red" (default, Windows order) | "green-yellow-red" | "red-yellow-green"
  onMaximize: () => void;
  onMinimize: () => void;
  onClose: () => void;
}

export const TrafficLights: React.FC<TrafficLightsProps> = ({
  styleVariant = "traffic-classic",
  order = "yellow-green-red",
  onMaximize,
  onMinimize,
  onClose,
}) => {
  // "caption": square Windows-style caption buttons with line glyphs, always minimise, maximise,
  // close (the order Windows uses), for the Windows and retro looks (docs/WINDOW_STYLING.md).
  const caption = styleVariant === "caption";
  const close = { id: "red", label: "Close", glyph: caption ? <CaptionGlyph kind="close" /> : "×", onClick: onClose };
  const min = { id: "yellow", label: "Minimize", glyph: caption ? <CaptionGlyph kind="min" /> : "−", onClick: onMinimize };
  const max = { id: "green", label: "Maximize", glyph: caption ? <CaptionGlyph kind="max" /> : "+", onClick: onMaximize };
  const buttons = caption
    ? [min, max, close]
    : order === "red-yellow-green" ? [close, min, max] : order === "green-yellow-red" ? [max, min, close] : [min, max, close];

  return (
    <div
      className={`traffic-lights traffic-style-${styleVariant}`}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {buttons.map((b) => (
        <button data-weight="medium"
          key={b.id}
          type="button"
          aria-label={b.label}
          className={`traffic-btn tl-${b.id}`}
          onClick={(e) => {
            e.stopPropagation();
            b.onClick();
          }}
        >
          <span className="glyph">{b.glyph}</span>
        </button>
      ))}
    </div>
  );
};

/** Line glyphs for the caption style, drawn on a 10 px grid so they stay crisp at 100 % and 150 %. */
const CaptionGlyph: React.FC<{ kind: "min" | "max" | "close" }> = ({ kind }) => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.1" shapeRendering="crispEdges">
    {kind === "min" && <path d="M0 5.5h10" />}
    {kind === "max" && <rect x="0.5" y="0.5" width="9" height="9" />}
    {kind === "close" && <path d="M0.5 0.5l9 9M9.5 0.5l-9 9" shapeRendering="geometricPrecision" />}
  </svg>
);
