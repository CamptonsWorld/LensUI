// Lens Buddy: what is in its bubble while it breathes or stretches with the person: the one thing to do
// now, a bar that goes along with that, and the keys for it. The bar and the count ask the clock that its
// voice and its body go by (talk/session.ts), so all of it is in time.
import React, { useEffect, useRef } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Button, IconButton } from "../../ui";
import type { TogetherShown } from "../talk/machine";
import type { Talk } from "../talk/useTalk";
import { TOGETHER_COPY, clockLeft } from "./model";

/** The bar glides from one of these to the next (studio.css), so a few a second are enough. */
const TELL_MS = 250;

/** `id` is where the bubble gets its name from. */
export const TogetherNow: React.FC<{ id: string; name: string; now: TogetherShown; talk: Talk }> = ({ id, name, now, talk }) => {
  const { kind, at, of, say, how, paused, aloud } = now;
  const { where } = talk;
  const bar = useRef<HTMLElement>(null), count = useRef<HTMLElement>(null), left = useRef<HTMLElement>(null);
  useEffect(() => {
    // With animation off it moves when the second does, and not in between.
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let was = -1;
    const tell = () => {
      const here = where();
      if (!here || (calm && here.count === was)) return;
      was = here.count;
      bar.current?.style.setProperty("--at", here.fill.toFixed(3));
      if (count.current) count.current.textContent = String(here.count);
      if (left.current) left.current.textContent = clockLeft(here.left);
    };
    tell();
    const every = window.setInterval(tell, TELL_MS);
    return () => window.clearInterval(every);
  }, [where, at, paused]);
  return (
    <>
      <b className="bst-bubble-who" id={id}>
        {name}
        <span className="bst-bubble-at">
          {" "}
          {kind === "stretch" ? TOGETHER_COPY.of(at + 1, of) : <><span ref={left} />{TOGETHER_COPY.left}</>}
        </span>
      </b>
      {talk.canSpeak ? (
        <span className="bst-bubble-keys">
          <IconButton
            size="sm"
            data-key="aloud"
            label={TOGETHER_COPY.aloud}
            aria-pressed={aloud}
            data-tip={TOGETHER_COPY.aloud}
            icon={aloud ? <Volume2 size={13} strokeWidth={2.2} aria-hidden="true" /> : <VolumeX size={13} strokeWidth={2.2} aria-hidden="true" />}
            onClick={() => talk.send(aloud ? "Be quiet" : "Say it aloud")}
          />
        </span>
      ) : null}
      <p className="bst-now">{say}</p>
      <p className="bst-now-how">{how}</p>
      <span className="bst-now-pace" aria-hidden="true">
        <i ref={bar} />
        <b ref={count} />
      </span>
      <span className="bst-bubble-do">
        <Button size="sm" variant="ghost" className="bst-bubble-out" data-key="out" onClick={talk.stop}>
          {TOGETHER_COPY.stop}
        </Button>
        <Button size="sm" data-key="pause" variant={paused ? "primary" : "default"} onClick={() => talk.send(paused ? TOGETHER_COPY.go : TOGETHER_COPY.pause)}>
          {paused ? TOGETHER_COPY.go : TOGETHER_COPY.pause}
        </Button>
        {kind === "stretch" ? <Button size="sm" data-key="next" onClick={() => talk.send(TOGETHER_COPY.next)}>{TOGETHER_COPY.next}</Button> : null}
      </span>
    </>
  );
};
