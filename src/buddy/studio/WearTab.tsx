// Lens Buddy studio: the Wear panel. One thing in each of five places: on the head, on the face, at
// the neck, on the back and in a hand. Every thing is shown as a small picture of this Buddy wearing
// it, drawn by the same renderer as the stage, and each can keep the look's colour or take one of
// its own. In the hand, "Follows Lens" picks by what Lens is doing.
import React, { useId } from "react";
import { Backpack, Ban, Crown, Glasses, Hand, Ribbon, Shirt, Sparkles } from "lucide-react";
import { Button } from "../../ui";
import { WEAR_COLOURS, WEAR_SLOTS, type BuddyStyle, type WearColour, type WearSlot } from "../types";
import { useLensLook } from "../useLensLook";
import { AUTO_COPY, AUTO_WEAR, NO_WEAR, SLOT_COPY, WEAR, WEAR_COLOUR, WEAR_COLOUR_COPY, noWear, noWearColour, wearFor } from "../wear";
import { Choices } from "./Choices";
import { wearLine, wornCount } from "./model";
import { useThumbs } from "./thumbs";

const ICON = { size: 14, strokeWidth: 2.2, "aria-hidden": true } as const;
const SLOT_ICON: Record<WearSlot, React.ReactNode> = {
  head: <Crown {...ICON} />,
  face: <Glasses {...ICON} />,
  neck: <Ribbon {...ICON} />,
  back: <Backpack {...ICON} />,
  hand: <Hand {...ICON} />,
};

/** A colour as a small dot. The look's own colour is drawn as the accent ring with a spark in it. */
const Dot: React.FC<{ colour: WearColour }> = ({ colour }) =>
  colour === "look" ? (
    <span className="bst-dot is-look" aria-hidden="true">
      <Sparkles size={11} strokeWidth={2.4} />
    </span>
  ) : (
    <svg className="bst-dot" viewBox="0 0 2 2" aria-hidden="true" focusable="false">
      <circle cx="1" cy="1" r="1" fill={`rgb(${WEAR_COLOUR[colour].map((v) => Math.round(v * 255)).join(" ")})`} />
    </svg>
  );

export const WearTab: React.FC<{ style: BuddyStyle; onStyle: (p: Partial<BuddyStyle>) => void }> = ({ style, onStyle }) => {
  const id = useId();
  const theme = useLensLook();
  const put = (slot: WearSlot, what: string) => onStyle({ wear: { ...style.wear, [slot]: what } });
  const tint = (slot: WearSlot, colour: WearColour) => onStyle({ wearColour: { ...style.wearColour, [slot]: colour } });
  // Each thing on this Buddy by itself, in the colour that place has now, looking straight at it.
  const pictures = useThumbs(
    WEAR.map((w) => ({ id: w.id, item: w.slot, style: { ...style, wear: { ...noWear(), [w.slot]: w.id } } })),
    theme.light,
    theme.accent,
  );
  return (
    <div className="bst-tab" role="tabpanel" aria-label="Wear">
      {WEAR_SLOTS.map((slot) => {
        const things = wearFor(slot);
        const options = [
          { id: NO_WEAR, label: SLOT_COPY[slot].none, name: SLOT_COPY[slot].none },
          ...(slot === "hand" ? [{ id: AUTO_WEAR, label: AUTO_COPY.label, name: `${AUTO_COPY.label}. ${AUTO_COPY.line}` }] : []),
          ...things.map((w) => ({ id: w.id, label: w.label, name: `${w.label}. ${w.line}` })),
        ];
        const line = wearLine(style.wear[slot], AUTO_COPY.line);
        const worn = style.wear[slot] !== NO_WEAR;
        return (
          <section key={slot} className="bst-sec" aria-labelledby={`${id}-${slot}`}>
            <h2 id={`${id}-${slot}`} className="bst-sec-head">
              {SLOT_ICON[slot]}
              {SLOT_COPY[slot].label}
            </h2>
            <Choices
              className="bst-things"
              labelledBy={`${id}-${slot}`}
              value={style.wear[slot]}
              options={options}
              onChange={(what) => put(slot, what)}
              render={(o) => (
                <>
                  <span className="bst-thing-pic">
                    {o.id === NO_WEAR ? <Ban size={18} strokeWidth={1.8} aria-hidden="true" /> : null}
                    {o.id === AUTO_WEAR ? <Sparkles size={18} strokeWidth={1.8} aria-hidden="true" /> : null}
                    {pictures[o.id] ? <img src={pictures[o.id]} alt="" draggable={false} /> : null}
                  </span>
                  <span className="bst-look-name">{options.find((x) => x.id === o.id)?.label}</span>
                </>
              )}
            />
            {worn ? (
              <Choices
                className="bst-dots"
                label={`${SLOT_COPY[slot].label}: colour`}
                value={style.wearColour[slot]}
                options={WEAR_COLOURS.map((c) => ({ id: c, name: WEAR_COLOUR_COPY[c] }))}
                onChange={(c) => tint(slot, c)}
                render={(o) => <Dot colour={o.id} />}
              />
            ) : null}
            {line ? <p className="bst-line">{line}</p> : null}
          </section>
        );
      })}
      <Button
        className="bst-reset"
        icon={<Shirt {...ICON} />}
        disabled={wornCount(style) === 0}
        onClick={() => onStyle({ wear: noWear(), wearColour: noWearColour() })}
      >
        Take everything off
      </Button>
    </div>
  );
};
