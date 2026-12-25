// How loud Lens's voice is, told ahead of time: when a part of a line begins, Lens Core sends a
// number for each `step` milliseconds of it (src-tauri/src/voice/say.rs). What moves with the voice
// (the light in a talk, Lens Buddy's mouth) reads where it is by its own clock.

export interface Loudness {
  /** Milliseconds from one number to the next. */
  step: number;
  /** 0 (silent) to 100 (as loud as this voice gets). */
  levels: readonly number[];
}

/** How loud it is `ms` after it was told, 0…1, or null once that part is over. */
export function loudAt({ step, levels }: Loudness, ms: number): number | null {
  const at = ms / step;
  if (!(at >= 0) || at >= levels.length) return null;
  const i = Math.floor(at), k = at - i;
  const mixed = levels[i] * (1 - k) + (levels[i + 1] ?? 0) * k;
  return Math.min(1, Math.max(0, mixed / 100));
}
