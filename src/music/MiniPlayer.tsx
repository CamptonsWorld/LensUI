// Mini player for the Dock or the Top Bar (mount snippet in docs/MUSIC.md). Three faces in one pill
// that never changes size:
//  - At rest: artwork, the scrolling title, a small visualizer (or the app's name), play/pause, next,
//    with the song's progress along the bottom.
//  - Pointed at (or focused): the title crossfades into a control strip: Previous, Like, volume down /
//    the level / volume up in notches, Settings and Hide.
//  - Hidden: Hide folds the pill to a small note in the same spot. It stays folded across songs,
//    restarts and windows (miniPrefs.folded) until the note is clicked, the Dock's right-click menu
//    says "Show the music player", or Settings › Music shows it again.
//  - Settings: Dock or Top Bar, which end of the Dock, visualizer, app name, all of Settings › Music.
// Scroll on it to change the volume. Click the artwork to open Lens Music.
import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import {
  ArrowLeft, ArrowLeftRight, AudioLines, Heart, Pause, PanelBottom, PanelTop, Play, Settings2, SkipBack, SkipForward, SlidersHorizontal, Tag, Volume1, Volume2, EyeOff, Music2,
} from "lucide-react";
import { music, useNowPlaying } from "./api";
import { formatTime, miniState, type NowPlaying as NP } from "./model";
import { placeholderArt } from "./art";
import { isLiked, toggleLike, useLikes } from "./localLikes";
import { saveMiniPrefs, useMiniPrefs } from "./miniPrefs";
import { oops, quiet } from "../ui/oops";
import { reducedMotion } from "../ui/motion/tokens";
import { usePerfTier } from "../ui/perfTier";
import { musicMotion } from "./motion";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "./music.css";
import "./miniDock.css";

interface Props {
  /** "dock" draws a compact pill; "topbar" a slimmer single line. */
  variant?: "dock" | "topbar";
  onOpen?: () => void;
  fixed?: { now: NP; position: number };
  /** Gallery: draw the pointed-at state, or the settings face. */
  hover?: boolean;
  face?: "settings" | "folded";
  /** On a left or right Dock: a narrow column (cover, play, next) that opens the whole pill beside
   *  it when pointed at or focused, so a side Dock keeps every control without being widened. */
  vertical?: boolean;
  /** Set by the Dock when room is tight (src/dock/miniFit.ts): "short" keeps the cover, play and
   *  next; "key" is one small key that opens Lens Music. Neither changes the saved settings. */
  fit?: "short" | "key";
  /** The Dock it sits on is auto-hidden. Its window stays shown (the page still counts as
   *  visible), so the visualizer is told here and stops asking for the sound level. */
  offscreen?: boolean;
}

/** How often the visualizer asks for the sound level, at most. */
const LEVEL_MS = 120;

