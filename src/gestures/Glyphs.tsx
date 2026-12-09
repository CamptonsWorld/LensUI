// Line-drawn hands for each camera gesture (Settings › Lens Mobile and the gestures setup).
import React from "react";
import { Grab, Hand, Pointer } from "lucide-react";
import type { GestureId } from "./catalog";

/** Line-drawn hands, Lucide style: 24 px, currentColor, round caps, no tile around them. */
const STROKE = 2.2;
const HAND = "M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15";
/** Lucide's hand with the index and thumb closed into a ring: the pinch. */
const PINCH = "M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v3M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34C4.8 18.5 4.5 16.4 5 14.4M10.6 10.5a3.1 3.1 0 1 1-6.2 0a3.1 3.1 0 1 1 6.2 0";
/** A small hand (Lucide's, scaled) with the stroke kept at the same weight. */
const Small: React.FC<{ d: string; x: number; y: number; s?: number }> = ({ d, x, y, s = 0.66 }) => (
  <path d={d} transform={`translate(${x} ${y}) scale(${s})`} strokeWidth={STROKE / s} />
);
const GLYPHS: Partial<Record<GestureId, React.ReactNode>> = {
  swipe_left: (
    <>
      <Small d={HAND} x={8} y={4} />
      <path d="M6 12H1.5M3.8 9.7 1.5 12l2.3 2.3" />
    </>
  ),
  swipe_right: (
    <>
      <Small d={HAND} x={0} y={4} />
      <path d="M17.5 12h5M20.2 9.7l2.3 2.3-2.3 2.3" />
    </>
  ),
  swipe_up: (
    <>
      <Small d={HAND} x={4} y={8.5} />
      <path d="M12 6.5V1.5M9.7 3.8 12 1.5l2.3 2.3" />
    </>
  ),
  swipe_down: (
    <>
      <Small d={HAND} x={4} y={0} />
      <path d="M12 17.5v5M9.7 20.2l2.3 2.3 2.3-2.3" />
    </>
  ),
  pinch: <path d={PINCH} />,
  grab: (
    <>
      <Small d={PINCH} x={0} y={4} s={0.68} />
      <path d="M20 3v18M17.7 5.3 20 3l2.3 2.3M17.7 18.7 20 21l2.3-2.3" />
    </>
  ),
};
export const GestureGlyph: React.FC<{ id: GestureId; size?: number }> = ({ id, size = 22 }) => {
  if (id === "wake") return <Hand size={size} strokeWidth={STROKE} aria-hidden />;
  if (id === "point") return <Pointer size={size} strokeWidth={STROKE} aria-hidden />;
  if (id === "fist") return <Grab size={size} strokeWidth={STROKE} aria-hidden />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {GLYPHS[id]}
    </svg>
  );
};

