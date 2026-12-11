// A real Lens window inside setup (docs/plans/startup-lab.md › Real demos). Setup's demos are the
// real surfaces (the Dock, the Top Bar, Lens Browser, Lens Music, Backdrop Lab) built on a pretend
// backend into /setup-live/ (tools/setup-live/build.mjs), so what you see is what Lens does. The
// frame is drawn at a real screen size and scaled to fit. Setup sends the config it will save
// ({lens:"config"}) and your own app icons ({lens:"icons"}); what a demo would change for real comes
// back as {lens:"act"} and is only written at Finish. Nothing in a frame reaches the PC.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LensConfig } from "../types/lens";
import "./LiveFrame.css";

export const LIVE_BASE = "/setup-live/";

interface Props {
  /** Page under /setup-live/, e.g. "dock.html?quiet=1". */
  src: string;
  title: string;
  /** The config the frame shows (sent whole; the frame merges it over its own). */
  config?: Partial<LensConfig> | Record<string, unknown>;
  /** App path (any case) → icon data URL, for the person's own pinned apps. */
  icons?: Record<string, string>;
  /** The frame's own size in CSS pixels (a real window or screen); it is scaled to the box. */
  width: number;
  height: number;
  /** "width": scale to the box's width and take the matching height. "cover": fill the box.
   *  "fill": the window takes the box's own shape at `zoom` (no margins; it lays itself out). */
  fit?: "width" | "cover" | "contain" | "fill";
  /** For fit "fill": how big the window is drawn (0.8 = a bit smaller than real, still readable). */
  zoom?: number;
  /** Can be pointed at and clicked (hover lift, menus). Off: a picture that still moves. */
  interactive?: boolean;
  className?: string;
  onAct?: (cmd: string, args: Record<string, unknown>) => void;
  /** What the frame asked its window to do: "close", "hide", "min", "max". */
  onWindow?: (action: string) => void;
  /** A message the frame's page keeps current (sent once ready, then on every change), so a choice
   *  made beside it changes the frame in place instead of loading a new page. */
  live?: Record<string, unknown>;
  /** Called once the demo has painted and faded in. */
  onShown?: () => void;
}

export const LiveFrame: React.FC<Props> = ({ src, title, config, icons, width, height, fit = "width", zoom = 0.82, interactive = false, className = "", onAct, onWindow, live, onShown }) => {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState(false);
  const acts = useRef({ onAct, onWindow, onShown });
  acts.current = { onAct, onWindow, onShown };
  useEffect(() => {
    if (shown) acts.current.onShown?.();
  }, [shown]);

  // Size and scale go to the box as CSS variables (LiveFrame.css), measured as the box resizes.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      // Layout size, not the drawn one: a box that is growing in (a transform) still fits its window.
      const r = { width: el.offsetWidth, height: el.offsetHeight };
      if (fit === "fill") {
        // The window is as big as the box at this zoom, so it fills it edge to edge.
        el.style.setProperty("--lf-w", `${Math.round(r.width / zoom)}px`);
        el.style.setProperty("--lf-h", `${Math.round(r.height / zoom)}px`);
        el.style.setProperty("--lf-scale", String(zoom));
        el.style.setProperty("--lf-x", "0px");
        el.style.setProperty("--lf-y", "0px");
        return;
      }
      const scale = fit === "width" ? r.width / width : fit === "cover" ? Math.max(r.width / width, r.height / height) : Math.min(r.width / width, r.height / height);
      const set = (k: string, v: string) => el.style.setProperty(k, v);
      set("--lf-w", `${width}px`);
      set("--lf-h", `${height}px`);
      set("--lf-scale", String(scale));
      set("--lf-x", fit === "width" ? "0px" : `${(r.width - width * scale) / 2}px`);
      set("--lf-y", fit === "width" ? "0px" : `${(r.height - height * scale) / 2}px`);
      if (fit === "width") set("--lf-box-h", `${height * scale}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height, fit, zoom]);

  // A new page loads (src changed): wait for it to say it painted again.
  useEffect(() => {
    setReady(false);
    setShown(false);
  }, [src]);

  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      const m = e.data;
      if (!m || typeof m !== "object") return;
      if (m.lens === "win" && m.a === "ready") setReady(true);
      else if (m.lens === "act" && typeof m.cmd === "string") acts.current.onAct?.(m.cmd, m.args ?? {});
      else if (m.lens === "win" && typeof m.a === "string" && ["close", "hide", "min"].includes(m.a)) acts.current.onWindow?.(m.a);
    };
    addEventListener("message", on);
    return () => removeEventListener("message", on);
  }, []);

  const send = (m: unknown) => {
    try {
      frame.current?.contentWindow?.postMessage(m, location.origin);
    } catch {
      /* frame gone */
    }
  };
  useEffect(() => {
    if (ready && icons) send({ lens: "icons", map: icons });
  }, [ready, icons]);
  const liveKey = live ? JSON.stringify(live) : "";
  useEffect(() => {
    if (ready && live) send(live);
  }, [ready, liveKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ready) return;
    if (config) send({ lens: "config", patch: config });
    // A surface still mounting hasn't subscribed to config changes yet: say it once more, then show
    // it, so it never flashes the pretend backend's own look first.
    const t = window.setTimeout(() => {
      if (config) send({ lens: "config", patch: config });
      setShown(true);
    }, 350);
    return () => window.clearTimeout(t);
  }, [ready, config]);

  return (
    <div
      ref={box}
      className={`live-frame is-fit-${fit} ${interactive ? "is-interactive" : ""} ${shown ? "is-shown" : ""} ${className}`}
      data-live-frame={src.split(/[.?]/)[0]}
      data-live-shown={shown || undefined}
    >
      <iframe ref={frame} src={LIVE_BASE + src} title={title} tabIndex={interactive ? 0 : -1} aria-hidden={interactive ? undefined : true} />
    </div>
  );
};