export const MiniPlayer: React.FC<Props> = ({ variant = "dock", onOpen, fixed, hover, face, vertical = false, fit, offscreen = false }) => {
  const live = useNowPlaying(2);
  const now = fixed?.now ?? live.now;
  const position = fixed?.position ?? live.position;
  const likes = useLikes();
  const prefs = useMiniPrefs();
  const [volume, setVolume] = useState<number | null>(fixed ? 62 : null);
  const [volShown, setVolShown] = useState(false);
  const [settings, setSettings] = useState(face === "settings");
  const volTimer = useRef<number | undefined>(undefined);
  const volRef = useRef<number | null>(null);
  volRef.current = volume;
  const stepRef = useRef(prefs.step);
  stepRef.current = prefs.step;
  const rootRef = useRef<HTMLDivElement>(null);
  const vizRef = useRef<HTMLSpanElement>(null);
  // How much it moves: by Performance tier, and whether this is the main display's Dock or Top Bar
  // (src/music/motion.ts). Every display's Dock runs its own copy of the player.
  const [windowLabel] = useState(() => {
    try {
      return getCurrentWindow().label ?? ""; // a test stub may have no label
    } catch {
      return ""; // not in a Lens window (gallery, tests): the main one
    }
  });
  const motion = musicMotion(usePerfTier(), windowLabel);

  // One notch up or down, from the wheel or the − / + keys. The level is read when a run of notches
  // begins: the keyboard, Quick settings or another screen's Dock may have changed it since.
  const readVolume = () => invoke<[number, boolean]>("get_volume_cmd").then(([v]) => v);
  const lastNotch = useRef(-Infinity);
  const waiting = useRef<number | null>(null);
  const nudge = (dir: 1 | -1) => {
    const apply = (base: number, notches: number) => {
      const v = Math.max(0, Math.min(100, Math.round(base + notches * stepRef.current)));
      volRef.current = v; // a second notch may come before the next draw
      setVolume(v);
      setVolShown(true);
      window.clearTimeout(volTimer.current);
      volTimer.current = window.setTimeout(() => setVolShown(false), 1200);
      if (!fixed) invoke("set_volume_cmd", { level: v }).catch(quiet); // the next notch tries again
    };
    const now = performance.now();
    const running = now - lastNotch.current < 1200;
    lastNotch.current = now;
    if (waiting.current !== null) {
      waiting.current += dir; // still reading: this notch goes with the first
      return;
    }
    if (volRef.current !== null && (running || fixed)) return apply(volRef.current, dir);
    waiting.current = dir;
    readVolume()
      .then((v) => apply(v, waiting.current ?? dir))
      .catch(quiet)
      .finally(() => (waiting.current = null));
  };
  const nudgeRef = useRef(nudge);
  nudgeRef.current = nudge;

  // Scroll to change the volume. A non-passive listener, so the page under the bar doesn't scroll.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || fixed) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      nudgeRef.current(e.deltaY < 0 ? 1 : -1);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });
  useEffect(() => () => window.clearTimeout(volTimer.current), []);
  // Know the level before the first notch, so the meter shows it on hover; read again at each hover.
  const refreshVolume = () => {
    if (!fixed && performance.now() - lastNotch.current > 1200) readVolume().then(setVolume).catch(quiet);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(refreshVolume, [fixed]);

  const playing = now?.status === "playing";
  // The visualizer follows the real sound level (the same one the Dock's music card glows with).
  // One timer, about 8 times a second, only while playing and the window is shown; the bars glide
  // between readings with a CSS transition, so there is no per-frame loop. It holds still whenever
  // Lens's motion setting (or Windows' animation effects) says reduce, and follows that live.
  const [still, setStill] = useState(() => reducedMotion());
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const sync = () => setStill(reducedMotion());
    const mo = new MutationObserver(sync);
    mo.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
    mq?.addEventListener?.("change", sync);
    return () => {
      mo.disconnect();
      mq?.removeEventListener?.("change", sync);
    };
  }, []);
  useEffect(() => {
    const bars = vizRef.current;
    if (!bars || offscreen || !prefs.visualizer || !playing || fixed || still || !motion.visualizer) return;
    let timer = 0;
    let inflight = false;
    let tick = 0;
    const paint = (level: number) => {
      const kids = bars.children;
      for (let i = 0; i < kids.length; i++) {
        const wobble = 0.55 + 0.45 * Math.sin(tick * 0.9 + i * 1.7);
        (kids[i] as HTMLElement).style.transform = `scaleY(${Math.max(0.18, Math.min(1, level * 1.6 * wobble + 0.12))})`;
      }
    };
    const step = () => {
      if (inflight) return;
      inflight = true;
      tick++;
      invoke<number>("music_glow_level")
        .then((v) => paint(typeof v === "number" ? v : 0))
        .catch(() => paint(0)) // no level (Music off, no session): the bars rest
        .finally(() => (inflight = false));
    };
    const start = () => {
      window.clearInterval(timer);
      timer = document.visibilityState === "visible" ? window.setInterval(step, LEVEL_MS) : 0;
    };
    start();
    document.addEventListener("visibilitychange", start);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", start);
      paint(0);
    };
  }, [prefs.visualizer, playing, fixed, still, motion.visualizer, offscreen]);

  // `position` is already live; freeze it so miniState doesn't extrapolate twice.
  const s = miniState(now ? { ...now, positionMs: position, updatedMs: 0 } : null, Date.now());
  if (!now || !s.visible) return null;
  if (fit === "key" && !prefs.folded && face === undefined) {
    // No room for the pill on this Dock: one key in its spot that opens Lens Music.
    return (
      <button type="button" data-weight="medium" className={`lm-mini-folded lm-mini-folded-${variant} is-fit${playing ? " is-on" : ""}${prefs.side === "start" ? " is-start" : ""}`}
        aria-label={`Open Lens Music. Now playing: ${s.label}`} onClick={onOpen}>
        <Music2 size={15} strokeWidth={2.4} aria-hidden />
      </button>
    );
  }
  if (face === "folded" || (prefs.folded && face !== "settings" && !hover)) {
    // Folded: one small key in the same spot, so the way back is where the player was.
    return (
      <button type="button" data-weight="medium" className={`lm-mini-folded lm-mini-folded-${variant}${playing ? " is-on" : ""}${prefs.side === "start" ? " is-start" : ""}`}
        aria-label={`Show the music player. Now playing: ${s.label}`}
        onClick={() => saveMiniPrefs({ folded: false })}>
        <Music2 size={variant === "topbar" ? 13 : 15} strokeWidth={2.4} aria-hidden />
      </button>
    );
  }
  const art = now.artwork || placeholderArt(now.trackKey || now.title, 96);
  const liked = isLiked(likes, now.title, now.artist);
  const where = variant;
  const move = (to: "dock" | "topbar" | "off") => {
    if (fixed) return;
    music.config().then((c) => music.setConfig({ ...c, miniPlayer: to })).catch(oops("move the mini player"));
  };
  const openSettings = () => {
    if (fixed) return;
    invoke("open_surface", { label: "settings" }).then(() => emit("lens://settings-tab", "music")).catch(oops("open Settings"));
  };
  const lvl = volume ?? 0;
  const side = variant === "dock" && vertical;
  // The song's progress and the volume level, read by the CSS (progress line, meter).
  const vars = { "--lm-pct": `${s.progress * 100}%`, "--lm-vol-k": String(lvl / 100) } as React.CSSProperties;
  const pill = (
    <div ref={side ? undefined : rootRef}
      className={`lm-mini lm-mini-${variant}${hover ? " is-hover" : ""}${volShown ? " is-vol" : ""}${settings ? " is-settings" : ""}${prefs.side === "start" ? " is-start" : ""}${fit === "short" ? " is-short" : ""}`}
      role="group" aria-label={`Now playing: ${s.label}. Scroll to change the volume.`}
      style={vars}
      onMouseEnter={refreshVolume}
      onMouseLeave={() => face !== "settings" && setSettings(false)}>
      <button type="button" data-weight="medium" className="lm-mini-open" onClick={onOpen} aria-label="Open Lens Music">
        <img className="lm-mini-art" src={art} alt="" />
      </button>

      {/* One slot, four faces: the title (rest), the control strip (pointed at), the settings, the volume. */}
      <span className="lm-mini-slot">
        <span className="lm-mini-rest">
          {/* A new song remounts the title (key), so a title that scrolls once scrolls again. */}
          <span key={s.label} className={`lm-mini-label ${s.marquee ? `lm-marquee${motion.marqueeLoops ? "" : " is-once"}` : ""}`}>
            <span>{s.label}</span>
            {s.marquee && <span aria-hidden>{s.label}</span>}
          </span>
          {prefs.visualizer && (
            <span ref={vizRef} className={`lm-mini-viz${playing ? " is-on" : ""}`} aria-hidden><i /><i /><i /><i /></span>
          )}
          {prefs.showSource && variant === "dock" && <span className="lm-mini-source">{s.source}</span>}
        </span>

        <span className="lm-mini-more" role="toolbar" aria-label="Song controls">
          <button type="button" data-weight="medium" className="lm-mini-key" aria-label="Previous song" disabled={!now.controls.prev} onClick={() => music.control("prev")}><SkipBack size={13} fill="currentColor" /></button>
          <button type="button" data-weight="medium" className={`lm-mini-key${liked ? " is-on" : ""}`} aria-label={liked ? "Unlike" : "Like"} aria-pressed={liked}
            onClick={() => toggleLike({ title: now.title, artist: now.artist, source: now.sourceLabel })}><Heart size={13} fill={liked ? "currentColor" : "none"} /></button>
          <span className="lm-mini-vol-group" role="group" aria-label="Volume">
            <button type="button" data-weight="medium" className="lm-mini-key" aria-label="Volume down" onClick={() => nudge(-1)}><Volume1 size={13} /></button>
            <span className="lm-mini-meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={lvl} aria-label={`Volume ${lvl}%`}><i /></span>
            <button type="button" data-weight="medium" className="lm-mini-key" aria-label="Volume up" onClick={() => nudge(1)}><Volume2 size={13} /></button>
          </span>
          <button type="button" data-weight="medium" className="lm-mini-key" aria-label="Mini player settings" aria-pressed={settings} onClick={() => setSettings(true)}><Settings2 size={13} /></button>
          <button type="button" data-weight="medium" className="lm-mini-key" aria-label="Hide the music player" onClick={() => saveMiniPrefs({ folded: true })}><EyeOff size={13} /></button>
        </span>

        <span className="lm-mini-set" role="toolbar" aria-label="Mini player settings">
          <button type="button" data-weight="medium" className="lm-mini-key" aria-label="Back" onClick={() => setSettings(false)}><ArrowLeft size={13} /></button>
          <button type="button" data-weight="medium" className="lm-mini-key" aria-label={where === "dock" ? "Move to the Top Bar" : "Move to the Dock"} onClick={() => move(where === "dock" ? "topbar" : "dock")}>
            {where === "dock" ? <PanelTop size={13} /> : <PanelBottom size={13} />}
          </button>
          {variant === "dock" && (
            <button type="button" data-weight="medium" className="lm-mini-key" aria-label={prefs.side === "end" ? "Move to the Dock's left end" : "Move to the Dock's right end"} onClick={() => saveMiniPrefs({ side: prefs.side === "end" ? "start" : "end" })}><ArrowLeftRight size={13} /></button>
          )}
          <button type="button" data-weight="medium" className="lm-mini-key" aria-label="Visualizer" aria-pressed={prefs.visualizer} onClick={() => saveMiniPrefs({ visualizer: !prefs.visualizer })}><AudioLines size={13} /></button>
          {variant === "dock" && (
            <button type="button" data-weight="medium" className="lm-mini-key" aria-label="App name" aria-pressed={prefs.showSource} onClick={() => saveMiniPrefs({ showSource: !prefs.showSource })}><Tag size={13} /></button>
          )}
          <button type="button" data-weight="medium" className="lm-mini-key" aria-label="All Lens Music settings" onClick={openSettings}><SlidersHorizontal size={13} /></button>
        </span>

        <span className="lm-mini-vol" aria-live="polite">{volume !== null ? `${volume}%` : ""}</span>
      </span>

      <button type="button" data-weight="heavy" className="lm-mini-key lm-mini-play" aria-label={s.icon === "pause" ? "Pause" : "Play"} disabled={!s.canToggle} onClick={() => music.control("play_pause")}>
        {s.icon === "pause" ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
      </button>
      <button type="button" data-weight="medium" className="lm-mini-key" aria-label="Next song" disabled={!now.controls.next} onClick={() => music.control("next")}>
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
  if (!side) return pill;
  // Side Dock: the column holds the three keys used most; the whole pill opens beside it.
  return (
    <div ref={rootRef} className={`lm-mini-col${hover || face === "settings" ? " is-open" : ""}${prefs.side === "start" ? " is-start" : ""}`}
      role="group" aria-label={`Now playing: ${s.label}. Point at it for every control.`}
      style={vars}>
      <button type="button" data-weight="medium" className="lm-mini-open" onClick={onOpen} aria-label="Open Lens Music">
        <img className="lm-mini-art" src={art} alt="" />
      </button>
      <span className="lm-mini-col-progress" aria-hidden />
      <button type="button" data-weight="heavy" className="lm-mini-key lm-mini-play" aria-label={s.icon === "pause" ? "Pause" : "Play"} disabled={!s.canToggle} onClick={() => music.control("play_pause")}>
        {s.icon === "pause" ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
      </button>
      <button type="button" data-weight="medium" className="lm-mini-key" aria-label="Next song" disabled={!now.controls.next} onClick={() => music.control("next")}>
        <SkipForward size={13} fill="currentColor" />
      </button>
      <div className="lm-mini-flyout">{pill}</div>
    </div>
  );
};

export default MiniPlayer;
