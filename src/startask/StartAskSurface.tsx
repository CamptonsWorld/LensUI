// "Start Lens?" at sign-in (surface "startask"; src-tauri/src/app/start_ask.rs, docs/plans/start-ask.md).
// A Lens started with Windows shows this card before it takes over the desktop. It wears the Dock's
// finish (src/shell/flyoutFinish.ts), so it reads as part of the same set as the Dock and its
// flyouts. Start Lens (Enter) takes over; Not now (Esc) quits Lens with nothing changed.
import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useLensState } from "../hooks/useLensState";
import { LensLogo } from "../browser/LensLogo";
import "./StartAsk.css";

export const StartAskSurface: React.FC = () => {
  const { config } = useLensState();
  const [stopAsking, setStopAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [problem, setProblem] = useState("");
  const startRef = useRef<HTMLButtonElement>(null);
  const told = useRef(false);

  // On screen only once the config (and so the finish) is applied: never a blank or unstyled card.
  useEffect(() => {
    if (!config || told.current) return;
    told.current = true;
    const raf = requestAnimationFrame(() => {
      // If this fails, Lens starts by itself after a few seconds (start_ask.rs PAGE_DEADLINE).
      invoke("start_ask_ready").catch((e) => console.warn("[lens] start ask: couldn't come on screen", e));
      startRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [config]);

  const answer = (start: boolean) => {
    if (leaving) return;
    setLeaving(true);
    setProblem("");
    invoke("start_ask_answer", { start, stopAsking: start && stopAsking }).catch((e) => {
      console.warn("[lens] start ask: answer refused", e);
      setLeaving(false);
      setProblem("That didn't go through. Try again.");
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        answer(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!config) return null;
  return (
    <div className="sask-window">
      <section
        className={`sask ${leaving ? "is-leaving" : ""}`}
        role="dialog"
        aria-labelledby="sask-title"
        aria-describedby="sask-desc"
      >
        <header className="sask-head">
          <LensLogo size={28} className="sask-logo" />
          <h1 id="sask-title" className="sask-title">Start Lens?</h1>
        </header>
        <p id="sask-desc" className="sask-desc">
          Your Dock, Top Bar and desktop are ready when you are. Not now keeps Windows as it is.
        </p>
        <label className="sask-check">
          <input type="checkbox" checked={stopAsking} onChange={(e) => setStopAsking(e.target.checked)} />
          <span>Start without asking next time</span>
        </label>
        {problem ? (
          <p className="sask-problem" role="alert">
            {problem}
          </p>
        ) : null}
        <div className="sask-actions">
          <button type="button" className="lens-raised" data-weight="medium" onClick={() => answer(false)}>
            Not now
          </button>
          <button
            ref={startRef}
            type="button"
            className="lens-raised is-primary"
            data-weight="medium"
            onClick={() => answer(true)}
          >
            Start Lens
          </button>
        </div>
      </section>
    </div>
  );
};
