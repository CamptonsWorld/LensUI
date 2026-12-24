// Lens Buddy studio: the Look and the Face panels. Look: ready looks first, each shown as the Buddy
// itself wearing it, then the parts a look is made of (what it is made of and its colours), and the
// person's own six colours: taken from their accent, their wallpaper or a picture, mixed by chance, or
// changed one by one on the Color Wheel. Face: its hairstyle and the hair's colour, its eyes, lashes
// and mouth. Neither ever changes how the Buddy moves (IDENTITY §3.1).
import React, { useEffect, useId, useRef, useState } from "react";
import { Dices, Image as ImageIcon, Monitor, Palette } from "lucide-react";
import { ColorWheel } from "../../components/ColorWheel";
import { Toggle } from "../../ui";
import { HAIR_COLOUR, LOOKS, MATERIAL_COPY, PALETTE_COPY, lookFor } from "../looks";
import { colourWords, mixSix, ownParts, rgbOf, sixOf } from "../own";
import { withLook } from "../style";
import { BUDDY_EYES, BUDDY_HAIR, BUDDY_MATERIALS, BUDDY_PALETTES, type BuddyEyes, type BuddyPalette, type BuddyStyle, type OwnColours } from "../types";
import { useLensLook } from "../useLensLook";
import { noWear } from "../wear";
import { Choices } from "./Choices";
import { Dot, Dots } from "./Dots";
import { CONTRAST_COPY, EYES_COPY, HAIR_COLOUR_COPY, HAIR_COPY, OWN_COPY, lookLine } from "./model";
import { sixFromFile } from "./picture";
import { Swatch } from "./Swatch";
import { useThumbs } from "./thumbs";

const ICON = { size: 18, strokeWidth: 1.9, "aria-hidden": true } as const;

/** Two eyes in a shape, drawn small. */
const EyesGlyph: React.FC<{ shape: BuddyEyes }> = ({ shape }) => (
  <span className={`bst-eyes is-${shape}`} aria-hidden="true">
    <i />
    <i />
  </span>
);

/** The sets the panel offers as swatches. The accent has a key of its own, with the other places colours come from. */
const SETS: readonly BuddyPalette[] = BUDDY_PALETTES.filter((p) => p !== "accent");

interface ColourTabProps {
  style: BuddyStyle;
  onStyle: (p: Partial<BuddyStyle>) => void;
  /** Six colours of the person's own. `whole`: all six are new, not one of them changed. */
  onOwn?: (own: OwnColours, whole: boolean) => void;
  /** Whether it keeps this look where Windows has a contrast theme on. Asked only while one is. */
  ownColours: boolean;
  onOwnColours: (keep: boolean) => void;
  /** Six colours from the picture on the desktop. Left out where there is no desktop. */
  wallpaper?: (() => Promise<OwnColours | null>) | null;
}

