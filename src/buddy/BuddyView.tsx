// Lens Buddy: the live view. A canvas, the engine's clock and the pointer. Give it an engine and it
// keeps that Buddy on screen: it steps the engine once a frame, draws the pose, and does neither
// while nobody can see it (a hidden window, a scrolled-away card).
//
// The view owns no behaviour. What the Buddy does is the engine's; what it looks like is the
// renderer's. The view only passes along what the pointer does over it.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { reducedMotion } from "../ui/motion";
import { Wardrobe } from "./changing";
import type { BuddyEngine } from "./engine";
import type { Five } from "./five";
import { contrastPaint, paintFor, samePaint, type LookPaint } from "./looks";
import type { MoveId } from "./moves";
import { Petting } from "./petting";
import { HEADS } from "./render/head";
import { legsOf, soleY } from "./render/body";
import { turnOver } from "./render/flip";
import { SHOTS, fitFigure, goneOver, headIn, headPoint, lookAt, onHead, seatedFrame, withHeadroom, type Frame, type Layout } from "./render/layout";
import { drawerFor, type Drawer } from "./render/drawer";
import { drawing } from "./render/drawing";
import { BuddyRenderError, figureShown } from "./render/renderer";
import { TURN_UP, buildFor, headScale } from "./render/shape";
import { riseOver } from "./render/wearMeshes";
import { Spring } from "./spring";
import type { BuddyShot, BuddyStyle } from "./types";
import { useLensLook, type LensLook } from "./useLensLook";
import { signNow } from "./sign";
import { inHand } from "./wear";
import "./buddy.css";

export interface BuddyViewProps {
  engine: BuddyEngine;
  /** Which Buddy, and how it looks: body, material, colours, eyes, hair, what it wears. */
  style: BuddyStyle;
  shot: BuddyShot;
  /** What a screen reader says this picture is, for example "Lens Buddy, looking at you". */
  label: string;
  /** Looks at the pointer while it is over the view. The engine still decides (never while Resting). */
  follow?: boolean;
  /** Holds time still: no step, same pose. For still pictures. */
  paused?: boolean;
  /** A cap on frames a second, for a small Buddy on the desktop. Left out, it moves as smoothly as the screen does while something is going on. */
  maxFps?: number;
  className?: string;
  /** Runs once a frame, before the engine steps, with the seconds that passed. */
  onFrame?: (dt: number) => void;
  /**
   * The person can turn the figure by dragging it, and bring it closer with the wheel. The studio
   * sets this; a small Buddy on the desktop leaves it off.
   */
  turnable?: boolean;
  /** How much closer than the shot the view is: 1 is the shot itself. */
  zoom?: number;
  /** The wheel asks for a new zoom. */
  onZoom?: (zoom: number) => void;
  /** Where the Buddy can't be drawn, show nothing in place of the message: for a small Buddy beside something else. */
  quiet?: boolean;
  /** Hears once it is known what draws it: true where the graphics card can't and the processor does. */
  onDrawer?: (byProcessor: boolean) => void;
  /** Keeps its look where Windows has a contrast theme on. Otherwise it is drawn in that theme's colours. */
  ownColours?: boolean;
  /** A view of its own in place of the shot's, for a place that needs one (the waist up, to watch its arms). */
  frame?: Frame;
  /** The view stays where it is while the Buddy sits down, for one that stands on something. Otherwise it goes down with it. */
  steady?: boolean;
  /** The person's hand has come to the one it holds up. Left out, they meet and that is all. */
  onMeet?: (five: Five) => void;
}

/** How close and how far the wheel can take the view, against the shot. */
export const ZOOM_MIN = 0.6;
export const ZOOM_MAX = 2.4;
/** A press that moves further than this many pixels is a drag, not a click. */
const DRAG_PX = 4;

/** What a click on the head plays, in turn. */
const HEAD_TAPS: readonly MoveId[] = ["smile", "blinkTwice", "tilt", "nod"];
/** Past two device pixels per CSS pixel a soft shape gains nothing and costs four times the work. */
const MAX_DPR = 2;
/** How quickly the view moves from one shot to the next. */
const SHOT_OMEGA = 5.2;
/**
 * How many pictures a second are enough where the screen could show more: while something goes on in a
 * window that isn't in front, while it only breathes, and both. (62 is every picture of a screen with 75.)
 */
const ENOUGH_FPS = 62;
const RESTING_BEHIND_FPS = 30;
/** How often it says how the drawing is going. */
const TELL_MS = 1000;

