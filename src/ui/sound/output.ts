// One shared sound output for Lens's own UI sounds (docs/SAFETY_PROTOCOL.md, segment 4).
//
// Every AudioContext opens a Windows audio stream that stays open until it is closed. Lens used to
// make one on the first earcon and keep it for the life of the page, and Quit then destroyed the
// page with the stream still running: a click in the speakers, and a Bluetooth headset kept busy.
// Here the context is made on the first sound only, suspended (its stream closed) shortly after
// the last sound ends, and faded out and closed when Lens quits or the page goes away.

// Failures in here are ignored on purpose (quiet): a sound that cannot play, or a context that is
// already gone, must never stop Quit or show an error.
import { quiet } from "../oops";

/** How long after the last sound the output is suspended. */
export const IDLE_SUSPEND_MS = 1500;
/** The fade before the output closes, well inside Quit's 150 ms fade. */
export const CLOSE_FADE_MS = 60;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let closed = false;

/** The shared context and its master gain, made on first use; null when audio is unavailable or closed. */
export function output(): { ctx: AudioContext; master: GainNode } | null {
  if (closed) return null;
  try {
    const AC = (globalThis as unknown as { AudioContext?: typeof AudioContext }).AudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume().catch(quiet);
    return master ? { ctx, master } : null;
  } catch {
    return null;
  }
}

/** Call after scheduling a sound that ends in `ms`: the output is suspended once it is quiet. */
export function releaseAfter(ms: number): void {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (ctx && ctx.state === "running") void ctx.suspend().catch(quiet);
  }, ms + IDLE_SUSPEND_MS);
}

/** Fades the output to silence and closes it. Safe to call more than once. */
export function closeAudio(): Promise<void> {
  closed = true;
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = null;
  const c = ctx;
  const g = master;
  ctx = null;
  master = null;
  if (!c) return Promise.resolve();
  try {
    if (g && c.state === "running") {
      const t = c.currentTime;
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + CLOSE_FADE_MS / 1000);
    }
  } catch {
    /* closing anyway */
  }
  return new Promise((done) => {
    setTimeout(() => {
      void c.close().catch(quiet).finally(() => done());
    }, c.state === "running" ? CLOSE_FADE_MS : 0);
  });
}

/** Pauses every audio and video element on the page after a short volume ramp. */
export function quietMedia(doc: Document = document): void {
  const media = Array.from(doc.querySelectorAll("audio, video")) as HTMLMediaElement[];
  for (const m of media) {
    if (m.paused || m.muted) {
      continue;
    }
    const start = m.volume;
    const steps = 4;
    for (let i = 1; i <= steps; i++) {
      setTimeout(() => {
        try {
          if (i === steps) m.pause();
          else m.volume = start * (1 - i / steps);
        } catch {
          /* element gone */
        }
      }, (CLOSE_FADE_MS / steps) * i);
    }
  }
}

/** Everything a page does with sound when Lens quits or the page goes away. */
export function silencePage(): void {
  void closeAudio();
  quietMedia();
  try {
    globalThis.speechSynthesis?.cancel();
  } catch {
    /* no speech */
  }
}

/** For tests: forget the closed state. */
export function resetForTests(): void {
  closed = false;
  ctx = null;
  master = null;
}
