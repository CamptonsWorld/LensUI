// Draws the "Show me" highlight: a calm ring around the target plus a short tooltip. Mount one in
// every surface that can be shown (Settings, dock, top bar, Command); each layer only reacts when
// the target is actually in its window. For a step someone is being taken through (`walk`) the ring
// stays until the next one, with Skip, Back and Next in its words where there is room for them.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { logFail } from "../failsafe/calls";
import { findControl, findTarget, GUIDE_EVENTS, onScreen, openInner, openMore, openSection, pageDrawn, sayShown, unfold, type HighlightRequest, type WalkKey, type WalkKeyed } from "./coach";
import { clampHole, placeCard } from "./TourLayer";
import { TourDots, TourKeys } from "./TourKeys";
import "./guide.css";

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 6;
const TIP_W = 300;
const FIND_TRIES = 50;
const FIND_EVERY_MS = 80;
/** How often to look for the control itself, on a page that is up, before the nearest thing will do. */
const EXACT_TRIES = 12;
const SHOW_MS = 7000;
/** A step waits for the person. Forgotten, its ring goes by itself. */
const WALK_MS = 5 * 60_000;
/** The Dock's and the Top Bar's windows are no higher than they are: the ring fits, words don't. */
const LOW_PX = 200;
/** Settings scrolls to the section it was sent to just after the page is up. The control comes after that. */
const AFTER_SECTION_MS = 200;
/** Scrolling to it has ended by now. */
const SETTLE_MS = 650;
/** How often to go after a control that a page still filling up has pushed out of sight. */
const CHASES = 3;

const reducedMotion = () => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

export interface CoachMarkLayerProps {
  /** Parity/testing: start with this highlight already requested. */
  initial?: HighlightRequest;
  /** Keep the mark up (screenshots). */
  sticky?: boolean;
}

