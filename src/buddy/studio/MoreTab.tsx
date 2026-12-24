// Lens Buddy studio: the More panel. How lively it is, what it senses, and the fine tuning of its
// face and shape. Everything here is for the person who wants to go further; the other panels are
// enough for everyone else (DESIGN.md P10: simple first).
import React, { useId, useSyncExternalStore } from "react";
import { Eye, Mic, MousePointer2, PersonStanding, RotateCcw, Smile, Sparkles, Sun, Video } from "lucide-react";
import { PillFillBar } from "../../components/PillFillBar";
import { RotaryDial } from "../../components/RotaryDial";
import { Button, Segmented } from "../../ui";
import { drawing } from "../render/drawing";
import { DESK_SIZES, sizeOf } from "../deskSize";
import { BUDDY_LEVELS, DEFAULT_RIG, type BuddyLevel, type BuddyRig } from "../types";
import type { DeskSwitch } from "../useDesk";
import type { MicStatus } from "../voice";
import { LookPad } from "./LookPad";
import { DESK_COPY, LEVEL_COPY, RIG_BARS, RIG_KNOBS, drawnLine, micLine, rigIsDefault, type RigBar } from "./model";
import { SwitchRow } from "./SwitchRow";

const ICON = { size: 15, strokeWidth: 2, "aria-hidden": true } as const;
const BAR_ICON: Record<RigBar["key"], React.ReactNode> = {
  leftEye: <Eye {...ICON} />,
  rightEye: <Eye {...ICON} />,
  smile: <Smile {...ICON} />,
  glow: <Sun {...ICON} />,
  glowWidth: <Sparkles {...ICON} />,
};

/** How it is drawn on this PC. It has a line of its own, so nothing else here is drawn again each second. */
const Drawn: React.FC = () => {
  const d = useSyncExternalStore(drawing.subscribe, drawing.now, () => null);
  return d ? <p className="bst-line">{drawnLine(d)}</p> : null;
};

export const MoreTab: React.FC<{
  name: string;
  level: BuddyLevel;
  follow: boolean;
  desk?: DeskSwitch | null;
  onLevel: (level: BuddyLevel) => void;
  onFollow: (follow: boolean) => void;
  rig: BuddyRig;
  onRig: (patch: Partial<BuddyRig>) => void;
  onLook: (point: { x: number; y: number } | null) => void;
  mic: MicStatus;
  /** False where a microphone can never be opened this way: the row is left out. */
  micAllowed: boolean;
  onMic: (on: boolean) => void;
}> = ({ name, level, follow, desk, onLevel, onFollow, rig, onRig, onLook, mic, micAllowed, onMic }) => {
  const id = useId();
  const micOn = mic === "listening" || mic === "starting";
  return (
    <div className="bst-tab">
      <section className="bst-sec" aria-labelledby={`${id}-level`}>
        <h2 id={`${id}-level`}>How lively</h2>
        <Segmented
          label="How lively"
          className="bst-level"
          value={level}
          options={BUDDY_LEVELS.map((l) => ({ id: l, label: LEVEL_COPY[l].label }))}
          onChange={onLevel}
        />
        <p className="bst-line">{LEVEL_COPY[level].line}</p>
      </section>

      {desk ? (
        <section className="bst-sec" aria-labelledby={`${id}-desk`}>
          <h2 id={`${id}-desk`}>{DESK_COPY.title}</h2>
          <SwitchRow icon={<PersonStanding {...ICON} />} title={DESK_COPY.out} line={DESK_COPY.line} checked={desk.on} onChange={desk.set} />
          {desk.on ? (
            <>
              <Segmented
                label={DESK_COPY.size}
                className="bst-level"
                value={sizeOf(desk.big).id}
                options={DESK_SIZES.map(({ id, label }) => ({ id, label }))}
                onChange={(id) => desk.grow(DESK_SIZES.find((s) => s.id === id)!.big)}
              />
              <SwitchRow icon={<Video {...ICON} />} title={DESK_COPY.film} line={DESK_COPY.filmLine} checked={desk.filmed} onChange={desk.film} />
              <p className="bst-line">{DESK_COPY.call(name)}</p>
            </>
          ) : null}
        </section>
      ) : null}

      <section className="bst-sec" aria-labelledby={`${id}-senses`}>
        <h2 id={`${id}-senses`}>Senses</h2>
        <SwitchRow icon={<MousePointer2 {...ICON} />} title="Follow the pointer" line="It looks at your pointer while it is over the stage." checked={follow} onChange={onFollow} />
        {micAllowed ? <SwitchRow icon={<Mic {...ICON} />} title="React to my voice" line={micLine(mic)} live checked={micOn} onChange={onMic} /> : null}
      </section>

      <section className="bst-sec" aria-labelledby={`${id}-steer`}>
        <h2 id={`${id}-steer`}>Steer</h2>
        <div className="bst-steer">
          <LookPad onLook={onLook} />
          <p className="bst-line">Drag the pad to turn its head by hand. Let go and it looks where it likes again.</p>
        </div>
      </section>

      <section className="bst-sec" aria-labelledby={`${id}-face`}>
        <h2 id={`${id}-face`}>Face</h2>
        <div className="bst-bars">
          {RIG_BARS.map((b) => (
            <PillFillBar
              key={b.key}
              label={b.label}
              value={Math.round(rig[b.key] * 100)}
              step={2}
              fillColor="var(--lens-accent-ui)"
              icon={BAR_ICON[b.key]}
              onChange={(v) => onRig({ [b.key]: v / 100 })}
            />
          ))}
        </div>
      </section>

      <section className="bst-sec" aria-labelledby={`${id}-shape`}>
        <h2 id={`${id}-shape`}>Shape</h2>
        <div className="bst-knobs">
          {RIG_KNOBS.map((k) => (
            <RotaryDial
              key={k.key}
              layout="knob"
              label={k.label}
              description={k.line}
              min={k.min}
              max={k.max}
              step={1}
              unit="%"
              value={k.fromRig(rig[k.key])}
              defaultValue={k.fromRig(DEFAULT_RIG[k.key])}
              onChange={(v) => onRig({ [k.key]: k.toRig(v) })}
            />
          ))}
        </div>
      </section>

      <Button className="bst-reset" icon={<RotateCcw {...ICON} />} disabled={rigIsDefault(rig)} onClick={() => onRig({ ...DEFAULT_RIG })}>
        Reset the face and shape
      </Button>
      <Drawn />
    </div>
  );
};
