// Lens Buddy: its speech bubble. The studio shows it over the stage, and Desk Buddy over its head. It is
// there to be read: a screen reader is told about the talk by TalkNews.tsx.
import React, { useId, useLayoutEffect, useRef } from "react";
import { TriangleAlert, Undo2, Volume2, X } from "lucide-react";
import { Button, IconButton } from "../../ui";
import { wordsOf, type Bubble } from "../talk/machine";
import type { Talk } from "../talk/useTalk";
import { ANSWER_KEYS, BUBBLE_WAIT } from "./model";

/**
 * What the Buddy is hearing, thinking or saying. `talk` is left out for a line that is no part of one, and
 * `onLeave` puts the keyboard somewhere else once the bubble has no key left for it.
 */
export const SpeechBubble: React.FC<{ bubble: Bubble; name: string; talk?: Talk | null; onHide: () => void; onLeave?: () => void }> = ({ bubble, name, talk = null, onHide, onLeave }) => {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  // The key the keyboard is on. An answer takes its keys with it while the next one is thought of, so
  // whoever pressed Next is put back on Next when it returns.
  const held = useRef<string | null>(null);
  const rests = talk?.state.phase === "idle";
  const show = bubble.kind === "reply" ? talk?.state.show : null;
  const offer = bubble.kind === "reply" ? talk?.state.offer : null;
  const walk = bubble.kind === "reply" ? talk?.state.walk : null;
  const choices = bubble.kind === "reply" ? talk?.state.choices ?? [] : [];
  const waiting = (bubble.kind === "heard" || bubble.kind === "thinking") && !bubble.text;
  const words = bubble.kind === "reply" ? wordsOf(bubble.text) : [];
  const done = bubble.kind === "reply" || bubble.kind === "trouble";
  useLayoutEffect(() => {
    if (!held.current || !done || document.activeElement !== document.body) return;
    const key = box.current?.querySelector<HTMLElement>(`[data-key="${held.current}"]`) ?? box.current?.querySelector<HTMLElement>('[data-key="next"]');
    held.current = null;
    if (key) key.focus();
    else onLeave?.();
  });
  return (
    <div
      ref={box}
      className={`bst-bubble is-${bubble.kind}`}
      role="group"
      aria-labelledby={id}
      onFocus={(e) => (held.current = e.target.matches(":focus-visible") ? (e.target.dataset.key ?? null) : null)}
      onBlur={(e) => e.relatedTarget && (held.current = null)}
    >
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
      {done ? (
        <span className="bst-bubble-keys">
          {talk && rests && talk.state.undo.length ? <IconButton size="sm" data-key="undo" label="Undo what it did" icon={<Undo2 size={13} strokeWidth={2.2} aria-hidden="true" />} onClick={talk.undo} /> : null}
          {talk && rests && talk.canSpeak && bubble.kind === "reply" ? (
            <IconButton size="sm" data-key="again" label="Say it aloud" icon={<Volume2 size={13} strokeWidth={2.2} aria-hidden="true" />} onClick={talk.again} />
          ) : null}
          <IconButton
            size="sm"
            data-key="hide"
            label="Hide this"
            icon={<X size={12} strokeWidth={2.4} aria-hidden="true" />}
            onClick={(e) => {
              onHide();
              // A click with no pointer behind it is the keyboard's.
              if (e.detail === 0) onLeave?.();
            }}
          />
        </span>
      ) : null}
      {talk && (show || offer || walk || choices.length) ? (
        <span className="bst-bubble-do">
          {walk?.here ? (
            <>
              <Button size="sm" variant="ghost" className="bst-bubble-out" data-key="out" onClick={() => talk.send(walk.out)}>
                {walk.out}
              </Button>
              {walk.at ? <Button size="sm" data-key="back" onClick={() => talk.send("Back")}>Back</Button> : null}
            </>
          ) : null}
          {show ? <Button size="sm" data-key="show" onClick={talk.show}>{ANSWER_KEYS.show}</Button> : null}
          {offer ? (
            <Button size="sm" data-key="do" data-tip={offer.line} aria-label={`${offer.label ?? ANSWER_KEYS.offer}: ${offer.line}`} onClick={talk.doIt}>
              {offer.label ?? ANSWER_KEYS.offer}
            </Button>
          ) : null}
          {choices.map((say, i) => (
            <Button key={say} size="sm" data-key={`say-${i}`} onClick={() => talk.send(say)}>
              {say}
            </Button>
          ))}
          {walk ? (
            <Button size="sm" data-key="next" variant={walk.here ? "primary" : "default"} onClick={() => talk.send("Next")}>
              {walk.here ? (walk.at + 1 < walk.of ? "Next" : "Done") : "Go on"}
            </Button>
          ) : null}
        </span>
      ) : null}
    </div>
  );
};
