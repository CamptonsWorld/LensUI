// Lens Buddy studio: the Outfit panel. A row of places along the top: whole outfits first, then the
// head, the face, the neck, the back and the hand, one shown at a time. Every outfit and every thing
// is a small picture of this Buddy wearing it, drawn by the same renderer as the stage. What is on
// stays in sight at the foot of the panel, with its colours or the way to take it off. "Follows Lens"
// picks by what Lens is doing.
import React, { useId, useMemo, useState } from "react";
import { Backpack, Ban, CloudSun, Crown, Drama, Glasses, Hand, MapPin, Ribbon, Shirt, Sparkles } from "lucide-react";
import { Button, Segmented } from "../../ui";
import { dressIn, outfitById, outfitOn, outfitsFor, type Outfit } from "../outfits";
import { SIGN_HELLO, SIGN_MAX, aSign, takeUpSign } from "../sign";
import { WEAR_SLOTS, type BuddySign, type BuddyStyle, type SignShows, type WearColour, type WearSlot } from "../types";
import { useLensLook } from "../useLensLook";
import type { Sky } from "../useOutside";
import { AUTO_WEAR, NO_WEAR, SIGN, SLOT_COPY, WEAR_COLOUR_COPY, autoCopy, noWear, noWearColour, putOn, startWear, wearById, wearFor, wearingWords } from "../wear";
import { Choices, tabWord } from "./Choices";
import { Dots } from "./Dots";
import { OUTFIT_COPY, PLACE_COPY, SIGN_COPY, SKY_COPY, placeName, skyWords, wearLine, wornCount, type OutfitPlace } from "./model";
import { SwitchRow } from "./SwitchRow";
import { useThumbs } from "./thumbs";

const ICON = { size: 14, strokeWidth: 2.2, "aria-hidden": true } as const;
const PLACE = { size: 16, strokeWidth: 2, "aria-hidden": true } as const;
const PLACES: readonly OutfitPlace[] = ["outfits", ...WEAR_SLOTS];
const PLACE_ICON: Record<OutfitPlace, React.ReactNode> = {
  outfits: <Drama {...PLACE} />,
  head: <Crown {...PLACE} />,
  face: <Glasses {...PLACE} />,
  neck: <Ribbon {...PLACE} />,
  back: <Backpack {...PLACE} />,
  hand: <Hand {...PLACE} />,
};

/** "a cap and glasses" as a line of its own. */
const sentence = (words: string): string => (words ? `${words[0].toUpperCase()}${words.slice(1)}.` : "");

/** The place that was open, so going to another panel and back lands on the same one. Not kept after the window closes. */
let lastPlace: OutfitPlace = "outfits";

interface WearTabProps {
  style: BuddyStyle;
  onStyle: (p: Partial<BuddyStyle>) => void;
  /** A whole outfit takes the place of everything it had on, so the studio keeps that for its Undo. */
  onOutfit?: (p: Partial<BuddyStyle>) => void;
  /** Which day it is, for the outfits shown first. */
  today?: Date;
  /** The place to open on. Left out, it is the one that was open last. */
  at?: OutfitPlace;
  /** Whether it dresses for the weather, and what that is. Left out where there is no Dashboard to read it from. */
  weather?: WeatherSwitch;
}

export interface WeatherSwitch {
  on: boolean;
  sky: Sky;
  onChange: (on: boolean) => void;
  /** Shows where the Weather widget is added. */
  onShow?: () => void;
}

const WeatherRow: React.FC<WeatherSwitch> = ({ on, sky, onChange, onShow }) => (
  <section className="bst-sec">
    <SwitchRow icon={<CloudSun {...PLACE} />} title={SKY_COPY.title} line={skyWords(on, sky)} live checked={on} onChange={onChange} />
    {on && typeof sky === "string" && onShow ? (
      <div>
        <Button size="sm" icon={<MapPin {...ICON} />} onClick={onShow}>
          {SKY_COPY.show}
        </Button>
      </div>
    ) : null}
  </section>
);

/** What is on, at the foot of the panel while the pictures scroll above it: its name, one line about it, and what to do with it. */
const Tray: React.FC<React.PropsWithChildren<{ name: string; line: string; end?: React.ReactNode }>> = ({ name, line, end, children }) => (
  <div className="bst-tray">
    <div className="bst-tray-top">
      <p className="bst-line">
        <b>{name}</b> {line}
      </p>
      {end}
    </div>
    {children}
  </div>
);

/** Whole outfits: the ones for this time of year, then the rest. */
const Outfits: React.FC<Required<Pick<WearTabProps, "style" | "onOutfit">> & Pick<WearTabProps, "today" | "weather">> = ({ style, onOutfit, today, weather }) => {
  const id = useId();
  const theme = useLensLook();
  const { now, rest } = useMemo(() => outfitsFor(today), [today]);
  const on = outfitOn(style);
  const pictures = useThumbs(
    [...now, ...rest].map((o) => ({ id: o.id, item: "whole" as const, style: dressIn(style, o) })),
    theme.light,
    theme.accent,
  );
  const group = (name: string, label: string, list: readonly Outfit[]) => (
    <section className="bst-sec" aria-labelledby={`${id}-${name}`}>
      <h2 id={`${id}-${name}`}>{label}</h2>
      <Choices
        className="bst-things is-outfits"
        labelledBy={`${id}-${name}`}
        value={on && list.includes(on) ? on.id : ""}
        options={list.map((o) => ({ id: o.id, name: `${o.label}. ${o.line}` }))}
        onChange={(want) => {
          const outfit = outfitById(want);
          if (!outfit) return;
          const { wear, wearColour } = dressIn(style, outfit);
          onOutfit({ wear, wearColour });
        }}
        render={(o) => (
          <>
            <span className="bst-thing-pic">{pictures[o.id] ? <img src={pictures[o.id]} alt="" draggable={false} /> : null}</span>
            <span className="bst-look-name">{outfitById(o.id)?.label}</span>
          </>
        )}
      />
    </section>
  );
  return (
    <>
      {weather ? <WeatherRow {...weather} /> : null}
      {now.length ? group("now", OUTFIT_COPY.now, now) : null}
      {group("rest", OUTFIT_COPY.rest, rest)}
      {wornCount(style) ? (
        <Tray
          name={on ? `${on.label}.` : OUTFIT_COPY.own}
          line={on ? on.line : sentence(wearingWords(style, aSign(style)))}
          end={
            <Button size="sm" icon={<Shirt {...ICON} />} onClick={() => onOutfit({ wear: startWear(), wearColour: noWearColour() })}>
              Take everything off
            </Button>
          }
        />
      ) : null}
    </>
  );
};

