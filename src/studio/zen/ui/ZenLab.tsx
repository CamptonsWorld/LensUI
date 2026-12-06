// Lens Studio › 3D scenes: pick a Zen scene, shape it with a few controls, play it on the desktop.
// Shares Backdrop Lab's layout and controls (lab.css). Plan: docs/plans/zen-creator.md.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ClipboardCopy, ClipboardPaste, Monitor, Pause, Play, Shuffle, Undo2 } from "lucide-react";
import { Button } from "../../../ui";
import { oops, quiet } from "../../../ui/oops";
import { LabSlider, Section, Segmented, Toggle } from "../../backdrop/ui/controls";
import "../../backdrop/ui/lab.css";
import "./zen.css";
import { vars } from "../../backdrop/ui/vars";
import { DEFAULT_ZEN_PRESET, ZEN_PRESETS, zenPresetById } from "../engine/presets";
import { decodeScene, encodeScene, normaliseScene, PARTICLE_KINDS, type ParticleKind, type ZenScene } from "../engine/spec";
import { shuffle, timeOf, TIMES, withIslandCount, withTime, withTreeAmount, type TimeOfDay } from "../engine/edit";
import type { ZenRenderer } from "../engine/renderer";
import { restoreZen, setLiveZen } from "../apply";
import { SpacePanels } from "./SpacePanels";

/** The Space scene sits in the list beside the island scenes but has its own stage. */
const SPACE_ID = "space";

const STORE = "lens.zen.current";
const PARTICLE_LABEL: Record<ParticleKind, string> = { none: "None", fireflies: "Fireflies", petals: "Petals", snow: "Snow", dust: "Dust" };

function loadCurrent(): { scene: ZenScene; base: string } {
  try {
    const raw = localStorage.getItem(STORE);
    const saved = raw ? (JSON.parse(raw) as { code: string; base: string }) : null;
    const s = saved ? decodeScene(saved.code) : null;
    if (s && saved) return { scene: s, base: saved.base };
  } catch {
    /* private window or blocked storage: start from the default scene */
  }
  return { scene: zenPresetById(DEFAULT_ZEN_PRESET)!.scene, base: DEFAULT_ZEN_PRESET };
}

const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Still pictures of the built-in scenes, made once with one shared renderer. */
function useThumbs(): Record<string, string> {
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    const c = document.createElement("canvas");
    const c2 = document.createElement("canvas");
    import("../engine/renderer")
      .then(({ ZenRenderer }) => {
        const r = new ZenRenderer(c, { quality: "low", preserve: true });
        r.resize(240, 135, 1);
        const out: Record<string, string> = {};
        for (const p of ZEN_PRESETS) {
          if (cancelled) break;
          r.setScene(p.scene);
          r.render(6);
          out[p.id] = c.toDataURL("image/jpeg", 0.85);
        }
        r.dispose();
        if (!cancelled) setThumbs(out);
        return import("../space/renderer").then(({ SpaceRenderer }) => {
          if (cancelled) return;
          const sr = new SpaceRenderer(c2, { quality: "low", preserve: true });
          sr.resize(480, 270, 1);
          return sr.ready.then(() => {
            sr.render(40);
            const url = c2.toDataURL("image/jpeg", 0.85);
            sr.dispose();
            if (!cancelled) setThumbs((t) => ({ ...t, [SPACE_ID]: url }));
          });
        });
      })
      // No WebGL: the tiles keep their sky gradient.
      .catch(quiet);
    return () => {
      cancelled = true;
    };
  }, []);
  return thumbs;
}

