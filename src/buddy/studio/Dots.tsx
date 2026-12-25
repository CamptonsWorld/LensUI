// Lens Buddy studio: a row of colours to pick from, each a small dot. The first is the look's own
// colour, drawn as a spark in the accent; the rest are the same for everything the Buddy wears and
// for its hair. The colours are data, so each dot is a tiny SVG and nothing is styled inline.
import React from "react";
import { Sparkles } from "lucide-react";
import { WEAR_COLOURS, type WearColour } from "../types";
import { WEAR_COLOUR } from "../wear";
import { Choices } from "./Choices";

export const Dot: React.FC<{ colour: readonly [number, number, number] | null }> = ({ colour }) =>
  colour ? (
    <svg className="bst-dot" viewBox="0 0 2 2" aria-hidden="true" focusable="false">
      <circle cx="1" cy="1" r="1" fill={`rgb(${colour.map((v) => Math.round(v * 255)).join(" ")})`} />
    </svg>
  ) : (
    <span className="bst-dot is-look" aria-hidden="true">
      <Sparkles size={11} strokeWidth={2.4} />
    </span>
  );

export const Dots: React.FC<{
  value: WearColour;
  onChange: (colour: WearColour) => void;
  /** What each colour is called here ("Gold" on a hat, "Blonde" on hair). */
  names: Record<WearColour, string>;
  /** The colours themselves, where they are not the ones things to wear come in. */
  colours?: Record<Exclude<WearColour, "look">, readonly [number, number, number]>;
  label: string;
}> = ({ value, onChange, names, colours = WEAR_COLOUR, label }) => (
  <Choices
    className="bst-dots-row"
    label={label}
    value={value}
    options={WEAR_COLOURS.map((c) => ({ id: c, name: names[c] }))}
    onChange={onChange}
    render={(o) => <Dot colour={o.id === "look" ? null : colours[o.id]} />}
  />
);
