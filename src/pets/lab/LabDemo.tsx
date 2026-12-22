// The Pet lab's live demo (docs/plans/pets.md §12.4): a strip of desktop with a Dock, and your pet (or the Lens
// orb) running the real controller on that small world, in the mode of the card you're on. In On the Dock the
// Dock hides and comes back every few seconds, so you see the pet go with it. The same engine as the desktop,
// so what you see here is what it does there.
import React, { useEffect, useRef } from "react";
import { DEFAULT_PET_SETTINGS, type PetEnv, type PetSettings, type PetSpec, type Rect } from "../types";
import { createDesk, deskCommand, tickDesk, type Desk, type DeskWorldFacts } from "../desk/controller";
import type { PetCommand } from "../life/behaviour";
import { drawPet, frameAt } from "../art/render";
import { HERO_URL } from "../../browser/heroLogo";
import { REACH_LEVEL } from "../studio/studio";

export const DEMO_W = 362;
export const DEMO_H = 132;

const CALM_ENV: PetEnv = {
  fullscreen: false, game: false, locked: false, presenting: false, dnd: false, meeting: false, focus: false,
  onBattery: false, batterySaver: false, reducedMotion: false, idleMs: 0,
};

/** The demo's small world: a Dock in the middle of the bottom, and in Everywhere a window to climb. */
export function demoWorld(reach: PetSettings["reach"]): { facts: Omit<DeskWorldFacts, "scale">; dock: Rect; window: Rect | null } {
  const dock: Rect = { x: 100, y: DEMO_H - 26, w: 180, h: 20 };
  const window: Rect | null = reach === "everywhere" ? { x: 14, y: 34, w: 96, h: 64 } : null;
  return {
    facts: { width: DEMO_W, height: DEMO_H, work: { x: 0, y: 0, w: DEMO_W, h: DEMO_H }, dock, topBar: null, windows: window ? [window] : [] },
    dock,
    window,
  };
}


/** What each card shows off, one move every SCRIPT_MS, between its own wandering. */
const SCRIPT: Record<PetSettings["reach"], PetCommand[]> = {
  dock: ["walk", "wave", "walk", "sleep"],
  bottom: ["walk", "dock", "walk", "tuck"],
  everywhere: ["climb", "walk", "run", "dock"],
};
const SCRIPT_MS = 3800;

/** On the Dock: hidden for HIDE_MS out of every CYCLE_MS. */
const CYCLE_MS = 7000;
const HIDE_MS = 2600;

export const LabDemo: React.FC<{
  spec: PetSpec;
  reach: PetSettings["reach"];
  orb: boolean;
  /** A line to show over the demo pet (the "Show me" sample), or null. */
  bubble: string | null;
}> = ({ spec, reach, orb, bubble }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const petEl = useRef<HTMLImageElement>(null);
  const dockEl = useRef<HTMLDivElement>(null);
  const bubbleEl = useRef<HTMLDivElement>(null);
  const desk = useRef<Desk | null>(null);

  // A new pet or a new card starts a fresh scene.
  useEffect(() => {
    desk.current = createDesk({ ...spec, personality: { energy: 0.8, curiosity: 0.7, shyness: 0.2, playfulness: 0.85, sleepiness: 0.25 } }, spec.seed, frameAt);
  }, [spec, reach]);

  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    c.width = Math.round(DEMO_W * dpr);
    c.height = Math.round(DEMO_H * dpr);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const { facts } = demoWorld(reach);
    const settings: PetSettings = {
      ...DEFAULT_PET_SETTINGS, enabled: true, level: REACH_LEVEL[reach], active: spec.id, magicBody: false, pauseOnBattery: false,
      walkOn: { dock: true, topbar: false, windows: true }, zoom: 1, sounds: false, displays: "home", speech: false,
      layer: "free", roamer: orb ? "orb" : "pet", reach, notify: "off",
    };
    const t0 = performance.now();
    let cue = 0;
    let cueAt = t0 + 900;
    let raf = 0;
    let visible = true;
    const frame = () => {
      const d = desk.current;
      if (!d) return;
      const now = performance.now();
      const hidden = reach === "dock" && !reduced && (now - t0) % CYCLE_MS > CYCLE_MS - HIDE_MS;
      dockEl.current?.classList.toggle("is-hidden", hidden);
      if (!reduced && !hidden && now >= cueAt && d.state) {
        const list = SCRIPT[reach];
        deskCommand(d, list[cue++ % list.length]);
        cueAt = now + SCRIPT_MS;
      }
      const f = tickDesk(d, { settings, env: { ...CALM_ENV, reducedMotion: reduced }, world: { ...facts, scale: dpr }, magic: null, now, dockHidden: hidden });
      ctx.clearRect(0, 0, c.width, c.height);
      const behind = f.behind || hidden;
      c.style.zIndex = behind ? "1" : "3";
      if (f.draw && f.box) {
        if (orb) {
          const o = petEl.current;
          if (o) {
            o.style.zIndex = behind ? "1" : "3";
            o.style.transform = `translate3d(${f.box.x}px, ${f.box.y}px, 0)`;
            o.style.width = o.style.height = `${f.box.w}px`;
          }
        } else {
          ctx.imageSmoothingEnabled = false;
          drawPet(ctx, d.spec, f.draw.pose, f.draw.frame, f.draw.zoom, f.draw.x, f.draw.y, f.draw.flip);
        }
        const b = bubbleEl.current;
        if (b) {
          const bw = b.offsetWidth;
          const x = Math.min(Math.max(4, f.box.x + f.box.w / 2 - bw / 2), DEMO_W - bw - 4);
          b.style.transform = `translate3d(${x}px, ${Math.max(4, f.box.y - b.offsetHeight - 6)}px, 0)`;
        }
      }
      if (!reduced && visible) raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(frame);
    });
    io.observe(c);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [spec, reach, orb]);

  const { dock, window: win } = demoWorld(reach);
  const at = (r: Rect) => ({ left: r.x, top: r.y, width: r.w, height: r.h });
  return (
    <div className="plab-demo" aria-hidden="true">
      {win ? <div className="plab-demo-window" style={at(win)} /> : null}
      <div ref={dockEl} className="plab-demo-dock" style={at(dock)}>
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
      <canvas ref={canvas} className="plab-demo-canvas" />
      {orb ? <img ref={petEl} className="plab-demo-orb" src={HERO_URL} alt="" draggable={false} /> : null}
      {bubble ? (
        <div ref={bubbleEl} key={bubble} className="plab-demo-bubble">
          {bubble}
        </div>
      ) : null}
    </div>
  );
};
