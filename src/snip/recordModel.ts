// Recording: the pure parts.

/** Trim bounds in seconds from what was typed: inside the recording, start before end. */
export function trimRange(start: string, end: string, lengthMs: number): { start: number; end: number } | null {
  const len = Math.max(0, lengthMs / 1000);
  const s = Math.max(0, Number(start) || 0);
  const e = Math.min(len || Infinity, Number(end) || len);
  return Number.isFinite(e) && e - s >= 0.1 ? { start: s, end: e } : null;
}

/** "02:05", or "1:02:05" past an hour. */
export function recClock(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const mm = String(Math.floor((t % 3600) / 60)).padStart(2, "0");
  const ss = String(t % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Lens has something to say about how the recording ended, beyond "Saved" and "Saving…". */
const hasNews = (message?: string) => !!message && message !== "Saved" && !message.endsWith("…");

/** What the bar says about a recording that is over. The length is what the file really holds. */
export function resultLine(st: { path?: string | null; message?: string; elapsedMs: number }, name: string): string {
  if (!st.path) return st.message || "Nothing was saved.";
  if (!hasNews(st.message)) return `Saved · ${recClock(st.elapsedMs)} · ${name}`;
  return st.elapsedMs > 0 ? `Saved ${recClock(st.elapsedMs)}. ${st.message}` : st.message!;
}

/** The recording bar's width (96-dpi px) for what it shows. */
export function barWidth(st: { recording: boolean; needsFfmpeg: boolean; message?: string } | null, trimming: boolean): number {
  if (!st) return 340;
  if (st.needsFfmpeg) return 470;
  if (st.recording) return 340;
  if (trimming) return 420;
  return hasNews(st.message) ? 700 : 470; // a sentence has to fit: the bar has no room for a tooltip
}
