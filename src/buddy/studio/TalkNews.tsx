// Lens Buddy: what a screen reader is told about the talk (model.ts newsOf). One line, always there and
// never seen, because a line that arrives together with its words is often not read out. The bubble's
// own words are for reading, not for telling, so nothing is said twice.
import React, { useRef } from "react";
import type { Bubble, TalkState } from "../talk/machine";
import { newsOf } from "./model";

export const TalkNews: React.FC<{ state: TalkState; bubble: Bubble | null }> = ({ state, bubble }) => {
  // The answer its voice has started on. Stopped halfway, it is still not read out from the top.
  const heard = useRef("");
  if (state.phase === "speaking") heard.current = state.reply;
  else if (!state.reply) heard.current = "";
  return (
    <p className="lens-sr-only" role="status">
      {/* A new ask is a new line, so the same answer twice is told twice. */}
      <span key={state.ask}>{newsOf(bubble, state, bubble?.text === heard.current)}</span>
    </p>
  );
};
