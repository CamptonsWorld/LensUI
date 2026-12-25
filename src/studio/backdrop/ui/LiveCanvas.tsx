/**
 * The Lab's live canvas: the real engine at the window's size, on-canvas handles, A/B compare
 * with a draggable divider, and an optional "in context" mock of the Top Bar, a window and the
 * Dock with a readability check.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { goesOutside, likeOutside, useOutside } from "../outside";
import { vars } from "./vars";
import { useWorld } from "./world";
import { BackdropRenderer, LoopClock, WORLD_RANGES, artCanvas, modeById, relLuminance, rgbToHex, worldBox, type BackdropState, type Handle, type WorldPixels, type WorldState } from "../engine";

export type HandlesMode = "hover" | "always" | "off";

export interface Readability {
  /** Contrast of light text over the top bar / dock areas. */
  top: number;
  bottom: number;
}

interface Props {
  state: BackdropState;
  compare?: BackdropState | null;
  divider?: number;
  onDivider?: (x: number) => void;
  paused?: boolean;
  handles?: HandlesMode;
  onHandles?: (h: Handle[], softness?: number) => void;
  /** Lets a world be dragged, resized and turned on the canvas. */
  onWorld?: (change: (w: WorldState) => WorldState) => void;
  /** A change made on the canvas is finished (one step to undo). */
  onHandlesEnd?: () => void;
  /** Filled with a way to do what a touch of one of the world's spots does. */
  play?: { current: ((touch: string) => void) | null };
  context?: boolean;
  onReadability?: (r: Readability) => void;
  image?: TexImageSource | null;
  className?: string;
  /** Max device pixel ratio for the preview (keeps the Lab light). */
  dprCap?: number;
  label?: string;
  onFailed?: () => void;
  /**
   * Embeds (Settings › Creator): show a still frame and only animate while the pointer or focus is
   * on the preview. Either way nothing is drawn while the preview is scrolled out of view.
   */
  playOnHover?: boolean;
}

const HINT_KEY = "lens.backdrop.handleHint";
const WORLD_HINT_KEY = "lens.backdrop.worldHint";
const unseen = (key: string) => {
  try {
    return !localStorage.getItem(key);
  } catch {
    return false;
  }
};
const setSeen = (key: string) => {
  try {
    localStorage.setItem(key, "1");
  } catch {
    /* ignore */
  }
};

/** A press that moves this far, in pixels, is a drag and no click. */
const DRAG_PX = 4;
/** How far a drag across the whole world turns it, in radians. */
const TURN = 1.4;
const clampTo = ([min, max]: readonly number[], v: number) => Math.max(min, Math.min(max, v));

/**
 * Lets a renderer go. Its GPU context is given back once its canvas has left the page; while the
 * canvas is still there (React re-running effects in development) the context is kept, because a
 * canvas whose context was given back can't draw again.
 */
export function retire(r: BackdropRenderer | null, later: (fn: () => void) => void = (fn) => void window.setTimeout(fn, 0)): void {
  if (!r) return;
  r.dispose({ keepContext: true });
  later(() => {
    if (!(r.canvas as HTMLCanvasElement).isConnected) r.release();
  });
}

/** The corners around a world, and the handle under it that turns it. */
const WorldFrame: React.FC<{
  box: { x: number; y: number; w: number; h: number };
  size: { w: number; h: number };
  yaw: number;
  turn: number;
  hint: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
}> = ({ box, size, yaw, turn, hint, onPointerDown, onKeyDown }) => {
  const arm = Math.min(18, box.w / 4, box.h / 4);
  const corners = ([-1, 1] as const).flatMap((sx) =>
    ([-1, 1] as const).map((sy) => {
      const [x, y] = [box.x + (sx * box.w) / 2, box.y + (sy * box.h) / 2];
      return `M${x} ${y - sy * arm}V${y}H${x - sx * arm}`;
    })
  );
  const degrees = (v: number) => Math.round((v * 180) / Math.PI);
  // The handle stays on the canvas when the world reaches over its edge.
  const at = { x: clampTo([20, size.w - 20], box.x), y: clampTo([20, size.h - 20], box.y + box.h / 2) };
  return (
    <>
      <path d={corners.join("")} className="bd-w-corners" />
      <g
        className="bd-w-turn"
        transform={`translate(${at.x} ${at.y})`}
        tabIndex={0}
        role="slider"
        aria-label="Turn"
        aria-valuemin={-degrees(turn)}
        aria-valuemax={degrees(turn)}
        aria-valuenow={degrees(yaw)}
        aria-valuetext={`${degrees(yaw)}°`}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
      >
        <circle r={13} />
        <path d="M-6 -1.5C-4 3.5 4 3.5 6 -1.5M-6.6 2.2L-6.2 -2L-2.4 -.4M6.6 2.2L6.2 -2L2.4 -.4" />
      </g>
      {hint && (
        <text x={at.x} y={Math.max(22, box.y - box.h / 2 - 12)} className="bd-h-hint" textAnchor="middle">
          Drag to move, scroll to resize
        </text>
      )}
    </>
  );
};

