// Lens Buddy studio: the Moves panel. First the person's own: copying them, and the moves they taught it
// (CopyMe.tsx). Then its personality (temper.ts): the manner all of its moves are made in, and its
// answers given in. Then everything it can do, one part of it at a time, as the Outfit panel shows one
// place at a time: each move a small picture of this Buddy in the middle of it, with the keyboard key
// that plays it from anywhere in the window. What it shows while Lens works is the last part. What it
// does together with the person (talk/together.ts) has three pictures of its own, and where it goes on
// the desktop (talk/going.ts) four.
import React, { useId, useState } from "react";
import { ArrowLeftRight, ArrowUpDown, Footprints, Hand, MousePointer2, Music2, PersonStanding, Smile, Sparkles, UserRound } from "lucide-react";
import type { Playable } from "../engine";
import { MOVES } from "../moves";
import type { TaughtMove } from "../taught";
import { STAY_HERE } from "../talk/going";
import { TOGETHER_OFFERS } from "../talk/together";
import type { TogetherKind } from "../together";
import { BUDDY_TEMPERS, type BuddyStyle, type BuddyTemper, type MagicState } from "../types";
import type { DeskSwitch } from "../useDesk";
import { useLensLook } from "../useLensLook";
import { Choices, tabWord } from "./Choices";
import { CopyMe } from "./CopyMe";
import { KeyPad, type PadKey } from "./KeyPad";
import { DESK_COPY, LENS_STATES, MOVE_PARTS, MOVES_COPY, TEMPER_COPY, TOGETHER_COPY, TRY_GOING, TRY_MOVING, type MovePart } from "./model";
import { Sayings } from "./Sayings";
import { useThumbs, type GoesAct } from "./thumbs";
import type { Sight } from "./useSight";

const PART = { size: 16, strokeWidth: 2, "aria-hidden": true } as const;
const PART_ICON: Record<MovePart, React.ReactNode> = {
  body: <PersonStanding {...PART} />,
  dances: <Music2 {...PART} />,
  hands: <Hand {...PART} />,
  face: <Smile {...PART} />,
  head: <UserRound {...PART} />,
  lens: <Sparkles {...PART} />,
};
const SIGN = { size: 13, strokeWidth: 2.4, "aria-hidden": true } as const;
/** The two that look like standing still in a picture that doesn't move. */
const SIGNS: Partial<Record<string, React.ReactNode>> = { nod: <ArrowUpDown {...SIGN} />, shake: <ArrowLeftRight {...SIGN} /> };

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

const KINDS = Object.keys(TOGETHER_OFFERS) as TogetherKind[];

/** Breathing, stretching and a rest for the eyes, together with the person. A press says so to it. */
const Together: React.FC<{ style: BuddyStyle; onSay: (say: string) => void }> = ({ style, onSay }) => {
  const id = useId();
  const theme = useLensLook();
  const pictures = useThumbs(KINDS.map((kind) => ({ id: kind, style, act: kind })), theme.light, theme.accent);
  return (
    <section className="bst-sec" aria-labelledby={id}>
      <h2 id={id}>{TOGETHER_COPY.title}</h2>
      <p className="bst-line is-lead">{TOGETHER_COPY.line}</p>
      <KeyPad
        labelledBy={id}
        pictures={3}
        keys={KINDS.map((kind) => ({ id: kind, label: TOGETHER_OFFERS[kind].label!, picture: pictures[kind], onPress: () => onSay(TOGETHER_OFFERS[kind].say) }))}
      />
    </section>
  );
};

const PLACES = Object.keys(DESK_COPY.places) as GoesAct[];
/** What a picture of it on its feet can't show. */
const PLACE_SIGN: Partial<Record<GoesAct, React.ReactNode>> = { pointer: <MousePointer2 {...SIGN} />, follow: <Footprints {...SIGN} /> };

/** Where it goes on the desktop. A press says so to it. */
const Goes: React.FC<{ style: BuddyStyle; follows: boolean; onSay: (say: string) => void }> = ({ style, follows, onSay }) => {
  const id = useId();
  const theme = useLensLook();
  const pictures = useThumbs(PLACES.map((to) => ({ id: to, style, act: to })), theme.light, theme.accent);
  return (
    <section className="bst-sec" aria-labelledby={id}>
      <h2 id={id}>{DESK_COPY.title}</h2>
      <p className="bst-line is-lead">{DESK_COPY.goesLine}</p>
      <KeyPad
        labelledBy={id}
        pictures={4}
        keys={PLACES.map((to) => {
          const stays = to === "follow" && follows, label = stays ? STAY_HERE.label! : DESK_COPY.places[to];
          return { id: to, label, lit: stays, picture: pictures[to], sign: PLACE_SIGN[to], onPress: () => onSay(to === "dock" ? DESK_COPY.dockSay : label) };
        })}
      />
    </section>
  );
};

