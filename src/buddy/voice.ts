// Lens Buddy: reacting to a voice. The Buddy doesn't hear words. It gets one number at a time, how
// loud the room is, and turns the rise and fall of it into small reactions: it leans in when you speak
// softly, its eyes widen when you are loud, and it nods when you finish a phrase.
//
// The rules for anything that listens (CAMPTON_PHILOSOPHY §7.4) hold here by construction:
//   - only loudness reaches this file, as a number in dBFS. No audio is kept, stored or sent;
//   - the person turns it on, in the Buddy's own window, and a microphone chip shows while it is on;
//   - nothing here can click, type, approve or run anything. It only moves a face.
import { quiet } from "../ui/oops";
import type { WhyOff } from "./sense";
import { clamp, smooth } from "./spring";
import { noDelta, type PoseDelta } from "./types";

/** The quietest level the Buddy bothers with, in dBFS. */
export const SILENCE_DB = -90;

/** Turns loudness samples into a reaction. Keep one per listening session; it learns the room's hush. */
export class VoiceReactor {
  /** The room's own noise, in dBFS: followed down quickly and up slowly. */
  private floor = -62;
  /** The level a moment ago, for spotting a sudden sound. */
  private recent = -62;
  private talking = 0;
  private quiet = 0;
  private sinceNod = 9;
  private jolt = 0;

  /** `db` is the loudness now in dBFS (0 is full scale), `dt` the seconds since the last sample. */
  sample(db: number, dt: number): PoseDelta {
    const level = clamp(Number.isFinite(db) ? db : SILENCE_DB, SILENCE_DB, 0);
    const step = Number.isFinite(dt) ? clamp(dt, 0, 0.25) : 0;

    // The hush of the room: drop to a new quiet at once, drift up only over several seconds, so a
    // whole sentence stays above it.
    this.floor += (level - this.floor) * (1 - Math.exp(-step / (level < this.floor ? 0.25 : 8)));
    this.floor = clamp(this.floor, -74, -38);

    const above = level - this.floor;
    const speaking = smooth(6, 18, above);
    const loud = speaking * smooth(-32, -14, level);
    const soft = speaking * (1 - loud);

    // A sudden sound (a clap, a laugh) makes it start, then it fades in under half a second.
    this.jolt *= Math.exp(-step / 0.4);
    if (level > -30 && level - this.recent > 12) this.jolt = Math.max(this.jolt, clamp((level - this.recent - 9) / 20, 0, 1));
    this.recent += (level - this.recent) * (1 - Math.exp(-step / 0.3));

    // A nod when a phrase ends: at least half a second of speech, then a quarter second of quiet.
    this.sinceNod += step;
    if (speaking > 0.3) {
      this.talking += step;
      this.quiet = 0;
    } else {
      this.quiet += step;
      if (this.quiet >= 0.25) {
        if (this.talking >= 0.5) this.sinceNod = 0;
        this.talking = 0;
      }
    }
    const nod = Math.sin(Math.PI * clamp(this.sinceNod / 0.6, 0, 1));

    const d = noDelta();
    const startle = Math.max(loud, this.jolt);
    d.lean = 0.06 * soft - 0.05 * startle;
    d.roll = 0.11 * soft;
    d.pitch = 0.06 * loud - 0.12 * nod;
    d.lift = 0.03 * this.jolt;
    d.wide = 0.3 * startle;
    d.squint = 0.2 * soft;
    d.glow = 0.25 * speaking;
    d.energy = 0.5 * speaking;
    return d;
  }
}

/** Root mean square of a block of samples (−1…1) as dBFS. */
export function loudness(samples: ArrayLike<number>): number {
  const n = samples.length;
  if (!n) return SILENCE_DB;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += samples[i] * samples[i];
  const rms = Math.sqrt(sum / n);
  return rms > 0 ? Math.max(SILENCE_DB, 20 * Math.log10(rms)) : SILENCE_DB;
}

/** With a `WhyOff`, it is off and Lens ended it, or wouldn't let it start. */
export type MicStatus = "off" | "starting" | "listening" | "denied" | "unavailable" | WhyOff;

/** A microphone that only ever answers "how loud is it now?". */
export interface Mic {
  /** Loudness now, in dBFS. */
  level(): number;
  stop(): void;
}

/** Why a microphone couldn't be opened, in the two ways the Buddy tells apart. */
export class MicError extends Error {
  constructor(readonly status: "denied" | "unavailable") {
    super(status);
  }
}

/**
 * Opens the microphone and measures loudness. The sound goes into an analyser and nowhere else: it is
 * never recorded, played back or connected to an output. Rejects with a MicError.
 */
export async function openMic(): Promise<Mic> {
  const media = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
  const Ctx = typeof window !== "undefined" ? window.AudioContext : undefined;
  if (!media?.getUserMedia || !Ctx) throw new MicError("unavailable");
  let stream: MediaStream;
  try {
    stream = await media.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    const name = (e as { name?: string } | null)?.name;
    throw new MicError(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable");
  }
  let ctx: AudioContext;
  try {
    ctx = new Ctx();
  } catch {
    for (const t of stream.getTracks()) t.stop();
    throw new MicError("unavailable");
  }
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0;
  source.connect(analyser);
  const block = new Float32Array(analyser.fftSize);
  return {
    level() {
      analyser.getFloatTimeDomainData(block);
      return loudness(block);
    },
    stop() {
      source.disconnect();
      for (const t of stream.getTracks()) t.stop();
      // Closing twice rejects; there is nothing to do about it and nothing the person needs to know.
      void ctx.close().catch(quiet);
    },
  };
}
