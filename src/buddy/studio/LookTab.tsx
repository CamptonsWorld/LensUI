// Lens Buddy studio: two steps. Face and hair: its hairstyle, eyes, lashes and mouth. Colour: ready
// looks first, each shown as the Buddy itself wearing it, then the parts a look is made of (what it
// is made of and its colours), and one key that takes the person's own Lens colours. Neither ever
// changes how the Buddy moves (IDENTITY §3.1).
import React, { useId } from "react";
import { Palette } from "lucide-react";
import { Button, Toggle } from "../../ui";
import { MATERIAL_COPY, PALETTE_COPY, SHOWN_LOOKS as LOOKS, SHOWN_MATERIALS, lookFor } from "../looks";
import { withLook } from "../style";
import { BUDDY_EYES, BUDDY_HAIR, BUDDY_PALETTES, type BuddyEyes, type BuddyStyle } from "../types";
import { useLensLook } from "../useLensLook";
import { Choices } from "./Choices";
import { EYES_COPY, HAIR_COPY, lookLine } from "./model";
import { Swatch } from "./Swatch";
import { useThumbs } from "./thumbs";

/** Two eyes in a shape, drawn small. */
const EyesGlyph: React.FC<{ shape: BuddyEyes }> = ({ shape }) => (
  <span className={`bst-eyes is-${shape}`} aria-hidden="true">
    <i />
    <i />
  </span>
);

export const ColourTab: React.FC<{ style: BuddyStyle; onStyle: (p: Partial<BuddyStyle>) => void }> = ({ style, onStyle }) => {
  const id = useId();
  const theme = useLensLook();
  const chosen = lookFor(style.material, style.palette);
  // Each ready-made look on this Buddy as it is now: its own hair, lashes and what it wears.
  const pictures = useThumbs(LOOKS.map((look) => ({ id: look.id, style: withLook(style, look) })), theme.light, theme.accent);

  return (
    <div className="bst-tab is-look" role="tabpanel" aria-label="Look">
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
          options={SHOWN_MATERIALS.map((m) => ({ id: m, name: `${MATERIAL_COPY[m].label}. ${MATERIAL_COPY[m].line}` }))}
          onChange={(material) => onStyle({ material })}
          render={(o) => <span className="bst-opt-name">{MATERIAL_COPY[o.id].label}</span>}
        />
        <p className="bst-line">{MATERIAL_COPY[style.material].line}</p>
      </section>

      <section className="bst-sec" aria-labelledby={`${id}-colours`}>
        <h2 id={`${id}-colours`}>Colours</h2>
        <Choices
          className="bst-swatches"
          labelledBy={`${id}-colours`}
          value={style.palette}
          options={BUDDY_PALETTES.map((p) => ({ id: p, name: `${PALETTE_COPY[p].label}. ${PALETTE_COPY[p].line}` }))}
          onChange={(palette) => onStyle({ palette })}
          render={(o) => <Swatch className="bst-swatch" palette={o.id} accent={theme.accent} />}
        />
        <p className="bst-line">
          <b>{PALETTE_COPY[style.palette].label}.</b> {PALETTE_COPY[style.palette].line}
        </p>
      </section>

      <section className="bst-sec">
        <Button icon={<Palette size={15} strokeWidth={2} aria-hidden="true" />} disabled={style.palette === "accent"} onClick={() => onStyle({ palette: "accent" })}>
          Match my Lens colours
        </Button>
        <p className="bst-line">Takes your accent colour from Settings, and changes when it does.</p>
      </section>
    </div>
  );
};

export const FaceTab: React.FC<{ style: BuddyStyle; onStyle: (p: Partial<BuddyStyle>) => void }> = ({ style, onStyle }) => {
  const id = useId();
  return (
    <div className="bst-tab" role="tabpanel" aria-label="Face and hair">
      <section className="bst-sec" aria-labelledby={`${id}-hair`}>
        <h2 id={`${id}-hair`}>Hair</h2>
        <Choices
          className="bst-opts is-three"
          labelledBy={`${id}-hair`}
          value={style.hair}
          options={BUDDY_HAIR.map((h) => ({ id: h, name: HAIR_COPY[h] }))}
          onChange={(hair) => onStyle({ hair })}
          render={(o) => <span className="bst-opt-name">{HAIR_COPY[o.id]}</span>}
        />
        <p className="bst-line">Hair takes its colour from the Colour step.</p>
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
