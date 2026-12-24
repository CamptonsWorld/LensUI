// Lens Buddy: how the drawing is going, in a window that has one on show. The view tells it once a
// second; the studio's settings show it, and one line of it goes in Lens's log.

export interface Drawing {
  /** What the graphics card is called, or "" where it won't say and where the processor draws. */
  card: string;
  byProcessor: boolean;
  /** How long one picture takes, in ms. Null while, and where, a graphics card doesn't say. */
  ms: number | null;
  /** How many were drawn in the last second. */
  fps: number;
  /** How large they are, in pixels. */
  width: number;
  height: number;
  /** 1 is as fine as the screen. */
  sharp: number;
  /** How long the graphics driver took over its shaders, and then over the round body, in ms. 0 where it hasn't, or doesn't have to. */
  readyMs: number;
  roundMs: number;
}

let now: Drawing | null = null;
const listeners = new Set<() => void>();

export const drawing = {
  now: (): Drawing | null => now,
  tell(next: Drawing | null): void {
    now = next;
    for (const hear of [...listeners]) hear();
  },
  subscribe: (hear: () => void): (() => void) => {
    listeners.add(hear);
    return () => listeners.delete(hear);
  },
};

const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;

/** The line for the log. For whoever looks into a PC where it is slow or warm. */
export function drawingLog(where: string, d: Drawing): string {
  const by = d.byProcessor ? "the processor" : d.card || "the graphics card";
  const took = d.ms === null ? "" : ` in ${d.ms.toFixed(1)} ms`;
  const ready = d.readyMs ? ` Shaders ready after ${seconds(d.readyMs)}${d.roundMs ? `, the round body ${seconds(d.roundMs)} later` : ""}.` : "";
  return `Lens Buddy, ${where}: drawn by ${by}${took}, ${Math.round(d.fps)} a second, ${d.width} x ${d.height}, sharpness ${d.sharp}.${ready}`;
}