export const LiveCanvas: React.FC<Props> = ({
  state: chosen,
  compare: other,
  divider = 0.5,
  onDivider,
  paused,
  handles = "hover",
  onHandles,
  onWorld,
  onHandlesEnd,
  play,
  context,
  onReadability,
  image,
  className,
  dprCap = 1.25,
  label = "Backdrop preview",
  onFailed,
  playOnHover = false,
}) => {
  const outside = useOutside(goesOutside(chosen) || (!!other && goesOutside(other)));
  const state = useMemo(() => (outside ? likeOutside(chosen, () => outside) : chosen), [chosen, outside]);
  const compare = useMemo(() => (outside && other ? likeOutside(other, () => outside) : other), [other, outside]);
  const host = useRef<HTMLDivElement>(null);
  const cA = useRef<HTMLCanvasElement>(null);
  const cB = useRef<HTMLCanvasElement>(null);
  const rA = useRef<BackdropRenderer | null>(null);
  const rB = useRef<BackdropRenderer | null>(null);
  const clock = useRef(new LoopClock(state.loop));
  const stateRef = useRef(state);
  const readRef = useRef(onReadability);
  readRef.current = onReadability;
  const [size, setSize] = useState({ w: 1, h: 1 });
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState(false);
  const [hint, setHint] = useState(() => unseen(HINT_KEY));
  const [worldHint, setWorldHint] = useState(() => unseen(WORLD_HINT_KEY));
  const prevMode = useRef(state.mode);
  // Draw gating: on screen, and (for playOnHover) hovered/focused or a short burst after a change.
  const visible = useRef(true);
  const active = useRef(!playOnHover);
  const dirtyUntil = useRef(0);
  const wake = (ms = 500) => (dirtyUntil.current = performance.now() + ms);
  useEffect(() => {
    const el = host.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => {
      visible.current = es.some((e) => e.isIntersecting);
      if (visible.current) wake();
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // The size of each canvas: the preview's for a look, one pixel per pixel of the art for a world.
  const sizeRef = useRef({ size, dprCap });
  sizeRef.current = { size, dprCap };
  const pixels = useRef<[WorldPixels | null, WorldPixels | null]>([null, null]);
  const fit = (i: 0 | 1) => {
    const c = [cA, cB][i].current;
    if (!c) return;
    const { size: { w, h }, dprCap: cap } = sizeRef.current;
    // Inside another page (the website's Lab) the preview is drawn at three quarters of its size and
    // stretched: about half the pixels to shade, which is what a laptop's built-in graphics pays for.
    let embedded = false;
    try { embedded = window.parent !== window; } catch { embedded = true; }
    // And never more than 960 pixels across there, however large the page draws it.
    const dpr = embedded ? Math.min(0.75, 960 / w) : Math.min(cap, window.devicePixelRatio || 1);
    const art = pixels.current[i] && artCanvas(w, h, pixels.current[i]!, window.devicePixelRatio || 1);
    c.width = art ? art.w : Math.round(w * dpr);
    c.height = art ? art.h : Math.round(h * dpr);
    c.classList.toggle("is-art", !!art);
    vars({ "--bd-cw": art ? `${art.css.w}px` : undefined, "--bd-ch": art ? `${art.css.h}px` : undefined })(c);
  };
  const onPixels = (i: 0 | 1) => (next: WorldPixels | null) => {
    pixels.current[i] = next;
    fit(i);
  };

  // Renderers live as long as the canvas.
  useEffect(() => {
    try {
      // Inside another page (the website's Lab): the careful settings, and if graphics are lost the
      // preview stops for good and tells the page, which puts pictures in its place.
      let embedded = false;
      try { embedded = window.parent !== window; } catch { embedded = true; }
      const lost = () => { setFailed(true); onFailed?.(); try { window.parent.postMessage({ lens: "backdrop-lost" }, location.origin); } catch { /* no page around it */ } };
      rA.current = new BackdropRenderer(cA.current!, { preserve: true, onPixels: onPixels(0), ...(embedded ? { gentle: true, onLost: lost } : {}) });
      rA.current.replace(stateRef.current);
    } catch {
      setFailed(true);
      onFailed?.();
      try { if (window.parent !== window) window.parent.postMessage({ lens: "backdrop-lost" }, location.origin); } catch { /* no page around it */ }
    }
    return () => {
      retire(rA.current);
      rA.current = null;
      // The compare canvas too: it was only let go when compare was switched off, so closing the
      // Lab with A/B on left its GPU context behind.
      retire(rB.current);
      rB.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!compare || !cB.current) {
      retire(rB.current);
      rB.current = null;
      return;
    }
    try {
      let embedded = false;
      try { embedded = window.parent !== window; } catch { embedded = true; }
      if (!rB.current) {
        pixels.current[1] = null;
        rB.current = new BackdropRenderer(cB.current, { preserve: true, gentle: embedded, onPixels: onPixels(1) });
      }
      rB.current.replace(compare);
    } catch {
      rB.current = null;
    }
  }, [compare]);

  // State changes: tweaks apply at once; a new look crossfades once its shader is ready.
  useEffect(() => {
    stateRef.current = state;
    clock.current.loop = state.loop;
    wake(700);
    const r = rA.current;
    if (!r) return;
    try {
      const shown = r.current;
      if (prevMode.current !== state.mode || (state.layer?.look.mode ?? "") !== (shown?.layer?.look.mode ?? "") || state.world?.id !== shown?.world?.id) r.setState(state, { fadeMs: 320 });
      else r.replace(state);
    } catch {
      /* a broken shader keeps the previous look on screen */
    }
    prevMode.current = state.mode;
  }, [state]);

  useEffect(() => {
    wake();
    rA.current?.setImage(image ?? null);
    rB.current?.setImage(image ?? null);
  }, [image]);

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: Math.max(1, el.clientWidth), h: Math.max(1, el.clientHeight) }));
    ro.observe(el);
    setSize({ w: Math.max(1, el.clientWidth), h: Math.max(1, el.clientHeight) });
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    fit(0);
    fit(1);
    wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, dprCap, compare]);

  useEffect(() => {
    clock.current.setPaused(!!paused);
  }, [paused]);

  // Frame loop (60 fps cap, idle when the window is hidden).
  useEffect(() => {
    let raf = 0;
    let last = 0;
    let lastRead = 0;
    const probe = document.createElement("canvas");
    probe.width = 32;
    probe.height = 18;
    // Inside another page (the website's Lab) the preview draws 30 times a second: it shares the tab.
    let embedded = false;
    try { embedded = window.parent !== window; } catch { embedded = true; }
    const minGap = embedded ? 32 : 15;
    // And it moves only while someone is using the Lab: for a few seconds after the pointer, a key or a
    // touch, and for a moment when it opens. Left alone it holds a still frame and costs nothing, so a
    // page that carries the Lab is not slowed by it (the site, measured: 10 frames a second with the
    // Lab always drawing, 60 at rest).
    let busyUntil = performance.now() + 6000;
    const busy = () => { busyUntil = performance.now() + 8000; };
    const left = () => { busyUntil = Math.min(busyUntil, performance.now() + 1500); };
    if (embedded) {
      for (const ev of ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"]) document.addEventListener(ev, busy, { passive: true });
      document.documentElement.addEventListener("pointerleave", left);
    }
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || now - last < minGap || !visible.current) return;
      const on = embedded ? active.current && performance.now() < busyUntil : active.current;
      if (!on && now > dirtyUntil.current) {
        last = now;
        return;
      }
      last = now;
      const t = on ? clock.current.tick() : clock.current.time;
      if (on && play) rA.current?.live();
      for (const r of [rA.current, rB.current]) if (r?.needsDraw(t)) r.render(t);
      const says = pointed.current?.answers ?? null;
      if (says !== said.current) setAnswer((said.current = says));
      if (readRef.current && now - lastRead > 900 && cA.current) {
        lastRead = now;
        const g = probe.getContext("2d", { willReadFrequently: true });
        if (g) {
          g.drawImage(cA.current, 0, 0, 32, 18);
          const px = g.getImageData(0, 0, 32, 18).data;
          const band = (y0: number, y1: number) => {
            let r = 0, gg = 0, b = 0, n = 0;
            for (let y = y0; y < y1; y++)
              for (let x = 0; x < 32; x++) {
                const i = (y * 32 + x) * 4;
                r += px[i];
                gg += px[i + 1];
                b += px[i + 2];
                n++;
              }
            const hex = rgbToHex([r / n / 255, gg / n / 255, b / n / 255]);
            return (Math.max(relLuminance(hex), 0.9) + 0.05) / (Math.min(relLuminance(hex), 0.9) + 0.05);
          };
          readRef.current({ top: band(0, 2), bottom: band(15, 18) });
        }
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      for (const ev of ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"]) document.removeEventListener(ev, busy);
      document.documentElement.removeEventListener("pointerleave", left);
    };
  }, []);

  // ── handles ──
  const mode = modeById(state.mode);
  const defs = mode?.handles ?? [];
  const showHandles = !!onHandles && defs.length > 0 && (handles === "always" || (handles === "hover" && hover));
  const drag = useRef<{ kind: "h" | "ring"; i: number } | null>(null);
  const toLocal = (e: React.PointerEvent) => {
    const r = host.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const snapTo = (v: number, on: boolean) => (on ? Math.round(v / 0.05) * 0.05 : v);
  const ringR = (s: BackdropState) => (0.05 + s.softness * 0.3) * size.h;
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return moveWorld(e);
    if (!onHandles) return;
    const p = toLocal(e);
    if (d.kind === "h") {
      const next = state.handles.map((h, i) => (i === d.i ? { x: snapTo(p.x, e.shiftKey), y: snapTo(p.y, e.shiftKey) } : h));
      onHandles(next);
    } else {
      const h0 = state.handles[0];
      const dist = Math.hypot((p.x - h0.x) * size.w, (p.y - h0.y) * size.h) / size.h;
      onHandles(state.handles, Math.max(0, Math.min(1, (dist - 0.05) / 0.3)));
    }
  };
  const endDrag = (e: React.PointerEvent) => {
    if (drag.current) onHandlesEnd?.();
    drag.current = null;
    letGo(e.type === "pointerup");
  };
  const startDrag = (kind: "h" | "ring", i: number) => (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { kind, i };
    if (hint) {
      setHint(false);
      setSeen(HINT_KEY);
    }
  };
  const nudge = (i: number) => (e: React.KeyboardEvent) => {
    if (!onHandles) return;
    const step = e.shiftKey ? 0.05 : 0.01;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const d = moves[e.key];
    if (!d) return;
    e.preventDefault();
    onHandles(state.handles.map((h, k) => (k === i ? { x: h.x + d[0], y: h.y + d[1] } : h)));
    onHandlesEnd?.();
  };

  // ── a world: a click touches it, a drag moves it, the wheel resizes it ──
  const world = useWorld(state.world?.id);
  useEffect(() => void wake(900), [world]);
  const box = world && state.world ? worldBox(world.header, state.world, size.w, size.h) : null;
  const movable = !!box && !!onWorld && handles !== "off";
  const framed = movable && (handles === "always" || hover);
  /** The renderer under the pointer: with A/B on, each side of the line feels its own pointer. */
  const pointed = useRef<BackdropRenderer | null>(null);
  /** What a click would do there, as the renderer last said. */
  const said = useRef<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const press = useRef<{ x: number; y: number; from: WorldState; how: "move" | "turn" | null; dragged: boolean } | null>(null);
  useEffect(() => {
    if (!play) return;
    play.current = (touch) => {
      wake(4000);
      rA.current?.play(touch);
    };
    return () => {
      play.current = null;
    };
  }, [play]);

  const feel = (e: React.PointerEvent | null) => {
    const r = cA.current?.getBoundingClientRect();
    const at: [number, number] | null = e && r ? [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] : null;
    const onB = !!compare && !!at && at[0] > divider;
    pointed.current = onB ? rB.current : rA.current;
    rA.current?.pointAt(onB ? null : at);
    rB.current?.pointAt(onB ? at : null);
    if (at) vars({ "--bd-left": `${at[0] * 100}%`, "--bd-top": `${at[1] * 100}%` })(tip.current);
  };
  const startPress = (how: "move" | "turn" | null) => (e: React.PointerEvent) => {
    if (!state.world || e.button !== 0) return;
    if (how) {
      e.stopPropagation();
      (e.target as Element).setPointerCapture(e.pointerId);
    }
    feel(e);
    press.current = { x: e.clientX, y: e.clientY, from: state.world, how, dragged: false };
  };
  const moveWorld = (e: React.PointerEvent) => {
    const p = press.current;
    if (p && !p.dragged && Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_PX) {
      p.dragged = true;
      if (p.how) seenWorldHint();
    }
    // A world that is being moved doesn't lean to the pointer at the same time.
    feel(p?.dragged && p.how ? null : e);
    if (!p?.dragged || !p.how || !onWorld || !world || !box) return;
    const r = host.current!.getBoundingClientRect();
    const dx = (e.clientX - p.x) / r.width;
    const dy = (e.clientY - p.y) / r.height;
    const { turn } = world.header.view;
    if (p.how === "turn") onWorld((w) => ({ ...w, yaw: clampTo([-turn, turn], p.from.yaw - (dx * size.w * TURN) / box.w) }));
    else onWorld((w) => ({ ...w, x: snapTo(p.from.x + dx, e.shiftKey), y: snapTo(p.from.y + dy, e.shiftKey) }));
  };
  const letGo = (up: boolean) => {
    const p = press.current;
    press.current = null;
    if (!p || !up) return;
    if (p.dragged && p.how) onHandlesEnd?.();
    else if (!p.dragged && p.how !== "turn") pointed.current?.press();
  };
  const seenWorldHint = () => {
    if (!worldHint) return;
    setWorldHint(false);
    setSeen(WORLD_HINT_KEY);
  };
  const resizeBy = (factor: number) => onWorld?.((w) => ({ ...w, size: clampTo(WORLD_RANGES.size, w.size * factor) }));
  const worldKeys = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const by = moves[e.key];
    if (by) onWorld?.((w) => ({ ...w, x: w.x + by[0], y: w.y + by[1] }));
    else if (e.key === "+" || e.key === "=") resizeBy(1.05);
    else if (e.key === "-") resizeBy(1 / 1.05);
    else return;
    e.preventDefault();
    onHandlesEnd?.();
  };
  const turnKeys = (e: React.KeyboardEvent) => {
    const by = e.key === "ArrowLeft" ? 1 : e.key === "ArrowRight" ? -1 : 0;
    if (!by || !world) return;
    e.preventDefault();
    const { turn } = world.header.view;
    onWorld?.((w) => ({ ...w, yaw: clampTo([-turn, turn], w.yaw + by * (e.shiftKey ? 0.1 : 0.02)) }));
    onHandlesEnd?.();
  };
  // The wheel needs a listener of its own: React's can't keep the page from scrolling.
  const wheel = useRef<(e: WheelEvent) => void>(() => {});
  const wheelEnd = useRef(0);
  wheel.current = (e) => {
    e.preventDefault();
    seenWorldHint();
    resizeBy(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0008));
    // One step to undo for the whole turn of the wheel.
    window.clearTimeout(wheelEnd.current);
    wheelEnd.current = window.setTimeout(() => onHandlesEnd?.(), 350);
  };
  useEffect(() => {
    const el = host.current;
    if (!el || !movable) return;
    const on = (e: WheelEvent) => wheel.current(e);
    el.addEventListener("wheel", on, { passive: false });
    return () => el.removeEventListener("wheel", on);
  }, [movable]);

  const h0 = state.handles[0];
  const h1 = state.handles[1];

  return (
    <div
      ref={host}
      className={`bd-canvas ${className ?? ""}`}
      onPointerEnter={() => {
        setHover(true);
        if (playOnHover) active.current = true;
      }}
      onPointerLeave={() => {
        setHover(false);
        feel(null);
        if (playOnHover) active.current = false;
      }}
      onFocus={() => playOnHover && (active.current = true)}
      onBlur={() => playOnHover && (active.current = false)}
      onPointerDown={startPress(null)}
      onPointerMove={onMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      role="img"
      aria-label={`${label}: ${mode?.name ?? ""}`}
    >
      <canvas ref={cA} className="bd-canvas-gl" />
      {compare && <canvas ref={vars({ "--bd-clip": `inset(0 0 0 ${divider * 100}%)` }, cB)} className="bd-canvas-gl bd-v-clip" />}
      {context && (
        <div className="bd-context" aria-hidden="true">
          <div className="bd-ctx-bar">
            <span className="bd-ctx-logo" />
            <span>Lens</span>
            <span className="bd-ctx-sp" />
            <span>Mon 9:41</span>
          </div>
          <div className="bd-ctx-window">
            <div className="bd-ctx-dots">
              <i />
              <i />
              <i />
            </div>
            <div className="bd-ctx-lines">
              <b />
              <b />
              <b className="short" />
            </div>
          </div>
          <div className="bd-ctx-dock">
            {Array.from({ length: 7 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
        </div>
      )}
      {compare && (
        <>
          <div
            className="bd-divider bd-v-left"
            ref={vars({ "--bd-left": `${divider * 100}%` })}
            role="slider"
            tabIndex={0}
            aria-label="Compare divider"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(divider * 100)}
            onPointerDown={(e) => {
              e.stopPropagation();
              (e.target as Element).setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!(e.buttons & 1) || !onDivider) return;
              const r = host.current!.getBoundingClientRect();
              onDivider(Math.max(0.02, Math.min(0.98, (e.clientX - r.left) / r.width)));
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") onDivider?.(Math.max(0.02, divider - 0.05));
              if (e.key === "ArrowRight") onDivider?.(Math.min(0.98, divider + 0.05));
            }}
          >
            <span className="bd-divider-tag left">A · now</span>
            <span className="bd-divider-tag right">B · saved</span>
          </div>
        </>
      )}
      {failed && (
        <div className="bd-canvas-fallback bd-v-bg" ref={vars({ "--bd-bg": `linear-gradient(160deg, ${state.stops.map((s) => s.color).join(", ")})` })}>
          <span>Live preview needs WebGL 2. Exports and the wallpaper fall back to a still gradient.</span>
        </div>
      )}
      {movable && box && world && state.world && (
        <svg className="bd-handles" width={size.w} height={size.h} aria-hidden={false}>
          <rect
            x={box.x - box.w / 2}
            y={box.y - box.h / 2}
            width={box.w}
            height={box.h}
            rx={10}
            className={`bd-w-box ${answer ? "answers" : ""}`}
            tabIndex={0}
            role="button"
            aria-label={`${world.header.name}: drag or use the arrow keys to move, plus and minus to resize`}
            onPointerDown={startPress("move")}
            onKeyDown={worldKeys}
          />
          {framed && <WorldFrame box={box} size={size} yaw={state.world.yaw} turn={world.header.view.turn} hint={worldHint} onPointerDown={startPress("turn")} onKeyDown={turnKeys} />}
        </svg>
      )}
      {state.world && (
        <span ref={tip} className={`bd-answer ${answer ? "on" : ""}`} role="status">
          {answer}
        </span>
      )}
      {showHandles && h0 && (
        <svg className="bd-handles" width={size.w} height={size.h} aria-hidden={false}>
          {mode?.ring && h1 && (
            <>
              <line x1={h0.x * size.w} y1={h0.y * size.h} x2={h1.x * size.w} y2={h1.y * size.h} className="bd-h-line" />
              <circle cx={h0.x * size.w} cy={h0.y * size.h} r={ringR(state)} className="bd-h-ring" onPointerDown={startDrag("ring", 0)} />
              <text x={h0.x * size.w + ringR(state) + 8} y={h0.y * size.h} className="bd-h-label">
                Softness {state.softness.toFixed(2)}
              </text>
            </>
          )}
          {defs.map((d, i) => {
            const h = state.handles[i];
            if (!h) return null;
            return (
              <g key={d.id}>
                <circle
                  cx={h.x * size.w}
                  cy={h.y * size.h}
                  r={9}
                  className="bd-h-dot"
                  tabIndex={0}
                  role="button"
                  aria-label={`${d.label}: drag, or use the arrow keys`}
                  onPointerDown={startDrag("h", i)}
                  onKeyDown={nudge(i)}
                />
                {hint && i === 0 && (
                  <text x={h.x * size.w + 16} y={h.y * size.h - 12} className="bd-h-hint">
                    ← drag {d.label.toLowerCase()} · Shift snaps
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
};
