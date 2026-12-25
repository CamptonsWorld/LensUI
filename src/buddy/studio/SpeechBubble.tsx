// Lens Buddy: its speech bubble. The studio shows it over the stage, and Desk Buddy over its head. It is
// there to be read: a screen reader is told about the talk by TalkNews.tsx.
import React, { useId, useLayoutEffect, useRef } from "react";
import { TriangleAlert, Undo2, Volume2, X } from "lucide-react";
import { Button, IconButton } from "../../ui";
import { wordsOf, type Bubble, type Offer } from "../talk/machine";
import type { Talk } from "../talk/useTalk";
import { TogetherNow } from "./TogetherNow";
import { ANSWER_KEYS, BUBBLE_WAIT, TOGETHER_COPY } from "./model";

interface BubbleProps {
  bubble: Bubble;
  name: string;
  /** Left out for a line that is no part of a talk. */
  talk?: Talk | null;
  /** What it can do about such a line, and how it is asked to. */
  offer?: Offer | null;
  onOffer?: (say: string) => void;
  onHide: () => void;
  /** Puts the keyboard somewhere else once the bubble has no key left for it. */
  onLeave?: () => void;
}

/** What the Buddy is hearing, thinking or saying, or what to do now together with it. */
export const SpeechBubble: React.FC<BubbleProps> = (props) => {
  const { bubble, name, talk, onLeave } = props;
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  // The key the keyboard is on. An answer takes its keys with it while the next one is thought of, so
  // whoever pressed Next is put back on Next when it returns.
  const held = useRef<string | null>(null);
  const settled = bubble.kind !== "heard" && bubble.kind !== "thinking";
  useLayoutEffect(() => {
    if (!held.current || !settled || document.activeElement !== document.body) return;
    const key = [held.current, "next", "pause"].map((one) => box.current?.querySelector<HTMLElement>(`[data-key="${one}"]`)).find(Boolean);
    held.current = null;
    if (key) key.focus();
    else onLeave?.();
  });
  const together = bubble.kind === "together" ? talk?.state.together : null;
  return (
    <div
      ref={box}
      className={`bst-bubble is-${bubble.kind}`}
      role="group"
      aria-labelledby={id}
      onFocus={(e) => (held.current = e.target.matches(":focus-visible") ? (e.target.dataset.key ?? null) : null)}
      onBlur={(e) => e.relatedTarget && (held.current = null)}
    >
      {talk && together ? <TogetherNow id={id} name={name} now={together} talk={talk} /> : <Said id={id} {...props} />}
    </div>
  );
};

