// Lens Buddy: the Buddy on a page that is not the Lens app. The Lens Mobile page on the phone and
// the Lens website both show the same figure, drawn by the same renderer and moved by the same
// engine as the studio's. This is the small plain-script way in: hand it a box and it keeps a
// Buddy in it. No React, and nothing here asks for anything from the network.
import { Wardrobe } from "./changing";
import { BuddyEngine } from "./engine";
import { paintFor, type RGB } from "./looks";
import type { MoveId } from "./moves";
import { legsOf, soleY } from "./render/body";
import { Petting } from "./petting";
import { HEADS } from "./render/head";
import { turnOver } from "./render/flip";
import { SHOTS, fitFigure, goneOver, headIn, headPoint, lookAt, onHead, seatedFrame, withHeadroom, type Frame } from "./render/layout";
import { BuddyRenderError, BuddyRenderer } from "./render/renderer";
import { buildFor, headScale } from "./render/shape";
import { riseOver } from "./render/wearMeshes";
import type { BuddyLevel, BuddyShot, BuddyStyle, MagicState, TalkPhase } from "./types";
import { signNow } from "./sign";
import { inHand } from "./wear";

export interface MountOptions {
  style: BuddyStyle;
  shot?: BuddyShot;
  /** A view of its own in place of the starting shot's (the other shots keep theirs). */
  frame?: Frame;
  /** A light page: frosted glass. A dark page: dark glass. */
  light?: boolean;
  /** The page's accent, each 0…1 red, green, blue. */
  accent?: RGB;
  level?: BuddyLevel;
  /** Looks at the pointer or finger while it is over the box. */
  follow?: boolean;
  /** Dragging across the box turns the figure. */
  turnable?: boolean;
  /** No more than this many frames a second. A phone asks for fewer. */
  maxFps?: number;
  /** No more pixels than this per CSS pixel (2 unless set). A phone asks for fewer. */
  maxDpr?: number;
  /** A double tap moves between these shots (bust and full, say); without it a double tap does nothing more. */
  shots?: readonly BuddyShot[];
}

export interface Mounted {
  /** False where this browser can't draw the Buddy (no WebGL 2): the box is left empty. */
  ok: boolean;
  engine: BuddyEngine;
  setStyle: (style: BuddyStyle) => void;
  setShot: (shot: BuddyShot) => void;
  setLook: (light: boolean, accent?: RGB) => void;
  perform: (move: MoveId) => void;
  setTalk: (phase: TalkPhase) => void;
  setMagic: (state: MagicState) => void;
  /** Stops drawing while the Buddy is out of sight (another tab of the page), and starts again. */
  setPaused: (paused: boolean) => void;
  /** Takes the Buddy off the page and frees what it used. */
  destroy: () => void;
}

const LENS_ACCENT: RGB = [0.49, 0.55, 1];
const HEAD_TAPS: readonly MoveId[] = ["smile", "blinkTwice", "tilt", "nod"];
/** Let go after turning it, it comes back to face you after this long. */
const FACE_BACK_MS = 2200;
/** A press held this long without moving is a wave. */
const LONG_PRESS_MS = 520;
/** Two taps this close together are a double tap. */
const DOUBLE_TAP_MS = 300;

