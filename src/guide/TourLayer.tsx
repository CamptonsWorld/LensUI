// Draws a tour step (tour.ts): the window dims, the step's area stays lit with a calm ring, and a
// card beside it explains it with Back, Next and Skip tour. Esc skips, arrow keys and Enter move.
// Clicks on the dim do nothing; the lit area stays live, so people can try the thing right there.
// Mounted in every window (main.tsx); only the window whose surface the tour names draws it. In
// the full-screen tour window (surface "tour") it plays desktop tours, finding each anchor by
// asking the other windows; every other window answers for the anchors it has.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { endTour, goToStep, playsTour, toLocalBox, TOUR_EVENT, TOUR_LOCATE, TOUR_PING, TOUR_READY, TOUR_RECT, type TourRect, type TourState } from "./tour";
import { quiet } from "../failsafe/calls";
import "./guide.css";

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 8;
const RADIUS = 14;
const GAP = 14;
const CARD_W = 320;
const FIND_TRIES = 20;
const FIND_EVERY_MS = 75;

const reducedMotion = () => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

/** This window's page origin in physical screen pixels. */
async function pageOrigin(): Promise<{ x: number; y: number }> {
  const dpr = window.devicePixelRatio || 1;
  const fallback = { x: window.screenX * dpr, y: window.screenY * dpr };
  try {
    const p = await getCurrentWindow().innerPosition();
    return typeof p?.x === "number" ? { x: p.x, y: p.y } : fallback;
  } catch {
    return fallback;
  }
}

/** Listens in this window and across windows; returns the unsubscribe. */
function hear<T>(name: string, fn: (p: T) => void): () => void {
  const local = (e: Event) => fn((e as CustomEvent<T>).detail);
  window.addEventListener(name, local);
  let un: (() => void) | null = null;
  let alive = true;
  listen<T>(name, (e) => fn(e.payload))
    .then((u) => (alive ? (un = u) : u()))
    .catch(quiet);
  return () => {
    alive = false;
    window.removeEventListener(name, local);
    un?.();
  };
}

function say<T>(name: string, payload: T): void {
  void emit(name, payload).catch(quiet);
  window.dispatchEvent(new CustomEvent(name, { detail: payload }));
}

/** Where the card goes: under the lit area, else above, else beside it, kept on screen. Pure (tested). */
export function placeCard(hole: Box | null, vw: number, vh: number, cardH: number, cardW = CARD_W): { top: number; left: number } {
  const w = Math.min(cardW, vw - 24);
  if (!hole) return { top: Math.max(12, (vh - cardH) / 2), left: Math.max(12, (vw - w) / 2) };
  const clampX = (x: number) => Math.min(Math.max(12, x), vw - w - 12);
  const clampY = (y: number) => Math.min(Math.max(12, y), vh - cardH - 12);
  if (hole.top + hole.height + GAP + cardH <= vh - 12) return { top: hole.top + hole.height + GAP, left: clampX(hole.left) };
  if (hole.top - GAP - cardH >= 12) return { top: hole.top - GAP - cardH, left: clampX(hole.left) };
  if (hole.left + hole.width + GAP + w <= vw - 12) return { top: clampY(hole.top), left: hole.left + hole.width + GAP };
  if (hole.left - GAP - w >= 12) return { top: clampY(hole.top), left: hole.left - GAP - w };
  return { top: vh - cardH - 12, left: clampX(hole.left) };
}