export const ColourTab: React.FC<ColourTabProps> = ({ style, onStyle, onOwn = (own) => onStyle({ palette: "own", own }), ownColours, onOwnColours, wallpaper = null }) => {
  const id = useId();
  const theme = useLensLook();
  const chosen = lookFor(style.material, style.palette);
  // Each ready-made look on this Buddy as it is now: its own hair, lashes and what it wears.
  const pictures = useThumbs(LOOKS.map((look) => ({ id: look.id, style: withLook(style, look) })), theme.light, theme.accent);
  const [said, setSaid] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const six = sixOf(style.palette, theme.accent, style.own);
  const parts = ownParts(style.material);
  // The dot whose colour is being changed. The wheel is not there until one is pressed.
  const [picked, setPicked] = useState<number | null>(null);
  const at = picked !== null && picked < parts.length ? picked : null;
  const wheel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (at !== null) wheel.current?.scrollIntoView({ block: "nearest" });
  }, [at]);

  /** Six from a picture, and what became of it in words. */
  const take = async (six: Promise<OwnColours | null>, trouble: string) => {
    const own = await six;
    if (own) onOwn(own, true);
    setSaid(own ? "" : trouble);
  };
  const from: readonly { id: string; label: string; name: string; icon: React.ReactNode; on?: boolean; go: () => void }[] = [
    { ...OWN_COPY.accent, id: "accent", icon: <Palette {...ICON} />, on: style.palette === "accent", go: () => onStyle({ palette: "accent" }) },
    ...(wallpaper ? [{ ...OWN_COPY.wallpaper, id: "wallpaper", icon: <Monitor {...ICON} />, go: () => void take(wallpaper(), OWN_COPY.noWallpaper) }] : []),
    { ...OWN_COPY.picture, id: "picture", icon: <ImageIcon {...ICON} />, go: () => file.current?.click() },
    { ...OWN_COPY.mix, id: "mix", icon: <Dices {...ICON} />, go: () => (onOwn(mixSix(), true), setSaid("")) },
  ];

  return (
    <div className="bst-tab is-look" role="tabpanel" aria-label="Look">
      {theme.contrast ? (
        <div className="bst-row">
          <span className="bst-row-words">
            <b id={`${id}-contrast`}>{CONTRAST_COPY.title}</b>
            <span>{CONTRAST_COPY.line}</span>
          </span>
          <Toggle labelledBy={`${id}-contrast`} checked={!ownColours} onChange={(on) => onOwnColours(!on)} />
        </div>
      ) : null}
      <section className="bst-sec" aria-labelledby={`${id}-ready`}>
        <h2 id={`${id}-ready`}>Ready-made</h2>
        <Choices
          className="bst-looks"
          labelledBy={`${id}-ready`}
          value={chosen?.id ?? ""}
          options={LOOKS.map((look) => ({ id: look.id, name: `${look.label}. ${look.line}` }))}
          onChange={(lookId) => {
            const look = LOOKS.find((l) => l.id === lookId);
            if (look) onStyle(withLook(style, look));
          }}
          render={(o) => {
            const look = LOOKS.find((l) => l.id === o.id)!;
            return (
              <>
                <span className="bst-look-pic">
                  {/* Until the picture arrives the tile shows the look's own colours, dimmed. */}
                  <Swatch palette={look.palette} accent={theme.accent} />
                  {pictures[look.id] ? <img src={pictures[look.id]} alt="" draggable={false} /> : null}
                </span>
                <span className="bst-look-name">{look.label}</span>
              </>
            );
          }}
        />
        <p className="bst-line">{lookLine(style)}</p>
      </section>

      <section className="bst-sec" aria-labelledby={`${id}-made`}>
        <h2 id={`${id}-made`}>Made of</h2>
        <Choices
          className="bst-opts is-three"
          labelledBy={`${id}-made`}
          value={style.material}
          options={BUDDY_MATERIALS.map((m) => ({ id: m, name: `${MATERIAL_COPY[m].label}. ${MATERIAL_COPY[m].line}` }))}
          onChange={(material) => onStyle({ material })}
          render={(o) => <span className="bst-opt-name">{MATERIAL_COPY[o.id].label}</span>}
        />
        <p className="bst-line">{MATERIAL_COPY[style.material].line}</p>
      </section>

      <section className="bst-sec" aria-labelledby={`${id}-colours`}>
        <div className="bst-sec-top">
          <h2 id={`${id}-colours`}>Colours</h2>
          <span className="bst-sec-now">{PALETTE_COPY[style.palette].label}</span>
        </div>
        <Choices
          className="bst-swatches"
          labelledBy={`${id}-colours`}
          value={style.palette === "accent" ? "" : style.palette}
          options={[...SETS, ...(style.own ? (["own"] as const) : [])].map((p) => ({ id: p, name: `${PALETTE_COPY[p].label}. ${PALETTE_COPY[p].line}` }))}
          onChange={(palette) => onStyle({ palette })}
          render={(o) => <Swatch className="bst-swatch" palette={o.id} accent={theme.accent} own={style.own} />}
        />
        <div className="bst-from" role="group" aria-label={OWN_COPY.from}>
          {from.map((f) => (
            <button key={f.id} type="button" className={`lens-key bst-choice${f.on ? " is-on" : ""}`} data-weight="medium" data-choice={`from-${f.id}`} aria-label={f.name} aria-pressed={f.on} data-tip={f.name} onClick={f.go}>
              {f.icon}
              <span className="bst-rail-name">{f.label}</span>
            </button>
          ))}
          <input
            ref={file}
            className="bst-file"
            type="file"
            accept="image/*"
            aria-label={OWN_COPY.picture.name}
            tabIndex={-1}
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (picked) void take(sixFromFile(picked), OWN_COPY.noPicture);
              e.target.value = "";
            }}
          />
        </div>
        {said ? (
          <p className="bst-said" role="status">
            {said}
          </p>
        ) : null}
      </section>

      <section className="bst-sec" aria-labelledby={`${id}-own`}>
        <h2 id={`${id}-own`}>{OWN_COPY.each}</h2>
        <Choices
          className={`bst-own${parts.length === 2 ? " is-two" : ""}`}
          labelledBy={`${id}-own`}
          value={at === null ? "" : String(at)}
          options={parts.map((part, i) => ({ id: String(i), name: `${part}: ${colourWords(rgbOf(six[i]))}` }))}
          onChange={(i) => setPicked(at === Number(i) ? null : Number(i))}
          render={(o) => (
            <>
              <Dot colour={rgbOf(six[Number(o.id)])} />
              {parts.length === 2 ? <span className="bst-opt-name">{parts[Number(o.id)]}</span> : null}
            </>
          )}
        />
        {at !== null ? (
          <div className="bst-wheel" ref={wheel}>
            <ColorWheel value={six[at]} label={parts[at]} onSelectColor={(hex) => onOwn(six.map((c, i) => (i === at ? hex.toLowerCase() : c)), false)} />
          </div>
        ) : null}
      </section>
    </div>
  );
};

