// The ring round what Lens is showing somebody, with its words (docs/plans/buddy-shows-you.md). It is drawn in the
// overlay window, so it takes no clicks: the person presses the thing itself, through it.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { logFail } from "../failsafe/calls";
import { ringNow } from "./api";
import { heard, ringBox, wordsAt, type Up } from "./ring";
import { EVT_RING, type Round } from "./types";
import "./presence.css";

const px = (n: number) => `${n}px`;

/** `still`: for pictures, without what moves. */
export function RingView({ up, still }: { up: Up; still?: boolean }) {
  const ring = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const { target, round, many, words: says } = up.round;
  useLayoutEffect(() => {
    const at = ring.current;
    if (!at || !target) return; // it fades out where it was
    const place = () => {
      const screen = { w: window.innerWidth, h: window.innerHeight };
      const box = ringBox(target, screen);
      for (const [name, value] of Object.entries({ x: box.x, y: box.y, w: box.w, h: box.h })) at.style.setProperty(`--pr-${name}`, px(value));
      const line = words.current;
      if (!line) return;
      const spot = wordsAt(box, { w: line.offsetWidth, h: line.offsetHeight }, screen);
      line.style.setProperty("--pr-x", px(spot.x));
      line.style.setProperty("--pr-y", px(spot.y));
    };
    place();
    // Again when the overlay goes to another screen, and when the words get their own font.
    const sizes = new ResizeObserver(place);
    if (words.current) sizes.observe(words.current);
    window.addEventListener("resize", place);
    return () => {
      sizes.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [target, says]);
  return (
    <div className="pr-root" data-still={still ? "" : undefined} aria-hidden>
      <div className="pr-here" ref={ring} data-on={up.on ? "" : undefined} data-round={round ? "" : undefined} data-many={many ? "" : undefined} />
      {says ? (
        <div className="pr-says" ref={words} data-on={up.on ? "" : undefined}>
          {says}
        </div>
      ) : null}
    </div>
  );
}

export function RingLayer() {
  const [up, setUp] = useState<Up | null>(null);
  useEffect(() => {
    let alive = true;
    const hear = (round: Round) => alive && setUp((was) => heard(was, round));
    const off = listen<Round>(EVT_RING, (e) => hear(e.payload));
    // This page may have loaded because of the ring, after it was first said.
    void ringNow().then((round) => round && hear(round));
    off.catch(logFail("Lens at work", "hear where the ring is"));
    return () => {
      alive = false;
      void off.then((stop) => stop());
    };
  }, []);
  return up ? <RingView key={up.life} up={up} /> : null;
}
