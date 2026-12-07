/**
 * One speaker level for every interactive wallpaper that moves with the music. It reuses the
 * Now Playing scene's `music_level` command: one number from Windows' endpoint meter, nothing is
 * captured or stored, and it answers 0 unless Settings › Music allows audio-reactive scenes.
 * The poll only runs while at least one visible wallpaper has "Move to the music" on.
 */
let users = 0;
let timer = 0;
let raw = 0;
let level = 0;
let beat = 0;
let avg = 0;

function poll() {
  const fake = (globalThis as { __lensFakeLevel?: number }).__lensFakeLevel;
  if (typeof fake === "number") {
    raw = fake;
    return;
  }
  void import("@tauri-apps/api/core")
    .then(({ invoke }) => invoke<number>("music_level"))
    .then((v) => (raw = Number(v) || 0))
    .catch(() => (raw = 0));
}

/** Starts listening; call the returned function to stop. */
export function listenToMusic(): () => void {
  users++;
  if (users === 1 && typeof window !== "undefined") timer = window.setInterval(poll, 66);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    users--;
    if (users <= 0) {
      users = 0;
      window.clearInterval(timer);
      timer = 0;
      raw = 0;
    }
  };
}

/** Advance the smoothed level and the beat detector by `dt` seconds. */
export function stepMusic(dt: number): { level: number; beat: number } {
  level += (raw - level) * Math.min(1, dt * (raw > level ? 14 : 3));
  avg += (raw - avg) * Math.min(1, dt * 0.8);
  // A beat is a jump well above the running average; it decays over about a third of a second.
  if (raw > avg * 1.35 + 0.06 && beat < 0.4) beat = 1;
  beat = Math.max(0, beat - dt * 3);
  return { level, beat };
}