/** The lit area kept 2 px inside the window. Pure (tested). */
export function clampHole(b: Box, vw: number, vh: number): Box {
  const left = Math.max(2, b.left);
  const top = Math.max(2, b.top);
  const right = Math.min(vw - 2, b.left + b.width);
  const bottom = Math.min(vh - 2, b.top + b.height);
  return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

export interface TourLayerProps {
  /** This window's surface name (main.tsx `?surface=`). */
  surface: string;
  /** Parity/testing: start on this step. */
  initial?: TourState;
}

export const TourLayer: React.FC<TourLayerProps> = ({ surface, initial }) => {
  const [tour, setTour] = useState<TourState | null>(initial ?? null);
  const [box, setBox] = useState<Box | null>(null);
  const [searching, setSearching] = useState(false);
  const [cardH, setCardH] = useState(150);
  // The focus ring shows only once the person uses the keyboard (Next holds the focus from the start).
  const [keyed, setKeyed] = useState(false);
  const elRef = useRef<HTMLElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);

  const remote = surface === "tour";

  // Hear tours in this window and from other windows. The tour window hides itself at the end.
  useEffect(
    () =>
      hear<TourState | null | undefined>(TOUR_EVENT, (s) => {
        if (!s || !playsTour(surface, s.surface)) return;
        setTour(s.index < 0 ? null : s);
        if (s.index < 0 && remote) void invoke("tour_hide").catch(quiet);
      }),
    [surface, remote]
  );

  // "Are you listening?" from startTour, which may have just built this window.
  useEffect(() => hear<{ surface?: string }>(TOUR_PING, (p) => p?.surface && playsTour(surface, p.surface) && say(TOUR_READY, { surface: p.surface })), [surface]);

  // Desktop tours: answer for the anchors this window has, in physical screen pixels.
  useEffect(() => {
    if (remote) return;
    return hear<{ anchor?: string; ts?: number }>(TOUR_LOCATE, (q) => {
      if (!q?.anchor || document.visibilityState === "hidden") return;
      const el = document.querySelector<HTMLElement>(`[data-guide-id="${CSS.escape(q.anchor)}"]`);
      // A full-width window root (the Dock's) marks the part people see with data-guide-frame.
      const r = (el?.querySelector<HTMLElement>("[data-guide-frame]") ?? el)?.getBoundingClientRect();
      if (!r || r.width < 1 || r.height < 1) return;
      const dpr = window.devicePixelRatio || 1;
      void pageOrigin().then((o) =>
        say<TourRect>(TOUR_RECT, { anchor: q.anchor!, ts: q.ts ?? 0, x: o.x + r.left * dpr, y: o.y + r.top * dpr, w: r.width * dpr, h: r.height * dpr })
      );
    });
  }, [remote]);

  const step = tour && tour.index >= 0 ? tour.steps[tour.index] : null;

  // Desktop tours: ask the other windows where the step is, and take the first answer.
  useEffect(() => {
    if (!remote) return;
    setBox(null);
    if (!step) return;
    setSearching(true);
    const ts = Date.now();
    let got = false;
    const off = hear<TourRect>(TOUR_RECT, (r) => {
      if (got || r?.anchor !== step.anchor || r.ts !== ts) return;
      got = true;
      void pageOrigin().then((o) => {
        setBox(toLocalBox(r, o, window.devicePixelRatio || 1));
        setSearching(false);
      });
    });
    let tries = 0;
    const ask = () => say(TOUR_LOCATE, { anchor: step.anchor, ts });
    ask();
    // A hidden Dock or Top Bar never answers: the card then explains it in the middle.
    const timer = window.setInterval(() => {
      if (got) return clearInterval(timer);
      if (++tries >= 8) {
        clearInterval(timer);
        setSearching(false);
      } else ask();
    }, 150);
    return () => {
      off();
      clearInterval(timer);
    };
  }, [step, remote]);

  // Find the step's area (retrying while the page renders), then follow it as it moves.
  useEffect(() => {
    elRef.current = null;
    if (remote) return;
    setBox(null);
    if (!step) return;
    setSearching(true);
    let tries = 0;
    let timer = 0;
    let raf = 0;
    let stop = false;
    const follow = () => {
      if (stop) return;
      const el = elRef.current;
      if (el?.isConnected) {
        const r = el.getBoundingClientRect();
        setBox((b) => (b && Math.abs(b.top - r.top) < 0.5 && Math.abs(b.left - r.left) < 0.5 && Math.abs(b.width - r.width) < 0.5 && Math.abs(b.height - r.height) < 0.5 ? b : { top: r.top, left: r.left, width: r.width, height: r.height }));
      }
      raf = requestAnimationFrame(follow);
    };
    const attempt = () => {
      if (stop) return;
      const el = document.querySelector<HTMLElement>(`[data-guide-id="${CSS.escape(step.anchor)}"]`);
      if (el && el.getClientRects().length) {
        elRef.current = el;
        el.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
        setSearching(false);
        follow();
        return;
      }
      // Not on screen (a page that's hidden in Simple mode, say): the card still explains it.
      if (++tries >= FIND_TRIES) return setSearching(false);
      timer = window.setTimeout(attempt, FIND_EVERY_MS);
    };
    attempt();
    return () => {
      stop = true;
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [step, remote]);

  useLayoutEffect(() => {
    const h = cardRef.current?.offsetHeight;
    if (h && Math.abs(h - cardH) > 1) setCardH(h);
  });

  // The Next key takes the focus on every step, so Enter and Space move on.
  useEffect(() => {
    if (step && !searching) nextRef.current?.focus({ preventScroll: true });
  }, [step, searching]);

  const next = useCallback(() => {
    if (!tour) return;
    if (tour.index >= tour.steps.length - 1) endTour(tour);
    else goToStep(tour, tour.index + 1);
  }, [tour]);
  const back = useCallback(() => tour && tour.index > 0 && goToStep(tour, tour.index - 1), [tour]);
  const skip = useCallback(() => tour && endTour(tour), [tour]);

  // Capture phase, so Esc skips the tour instead of closing the window under it.
  useEffect(() => {
    if (!tour) return;
    const onKey = (e: KeyboardEvent) => {
      setKeyed(true);
      if (e.key === "Escape") skip();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") back();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [tour, next, back, skip]);

  if (!tour || !step || searching) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // Lit area with room around it, kept inside the window so the ring never clips at an edge.
  const hole = box ? clampHole({ top: box.top - PAD, left: box.left - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 }, vw, vh) : null;
  const at = placeCard(hole, vw, vh, cardH);
  const last = tour.index === tour.steps.length - 1;
  const titleId = `guide-tour-title-${tour.index}`;
  const cardStyle: React.CSSProperties = { top: at.top, left: at.left, width: Math.min(CARD_W, vw - 24) };
  // Four click catchers around the lit area; the area itself stays clickable.
  const catchers: React.CSSProperties[] = hole
    ? [
        { top: 0, left: 0, width: vw, height: Math.max(0, hole.top) },
        { top: hole.top + hole.height, left: 0, width: vw, height: Math.max(0, vh - hole.top - hole.height) },
        { top: hole.top, left: 0, width: Math.max(0, hole.left), height: hole.height },
        { top: hole.top, left: hole.left + hole.width, width: Math.max(0, vw - hole.left - hole.width), height: hole.height },
      ]
    : [{ top: 0, left: 0, width: vw, height: vh }];

  return (
    <div className="guide-tour" data-tour={tour.id}>
      <svg className="guide-tour-dim" width={vw} height={vh} aria-hidden="true">
        <defs>
          <mask id="guide-tour-mask">
            <rect width={vw} height={vh} fill="white" />
            {hole && <rect className="guide-tour-hole" x={hole.left} y={hole.top} width={hole.width} height={hole.height} rx={RADIUS} fill="black" />}
          </mask>
        </defs>
        <rect width={vw} height={vh} className="guide-tour-scrim" mask="url(#guide-tour-mask)" />
        {hole && <rect key={tour.index} className="guide-tour-ring" x={hole.left} y={hole.top} width={hole.width} height={hole.height} rx={RADIUS} />}
      </svg>
      {catchers.map((s, i) => (
        <div key={i} className="guide-tour-catch" style={s} />
      ))}
      <div
        ref={cardRef}
        key={tour.index}
        className="guide-tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-keys={keyed ? "" : undefined}
        style={cardStyle}
      >
        <div className="guide-tour-count" aria-label={`Step ${tour.index + 1} of ${tour.steps.length}`}>
          {tour.steps.map((_, i) => (
            <span key={i} className={i === tour.index ? "on" : i < tour.index ? "done" : ""} />
          ))}
        </div>
        <div id={titleId} className="guide-tour-title">
          {step.title}
        </div>
        <div className="guide-tour-text">{step.text}</div>
        <div className="guide-tour-actions">
          <button type="button" data-weight="light" className="lens-raised is-small is-quiet guide-tour-skip" onClick={skip}>
            Skip tour
          </button>
          <span className="guide-tour-spacer" />
          {tour.index > 0 && (
            <button type="button" data-weight="light" className="lens-raised is-small" onClick={back}>
              Back
            </button>
          )}
          <button ref={nextRef} type="button" className="lens-raised is-small is-primary guide-tour-next" data-weight="medium" onClick={next}>
            {last ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default TourLayer;
