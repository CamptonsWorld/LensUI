// Lens Studio › 3D scenes › Space: the galaxy scene's stage and its few controls, laid out like the
// island scenes beside it (lab.css). Plan: docs/plans/particle-galaxy.md.
import React, { useEffect, useRef, useState } from "react";
import { Monitor, Pause, Play } from "lucide-react";
import { Button } from "../../../ui";
import { oops } from "../../../ui/oops";
import { LabSlider, Toggle } from "../../backdrop/ui/controls";
import { restoreZen, setLiveSpace } from "../apply";
import type { SpaceRenderer } from "../space/renderer";

const STORE = "lens.space.current";
type Opts = { motion: number; meteors: number; glow: number; stars: boolean };
const DEFAULTS: Opts = { motion: 1, meteors: 1, glow: 1, stars: true };

function load(): Opts {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<Opts>;
      return {
        motion: Number(saved.motion ?? DEFAULTS.motion),
        meteors: Number(saved.meteors ?? DEFAULTS.meteors),
        glow: Number(saved.glow ?? DEFAULTS.glow),
        stars: saved.stars !== false,
      };
    }
  } catch {
    /* private window or blocked storage: start from the defaults */
  }
  return DEFAULTS;
}

export const SpacePanels: React.FC<{
  paused: boolean;
  onPause: () => void;
  say: (text: string, undo?: () => void) => void;
}> = ({ paused, onPause, say }) => {
  const [o, setO] = useState<Opts>(load);
  const [noGl, setNoGl] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<SpaceRenderer | null>(null);
  const view = useRef({ yaw: 0, pitch: 0, zoom: 1 });
  const time = useRef(3);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const drag = useRef<{
    x: number;
    y: number;
    yaw: number;
    pitch: number;
  } | null>(null);
  const opts = (x: Opts) => ({
    motion: x.motion,
    meteors: x.meteors,
    bloom: 0.3 * x.glow,
    stars: x.stars ? 1 : 0,
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(o));
    } catch {
      /* storage can be blocked; the Studio still works */
    }
    renderer.current?.setOptions(opts(o));
    renderer.current?.render(time.current);
  }, [o]);

  // The live stage: its own 30 fps loop, stopped while paused, hidden or unmounted.
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let disposed = false;
    let raf = 0;
    let last = 0;
    const fit = () => {
      renderer.current?.resize(c.clientWidth, c.clientHeight, Math.min(1.5, devicePixelRatio || 1));
      renderer.current?.render(time.current);
    };
    const ro = new ResizeObserver(fit);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (pausedRef.current || document.hidden || now - last < 1000 / 30 - 2) return;
      const dt = last ? Math.min(1 / 15, (now - last) / 1000) : 0;
      last = now;
      time.current += dt;
      renderer.current?.render(time.current);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = view.current;
      v.zoom = Math.max(0.8, Math.min(1.6, v.zoom * (e.deltaY > 0 ? 0.94 : 1.06)));
      renderer.current?.setView(v.yaw, v.pitch, v.zoom);
      if (pausedRef.current) renderer.current?.render(time.current);
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    import("../space/renderer")
      .then(({ SpaceRenderer }) => {
        if (disposed) return;
        const r = new SpaceRenderer(c, { quality: "balanced" });
        renderer.current = r;
        r.setOptions(opts(o));
        return r.ready.then(() => {
          if (disposed) return;
          fit();
          ro.observe(c);
          raf = requestAnimationFrame(loop);
        });
      })
      .catch(() => setNoGl(true));
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      c.removeEventListener("wheel", onWheel);
      renderer.current?.dispose();
      renderer.current = null;
    };
    // Built once; option changes go through setOptions above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const look = (yaw: number, pitch: number) => {
    const v = view.current;
    v.yaw = Math.max(-1, Math.min(1, yaw));
    v.pitch = Math.max(-1, Math.min(1, pitch));
    renderer.current?.setView(v.yaw, v.pitch, v.zoom);
    if (pausedRef.current) renderer.current?.render(time.current);
  };

  const live = async () => {
    try {
      const prev = await setLiveSpace({
        motion: o.motion,
        meteors: o.meteors,
        glow: o.glow,
        stars: o.stars,
      });
      say("Playing on your desktop", () => restoreZen(prev).catch(oops("put your wallpaper back")));
    } catch (e) {
      oops("set the wallpaper")(e);
    }
  };

  return (
    <>
      <main className="bd-stage">
        <div className="bd-stage-inner fill zen-stage">
          <canvas
            ref={canvas}
            className="zen-canvas zen-space-canvas"
            aria-label="Space, a 3D scene. Drag to look around, scroll to move closer, double-click to go back."
            onPointerDown={(e) => {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              drag.current = {
                x: e.clientX,
                y: e.clientY,
                yaw: view.current.yaw,
                pitch: view.current.pitch,
              };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (d) look(d.yaw - (e.clientX - d.x) * 0.006, d.pitch + (e.clientY - d.y) * 0.008);
            }}
            onPointerUp={() => (drag.current = null)}
            onDoubleClick={() => {
              view.current.zoom = 1;
              look(0, 0);
            }}
          />
          {noGl && (
            <div className="bd-warn" role="status">
              This PC can't draw 3D scenes. Gradients still work.
            </div>
          )}
        </div>
        <div className="bd-stage-bar">
          <button data-weight="medium" type="button" className="bd-icon-btn" aria-label={paused ? "Play scene" : "Pause scene"} onClick={onPause}>
            {paused ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />}
          </button>
          <span className="bd-mode-name">Space</span>
          <div className="bd-stage-actions">
            <Button size="sm" variant="primary" className="bd-b" onClick={live}>
              <Monitor size={13} aria-hidden /> Set as live wallpaper
            </Button>
          </div>
        </div>
      </main>

      <aside className="bd-right" aria-label="Scene controls">
        <div className="zen-controls">
          <LabSlider label="Motion" value={o.motion} min={0} max={2} step={0.05} defaultValue={DEFAULTS.motion} onChange={(v) => setO({ ...o, motion: v })} />
          <LabSlider
            label="Meteors"
            value={o.meteors}
            min={0}
            max={2}
            step={0.5}
            defaultValue={DEFAULTS.meteors}
            onChange={(v) => setO({ ...o, meteors: v })}
          />
          <LabSlider label="Glow" value={o.glow} min={0} max={2} step={0.05} defaultValue={DEFAULTS.glow} onChange={(v) => setO({ ...o, glow: v })} />
          <Toggle label="Twinkle" checked={o.stars} onChange={(v) => setO({ ...o, stars: v })} />
        </div>
      </aside>
    </>
  );
};
