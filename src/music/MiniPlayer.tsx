// Mini player for the Dock or the Top Bar (mount snippet in docs/MUSIC.md). At rest: artwork,
// the scrolling title, the app it plays in, play/pause and next, with the song's progress along the
// bottom. Pointed at (or focused): the app name crossfades into Previous and Like, so more commands
// appear without the pill changing size. Scroll on it to change the volume. Click the artwork or
// title to open Lens Music.
import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Heart, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { music, useNowPlaying } from "./api";
import { formatTime, miniState, type NowPlaying as NP } from "./model";
import { placeholderArt } from "./art";
import { isLiked, toggleLike, useLikes } from "./localLikes";
import { quiet } from "../ui/oops";
import "./music.css";

interface Props {
  /** "dock" draws a compact pill; "topbar" a slimmer single line. */
  variant?: "dock" | "topbar";
  onOpen?: () => void;
  fixed?: { now: NP; position: number };
  /** Gallery: draw the pointed-at state. */
  hover?: boolean;
}

/** One wheel notch changes the volume by this many points. */
const WHEEL_STEP = 4;

export const MiniPlayer: React.FC<Props> = ({ variant = "dock", onOpen, fixed, hover }) => {
  const live = useNowPlaying(2);
  const now = fixed?.now ?? live.now;
  const position = fixed?.position ?? live.position;
  const likes = useLikes();
  const [volume, setVolume] = useState<number | null>(null);
  const [volShown, setVolShown] = useState(false);
  const volTimer = useRef<number | undefined>(undefined);
  const volRef = useRef<number | null>(null);
  volRef.current = volume;
  const rootRef = useRef<HTMLDivElement>(null);

  // Scroll to change the volume. A non-passive listener, so the page under the bar doesn't scroll.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || fixed) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const apply = (base: number) => {
        const v = Math.max(0, Math.min(100, Math.round(base + (e.deltaY < 0 ? WHEEL_STEP : -WHEEL_STEP))));
        setVolume(v);
        setVolShown(true);
        window.clearTimeout(volTimer.current);
        volTimer.current = window.setTimeout(() => setVolShown(false), 1200);
        invoke("set_volume_cmd", { level: v }).catch(quiet); // the next notch tries again
      };
      if (volRef.current !== null) apply(volRef.current);
      else invoke<{ volume: number }>("get_quick_state_cmd").then((q) => apply(q.volume)).catch(quiet);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });
  useEffect(() => () => window.clearTimeout(volTimer.current), []);

  // `position` is already live; freeze it so miniState doesn't extrapolate twice.
  const s = miniState(now ? { ...now, positionMs: position, updatedMs: 0 } : null, Date.now());
  if (!now || !s.visible) return null;
  const art = now.artwork || placeholderArt(now.trackKey || now.title, 96);
  const liked = isLiked(likes, now.title, now.artist);
  return (
    <div ref={rootRef} className={`lm-mini lm-mini-${variant}${hover ? " is-hover" : ""}${volShown ? " is-vol" : ""}`} role="group"
      aria-label={`Now playing: ${s.label}. Scroll to change the volume.`} style={{ ["--lm-pct" as string]: `${s.progress * 100}%` }}>
      <button type="button" data-weight="medium" className="lm-mini-open" onClick={onOpen} aria-label="Open Lens Music">
        <img className="lm-mini-art" src={art} alt="" />
        <span className={`lm-mini-label ${s.marquee ? "lm-marquee" : ""}`}>
          <span>{s.label}</span>
          {s.marquee && <span aria-hidden>{s.label}</span>}
        </span>
      </button>
      {/* One slot, three faces: the app name at rest, Previous + Like when pointed at, the volume while scrolling. */}
      <span className="lm-mini-slot">
        {variant === "dock" && <span className="lm-mini-source">{s.source}</span>}
        <span className="lm-mini-more">
          <button type="button" data-weight="medium" className="lm-mini-btn" aria-label="Previous song" disabled={!now.controls.prev} onClick={() => music.control("prev")}>
            <SkipBack size={14} fill="currentColor" />
          </button>
          <button type="button" data-weight="medium" className={`lm-mini-btn${liked ? " is-on" : ""}`} aria-label={liked ? "Unlike" : "Like"} aria-pressed={liked}
            onClick={() => toggleLike({ title: now.title, artist: now.artist, source: now.sourceLabel })}>
            <Heart size={14} fill={liked ? "currentColor" : "none"} />
          </button>
        </span>
        <span className="lm-mini-vol" aria-live="polite">{volume !== null ? `${volume}%` : ""}</span>
      </span>
      <button type="button" data-weight="heavy" className="lm-mini-btn lm-mini-play" aria-label={s.icon === "pause" ? "Pause" : "Play"} disabled={!s.canToggle} onClick={() => music.control("play_pause")}>
        {s.icon === "pause" ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
      </button>
      <button type="button" data-weight="medium" className="lm-mini-btn" aria-label="Next song" disabled={!now.controls.next} onClick={() => music.control("next")}>
        <SkipForward size={14} fill="currentColor" />
      </button>
      <span className="lm-mini-progress" aria-hidden />
      <div className="lm-mini-scrub" aria-hidden={!now.controls.seek}>
        <input type="range" min={0} max={Math.max(1, now.durationMs)} value={Math.min(position, now.durationMs)} disabled={!now.controls.seek}
          aria-label={`Seek, ${formatTime(position)} of ${formatTime(now.durationMs)}`}
          onChange={(e) => music.control("seek", Number(e.target.value))} />
      </div>
    </div>
  );
};

export default MiniPlayer;
