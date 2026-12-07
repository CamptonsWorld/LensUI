import React, { useEffect, useMemo, useRef } from "react";
import { useCurrentFrame } from "remotion";
import { makeFrame } from "../../../../src/playground/living/sky";
import { painterById } from "../../../../src/playground/living/themes";

// Lens's real Living Themes painter, driven frame by frame with a fast clock: the same pure code
// the wallpaper runs, so the sun, moon and lights here are exactly what Lens draws.
export const Living: React.FC<{
  painter: string;
  fromIso: string;
  toIso: string;
  frames: number;
  /** Frame (in the parent sequence) the time-lapse starts on. */
  offset?: number;
  width?: number;
  height?: number;
  latitude?: number;
  longitude?: number;
  style?: React.CSSProperties;
}> = ({ painter, fromIso, toIso, frames, offset = 0, width = 480, height = 270, latitude = 51.5, longitude = -0.13, style }) => {
  const f = useCurrentFrame() - offset;
  const ref = useRef<HTMLCanvasElement>(null);
  const p = useMemo(() => painterById(painter), [painter]);
  const state = useMemo(() => p?.init(width, height, 7), [p, width, height]);
  const px = useMemo(() => new Uint32Array(width * height), [width, height]);
  const a = new Date(fromIso).getTime();
  const b = new Date(toIso).getTime();
  const k = Math.min(1, Math.max(0, f / frames));
  const date = new Date(a + (b - a) * k);
  useEffect(() => {
    const c = ref.current;
    if (!c || !p) return;
    const fr = makeFrame({ date, latitude, longitude, t: f / 30, motion: 1, clouds: true, weather: "clear", view: { x0: 0, x1: 1 } } as Parameters<typeof makeFrame>[0]);
    p.paint(px, width, height, fr, state);
    const g = c.getContext("2d")!;
    g.putImageData(new ImageData(new Uint8ClampedArray(px.buffer), width, height), 0, 0);
  });
  return <canvas ref={ref} width={width} height={height} style={{ width: "100%", height: "100%", imageRendering: "pixelated", display: "block", ...style }} />;
};

export function clockAt(fromIso: string, toIso: string, frames: number, f: number, utcOffsetH: number): string {
  const a = new Date(fromIso).getTime();
  const b = new Date(toIso).getTime();
  const d = new Date(a + (b - a) * Math.min(1, Math.max(0, f / frames)) + utcOffsetH * 3600_000);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