export const ZenLab: React.FC<{ windowControls: React.ReactNode }> = ({ windowControls }) => {
  const first = useRef(loadCurrent()).current;
  const [s, setS] = useState<ZenScene>(first.scene);
  const [baseId, setBaseId] = useState(first.base);
  const base = zenPresetById(baseId)?.scene ?? s;
  const [trees, setTrees] = useState(1);
  const [paused, setPaused] = useState(reduced());
  const [advanced, setAdvanced] = useState(false);
  const [open, setOpen] = useState({ sky: true, land: true, air: true });
  const flip = (k: keyof typeof open) => setOpen((o) => ({ ...o, [k]: !o[k] }));
  const [toast, setToast] = useState<{ id: number; text: string; undo?: () => void } | null>(null);
  const [noGl, setNoGl] = useState(false);
  const thumbs = useThumbs();
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<ZenRenderer | null>(null);
  const view = useRef({ yaw: 0, pitch: 0, zoom: 1 });
  const time = useRef(6);
  const space = baseId === SPACE_ID;
  const pausedRef = useRef(paused);
  // The island stage rests while the Space stage is showing.
  pausedRef.current = paused || space;
  const history = useRef<ZenScene[]>([]);

  const say = useCallback((text: string, undo?: () => void) => setToast({ id: Date.now(), text, undo }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 6000 : 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const change = useCallback((next: ZenScene, remember = true) => {
    setS((prev) => {
      if (remember) history.current = [...history.current.slice(-29), prev];
      return normaliseScene(next);
    });
  }, []);

  // Keep the scene for next time.
  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ code: encodeScene(s), base: baseId }));
    } catch {
      /* storage can be blocked; the Studio still works */
    }
  }, [s, baseId]);

  // The live stage: its own 30 fps loop, stopped while paused, hidden or unmounted.
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let disposed = false;
    let raf = 0;
    let last = 0;
    const fit = () => {
      const r = renderer.current;
      if (!r) return;
      r.resize(c.clientWidth, c.clientHeight, Math.min(1.5, devicePixelRatio || 1));
      r.render(time.current);
    };
    const ro = new ResizeObserver(fit);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (pausedRef.current || document.hidden || now - last < 1000 / 30 - 2) return;
      const dt = last ? Math.min(1 / 15, (now - last) / 1000) : 0;
      last = now;
      time.current += dt;
      const v = view.current;
      renderer.current?.setView(v.yaw, v.pitch, v.zoom);
      renderer.current?.render(time.current);
    };
    import("../engine/renderer")
      .then(({ ZenRenderer }) => {
        if (disposed) return;
        renderer.current = new ZenRenderer(c, { quality: "balanced" });
        renderer.current.setScene(s);
        fit();
        ro.observe(c);
        raf = requestAnimationFrame(loop);
      })
      .catch(() => setNoGl(true));
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.current?.dispose();
      renderer.current = null;
    };
    // Built once; scene changes go through setScene below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    renderer.current?.setScene(s);
    renderer.current?.render(time.current);
  }, [s]);

  // Look around: drag to turn, scroll to move closer, double-click to go back.
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const redraw = () => {
    const v = view.current;
    renderer.current?.setView(v.yaw, v.pitch, v.zoom);
    if (pausedRef.current) renderer.current?.render(time.current);
  };
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      view.current.zoom = Math.max(0.4, Math.min(2.2, view.current.zoom * (e.deltaY > 0 ? 1.08 : 0.92)));
      redraw();
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => c.removeEventListener("wheel", onWheel);
  }, []);

  const pickPreset = (id: string) => {
    const p = zenPresetById(id);
    if (!p) return;
    setBaseId(id);
    setTrees(1);
    view.current = { yaw: 0, pitch: 0, zoom: 1 };
    change(p.scene);
  };

  const undo = () => {
    const prev = history.current.pop();
    if (prev) setS(prev);
  };

  const live = async () => {
    try {
      const prev = await setLiveZen(s);
      say("Playing on your desktop", () => restoreZen(prev).catch(oops("put your wallpaper back")));
    } catch (e) {
      oops("set the wallpaper")(e);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(s, null, 2));
      say("Scene copied. Paste it anywhere to share it.");
    } catch {
      say("Couldn't reach the clipboard");
    }
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const next = decodeScene(text);
      if (!next) return say("That isn't a Lens scene. Copy a scene file and try again.");
      setBaseId("");
      change(next);
      say(`${next.name} is ready`);
    } catch {
      say("Couldn't reach the clipboard");
    }
  };

  const time4: TimeOfDay = timeOf(s);
  const main = s.islands[0];

  return (
    <div className="bd-lab zen-lab">
      <header className="bd-top" data-tauri-drag-region>
        <div className="bd-title" data-tauri-drag-region>
          <span className="bd-crumb">Lens Studio</span>
          <span className="bd-crumb-sep">›</span>
          <b>3D scenes</b>
        </div>
        <div className="zen-spacer" data-tauri-drag-region />
        <div className="bd-actions">
          <button data-weight="medium" type="button" className="bd-icon-btn" aria-label="Undo" disabled={!history.current.length} onClick={undo}>
            <Undo2 size={14} aria-hidden />
          </button>
          {!space && (
            <>
              <Button size="sm" className="bd-b" onClick={() => change(shuffle(s))}>
                <Shuffle size={13} aria-hidden /> Shuffle
              </Button>
              <Button size="sm" className="bd-b" onClick={copy}>
                <ClipboardCopy size={13} aria-hidden /> Copy scene
              </Button>
              <Button size="sm" className="bd-b" onClick={paste}>
                <ClipboardPaste size={13} aria-hidden /> Paste scene
              </Button>
            </>
          )}
          {windowControls}
        </div>
      </header>

      <aside className="bd-left" aria-label="Scenes">
        <div className="bd-list" role="listbox" aria-label="Scenes">
          <div className="bd-grid zen-grid">
            {ZEN_PRESETS.map((p) => (
              <button data-weight="light" key={p.id} type="button" role="option" aria-selected={baseId === p.id} className="bd-tile" onClick={() => pickPreset(p.id)}>
                {thumbs[p.id] ? <img className="bd-thumb" src={thumbs[p.id]} alt="" /> : <span className="bd-thumb zen-thumb-wait zen-v-sky" ref={vars({ "--zen-sky": `linear-gradient(${p.scene.sky.top}, ${p.scene.sky.horizon})` })} />}
                <span>{p.name}</span>
              </button>
            ))}
            <button data-weight="light" type="button" role="option" aria-selected={space} className="bd-tile" onClick={() => setBaseId(SPACE_ID)}>
              {thumbs[SPACE_ID] ? <img className="bd-thumb" src={thumbs[SPACE_ID]} alt="" /> : <span className="bd-thumb zen-thumb-wait zen-space-thumb" />}
              <span>Space</span>
            </button>
          </div>
          <p className="zen-note">Want your own? Ask any AI to write a scene, then press Paste scene.</p>
        </div>
      </aside>

      {space && <SpacePanels paused={paused} onPause={() => setPaused((p) => !p)} say={say} />}
      <main className="bd-stage" hidden={space}>
        <div className="bd-stage-inner fill zen-stage">
          <canvas
            ref={vars({ "--zen-sky": `linear-gradient(${s.sky.top}, ${s.sky.horizon} 62%, ${s.sky.bottom})` }, canvas)}
            className="zen-canvas zen-v-sky"
            aria-label={`${s.name}, a 3D scene. Drag to look around, scroll to move closer, double-click to go back.`}
            onPointerDown={(e) => {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, y: e.clientY, yaw: view.current.yaw, pitch: view.current.pitch };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              view.current.yaw = d.yaw - (e.clientX - d.x) * 0.006;
              view.current.pitch = Math.max(-0.35, Math.min(0.6, d.pitch + (e.clientY - d.y) * 0.003));
              redraw();
            }}
            onPointerUp={() => (drag.current = null)}
            onDoubleClick={() => {
              view.current = { yaw: 0, pitch: 0, zoom: 1 };
              redraw();
            }}
          />
          {noGl && (
            <div className="bd-warn" role="status">
              This PC can't draw 3D scenes. Gradients still work.
            </div>
          )}
        </div>
        <div className="bd-stage-bar">
          <button data-weight="medium" type="button" className="bd-icon-btn" aria-label={paused ? "Play scene" : "Pause scene"} onClick={() => setPaused((p) => !p)}>
            {paused ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />}
          </button>
          <span className="bd-mode-name">{s.name}</span>
          <div className="bd-stage-actions">
            <Button size="sm" variant="primary" className="bd-b" onClick={live}>
              <Monitor size={13} aria-hidden /> Set as live wallpaper
            </Button>
          </div>
        </div>
      </main>

      <aside className="bd-right" aria-label="Scene controls" hidden={space}>
        <div className="bd-right-head">
          <Segmented label="Controls" small value={advanced ? "adv" : "basic"} options={[{ id: "basic", label: "Basic" }, { id: "adv", label: "Advanced" }]} onChange={(v) => setAdvanced(v === "adv")} />
        </div>
        <div className="zen-controls">
          <div className="bd-field-label">Time of day</div>
          <Segmented label="Time of day" value={time4} options={TIMES} onChange={(t) => change(withTime(s, t))} />
          <LabSlider label="Islands" value={s.islands.length} min={1} max={8} step={1} defaultValue={base.islands.length} onChange={(v) => change(withIslandCount(s, v), false)} />
          <LabSlider
            label="Trees"
            value={trees}
            min={0}
            max={2}
            step={0.1}
            defaultValue={1}
            onChange={(v) => {
              setTrees(v);
              change(withTreeAmount(s, base, v), false);
            }}
          />
          <LabSlider label="Clouds" value={s.clouds.count} min={0} max={40} step={1} defaultValue={base.clouds.count} onChange={(v) => change({ ...s, clouds: { ...s.clouds, count: v } }, false)} />
          <LabSlider label="Motion" value={s.motion.speed} min={0} max={2} step={0.05} defaultValue={base.motion.speed} onChange={(v) => change({ ...s, motion: { ...s.motion, speed: v } }, false)} />
          <LabSlider label="Camera turn" value={s.camera.orbit} min={-1} max={1} step={0.05} defaultValue={base.camera.orbit} onChange={(v) => change({ ...s, camera: { ...s.camera, orbit: v } }, false)} />
        </div>
        {advanced && main && (
          <>
            <Section id="zen-sky" title="Sky" open={open.sky} onToggle={() => flip("sky")}>
              <div className="zen-colours">
                {(["top", "horizon", "bottom"] as const).map((k) => (
                  <label key={k} className="zen-colour">
                    <input type="color" value={s.sky[k]} onChange={(e) => change({ ...s, sky: { ...s.sky, [k]: e.target.value } }, false)} />
                    {k === "top" ? "Top" : k === "horizon" ? "Horizon" : "Below"}
                  </label>
                ))}
              </div>
              <LabSlider label="Haze" value={s.fog} min={0} max={1} step={0.05} defaultValue={base.fog} onChange={(v) => change({ ...s, fog: v }, false)} />
              <LabSlider label="Stars" value={s.sky.stars} min={0} max={1} step={0.05} defaultValue={base.sky.stars} onChange={(v) => change({ ...s, sky: { ...s.sky, stars: v } }, false)} />
            </Section>
            <Section id="zen-land" title="Islands" open={open.land} onToggle={() => flip("land")}>
              <div className="zen-colours">
                {(["grass", "rock"] as const).map((k) => (
                  <label key={k} className="zen-colour">
                    <input type="color" value={main[k]} onChange={(e) => change({ ...s, islands: s.islands.map((i) => ({ ...i, [k]: e.target.value })) }, false)} />
                    {k === "grass" ? "Grass" : "Rock"}
                  </label>
                ))}
                <label className="zen-colour">
                  <input type="color" value={main.trees.color} onChange={(e) => change({ ...s, islands: s.islands.map((i) => ({ ...i, trees: { ...i.trees, color: e.target.value } })) }, false)} />
                  Leaves
                </label>
              </div>
              <Segmented
                label="Trees"
                small
                value={main.trees.style}
                options={[
                  { id: "pine", label: "Pine" },
                  { id: "round", label: "Round" },
                  { id: "blossom", label: "Blossom" },
                  { id: "palm", label: "Palm" },
                ]}
                onChange={(v) => change({ ...s, islands: s.islands.map((i) => ({ ...i, trees: { ...i.trees, style: v } })) })}
              />
              <LabSlider label="Snow" value={main.snow} min={0} max={1} step={0.05} defaultValue={0} onChange={(v) => change({ ...s, islands: s.islands.map((i) => ({ ...i, snow: v })) }, false)} />
              <Toggle label="Waterfall" checked={main.waterfall} onChange={(v) => change({ ...s, islands: s.islands.map((i, n) => (n === 0 ? { ...i, waterfall: v } : i)) })} />
              <Toggle label="Pond" checked={main.pond} onChange={(v) => change({ ...s, islands: s.islands.map((i, n) => (n === 0 ? { ...i, pond: v } : i)) })} />
            </Section>
            <Section id="zen-air" title="In the air" open={open.air} onToggle={() => flip("air")}>
              <select
                className="bd-select"
                aria-label="In the air"
                value={s.particles.kind}
                onChange={(e) => {
                  const kind = e.target.value as ParticleKind;
                  change({ ...s, particles: { ...s.particles, kind, count: kind === "none" ? 0 : s.particles.count || 60 } });
                }}
              >
                {PARTICLE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {PARTICLE_LABEL[k]}
                  </option>
                ))}
              </select>
              <Toggle label="Sea below" checked={s.sea.visible} onChange={(v) => change({ ...s, sea: { ...s.sea, visible: v } })} />
            </Section>
          </>
        )}
      </aside>

      {toast && (
        <div className="bd-toast" role="status" key={toast.id}>
          {toast.text}
          {toast.undo && (
            <Button
              size="sm"
              className="bd-b"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
            >
              Undo
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
