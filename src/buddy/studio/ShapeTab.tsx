// Lens Buddy studio: the Body panel. How the figure is built: its build, a few shapes that come ready,
// then a bar for each part. Every bar nudges the body this Buddy was drawn with, and the middle of a bar is
// that body exactly. A shape never changes how the Buddy moves or what it does (IDENTITY §3.1).
import React, { useId } from "react";
import { Circle, Footprints, Hand, MoveHorizontal, MoveVertical, RotateCcw, StretchHorizontal, StretchVertical } from "lucide-react";
import { PillFillBar } from "../../components/PillFillBar";
import { Button } from "../../ui";
import { SHAPE_COPY, SHAPE_PRESETS, noShape, presetFor, shapeIsDrawn, shapeWords } from "../render/shape";
import { BODY_COPY } from "../style";
import { BUDDY_WHO, SHAPE_KEYS, type BuddyShape, type BuddyStyle } from "../types";
import { Choices } from "./Choices";

const ICON = { size: 15, strokeWidth: 2, "aria-hidden": true } as const;
const PART_ICON: Record<keyof BuddyShape, React.ReactNode> = {
  head: <Circle {...ICON} />,
  shoulders: <MoveHorizontal {...ICON} />,
  waist: <StretchHorizontal {...ICON} />,
  hips: <MoveHorizontal {...ICON} />,
  torso: <StretchVertical {...ICON} />,
  arms: <Hand {...ICON} />,
  legs: <MoveVertical {...ICON} />,
  limbs: <StretchHorizontal {...ICON} />,
  hands: <Footprints {...ICON} />,
};

/** A bar runs 0 to 100 with the drawn body in the middle. */
const toBar = (v: number): number => Math.round(50 + v * 50);
const fromBar = (v: number): number => Math.round((v - 50) * 2) / 100;

export const ShapeTab: React.FC<{ style: BuddyStyle; onStyle: (p: Partial<BuddyStyle>) => void }> = ({ style, onStyle }) => {
  const id = useId();
  const shape = style.shape;
  const preset = presetFor(shape);
  return (
    <div className="bst-tab">
      <section className="bst-sec" aria-labelledby={`${id}-body`}>
        <h2 id={`${id}-body`}>Build</h2>
        <Choices
          className="bst-opts is-two"
          labelledBy={`${id}-body`}
          value={style.who}
          options={BUDDY_WHO.map((w) => ({ id: w, name: `${BODY_COPY[w].name}. ${BODY_COPY[w].line}` }))}
          onChange={(who) => onStyle({ who })}
          render={(o) => <span className="bst-opt-name">{BODY_COPY[o.id as keyof typeof BODY_COPY].name}</span>}
        />
        <p className="bst-line">{BODY_COPY[style.who].line} Its face, hair and everything else stay as they are.</p>
      </section>

      <section className="bst-sec" aria-labelledby={`${id}-ready`}>
        <h2 id={`${id}-ready`}>Ready shapes</h2>
        <Choices
          className="bst-opts is-three"
          labelledBy={`${id}-ready`}
          value={preset ?? ""}
          options={SHAPE_PRESETS.map((p) => ({ id: p.id, name: `${p.label}. ${p.line}` }))}
          onChange={(next) => {
            const found = SHAPE_PRESETS.find((p) => p.id === next);
            if (found) onStyle({ shape: { ...found.shape } });
          }}
          render={(o) => <span className="bst-opt-name">{SHAPE_PRESETS.find((p) => p.id === o.id)?.label}</span>}
        />
        <p className="bst-line">{SHAPE_PRESETS.find((p) => p.id === preset)?.line ?? "Your own mix."}</p>
      </section>

      <section className="bst-sec" aria-labelledby={`${id}-parts`}>
        <h2 id={`${id}-parts`}>Part by part</h2>
        <div className="bst-bars">
          {SHAPE_KEYS.map((key) => (
            <PillFillBar
              key={key}
              label={SHAPE_COPY[key].label}
              value={toBar(shape[key])}
              valueText={shapeWords(key, shape[key])}
              step={2}
              fillColor="var(--lens-accent-ui)"
              icon={PART_ICON[key]}
              onIconClick={() => onStyle({ shape: { ...shape, [key]: 0 } })}
              iconLabel={`Put the ${SHAPE_COPY[key].label.toLowerCase()} back as drawn`}
              onChange={(v) => onStyle({ shape: { ...shape, [key]: fromBar(v) } })}
            />
          ))}
        </div>
        <p className="bst-line">The middle of each bar is the body as it was drawn. Press a bar's picture to put that part back.</p>
      </section>

      <Button className="bst-reset" icon={<RotateCcw {...ICON} />} disabled={shapeIsDrawn(shape)} onClick={() => onStyle({ shape: noShape() })}>
        Put the shape back
      </Button>
    </div>
  );
};
