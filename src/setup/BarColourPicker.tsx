// A colour for the Dock or the Top Bar, set directly (src/dock/barColour.ts): follow the material
// (or, for the Top Bar, the Dock), one of a few swatches, or any colour from the picker, and how
// solid it is. Used by Build your Dock and Settings › Dock & Bar.
import React from "react";
import { Check, Pipette } from "lucide-react";
import { BAR_OPACITY_MIN, BAR_SWATCHES, isHexColour } from "../dock/barColour";
import "./barColourPicker.css";

interface Props {
  label: string;
  /** "#rrggbb", or "" to follow (the material, or the Dock). */
  color: string;
  opacity: number;
  /** What "" means here: "From the material" / "Same as the Dock". */
  followLabel: string;
  onChange: (next: { color?: string; opacity?: number }) => void;
}

export const BarColourPicker: React.FC<Props> = ({ label, color, opacity, followLabel, onChange }) => {
  const own = isHexColour(color);
  const custom = own && !BAR_SWATCHES.some((s) => s.hex.toLowerCase() === color.toLowerCase());
  return (
    <div className="bcp" role="group" aria-label={label}>
      <div className="bcp-head">
        <span className="bcp-label">{label}</span>
        {own && <span className="bcp-value">{color.toUpperCase()}</span>}
      </div>
      <div className="bcp-row" role="radiogroup" aria-label={label}>
        <button type="button" role="radio" aria-checked={!own} data-weight="light" className={`bcp-follow ${!own ? "is-on" : ""}`} onClick={() => onChange({ color: "" })}>
          {followLabel}
        </button>
        {BAR_SWATCHES.map((s) => {
          const on = own && s.hex.toLowerCase() === color.toLowerCase();
          return (
            <button
              key={s.hex}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={s.label}
             
              data-weight="light"
              data-bar-swatch={s.hex}
              className={`bcp-swatch ${on ? "is-on" : ""}`}
              onClick={() => onChange({ color: s.hex })}
            >
              <span className="bcp-dot" data-hex={s.hex} ref={(el) => el?.style.setProperty("--bcp-c", s.hex)} />
              {on && <Check size={12} strokeWidth={3} aria-hidden />}
            </button>
          );
        })}
        <label className={`bcp-swatch bcp-custom ${custom ? "is-on" : ""}`}>
          <span className="bcp-dot is-any" ref={(el) => el?.style.setProperty("--bcp-c", custom ? color : "transparent")} />
          <Pipette size={13} strokeWidth={2.2} aria-hidden />
          <input type="color" aria-label={`${label}: any colour`} value={own ? color : "#1f2430"} onChange={(e) => onChange({ color: e.target.value })} />
        </label>
      </div>
      {own && (
        <label className="bcp-opacity">
          <span>How solid</span>
          <input
            type="range"
            min={BAR_OPACITY_MIN}
            max={100}
            step={5}
            value={opacity}
            aria-label={`${label}: how solid`}
            onChange={(e) => onChange({ opacity: Number(e.target.value) })}
          />
          <span className="bcp-pct">{opacity}%</span>
        </label>
      )}
    </div>
  );
};
