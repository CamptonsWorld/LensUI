// Lens Buddy studio: the Moves panel. First the person's own: copying them, and the moves they taught it
// (CopyMe.tsx). Then its personality (temper.ts): the manner all of its moves are made in, and its
// answers given in. Then a pad of keys, one for each thing the Buddy can do, grouped the way a body is
// (body, face, eyes, head), then what it shows while Lens works, then sleep. Each key names the keyboard
// key that plays the same move from anywhere in the window.
import React from "react";
import type { Playable } from "../engine";
import { MOVES } from "../moves";
import type { TaughtMove } from "../taught";
import { BUDDY_TEMPERS, type BuddyStyle, type BuddyTemper, type MagicState } from "../types";
import { useLensLook } from "../useLensLook";
import { Choices } from "./Choices";
import { CopyMe } from "./CopyMe";
import { KeyPad } from "./KeyPad";
import { LENS_STATES, RAIL_GROUPS, TEMPER_COPY } from "./model";
import { useThumbs } from "./thumbs";
import type { Sight } from "./useSight";

/** The four tempers, each a picture of this Buddy being that way. */
const Personality: React.FC<{ style: BuddyStyle; temper: BuddyTemper; onTemper: (temper: BuddyTemper) => void }> = ({ style, temper, onTemper }) => {
  const theme = useLensLook();
  const pictures = useThumbs(BUDDY_TEMPERS.map((t) => ({ id: t, style, temper: t })), theme.light, theme.accent);
  return (
    <section className="bst-sec" aria-labelledby="bst-temper">
      <h2 id="bst-temper">Personality</h2>
      <Choices
        className="bst-things"
        labelledBy="bst-temper"
        value={temper}
        options={BUDDY_TEMPERS.map((t) => ({ id: t, name: `${TEMPER_COPY[t].label}. ${TEMPER_COPY[t].line}` }))}
        onChange={onTemper}
        render={(o) => (
          <>
            <span className="bst-thing-pic">{pictures[o.id] ? <img src={pictures[o.id]} alt="" draggable={false} /> : null}</span>
            <span className="bst-look-name">{TEMPER_COPY[o.id].label}</span>
          </>
        )}
      />
      <p className="bst-line">{TEMPER_COPY[temper].line}</p>
    </section>
  );
};

export const MovesTab: React.FC<{
  style: BuddyStyle;
  temper: BuddyTemper;
  onTemper: (temper: BuddyTemper) => void;
  asleep: boolean;
  /** What the Buddy is showing for Lens right now. */
  magic: MagicState;
  onMove: (move: Playable) => void;
  /** A held state pressed again goes back to idle; the caller decides. */
  onLens: (id: Exclude<MagicState, "idle">) => void;
  /** The reel's key, at the top: every move in one short show. */
  reel?: React.ReactNode;
  /** The studio's camera, or null where there is none to be had. */
  sight: Sight | null;
  taught: readonly TaughtMove[];
  onTaught: (moves: readonly TaughtMove[]) => void;
}> = ({ style, temper, onTemper, asleep, magic, onMove, onLens, reel, sight, taught, onTaught }) => (
  <div className="bst-tab">
    <CopyMe sight={sight} taught={taught} onTaught={onTaught} onMove={onMove} />
    <Personality style={style} temper={temper} onTemper={onTemper} />
    {reel ? <div className="bst-reel-row">{reel}</div> : null}
    {RAIL_GROUPS.map((g) => (
      <section key={g.id} className="bst-sec" aria-labelledby={`bst-group-${g.id}`}>
        <h2 id={`bst-group-${g.id}`}>{g.label}</h2>
        {g.line ? <p className="bst-line is-lead">{g.line}</p> : null}
        <KeyPad
          labelledBy={`bst-group-${g.id}`}
          keys={
            g.id === "lens"
              ? LENS_STATES.map((l) => ({ id: l.id, label: l.label, shortcut: l.key, pressed: l.holds ? magic === l.id : undefined, onPress: () => onLens(l.id) }))
              : MOVES.filter((m) => m.group === g.id).map((m) => {
                  const up = m.id === "sleep" && asleep;
                  return { id: m.id, label: up ? "Wake up" : m.label, shortcut: m.key, lit: up, onPress: () => onMove(m.id) };
                })
          }
        />
      </section>
    ))}
  </div>
);
