// Lens Music's live cover: the right column's Now playing as a big cover that drifts slowly, with a
// glow and a row of thin bars that move with the speaker level (12-12, ORION: "visualizer / live
// playing effect", "use our own method of visualizer"). Spotify's Canvas has no public API, so this
// is Lens's own: one level number from Windows' endpoint meter (music/levels.rs), no audio
// captured, for every player. docs/plans/lens-music-live.md §2.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { LEVEL_ASK_MS, VIZ_BARS, autoGain, gained, smoothLevel, vizBars } from "./soundGlow";
import { reducedMotion } from "../ui/motion";
import { usePerfTier } from "../ui/perfTier";

export const LiveCover: React.FC<{
  art: string; title: string; artist: string; album: string; playing: boolean;
  /** A click opens the song on the stage. */
  onOpen?: () => void;
}> = ({ art, title, artist, album, playing, onOpen }) => {
  const box = useRef<HTMLButtonElement>(null);
  const bars = useRef<HTMLSpanElement>(null);
  const aura = useRef<HTMLSpanElement>(null);
  // Performance › Light holds it still, as it does the Dock player's bars (music/motion.ts).
  const light = usePerfTier() === "light";
  const reduced = useMemo(() => reducedMotion(), []) || light;
  // Only on screen: the column can be hidden (Q) or scrolled away, and the window minimised.
  const [seen, setSeen] = useState(true);
  const [visible, setVisible] = useState(() => typeof document === "undefined" || document.visibilityState !== "hidden");
  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onVis);
    const el = box.current;
    const io = el && typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([e]) => setSeen(!!e?.isIntersecting)) : null;
    if (io && el) io.observe(el);
    return () => { document.removeEventListener("visibilitychange", onVis); io?.disconnect(); };
  }, []);

  const paint = (hs: number[], glow: number) => {
    const row = bars.current;
    if (row) hs.forEach((h, i) => { const b = row.children[i] as HTMLElement | undefined; if (b) b.style.transform = `scaleY(${h.toFixed(3)})`; });
    const a = aura.current;
    if (a) { a.style.opacity = (0.35 + 0.55 * glow).toFixed(3); a.style.transform = `scale(${(0.92 + 0.16 * glow).toFixed(3)})`; }
  };

  const active = playing && !reduced && seen && visible;
  useEffect(() => {
    if (!active) {
      paint(vizBars(0, 0, { playing, reduced }), playing ? 0.4 : 0);
      return;
    }
    let raf = 0, raw = 0, level = 0, max = 0, asked = 0, inflight = false;
    let last = performance.now();
    const frame = (t: number) => {
      if (!inflight && t - asked >= LEVEL_ASK_MS) {
        inflight = true;
        asked = t;
        invoke<number>("music_glow_level")
          .then((v) => (raw = typeof v === "number" ? v : 0))
          .catch(() => (raw = 0))
          .finally(() => (inflight = false));
      }
      const dt = t - last;
      last = t;
      max = autoGain(max, raw, dt);
      level = smoothLevel(level, gained(raw, max), dt);
      paint(vizBars(level, t, { playing: true, reduced: false }), level);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [active, playing, reduced]);

  return (
    <button ref={box} type="button" data-weight="light" className="lm-live" data-playing={playing && !reduced ? "" : undefined}
      aria-label={`${title}${artist ? ` by ${artist}` : ""}: open on the stage`} onClick={onOpen}>
      <span className="lm-live-aura" ref={aura} aria-hidden />
      <span className="lm-live-frame" aria-hidden>
        <img className="lm-live-art" src={art} alt="" />
      </span>
      <span className="lm-live-scrim" aria-hidden />
      <span className="lm-live-bars" ref={bars} aria-hidden>
        {Array.from({ length: VIZ_BARS }, (_, i) => <i key={i} />)}
      </span>
      <span className="lm-live-text">
        <span className="lm-live-name">{title}</span>
        <span className="lm-live-sub">{[artist, album].filter(Boolean).join(" – ")}</span>
      </span>
    </button>
  );
};
