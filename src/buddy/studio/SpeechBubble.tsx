// Lens Buddy: its speech bubble. The studio shows it over the stage, and Desk Buddy over its head.
import React from "react";
import { TriangleAlert, Undo2, Volume2, X } from "lucide-react";
import { Button, IconButton } from "../../ui";
import { wordsOf, type Bubble } from "../talk/machine";
import type { Talk } from "../talk/useTalk";
import { BUBBLE_WAIT } from "./model";

/** What the Buddy is hearing, thinking or saying. `talk` is left out for a line that is no part of one. */
export const SpeechBubble: React.FC<{ bubble: Bubble; name: string; talk?: Talk | null; onHide: () => void }> = ({ bubble, name, talk = null, onHide }) => {
  const rests = talk?.state.phase === "idle";
  const show = bubble.kind === "reply" ? talk?.state.show : null;
  const offer = bubble.kind === "reply" ? talk?.state.offer : null;
  const walk = bubble.kind === "reply" ? talk?.state.walk : null;
  const waiting = (bubble.kind === "heard" || bubble.kind === "thinking") && !bubble.text;
  const words = bubble.kind === "reply" ? wordsOf(bubble.text) : [];
  return (
    <div className={`bst-bubble is-${bubble.kind}`}>
      <b className="bst-bubble-who">
        {bubble.kind === "heard" ? "You" : name}
        {walk?.here ? <span className="bst-bubble-at">{`${walk.at + 1} of ${walk.of}`}</span> : null}
      </b>
      <p role="status">
        {bubble.kind === "trouble" ? <TriangleAlert size={13} strokeWidth={2.2} aria-hidden="true" /> : null}
        {waiting ? (
          <span className="bst-dots">
            {BUBBLE_WAIT[bubble.kind as "heard" | "thinking"]}
            <i aria-hidden="true" />
            <i aria-hidden="true" />
            <i aria-hidden="true" />
          </span>
        ) : bubble.kind === "reply" ? (
          // Words it has not reached yet wait in quieter ink. The text itself never changes, so a
          // screen reader reads the answer once.
          words.map((w, i) => (
            <span key={i} className={i < (bubble.said ?? words.length) ? undefined : "is-unsaid"}>
              {w}{" "}
            </span>
          ))
        ) : (
          bubble.text
        )}
      </p>
      {bubble.kind === "reply" || bubble.kind === "trouble" ? (
        <span className="bst-bubble-keys">
          {talk && rests && talk.state.undo.length ? <IconButton size="sm" label="Undo what it did" icon={<Undo2 size={13} strokeWidth={2.2} aria-hidden="true" />} onClick={talk.undo} /> : null}
          {talk && rests && talk.canSpeak && bubble.kind === "reply" ? (
            <IconButton size="sm" label="Say it aloud" icon={<Volume2 size={13} strokeWidth={2.2} aria-hidden="true" />} onClick={talk.again} />
          ) : null}
          <IconButton size="sm" label="Hide this" icon={<X size={12} strokeWidth={2.4} aria-hidden="true" />} onClick={onHide} />
        </span>
      ) : null}
      {talk && (show || offer || walk) ? (
        <span className="bst-bubble-do">
          {walk?.here ? (
            <>
              <Button size="sm" variant="ghost" className="bst-bubble-out" onClick={() => talk.send(walk.out)}>
                {walk.out}
              </Button>
              {walk.at ? <Button size="sm" onClick={() => talk.send("Back")}>Back</Button> : null}
            </>
          ) : null}
          {show ? <Button size="sm" onClick={talk.show}>Show me</Button> : null}
          {offer ? (
            <Button size="sm" data-tip={offer.line} aria-label={`${offer.label ?? "Do it for me"}: ${offer.line}`} onClick={talk.doIt}>
              {offer.label ?? "Do it for me"}
            </Button>
          ) : null}
          {walk ? (
            <Button size="sm" variant={walk.here ? "primary" : "default"} onClick={() => talk.send("Next")}>
              {walk.here ? (walk.at + 1 < walk.of ? "Next" : "Done") : "Go on"}
            </Button>
          ) : null}
        </span>
      ) : null}
    </div>
  );
};