/** What was heard, thought or said, and what can be done about it. */
const Said: React.FC<BubbleProps & { id: string }> = ({ id, bubble, name, talk = null, offer: own = null, onOffer, onHide, onLeave }) => {
  const rests = talk?.state.phase === "idle";
  // An AI shows them something, and waits until they have done it.
  const step = talk && bubble.kind === "step" ? talk.state.ring : null, snag = step ? talk?.state.trouble : null;
  const show = bubble.kind === "reply" ? talk?.state.show : null;
  const offer = bubble.kind !== "reply" ? null : talk ? talk.state.offer : own;
  const walk = bubble.kind === "reply" ? talk?.state.walk : null;
  const choices = bubble.kind === "reply" ? talk?.state.choices ?? [] : [];
  // What it learned by watching, and asks about.
  const learned = bubble.kind === "reply" ? talk?.state.learned : null;
  // It is about to begin with something together, or in the middle of that something else was asked.
  const along = talk && (bubble.kind === "reply" || bubble.kind === "trouble") ? talk.state.together : null;
  const waiting = (bubble.kind === "heard" || bubble.kind === "thinking") && !bubble.text;
  const words = bubble.kind === "reply" ? wordsOf(bubble.text) : [];
  const done = bubble.kind === "reply" || bubble.kind === "trouble";
  return (
    <>
      <b className="bst-bubble-who" id={id}>
        {bubble.kind === "heard" ? "You" : name}
        {walk?.here ? <span className="bst-bubble-at">{` ${walk.at + 1} of ${walk.of}`}</span> : null}
      </b>
      <p>
        {bubble.kind === "trouble" ? <TriangleAlert size={13} strokeWidth={2.2} aria-hidden="true" /> : null}
        {waiting ? (
          <span className="bst-dots">
            {BUBBLE_WAIT[bubble.kind as "heard" | "thinking"]}
            <i aria-hidden="true" />
            <i aria-hidden="true" />
            <i aria-hidden="true" />
          </span>
        ) : bubble.kind === "reply" ? (
          // Words it has not reached yet wait in quieter ink.
          words.map((w, i) => (
            <span key={i} className={i < (bubble.said ?? words.length) ? undefined : "is-unsaid"}>
              {w}{" "}
            </span>
          ))
        ) : (
          bubble.text
        )}
      </p>
      {snag ? <p className="bst-bubble-snag">{snag}</p> : null}
      {learned?.steps.length ? (
        <ol className="bst-bubble-steps">
          {learned.steps.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ol>
      ) : null}
      {done ? (
        <span className="bst-bubble-keys">
          {talk && rests && talk.state.undo.length ? <IconButton size="sm" data-key="undo" label="Undo what it did" icon={<Undo2 size={13} strokeWidth={2.2} aria-hidden="true" />} onClick={talk.undo} /> : null}
          {talk && rests && talk.canSpeak && bubble.kind === "reply" ? (
            <IconButton size="sm" data-key="again" label="Say it aloud" icon={<Volume2 size={13} strokeWidth={2.2} aria-hidden="true" />} onClick={talk.again} />
          ) : null}
          {along ? null : (
            <IconButton
              size="sm"
              data-key="hide"
              label="Hide this"
              icon={<X size={12} strokeWidth={2.4} aria-hidden="true" />}
              onClick={(e) => {
                // Put away with what it says, the ring goes too.
                if (talk?.state.ring) talk.unring();
                onHide();
                // A click with no pointer behind it is the keyboard's.
                if (e.detail === 0) onLeave?.();
              }}
            />
          )}
        </span>
      ) : null}
      {talk && step ? (
        <span className="bst-bubble-do">
          <Button size="sm" variant="ghost" className="bst-bubble-out" data-key="out" onClick={() => talk.toStep("stop")}>
            {ANSWER_KEYS.stop}
          </Button>
          {step.never ? null : <Button size="sm" data-key="do" onClick={() => talk.toStep("doIt")}>{ANSWER_KEYS.offer}</Button>}
          <Button size="sm" variant="primary" data-key="next" onClick={() => talk.toStep("done")}>
            {ANSWER_KEYS.next}
          </Button>
        </span>
      ) : null}
      {show || offer || walk || along || choices.length ? (
        <span className="bst-bubble-do">
          {walk?.here ? (
            <>
              <Button size="sm" variant="ghost" className="bst-bubble-out" data-key="out" onClick={() => talk?.send(walk.out)}>
                {walk.out}
              </Button>
              {walk.at ? <Button size="sm" data-key="back" onClick={() => talk?.send("Back")}>Back</Button> : null}
            </>
          ) : null}
          {along && along.at < 0 ? (
            <Button size="sm" variant="ghost" className="bst-bubble-out" data-key="out" onClick={talk?.stop}>
              {TOGETHER_COPY.stop}
            </Button>
          ) : null}
          {show ? <Button size="sm" data-key="show" onClick={talk?.show}>{ANSWER_KEYS.show}</Button> : null}
          {offer ? (
            <Button size="sm" variant={learned ? "primary" : "default"} data-key="do" data-tip={offer.line} aria-label={`${offer.label ?? ANSWER_KEYS.offer}: ${offer.line}`} onClick={() => (talk ? talk.doIt() : onOffer?.(offer.say))}>
              {offer.label ?? ANSWER_KEYS.offer}
            </Button>
          ) : null}
          {choices.map((say, i) => (
            <Button key={say} size="sm" data-key={`say-${i}`} onClick={() => talk?.send(say)}>
              {say}
            </Button>
          ))}
          {along ? (
            // Where Pause will be, so the keyboard stays on the key that has it go on or wait.
            <Button size="sm" data-key="pause" variant={along.at < 0 ? "primary" : "default"} onClick={() => talk?.send(TOGETHER_COPY.go)}>
              {along.at < 0 ? TOGETHER_COPY.start : TOGETHER_COPY.go}
            </Button>
          ) : walk ? (
            <Button size="sm" data-key="next" variant={walk.here ? "primary" : "default"} onClick={() => talk?.send("Next")}>
              {walk.here ? (walk.at + 1 < walk.of ? "Next" : "Done") : "Go on"}
            </Button>
          ) : null}
        </span>
      ) : null}
    </>
  );
};
