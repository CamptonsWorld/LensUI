// Lens Buddy: the Buddy as the figure in a setup. It stands in the corner of the camera gestures
// setup, waves when the camera page opens, copies your arms and head while the camera sees you, and
// cheers each time you get a move right. On the last page of Lens setup it rises, waves and says
// nothing. It is the person's own Buddy, as they dressed it.
//
// It gets the same points the stick figure gets and nothing more: no picture ever reaches it.
import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { BuddyView } from "./BuddyView";
import { BuddyEngine } from "./engine";
import { mirrorDelta, type BodyPoints, type HandPoints } from "./mirror";
import type { MoveId } from "./moves";
import type { Frame } from "./render/layout";
import { nameNow, styleNow } from "./store";
import { useBuddySettings } from "./useBuddySettings";

export interface SetupBuddyHandle {
  /** The body's points from the camera, or null when nobody is in view. */
  setBody: (body: BodyPoints | null) => void;
  /** The hand's points from the camera, or null. */
  setHand: (hand: HandPoints | null) => void;
  /** Plays a move over the copying. */
  play: (move: MoveId) => void;
}

/** From the waist up, so its arms are in the picture when it copies yours. */
export const SETUP_FRAME: Frame = { zoom: 0.62, aim: 0.26 };
/** Closer, behind something it looks over. */
export const HELLO_FRAME: Frame = { zoom: 0.86, aim: 0.1 };

interface SetupBuddyProps {
  className?: string;
  greet?: boolean;
  /** It copies the person's moves, as the camera sees them. Otherwise it only stands there, and looks at the pointer. */
  copies?: boolean;
}

export const SetupBuddy = forwardRef<SetupBuddyHandle, SetupBuddyProps>(({ className, greet = true, copies = true }, ref) => {
  const engine = useMemo(() => new BuddyEngine(), []);
  const { settings } = useBuddySettings();
  const seen = useRef<{ body: BodyPoints | null; hand: HandPoints | null }>({ body: null, hand: null });

  useEffect(() => {
    engine.level = "lively";
    if (!greet) return;
    const hello = window.setTimeout(() => engine.perform("hello"), 700);
    return () => window.clearTimeout(hello);
  }, [engine, greet]);

  useImperativeHandle(
    ref,
    () => {
      const copy = () => engine.mirror(mirrorDelta(seen.current.body, seen.current.hand));
      return {
        setBody: (body) => {
          seen.current.body = body;
          copy();
        },
        setHand: (hand) => {
          seen.current.hand = hand;
          copy();
        },
        play: (move) => engine.perform(move),
      };
    },
    [engine],
  );

  return (
    <BuddyView
      engine={engine}
      style={styleNow(settings)}
      shot="full"
      frame={copies ? SETUP_FRAME : HELLO_FRAME}
      follow={!copies && settings.follow}
      ownColours={settings.ownColours}
      maxFps={30}
      quiet
      className={className}
      label={`${nameNow(settings)}, your Lens Buddy${copies ? ", copying your moves" : ", waving hello"}`}
    />
  );
});
SetupBuddy.displayName = "SetupBuddy";

export default SetupBuddy;