export const CoachMarkLayer: React.FC<CoachMarkLayerProps> = ({ initial, sticky }) => {
  const [req, setReq] = useState<HighlightRequest | null>(initial ?? null);
  const [box, setBox] = useState<Box | null>(null);
  const [missing, setMissing] = useState(false);
  const [tipH, setTipH] = useState(94);
  const elRef = useRef<HTMLElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);

  const dismiss = useCallback(() => {
    setReq(null);
    setBox(null);
    setMissing(false);
    elRef.current = null;
  }, []);

  // Listen in this window and across windows.
  useEffect(() => {
    const onLocal = (e: Event) => setReq((e as CustomEvent<HighlightRequest | null>).detail);
    window.addEventListener(GUIDE_EVENTS.highlight, onLocal);
    let un: (() => void) | null = null;
    let alive = true;
    listen<HighlightRequest | null>(GUIDE_EVENTS.highlight, (e) => setReq(e.payload))
      .then((u) => (alive ? (un = u) : u()))
      .catch(() => {});
    return () => {
      alive = false;
      window.removeEventListener(GUIDE_EVENTS.highlight, onLocal);
      un?.();
    };
  }, []);

  // Find the element (retrying while a tab switch renders), then follow it.
  useEffect(() => {
    if (!req) return;
    setMissing(false);
    // Until it is found, nothing is marked: the last ring would have this one's words on it.
    setBox(null);
    elRef.current = null;
    let tries = 0;
    let looks = 0;
    let timer = 0;
    let again = 0;
    let settle = 0;
    let hide = 0;
    let raf = 0;
    let stop = false;
    // A setting is looked for in Settings only: another window can have the same words on it.
    const settings = req.target.surface === "settings";
    const elsewhere = () => settings && !document.querySelector(".cc-nav-btn");
    const follow = () => {
      if (stop) return;
      const el = elRef.current;
      if (el && el.isConnected) {
        const r = el.getBoundingClientRect();
        setBox((b) =>
          b && Math.abs(b.top - r.top) < 0.5 && Math.abs(b.left - r.left) < 0.5 && b.width === r.width && b.height === r.height
            ? b
            : { top: r.top, left: r.left, width: r.width, height: r.height }
        );
      }
      raf = requestAnimationFrame(follow);
    };
    // A page comes up after its name on the left does, and what hides a control is opened first.
    const look = () => {
      if (settings && !pageDrawn(document)) return null;
      const el = findControl(document, req.target);
      if (el || !settings) return el;
      if (openSection(document, req.target.section) || openInner(document, req.target.inner) || openMore(document)) looks = 0;
      return !req.target.label || ++looks > EXACT_TRIES ? findTarget(document, req.target) : null;
    };
    const attempt = () => {
      if (stop) return;
      const away = elsewhere();
      const el = away ? null : look();
      if (el) {
        const bring = (to: HTMLElement) => {
          elRef.current = to;
          unfold(to);
          to.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
        };
        bring(el);
        // The card it is in can still be filling up: looked at once more, it may only fit in part.
        if (settings) again = window.setTimeout(() => bring(findTarget(document, req.target) ?? el), AFTER_SECTION_MS);
        follow();
        if (!sticky) hide = window.setTimeout(dismiss, req.walk ? WALK_MS : SHOW_MS);
        const settled = (left: number) => {
          const at = elRef.current;
          if (!at) return;
          if (!left || onScreen(at)) return void sayShown(at);
          bring(at);
          settle = window.setTimeout(settled, SETTLE_MS, left - 1);
        };
        settle = window.setTimeout(settled, SETTLE_MS, CHASES);
        return;
      }
      if (++tries >= FIND_TRIES) {
        // Not in this window. Only Settings reports "couldn't find" (it owns settings targets).
        if (settings && !away) setMissing(true);
        else setReq(null);
        return;
      }
      timer = window.setTimeout(attempt, FIND_EVERY_MS);
    };
    attempt();
    return () => {
      stop = true;
      clearTimeout(timer);
      clearTimeout(again);
      clearTimeout(settle);
      clearTimeout(hide);
      cancelAnimationFrame(raf);
    };
  }, [req, sticky, dismiss]);

  const showing = box !== null || missing;
  useEffect(() => {
    if (!showing) return;
    // It takes the key before the window does, so one Escape closes the pointer and nothing else.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      dismiss();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [showing, dismiss]);

  // Where the words go depends on how many there are.
  const drawn = box !== null;
  useLayoutEffect(() => {
    if (tipRef.current) setTipH(tipRef.current.offsetHeight);
  }, [req, drawn]);

  if (!req) return null;

  if (missing) {
    return (
      <div className="guide-coach-missing" role="status">
        <span>
          Couldn't find <b>{req.target.label ?? req.title ?? "that setting"}</b> on this page.
        </span>
        <button type="button" data-weight="light" className="lens-raised is-small" onClick={dismiss}>
          OK
        </button>
      </div>
    );
  }
  if (!box) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const around = { top: box.top - PAD, left: box.left - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 };
  const low = vh < LOW_PX;
  const ring = low ? clampHole(around, vw, vh) : around;
  // Moved by transform, sized directly (docs/SMOOTHNESS.md, G-13).
  const ringStyle = { width: ring.width, height: ring.height, transform: `translate3d(${ring.left}px, ${ring.top}px, 0)` };
  const { walk } = req;
  const press = (key: WalkKey) => {
    const keyed: WalkKeyed = { id: walk?.id ?? "", key };
    emit(GUIDE_EVENTS.walk, keyed).catch(logFail("guide", "go on with the lesson"));
  };

  return (
    <div className="guide-coach" aria-live="polite">
      <div className="guide-coach-ring" style={ringStyle} aria-hidden="true" />
      {low ? null : (
        <div ref={tipRef} className="guide-coach-tip" role="dialog" aria-label="Guide" style={{ ...placeCard(ring, vw, vh, tipH, TIP_W), width: Math.min(TIP_W, vw - 24) }}>
          {walk ? <TourDots at={walk.at} of={walk.of} /> : null}
          {req.title && <div className="guide-coach-title">{req.title}</div>}
          {req.note && <div className="guide-coach-note">{req.note}</div>}
          {walk?.out ? (
            <TourKeys at={walk.at} of={walk.of} out={walk.out} onOut={() => press("end")} onBack={() => press("back")} onNext={() => press("next")} />
          ) : walk ? null : (
            <div className="guide-coach-actions">
              <button type="button" data-weight="light" className="lens-raised is-small" onClick={dismiss}>
                Got it
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CoachMarkLayer;
