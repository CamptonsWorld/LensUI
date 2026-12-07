/**
 * One speaker level for every interactive wallpaper that moves with the music. It reuses the
 * Now Playing scene's `music_level` command: one number from Windows' endpoint meter, nothing is
 * captured or stored, and it answers 0 unless Settings › Music allows audio-reactive scenes.
 * The poll only runs while at least one wallpaper with "Move to the music" on is drawing frames:
 * when the runner pauses (covered, fullscreen, battery, Calm) `stepMusic` stops being called and
 * the poll stops itself within half a second, then restarts on the next frame.
 */
let users = 0;
let timer = 0;
let raw = 0;
let level = 0;
let beat = 0;
let avg = 0;
let lastStep = 0;

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

function stopPoll() {
  if (timer) window.clearInterval(timer);
  timer = 0;
  raw = 0;
}

function poll() {
  // Nobody has drawn a frame for half a second: the wallpaper is paused, so stop asking.
  if (now() - lastStep > 500) {
    stopPoll();
    return;
  }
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
  lastStep = now();
  if (users === 1 && typeof window !== "undefined" && !timer) timer = window.setInterval(poll, 66);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    users--;
    if (users <= 0) {
      users = 0;
      stopPoll();
    }
  };
}

/** Advance the smoothed level and the beat detector by `dt` seconds. */
export function stepMusic(dt: number): { level: number; beat: number } {
  lastStep = now();
  if (users > 0 && !timer && typeof window !== "undefined") timer = window.setInterval(poll, 66);
  level += (raw - level) * Math.min(1, dt * (raw > level ? 14 : 3));
  avg += (raw - avg) * Math.min(1, dt * 0.8);
  // A beat is a jump well above the running average; it decays over about a third of a second.
  if (raw > avg * 1.35 + 0.06 && beat < 0.4) beat = 1;
  beat = Math.max(0, beat - dt * 3);
  return { level, beat };
}

/** For tests: whether the level poll is running. */
export function musicPolling(): boolean {
  return timer !== 0;
}