/** What is on the sign it holds up: words to type, or one of the two that Lens keeps up to date. */
const OnSign: React.FC<Pick<WearTabProps, "style" | "onStyle">> = ({ style: { sign }, onStyle }) => {
  const set = (to: Partial<BuddySign>) => onStyle({ sign: { ...sign, ...to } });
  return (
    <>
      <Segmented
        value={sign.shows}
        label={SIGN_COPY.on}
        options={(Object.keys(SIGN_COPY.shows) as SignShows[]).map((s) => ({ id: s, label: SIGN_COPY.shows[s] }))}
        onChange={(shows) => set({ shows })}
      />
      {sign.shows === "words" ? (
        <input
          className="lens-pill-input"
          type="text"
          aria-label={SIGN_COPY.words}
          value={sign.words}
          placeholder={SIGN_HELLO}
          autoComplete="off"
          maxLength={SIGN_MAX}
          onChange={(e) => set({ words: e.target.value })}
        />
      ) : (
        <p className="bst-line">{SIGN_COPY.lines[sign.shows]}</p>
      )}
    </>
  );
};

/** Everything there is for one place. */
const Things: React.FC<Pick<WearTabProps, "style" | "onStyle"> & { slot: WearSlot }> = ({ slot, style, onStyle }) => {
  const id = useId();
  const theme = useLensLook();
  const things = wearFor(slot);
  const put = (what: string) => {
    const { wear, wearColour, sign } = what === SIGN ? takeUpSign(style) : putOn(style, slot, what);
    onStyle({ wear, wearColour, sign });
  };
  const tint = (colour: WearColour) => onStyle({ wearColour: { ...style.wearColour, [slot]: colour } });
  // Each thing on this Buddy by itself, in the colour it would be if it were put on now, looking straight at it.
  const bare = { ...style, wear: { ...noWear(), [slot]: style.wear[slot] } };
  const pictures = useThumbs(things.map((w) => ({ id: w.id, item: slot, style: putOn(bare, slot, w.id) })), theme.light, theme.accent);
  const auto = autoCopy(slot);
  const options = [
    { id: NO_WEAR, label: SLOT_COPY[slot].none, name: SLOT_COPY[slot].none },
    ...(auto ? [{ id: AUTO_WEAR, label: auto.label, name: `${auto.label}. ${auto.line}` }] : []),
    ...things.map((w) => ({ id: w.id, label: w.label, name: `${w.label}. ${w.line}` })),
  ];
  const worn = style.wear[slot] === NO_WEAR ? null : options.find((o) => o.id === style.wear[slot]);
  return (
    <section className="bst-sec" aria-labelledby={`${id}-${slot}`}>
      <h2 id={`${id}-${slot}`}>{SLOT_COPY[slot].label}</h2>
      <Choices
        className="bst-things"
        labelledBy={`${id}-${slot}`}
        value={style.wear[slot]}
        options={options}
        onChange={put}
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
        <Tray name={`${worn.label}.`} line={wearLine(style.wear[slot], auto?.line ?? "")}>
          {worn.id === SIGN ? <OnSign style={style} onStyle={onStyle} /> : null}
          <Dots label={`${SLOT_COPY[slot].label}: colour`} value={style.wearColour[slot]} names={WEAR_COLOUR_COPY} onChange={tint} />
        </Tray>
      ) : null}
    </section>
  );
};

export const WearTab: React.FC<WearTabProps> = ({ style, onStyle, onOutfit = onStyle, today, at, weather }) => {
  const panel = useId();
  const [place, setPlace] = useState<OutfitPlace>(at ?? lastPlace);
  const go = (next: OutfitPlace) => {
    lastPlace = next;
    setPlace(next);
  };
  return (
    <div className="bst-tab">
      <Choices
        className="bst-places"
        label={OUTFIT_COPY.places}
        panel={panel}
        value={place}
        options={PLACES.map((p) => ({ id: p, name: placeName(p, style) }))}
        onChange={go}
        render={(o) => (
          <>
            {PLACE_ICON[o.id]}
            <span className="bst-rail-name" id={tabWord(panel, o.id)}>
              {PLACE_COPY[o.id]}
            </span>
            {o.id !== "outfits" && wearById(style.wear[o.id]) ? <i className="bst-place-worn" aria-hidden="true" /> : null}
          </>
        )}
      />
      <div className="bst-tab" role="tabpanel" id={panel} aria-labelledby={tabWord(panel, place)}>
        {place === "outfits" ? <Outfits style={style} onOutfit={onOutfit} today={today} weather={weather} /> : <Things key={place} slot={place} style={style} onStyle={onStyle} />}
      </div>
    </div>
  );
};