export const BuddyView: React.FC<BuddyViewProps> = ({
  engine, style, shot, label, follow = true, paused = false, maxFps, className, onFrame, turnable = false, zoom: zoomBy = 1, onZoom, frame: ownFrame, quiet = false,
  ownColours = false, onDrawer, steady = false, onMeet,
}) => {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [trouble, setTrouble] = useState(false);
  /** Goes up when a canvas is spent: a graphics card took it and then could not draw on it. A fresh one takes its place, for the processor. */
  const [spent, setSpent] = useState(0);
  const seen = useLensLook();
  const theme = useMemo(() => (ownColours && seen.contrast ? { ...seen, contrast: null } : seen), [seen, ownColours]);
  const taps = useRef(0);
  const renderer = useRef<Drawer | null>(null);
  const frameNow = useRef<Frame>({ ...SHOTS[shot] });
  // The loop reads these every frame. Keeping them in a ref means a new look or shot never restarts it.
  const live = useRef({ style, shot, theme, paused, maxFps, onFrame, zoomBy, onZoom, turnable, ownFrame, onDrawer, steady });
  live.current = { style, shot, theme, paused, maxFps, onFrame, zoomBy, onZoom, turnable, ownFrame, onDrawer, steady };
  const drag = useRef<{ id: number; x: number; y: number; turnX: number; turnY: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const petting = useRef<Petting | null>(null);
  petting.current ??= new Petting();
  const [grabbing, setGrabbing] = useState(false);

  useEffect(() => {
    const el = canvas.current, host = box.current;
    if (!el || !host) return;
    let r: Drawer;
    try {
      r = drawerFor(el, () => setSpent((n) => n + 1), { round: turnable || "turning" });
    } catch (e) {
      // Anything that is not a drawing problem is a real bug.
      if (!(e instanceof BuddyRenderError)) throw e;
      // A graphics card can take a canvas and then let go of it: the processor gets a fresh one. If that
      // can't be drawn on either, words take the Buddy's place below.
      if (spent < 2) setSpent(spent + 1);
      else setTrouble(true);
      return;
    }
    renderer.current = r;
    setTrouble(false);
    live.current.onDrawer?.(r.byProcessor);

    let sharp = r.sharp;
    const fit = () => {
      const rect = host.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR) * sharp;
      const w = Math.max(2, Math.round(rect.width * dpr)), h = Math.max(2, Math.round(rect.height * dpr));
      if (el.width !== w) el.width = w;
      if (el.height !== h) el.height = h;
    };
    fit();
    const sized = new ResizeObserver(fit);
    sized.observe(host);

    // Each shot, with room over the head for the hair and the hat this Buddy has on.
    let rise = 0;
    let riseOf: { who: BuddyStyle["who"]; hair: BuddyStyle["hair"]; hat: string } | null = null;
    const frameFor = (shot: BuddyShot, style: BuddyStyle, hands = false): Frame => {
      if (!riseOf || riseOf.who !== style.who || riseOf.hair !== style.hair || riseOf.hat !== style.wear.head) {
        rise = riseOver(HEADS[style.who], style.hair, style.wear.head);
        riseOf = { who: style.who, hair: style.hair, hat: style.wear.head };
      }
      // A taller or shorter figure still stands whole in the full shot; the wheel then comes closer.
      const build = buildFor(style.who, style.shape), sole = soleY(build);
      const fitted = live.current.ownFrame ?? fitFigure(shot, SHOTS[shot], sole, hands);
      const by = live.current.zoomBy;
      const near = by === 1 ? fitted : { ...fitted, zoom: fitted.zoom * by }, lower = live.current.steady ? 0 : engine.lower * legsOf(build);
      return withHeadroom(seatedFrame(live.current.ownFrame ? "bust" : shot, near, lower, sole), rise, el.width, el.height, engine.rig.size * headScale(style.shape), lower);
    };
    // The wheel brings the figure closer or sends it back. It must be able to stop the page scrolling.
    const onWheel = (e: WheelEvent) => {
      const { turnable, onZoom, zoomBy } = live.current;
      if (!turnable || !onZoom || e.ctrlKey) return;
      e.preventDefault();
      onZoom(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoomBy * Math.exp(-e.deltaY * 0.0016))));
    };
    host.addEventListener("wheel", onWheel, { passive: false });
    const wardrobe = new Wardrobe(live.current.style, engine);
    const first = frameFor(live.current.shot, wardrobe.shown);
    const zoom = new Spring(first.zoom);
    const aim = new Spring(first.aim);
    const body = new Spring(first.body ?? 0);
    let paint: LookPaint | null = null;
    let paintOf: { style: BuddyStyle; theme: LensLook } | null = null;
    let raf = 0, last = 0, seen = true, gliding = false;
    // Pictures since it last said how the drawing is going, and when that was.
    let drawn = 0, told = 0;
    // Out of focus while it makes its entrance; nothing on the canvas once it has landed.
    let blurNow = "";

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      // Its shaders are still compiling: it starts, entrance and all, once it can be drawn.
      if (!r.ready) {
        last = 0;
        return;
      }
      const { style, shot, theme, paused, maxFps, onFrame } = live.current;
      const since = last ? (now - last) / 1000 : 0;
      const held = drag.current?.moved === true;
      const resting = engine.resting && !gliding && !held, behind = !document.hasFocus();
      const smooth = resting && behind ? RESTING_BEHIND_FPS : resting || behind ? ENOUGH_FPS : Infinity;
      // A look that moves in steps follows a hand that turns it all the same.
      const most = Math.min(maxFps ?? smooth, r.mostFps, (!held && paint?.fps) || Infinity);
      if (last && since < 1 / most - 0.003) return;
      // A window that was held up for a moment carries on from where it was: it never jumps ahead.
      const dt = Math.min(0.25, since);
      last = now;
      r.everyMs = 1000 / most;
      if (r.sharp !== sharp) {
        sharp = r.sharp;
        fit();
      }
      const calm = reducedMotion();
      engine.calm = calm;
      const step = paused ? 0 : dt;
      onFrame?.(step);
      // What is on it now: the person's choices, and where a place follows Lens, what fits. What is in
      // its hand decides how that arm is held, so the engine hears of it before it steps.
      wardrobe.step(style, engine, dt, calm || paused);
      const { shown } = wardrobe;
      const thing = inHand(shown);
      engine.hold = thing?.hold ?? null;
      const pose = engine.step(step);
      // The view glides from one shot to the next. With motion reduced, it cuts.
      const want = frameFor(shot, shown, !!thing?.hold?.both || engine.fives), all = want.body ?? 0;
      if (calm || paused) {
        zoom.set(want.zoom);
        aim.set(want.aim);
        body.set(all);
      } else {
        zoom.step(want.zoom, dt, SHOT_OMEGA);
        aim.step(want.aim, dt, SHOT_OMEGA);
        body.step(all, dt, SHOT_OMEGA);
      }
      gliding = Math.abs(zoom.value - want.zoom) + Math.abs(aim.value - want.aim) + Math.abs(body.value - all) > 0.002;
      frameNow.current = { zoom: zoom.value, aim: aim.value, body: Math.min(1, Math.max(0, body.value)) };
      if (!paint || !paintOf || paintOf.theme !== theme || !samePaint(paintOf.style, style)) {
        paint = theme.contrast ? contrastPaint(theme.contrast) : paintFor(style, theme.light, theme.accent);
        paintOf = { style, theme };
      }
      r.draw({ pose, rig: engine.rig, style: shown, paint, light: theme.light, frame: frameNow.current, held: thing, sizes: wardrobe.size, words: signNow(shown, engine.around) });
      figureShown();
      turnOver(el, goneOver(r.layout({ frame: frameNow.current, pose }), frameNow.current, pose, paint.squares > 0));
      drawn++;
      if (now - told >= TELL_MS) {
        const { card, byProcessor, tookMs: ms, readyMs, roundMs } = r;
        if (told) drawing.tell({ card, byProcessor, ms, fps: (drawn * 1000) / (now - told), width: el.width, height: el.height, sharp, readyMs, roundMs });
        drawn = 0;
        told = now;
      }
      // In big squares it fills in square by square instead.
      const blur = pose.presence < 0.985 && !calm && !paint.squares ? `blur(${((1 - pose.presence) * 7).toFixed(1)}px)` : "";
      if (blur !== blurNow) {
        el.style.filter = blur;
        blurNow = blur;
      }
    };
    // Draws only while it can be seen.
    const run = () => {
      const should = seen && !document.hidden;
      if (should && !raf) {
        last = told = 0;
        raf = requestAnimationFrame(frame);
      } else if (!should && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const watch = new IntersectionObserver((entries) => {
      seen = entries.some((e) => e.isIntersecting);
      run();
    });
    watch.observe(host);
    document.addEventListener("visibilitychange", run);
    if (reducedMotion()) engine.settle();
    else engine.enter();
    run();
    return () => {
      cancelAnimationFrame(raf);
      host.removeEventListener("wheel", onWheel);
      document.removeEventListener("visibilitychange", run);
      watch.disconnect();
      sized.disconnect();
      r.dispose();
      renderer.current = null;
      drawing.tell(null);
    };
  }, [engine, spent]);

  /** Where a pointer event is on the canvas, and where the Buddy is. */
  const at = (e: { clientX: number; clientY: number }): { l: Layout; x: number; y: number } | null => {
    const el = canvas.current, r = renderer.current;
    // The box it is in, not the canvas itself: that is turned while the Buddy flips.
    const rect = box.current?.getBoundingClientRect();
    if (!el || !r || !rect) return null;
    if (rect.width < 1 || rect.height < 1) return null;
    return {
      l: headIn(r.layout({ frame: frameNow.current, pose: engine.pose }), engine.pose, buildFor(style.who, style.shape)),
      x: ((e.clientX - rect.left) / rect.width) * el.width,
      y: ((e.clientY - rect.top) / rect.height) * el.height,
    };
  };

  const size = (): number => engine.rig.size * headScale(style.shape);
  // Dragging turns the figure: across to the side, up and down a little. It stays where it is left.
  const onDown = (e: React.PointerEvent) => {
    if (!turnable || e.button !== 0) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, turnX: engine.turn.x, turnY: engine.turn.y, moved: false };
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    dragged.current = d.moved;
    if (d.moved) {
      setGrabbing(false);
      box.current?.releasePointerCapture?.(e.pointerId);
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const p = at(e);
    // Back and forth over the head strokes it.
    const hand = p && headPoint(p.l, p.x, p.y, size());
    const stroking = !!hand && petting.current!.move(hand, e.timeStamp / 1000);
    if (hand && stroking) engine.pet(hand.x);
    const d = drag.current;
    if (d && d.id === e.pointerId) {
      // So does rubbing it with a finger, or with the button down: what that had turned goes back.
      if (stroking) {
        engine.turn = { x: d.turnX, y: d.turnY };
        d.x = e.clientX;
        d.y = e.clientY;
        return;
      }
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < DRAG_PX) return;
      if (!d.moved) {
        d.moved = true;
        setGrabbing(true);
        box.current?.setPointerCapture?.(e.pointerId);
        engine.attend(null, "pointer");
      }
      const rect = box.current?.getBoundingClientRect();
      const across = Math.max(120, rect?.width ?? 400), tall = Math.max(120, rect?.height ?? 400);
      engine.turn = {
        // Across the whole figure is once round.
        x: d.turnX + (dx / across) * Math.PI * 2,
        y: Math.min(TURN_UP, Math.max(-TURN_UP, d.turnY - (dy / tall) * TURN_UP * 2.6)),
      };
      return;
    }
    if (p && follow) engine.attend(lookAt(p.l, p.x, p.y), "pointer");
  };
  const onLeave = () => engine.attend(null, "pointer");
  // A click on the head gets an answer; a click anywhere else gets a look and a blink. While it holds up
  // a hand, a click anywhere on the picture is yours. Everything here also has a button in the studio,
  // so nothing is reachable by pointer alone.
  const onClick = (e: React.MouseEvent) => {
    // The click that ends a drag is the end of the drag, not a tap.
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    const { offers } = engine;
    if (offers) {
      if (onMeet) onMeet(offers);
      else engine.perform(offers);
      return;
    }
    const p = at(e);
    if (!p) return;
    if (onHead(p.l, p.x, p.y, size())) engine.react(HEAD_TAPS[taps.current++ % HEAD_TAPS.length]);
    else engine.react("blink");
  };
  const onDouble = (e: React.MouseEvent) => {
    const p = at(e);
    if (p && onHead(p.l, p.x, p.y, size())) engine.react(p.x < p.l.headX ? "winkLeft" : "winkRight");
    // Twice anywhere else puts a turned figure back to face you.
    else if (turnable) engine.turn = { x: 0, y: 0 };
  };

  return (
    <div
      ref={box}
      className={`buddy-view${turnable ? " is-turnable" : ""}${grabbing ? " is-grabbing" : ""}${className ? ` ${className}` : ""}`}
      role="img"
      aria-label={trouble ? "Lens Buddy can't be drawn here" : label}
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onClick={onClick}
      onDoubleClick={onDouble}
    >
      <canvas key={spent} ref={canvas} className="buddy-view-canvas" aria-hidden="true" />
      {trouble && !quiet ? (
        <p className="buddy-view-trouble">
          <b>The Buddy can't be drawn here.</b>
          <span>This window has nothing to draw on. Closing it and opening it again usually fixes that.</span>
        </p>
      ) : null}
    </div>
  );
};