export const FaceTab: React.FC<{ style: BuddyStyle; onStyle: (p: Partial<BuddyStyle>) => void }> = ({ style, onStyle }) => {
  const id = useId();
  const theme = useLensLook();
  // Each hairstyle on this Buddy, with nothing on its head to hide it.
  const pictures = useThumbs(BUDDY_HAIR.map((hair) => ({ id: hair, item: "hair" as const, style: { ...style, hair, wear: noWear() } })), theme.light, theme.accent);
  return (
    <div className="bst-tab" role="tabpanel" aria-label="Face and hair">
      <section className="bst-sec" aria-labelledby={`${id}-hair`}>
        <h2 id={`${id}-hair`}>Hair</h2>
        <Choices
          className="bst-things"
          labelledBy={`${id}-hair`}
          value={style.hair}
          options={BUDDY_HAIR.map((h) => ({ id: h, name: HAIR_COPY[h] }))}
          onChange={(hair) => onStyle({ hair })}
          render={(o) => (
            <>
              <span className="bst-thing-pic">{pictures[o.id] ? <img src={pictures[o.id]} alt="" draggable={false} /> : null}</span>
              <span className="bst-look-name">{HAIR_COPY[o.id]}</span>
            </>
          )}
        />
        {style.hair === "none" ? null : (
          <>
            <Dots label="Hair colour" value={style.hairColour} names={HAIR_COLOUR_COPY} colours={HAIR_COLOUR} onChange={(hairColour) => onStyle({ hairColour })} />
            <p className="bst-line">{style.hairColour === "look" ? "The colour comes from its look." : `${HAIR_COLOUR_COPY[style.hairColour]}, whatever its look.`}</p>
          </>
        )}
      </section>
      <section className="bst-sec" aria-labelledby={`${id}-eyes`}>
        <h2 id={`${id}-eyes`}>Eyes and mouth</h2>
        <Choices
          className="bst-opts is-four"
          labelledBy={`${id}-eyes`}
          value={style.eyes}
          options={BUDDY_EYES.map((e) => ({ id: e, name: EYES_COPY[e] }))}
          onChange={(eyes) => onStyle({ eyes })}
          render={(o) => (
            <>
              <EyesGlyph shape={o.id} />
              <span className="bst-opt-name">{EYES_COPY[o.id]}</span>
            </>
          )}
        />
        <div className="bst-row">
          <span className="bst-row-words">
            <b id={`${id}-lashes`}>Lashes</b>
            <span>Three small lashes on top of each eye.</span>
          </span>
          <Toggle labelledBy={`${id}-lashes`} checked={style.lashes} onChange={(lashes) => onStyle({ lashes })} />
        </div>
        <div className="bst-row">
          <span className="bst-row-words">
            <b id={`${id}-mouth`}>Mouth</b>
            <span>A small smile under the eyes, in the same light. It moves when it talks.</span>
          </span>
          <Toggle labelledBy={`${id}-mouth`} checked={style.mouth} onChange={(mouth) => onStyle({ mouth })} />
        </div>
      </section>

    </div>
  );
};