interface Doing {
  style: BuddyStyle;
  asleep: boolean;
  /** It sits. */
  seated: boolean;
  /** What the Buddy is showing for Lens right now. */
  magic: MagicState;
  onMove: (move: Playable) => void;
  /** A held state pressed again goes back to idle; the caller decides. */
  onLens: (id: Exclude<MagicState, "idle">) => void;
}

/** Everything it does with one part of it. */
const Part: React.FC<Doing & { part: (typeof MOVE_PARTS)[number]; labelledBy: string }> = ({ part, labelledBy, style, asleep, seated, magic, onMove, onLens }) => {
  const theme = useLensLook();
  const keys: Omit<PadKey, "picture">[] =
    part.id === "lens"
      ? LENS_STATES.map((l) => ({ id: l.id, label: l.label, shortcut: l.key, pressed: l.holds ? magic === l.id : undefined, onPress: () => onLens(l.id) }))
      : part.groups.flatMap((group) => MOVES.filter((m) => m.group === group)).map((m) => {
          // Two that stay as they are, and have a way out of that.
          const rises = m.id === "sit" && seated, up = rises || (m.id === "sleep" && asleep);
          return { id: m.id, label: rises ? "Stand up" : up ? "Wake up" : m.label, shortcut: m.key, lit: up, sign: SIGNS[m.id], onPress: () => onMove(rises ? "stand" : m.id) };
        });
  const pictures = useThumbs(keys.map(({ id }) => ({ id, style, act: id as (typeof MOVES)[number]["id"] })), theme.light, theme.accent);
  return (
    <>
      {part.line ? <p className="bst-line is-lead">{part.line}</p> : null}
      <KeyPad labelledBy={labelledBy} pictures={part.across} keys={keys.map((k) => ({ ...k, picture: pictures[k.id] }))} />
    </>
  );
};

/** The part that was open, so going to another panel and back lands on the same one. Not kept after the window closes. */
let lastPart: MovePart = "body";

export const MovesTab: React.FC<
  Doing & {
    temper: BuddyTemper;
    onTemper: (temper: BuddyTemper) => void;
    /** The reel's key, at the top: every move in one short show. */
    reel?: React.ReactNode;
    /** The studio's camera, or null where there is none to be had. */
    sight: Sight | null;
    taught: readonly TaughtMove[];
    onTaught: (moves: readonly TaughtMove[]) => void;
    /** Puts something to say in the talk box. */
    onTry?: (say: string) => void;
    /** Says something to it: what to do together, or where to go. */
    onSay?: (say: string) => void;
    /** The desktop, where there is one to go to. */
    desk?: Pick<DeskSwitch, "follows"> | null;
    /** The part to open on. Left out, it is the one that was open last. */
    at?: MovePart;
  }
> = ({ temper, onTemper, reel, sight, taught, onTaught, onTry, onSay, desk, at, ...doing }) => {
  const panel = useId();
  const [part, setPart] = useState<MovePart>(at ?? lastPart);
  const go = (next: MovePart) => {
    lastPart = next;
    setPart(next);
  };
  return (
    <div className="bst-tab">
      <CopyMe sight={sight} taught={taught} onTaught={onTaught} onMove={doing.onMove} />
      {onSay ? <Together style={doing.style} onSay={onSay} /> : null}
      {onSay && desk ? <Goes style={doing.style} follows={desk.follows} onSay={onSay} /> : null}
      <Personality style={doing.style} temper={temper} onTemper={onTemper} />
      <section className="bst-sec" aria-labelledby={`${panel}-all`}>
        <div className="bst-sec-top is-keyed">
          <h2 id={`${panel}-all`}>{MOVES_COPY.all}</h2>
          {reel}
        </div>
        <Choices
          className="bst-places"
          label={MOVES_COPY.parts}
          panel={panel}
          value={part}
          options={MOVE_PARTS.map((p) => ({ id: p.id }))}
          onChange={go}
          render={(o) => (
            <>
              {PART_ICON[o.id]}
              <span className="bst-rail-name" id={tabWord(panel, o.id)}>
                {MOVE_PARTS.find((p) => p.id === o.id)?.label}
              </span>
            </>
          )}
        />
        <div className="bst-sec" role="tabpanel" id={panel} aria-labelledby={tabWord(panel, part)}>
          <Part key={part} part={MOVE_PARTS.find((p) => p.id === part)!} labelledBy={tabWord(panel, part)} {...doing} />
        </div>
      </section>
      {onTry ? (
        <section className="bst-sec" aria-labelledby={`${panel}-row`}>
          <h2 id={`${panel}-row`}>{MOVES_COPY.row}</h2>
          <p className="bst-line is-lead">{MOVES_COPY.rowLine}</p>
          <Sayings label="Moves to say" list={desk ? [...TRY_MOVING, ...TRY_GOING] : TRY_MOVING} onTry={onTry} />
        </section>
      ) : null}
    </div>
  );
};
