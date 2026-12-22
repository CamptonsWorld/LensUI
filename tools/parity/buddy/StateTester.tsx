// The Lens Buddy app's tester for the Buddy's states (src/buddy/states.ts): hold it in one to look
// at it, play them all in turn, and a caption under the figure that names the one showing. It is a
// States key in the top bar; pressed, its strip sits on the stage. Each
// state is the Buddy's own (the engine's), so what shows here is what Lens shows.
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { BuddyEngine } from "../../../src/buddy/engine";
import { BUDDY_STATES, STATE_COPY, STATE_LOOPS, type BuddyState } from "../../../src/buddy/states";
import { Chip } from "../../../src/ui";

/** How long each plays in the auto cycle, seconds: the order and the pace of the reference video. */
const CYCLE: Record<BuddyState, number> = { loading: 4.5, idle: 4.5, searching: 6, enter: 3 };

function Loop() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
      <path d="M3 8a5 5 0 0 1 8.6-3.5M13 8a5 5 0 0 1-8.6 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M11.8 2.2v2.6H9.2M4.2 13.8v-2.6h2.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function Once() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
      <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The studio's stage, once it is drawn: the strip and the caption sit on it. */
function useStage(): Element | null {
  const [stage, setStage] = useState<Element | null>(null);
  useEffect(() => {
    // The studio draws its stage after this; it is found once it is there.
    const find = () => setStage(document.querySelector(".bst-stage"));
    find();
    const t = window.setInterval(find, 500);
    return () => window.clearInterval(t);
  }, []);
  return stage;
}

/** The caption under the figure: a loop or an arrow, and the state's name. */
function Caption({ state }: { state: BuddyState }) {
  return (
    <p className="bh-caption" aria-live="polite">
      {STATE_LOOPS[state] ? <Loop /> : <Once />}
      <span>{STATE_COPY[state]}</span>
    </p>
  );
}

/**
 * A States key in the top bar. Pressed, a small strip on the stage holds the Buddy in any state,
 * plays them all in the reference video's order, and turns the caption under the figure on or off.
 */
export function StateTester({ engine }: { engine: BuddyEngine }) {
  useSyncExternalStore(engine.subscribe, () => engine.version);
  const [open, setOpen] = useState(false);
  const [cycle, setCycle] = useState(false);
  const [caption, setCaption] = useState(true);
  const stage = useStage();

  // The auto cycle: Loading, Idle, Searching, Enter, and round again.
  useEffect(() => {
    if (!cycle) return;
    let i = 0;
    let timer = 0;
    const play = () => {
      const s = BUDDY_STATES[i];
      engine.show(s);
      timer = window.setTimeout(() => {
        i = (i + 1) % BUDDY_STATES.length;
        play();
      }, CYCLE[s] * 1000);
    };
    play();
    return () => {
      window.clearTimeout(timer);
      engine.show(null);
    };
  }, [engine, cycle]);

  const held = engine.holding;
  const strip = (
    <div className="bh-states" role="group" aria-label="The Buddy's states">
      <Chip selected={held === null && !cycle} onClick={() => (setCycle(false), engine.show(null))}>
        As it goes
      </Chip>
      {BUDDY_STATES.map((s) => (
        <Chip
          key={s}
          selected={!cycle && held === s}
          onClick={() => {
            setCycle(false);
            engine.show(s);
          }}
        >
          {STATE_COPY[s]}
        </Chip>
      ))}
      <Chip selected={cycle} onClick={() => setCycle((c) => !c)}>
        Play them all
      </Chip>
      <Chip selected={caption} onClick={() => setCaption((c) => !c)}>
        Caption
      </Chip>
    </div>
  );
  return (
    <>
      <Chip className="bh-states-key" selected={open} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        States
      </Chip>
      {stage && open ? createPortal(strip, stage) : null}
      {stage && open && caption ? createPortal(<Caption state={engine.state} />, stage) : null}
    </>
  );
}