export function mountBuddy(host: HTMLElement, opts: MountOptions): Mounted {
  const engine = new BuddyEngine();
  engine.level = opts.level ?? "lively";
  let style = opts.style, shot: BuddyShot = opts.shot ?? "bust", light = opts.light ?? false, accent = opts.accent ?? LENS_ACCENT;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "lens-buddy-canvas";
  host.appendChild(canvas);
  const noop = (): void => {};
  let renderer: BuddyRenderer;
  try {
    renderer = new BuddyRenderer(canvas, noop, { round: opts.turnable || "turning" });
  } catch (e) {
    if (!(e instanceof BuddyRenderError)) throw e;
    canvas.remove();
    return { ok: false, engine, setStyle: noop, setShot: noop, setLook: noop, perform: noop, setTalk: noop, setMagic: noop, setPaused: noop, destroy: noop };
  }
  const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  engine.calm = calm;
  if (calm) engine.settle();
  else engine.enter();

  const fit = (): void => {
    const rect = host.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr ?? 2);
    const w = Math.max(2, Math.round(rect.width * dpr)), h = Math.max(2, Math.round(rect.height * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
  };
  fit();
  const sized = typeof ResizeObserver === "function" ? new ResizeObserver(fit) : null;
  sized?.observe(host);

  const wardrobe = new Wardrobe(style, engine);
  let frame: Frame = SHOTS[shot];
  let paint = paintFor(style, light, accent);
  let raf = 0, last = 0, taps = 0, alive = true, paused = false;
  const frameNow = (): Frame => {
    const size = engine.rig.size * headScale(style.shape), build = buildFor(style.who, style.shape), sole = soleY(build), lower = engine.lower * legsOf(build);
    const own = shot === (opts.shot ?? "bust") ? opts.frame : undefined;
    const fitted = own ?? fitFigure(shot, SHOTS[shot], sole, !!inHand(wardrobe.shown)?.hold?.both || engine.fives);
    return withHeadroom(seatedFrame(own ? "bust" : shot, fitted, lower, sole), riseOver(HEADS[style.who], style.hair, wardrobe.shown.wear.head), canvas.width, canvas.height, size, lower);
  };
  const tick = (now: number): void => {
    if (!alive) return;
    raf = requestAnimationFrame(tick);
    // Its shaders are still compiling: it starts, entrance and all, once it can be drawn.
    if (!renderer.ready) {
      last = 0;
      return;
    }
    const since = last ? (now - last) / 1000 : 0;
    if (opts.maxFps && last && since < 1 / opts.maxFps - 0.003) return;
    const dt = Math.min(0.25, since);
    last = now;
    wardrobe.step(style, engine, dt, engine.calm);
    const held = inHand(wardrobe.shown);
    engine.hold = held?.hold ?? null;
    const pose = engine.step(dt);
    frame = frameNow();
    renderer.draw({ pose, rig: engine.rig, style: wardrobe.shown, paint, light, frame, held, sizes: wardrobe.size, words: signNow(wardrobe.shown, engine.around) });
    turnOver(canvas, goneOver(renderer.layout({ frame, pose }), frame, pose, paint.squares > 0));
  };
  const run = (): void => {
    if (document.hidden || paused) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (!raf) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  };
  document.addEventListener("visibilitychange", run);
  run();

  // The box it is in, not the canvas itself: that is turned while the Buddy flips.
  const at = (e: PointerEvent): { x: number; y: number } => {
    const rect = host.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width, y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height };
  };
  let drag: { x: number; y: number; turn: number; moved: boolean } | null = null;
  let back = 0, press = 0, lastTap = 0, single = 0, pressed = false;
  // Turned by hand, it comes back to face you a moment after you let go, the short way round.
  const faceBack = (): void => {
    window.clearTimeout(back);
    back = window.setTimeout(() => {
      const round = Math.PI * 2;
      engine.turn = { x: Math.round(engine.turn.x / round) * round, y: 0 };
    }, FACE_BACK_MS);
  };
  const onDown = (e: PointerEvent): void => {
    window.clearTimeout(back);
    drag = { x: e.clientX, y: e.clientY, turn: engine.turn.x, moved: false };
    pressed = false;
    window.clearTimeout(press);
    press = window.setTimeout(() => {
      if (drag && !drag.moved) {
        pressed = true;
        engine.perform("hello");
      }
    }, LONG_PRESS_MS);
  };
  const petting = new Petting();
  const onMove = (e: PointerEvent): void => {
    const p = at(e);
    const l = headIn(renderer.layout({ frame, pose: engine.pose }), engine.pose, buildFor(style.who, style.shape));
    // Back and forth over the head, with a finger or a pointer, strokes it. That is no turn, and no tap.
    const hand = headPoint(l, p.x, p.y, engine.rig.size * headScale(style.shape));
    if (petting.move(hand, e.timeStamp / 1000)) {
      engine.pet(hand.x);
      if (drag) {
        engine.turn = { x: drag.turn, y: 0 };
        drag = { ...drag, x: e.clientX, y: e.clientY, moved: true };
      }
      return;
    }
    if (drag && e.buttons) {
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.hypot(dx, e.clientY - drag.y) >= 8) window.clearTimeout(press);
      if (!opts.turnable || (!drag.moved && Math.abs(dx) < 4)) return;
      drag.moved = true;
      const across = Math.max(120, canvas.getBoundingClientRect().width);
      engine.turn = { x: drag.turn + (dx / across) * Math.PI * 2, y: 0 };
      return;
    }
    if (opts.follow !== false) engine.attend(lookAt(l, p.x, p.y), "pointer");
  };
  const onUp = (e: PointerEvent): void => {
    const was = drag;
    drag = null;
    window.clearTimeout(press);
    if (was?.moved) {
      faceBack();
      return;
    }
    if (pressed || !was) return;
    const now = performance.now();
    // A double tap moves between the shots; a single one waits a moment to be sure it is single.
    if (opts.shots && opts.shots.length > 1 && now - lastTap < DOUBLE_TAP_MS) {
      window.clearTimeout(single);
      lastTap = 0;
      shot = opts.shots[(opts.shots.indexOf(shot) + 1) % opts.shots.length];
      return;
    }
    lastTap = now;
    const p = at(e);
    const tap = (): void => {
      const size = engine.rig.size * headScale(style.shape), { offers, pose } = engine;
      // A hand it holds up is there to be met.
      if (offers) engine.perform(offers);
      else if (onHead(headIn(renderer.layout({ frame, pose }), pose, buildFor(style.who, style.shape)), p.x, p.y, size)) engine.perform(HEAD_TAPS[taps++ % HEAD_TAPS.length]);
      else engine.perform("blink");
    };
    if (opts.shots && opts.shots.length > 1) single = window.setTimeout(tap, DOUBLE_TAP_MS);
    else tap();
  };
  const onLeave = (): void => engine.attend(null, "pointer");
  host.addEventListener("pointerdown", onDown);
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerup", onUp);
  host.addEventListener("pointerleave", onLeave);

  return {
    ok: true,
    engine,
    setStyle: (next) => {
      style = next;
      paint = paintFor(style, light, accent);
    },
    setShot: (next) => {
      shot = next;
    },
    setLook: (nextLight, nextAccent) => {
      light = nextLight;
      accent = nextAccent ?? accent;
      paint = paintFor(style, light, accent);
    },
    perform: (move) => engine.perform(move),
    setTalk: (phase) => engine.setTalk(phase),
    setMagic: (state) => engine.setMagic(state),
    setPaused: (next) => {
      paused = next;
      run();
    },
    destroy: () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.clearTimeout(back);
      window.clearTimeout(press);
      window.clearTimeout(single);
      document.removeEventListener("visibilitychange", run);
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointerleave", onLeave);
      sized?.disconnect();
      renderer.dispose();
      canvas.remove();
    },
  };
}
