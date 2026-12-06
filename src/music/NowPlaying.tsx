// Lens Now Playing: big artwork hero, synced lyrics, a queue (Spotify, when connected) or
// "Recently played in Lens", and a floating player bar — over a frosted, artwork-tinted
// background. Works with any app that publishes a Windows media session. docs/MUSIC.md.
import { PaneGrip, usePaneWidth } from "../ui/PaneGrip";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { TrafficLights } from "../components/TrafficLights";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Bookmark, Copy, Disc3, Expand, History, Heart, Languages, ListMusic, Maximize2, Minimize2, Moon, Mic2, Pause, Play, Repeat, Repeat1,
  Shuffle, SkipBack, SkipForward, Speaker, Volume2,
} from "lucide-react";
import { ProposalApproval } from "../approval/LocalApproval";
import { ImmersiveView, type ImmersiveFrom, type Rect } from "./Immersive";
import type { LyricsView } from "./immersiveModel";
import { heroBackgrounds, pickTint, tintInk, tintLook } from "./tint";
import { useScopedAccent } from "../themes/useScopedAccent";
import { useLyricTranslation } from "./useTranslation";
import { music, useNowPlaying, type LyricsResult, type MusicConfig, type Played, type PlaylistItem, type Queue } from "./api";
import {
  currentLine, endTimeLabel, formatTime, heroGradient, initials, connectError, lineOpacity, lineState, queueRemaining, sourceCaps,
  splitArtists, splitTitle, hexToRgb, luminance, pickVivid, type NowPlaying as NP, type RGB,
} from "./model";
import { placeholderArt, samplePalette } from "./art";
import { LensMusicMark } from "./LensMusicMark";
import { isLiked, toggleLike, useLikes } from "./localLikes";
import "./music.css";
import { oops, quiet } from "../ui/oops";

export type NowPlayingMode = "compact" | "expanded" | "fullscreen";

/** The field Immersive's accent sits on: paper on light themes, near-black on dark. */
const IMM_FIELD_LIGHT = ["#f3f3f5", "#e4e4e8"];
const IMM_FIELD_DARK = ["#060607", "#1a1a1f"];

/** Lens's own accent (the theme's), read from the page. */
function themeAccent(): string {
  const v = typeof document !== "undefined" ? getComputedStyle(document.documentElement).getPropertyValue("--lens-accent").trim() : "";
  return v.startsWith("#") ? v : "#fafafa";
}

interface Props {
  mode?: NowPlayingMode;
  onMode?: (m: NowPlayingMode) => void;
  onClose?: () => void;
  /** The window's own buttons (the app passes them; the gallery shows the lights without them). */
  onMinimize?: () => void;
  onMaximize?: () => void;
  /** Settings › Window Buttons: the lights' style and order, as on every Lens window. */
  windowControls?: { style?: string; order?: string };
  /** Tests and the gallery can pass a fixed snapshot/position. */
  fixed?: { now: NP; position: number };
  /** Start in Immersive (the gallery; the app opens it through music_immersive_open). */
  immersive?: { from: ImmersiveFrom };
  /** Gallery: a saved translation to show, as if it had been loaded. */
  demoTranslation?: string[];
}

const SLEEP_CHOICES: { label: string; minutes: number | null; end?: boolean }[] = [
  { label: "15 minutes", minutes: 15 },
  { label: "30 minutes", minutes: 30 },
  { label: "45 minutes", minutes: 45 },
  { label: "1 hour", minutes: 60 },
  { label: "End of track", minutes: null, end: true },
  { label: "Off", minutes: null },
];

/** The window is always dark-tinted from the artwork (its text is light), so light packs
 *  use a near-black base for the gradient instead of their paper colour. */
function cssBase(): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--lens-pack-base").trim();
  const rgb = hexToRgb(v.startsWith("#") ? v : "#09090b");
  return rgb && luminance(rgb) < 0.12 ? v : "#0b0b0e";
}

export const NowPlayingView: React.FC<Props> = ({ mode: modeProp, onMode, onClose, onMinimize, onMaximize, windowControls, fixed, immersive: immersiveProp, demoTranslation }) => {
  const live = useNowPlaying(8);
  const now = fixed?.now ?? live.now;
  const position = fixed?.position ?? live.position;
  const [cfg, setCfg] = useState<MusicConfig | null>(null);
  const [mode, setMode] = useState<NowPlayingMode>(modeProp ?? "expanded");
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [palette, setPalette] = useState<{ color: RGB; weight: number }[]>([]);
  const [history, setHistory] = useState<Played[]>([]);
  const [queue, setQueue] = useState<Queue | null>(null);
  const [playlists, setPlaylists] = useState<PlaylistItem[]>([]);
  const [spotify, setSpotify] = useState(false);
  const [showLyrics, setShowLyrics] = useState(true);
  const [showQueue, setShowQueue] = useState(true);
  const [sleepOpen, setSleepOpen] = useState(false);
  const [volume, setVolume] = useState<number | null>(null);
  const [liked, setLiked] = useState(false);
  const likes = useLikes();
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [now?.trackKey]);
  // Something the person clicked didn't work (Spotify said no, the network is down): say so here.
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => setProblem(null), [now?.trackKey]);
  const rootRef = useRef<HTMLDivElement>(null);
  // This song's own lyric nudge (saved per song), on top of the global Timing offset.
  const [songOffset, setSongOffset] = useState(0);
  const [view, setView] = useState<LyricsView>("original");
  useEffect(() => {
    if (cfg?.lyricsView === "original" || cfg?.lyricsView === "translated" || cfg?.lyricsView === "both") setView(cfg.lyricsView);
  }, [cfg?.lyricsView]);
  // Immersive: what opened it and where the artwork was, so it can grow from there and return.
  const [immersive, setImmersive] = useState<{ from: ImmersiveFrom; trigger: Rect | null } | null>(immersiveProp ? { ...immersiveProp, trigger: null } : null);
  const lastArtRect = useRef<Rect | null>(null);
  const artRect = (): Rect | null => {
    const r = rootRef.current?.querySelector(".lm-art")?.getBoundingClientRect();
    return r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
  };
  useEffect(() => {
    if (fixed) return;
    const enter = (from: ImmersiveFrom) => setImmersive((cur) => cur ?? { from, trigger: from === "nowplaying" ? lastArtRect.current : null });
    // Opened before this page was listening (first build, reload): pick it up once.
    invoke<ImmersiveFrom | null>("music_immersive_pending").then((f) => f && enter(f)).catch(() => {});
    const un = listen<{ on: boolean; from: ImmersiveFrom }>("lens://music/immersive", (e) => {
      if (!e.payload?.on) return setImmersive(null);
      enter(e.payload.from);
      void invoke("music_immersive_pending").catch(() => {});
    });
    return () => {
      un.then((f) => f()).catch(() => {});
    };
  }, [fixed]);
  const openImmersive = () => {
    lastArtRect.current = artRect();
    if (fixed) return setImmersive({ from: "nowplaying", trigger: lastArtRect.current });
    invoke("music_immersive_open", { from: "nowplaying" })
      .then(() => setImmersive((cur) => cur ?? { from: "nowplaying", trigger: lastArtRect.current }))
      .catch((e) => setProblem(String(e)));
  };
  const closeImmersive = () => {
    const keep = immersive?.from === "nowplaying";
    setImmersive(null);
    if (!fixed) void invoke("music_immersive_close", { keepWindow: keep }).catch(() => {});
  };
  useEffect(() => setMode(modeProp ?? cfg?.windowStyle as NowPlayingMode ?? "expanded"), [modeProp, cfg?.windowStyle]);
  // The Dock's music card can minimise this window (DockMusicCard › Minimize).
  useEffect(() => {
    if (fixed) return;
    const un = listen<string>("lens://music/window", (e) => {
      if (e.payload === "minimize") minimizeRef.current?.();
    });
    return () => {
      un.then((f) => f()).catch(quiet); // the window is going away anyway
    };
  }, [fixed]);
  useEffect(() => {
    music.config().then(setCfg).catch(() => {});
    music.spotifyStatus().then((s) => setSpotify(s.connected)).catch(() => {});
    invoke<{ volume: number }>("get_quick_state_cmd").then((q) => setVolume(q.volume)).catch(() => {});
  }, []);

  const art = now?.artwork || (now?.hasSession ? placeholderArt(now.trackKey || now.title) : placeholderArt("lens"));
  const trackKey = now?.trackKey ?? "";
  useEffect(() => {
    let alive = true;
    samplePalette(art).then((p) => alive && setPalette(p));
    return () => {
      alive = false;
    };
  }, [art]);
  useEffect(() => {
    if (!trackKey) return;
    setLiked(false);
    music.lyrics().then(setLyrics).catch(() => setLyrics(null));
    music.history().then(setHistory).catch(() => {});
    music.lyricsOffset().then((o) => setSongOffset(o?.songMs ?? 0)).catch(() => setSongOffset(0));
  }, [trackKey]);
  const nudge = (steps: number) => {
    if (fixed) return setSongOffset((v) => Math.max(-10_000, Math.min(10_000, v + steps * 500)));
    music.lyricsNudge(steps).then((o) => setSongOffset(o.songMs)).catch((e) => setProblem(String(e)));
  };
  const resetNudge = () => {
    if (fixed) return setSongOffset(0);
    music.lyricsOffsetReset().then(() => setSongOffset(0)).catch(() => {});
  };
  const changeView = (v: LyricsView) => {
    setView(v);
    if (cfg && !fixed) music.setConfig({ ...cfg, lyricsView: v }).then(setCfg).catch(() => {});
  };
  const translation = useLyricTranslation(lyrics, !!cfg?.lyricsTranslate, cfg?.lyricsTranslateTo ?? "");
  const translated = demoTranslation ?? translation.lines;
  const caps = sourceCaps(now?.sessionId ?? "", spotify);
  // The heart shows whether this song is already in Liked Songs (it always started empty).
  const likeUri = caps.like ? queue?.current?.uri ?? null : null;
  useEffect(() => {
    if (!likeUri || fixed) return;
    let alive = true;
    music.spotifyIsSaved(likeUri).then((v) => alive && setLiked(!!v)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [likeUri, fixed]);
  useEffect(() => {
    if (!caps.queue) return setQueue(null);
    music.spotifyQueue().then(setQueue).catch(() => setQueue(null));
    music.spotifyPlaylists().then(setPlaylists).catch(() => {});
  }, [caps.queue, trackKey]);

  const changeMode = (m: NowPlayingMode) => {
    setMode(m);
    onMode?.(m);
  };
  const minimizeRef = useRef(onMinimize);
  minimizeRef.current = onMinimize;

  // ---- keyboard: Space play/pause, ←/→ seek 5 s, N/P next/prev, L lyrics, Q queue, F fullscreen,
  // F11 Immersive, [ / ] lyric timing, Esc. Immersive has its own keys.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (immersive) return;
      if ((e.target as HTMLElement)?.closest("input, textarea")) return;
      if (e.key === "F11") {
        e.preventDefault();
        return openImmersive();
      }
      if (e.key === "]") return nudge(1);
      if (e.key === "[") return nudge(-1);
      if (e.key === " ") (e.preventDefault(), music.control("play_pause"));
      else if (e.key === "ArrowRight" && now?.controls.seek) music.control("seek", position + 5000);
      else if (e.key === "ArrowLeft" && now?.controls.seek) music.control("seek", Math.max(0, position - 5000));
      else if (e.key.toLowerCase() === "n") music.control("next");
      else if (e.key.toLowerCase() === "p") music.control("prev");
      else if (e.key.toLowerCase() === "l") setShowLyrics((v) => !v);
      else if (e.key.toLowerCase() === "q") setShowQueue((v) => !v);
      else if (e.key.toLowerCase() === "f") changeMode(mode === "fullscreen" ? "expanded" : "fullscreen");
      else if (e.key === "Escape") mode === "fullscreen" ? changeMode("expanded") : onClose?.();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const base = typeof document !== "undefined" ? cssBase() : "#09090b";
  const hero = useMemo(() => heroGradient(palette, base), [palette, base]);
  // Accents from the artwork, checked for 4.5:1 on every part of the hero; the theme accent otherwise.
  const heroBgs = useMemo(() => heroBackgrounds(palette, base, pickVivid(palette)), [palette, base]);
  const tint = useMemo(() => pickTint(cfg?.artTint === false ? [] : palette, heroBgs, themeAccent()), [palette, heroBgs, cfg?.artTint]);
  // The tint feeds the accent tokens (switches, selected chips, fills, focus rings) at the theme's
  // strength, so they are contrast-checked on the hero like the rest of Lens's controls.
  const accentVars = useScopedAccent(tintLook(tint, heroBgs, "dark"), tintInk(tint));
  // The library and the queue can be sized by dragging their edges (kept on this PC).
  const [sideW, sideGrip] = usePaneWidth("music-library", 240, { min: 180, max: 380 });
  // The queue is 320 px wide when there is no library beside it (music.css), 300 px otherwise.
  const queueDefault = caps.library ? 300 : 320;
  const [queueW, queueGrip] = usePaneWidth("music-queue", queueDefault, { min: 240, max: 460 });
  const rootStyle = {
    ...(sideW !== 240 ? { ["--lm-side-w" as string]: `${sideW}px` } : {}),
    ...(queueW !== queueDefault ? { ["--lm-queue-w" as string]: `${queueW}px` } : {}),
    ["--lm-hero" as string]: hero,
    ["--lens-accent" as string]: tint.accent,
    ["--lm-on-accent" as string]: tint.onAccent,
    ...accentVars,
  } as React.CSSProperties;
  const light = typeof document !== "undefined" && document.documentElement.dataset.scheme === "light";
  // Immersive sits on its own field (paper on light themes, near-black on dark): checked against that.
  const immField = light ? IMM_FIELD_LIGHT : IMM_FIELD_DARK;
  const immTint = useMemo(() => pickTint(cfg?.artTint === false ? [] : palette, immField, themeAccent()), [palette, immField, cfg?.artTint]);
  const immAccentVars = useScopedAccent(tintLook(immTint, immField, light ? "light" : "dark"), tintInk(immTint));
  const totalOffset = (cfg?.lyricsOffsetMs ?? 0) + songOffset;
  const { main, sub } = splitTitle(now?.title ?? "", now?.album ?? "");
  const artists = splitArtists(now?.artist ?? "");
  const playing = now?.status === "playing";
  const dur = now?.durationMs ?? 0;
  // Liked in Lens (on this PC, every player), or Liked Songs on Spotify when that is connected.
  const heart = !!now && (isLiked(likes, now.title, now.artist) || liked);

  const titleBar = (
    <TitleBar now={now} onClose={onClose} onMinimize={onMinimize} onMaximize={onMaximize} controls={windowControls} />
  );
  const enableLyrics = () => {
    if (!cfg || fixed) return;
    music.setConfig({ ...cfg, lyrics: true }).then((c) => {
      setCfg(c);
      return music.lyrics().then(setLyrics);
    }).catch((e) => setProblem(String(e)));
  };

  if (immersive) {
    const n: NP = now ?? ({ hasSession: false, title: "", artist: "", album: "", status: "none", controls: {}, durationMs: 0 } as unknown as NP);
    return (
      <ImmersiveView
        now={n}
        position={position}
        art={art}
        palette={palette}
        lyrics={lyrics}
        cfg={cfg}
        offsetMs={totalOffset}
        songOffsetMs={songOffset}
        onNudge={nudge}
        translated={translated}
        view={view}
        onView={changeView}
        accent={immTint.accent}
        onAccent={immTint.onAccent}
        accentVars={immAccentVars}
        light={light}
        from={immersive.from}
        trigger={immersive.trigger}
        onClose={closeImmersive}
        frozen={!!fixed}
      />
    );
  }

  if (!now || !now.hasSession) {
    return (
      <div ref={rootRef} className={`lm-np lm-mode-${mode} lm-empty`} style={rootStyle}>
        {titleBar}
        <div className="lm-backdrop" aria-hidden><div className="lm-hero-wash" />{cfg?.dither !== false && <div className="lm-dither" />}</div>
        {cfg && !cfg.enabled && !fixed ? (
          // Music is off (the default): Lens isn't reading the media session, so it would say
          // "Nothing is playing" even while Spotify plays. Say why, and turn it on in one click.
          <div className="lm-empty-card">
            <Disc3 size={28} aria-hidden />
            <div className="lm-empty-title">Lens Music is off</div>
            <div className="lm-empty-desc">Turn it on to see and control what Spotify, Apple Music, your browser or any other player is playing. Lens only reads Windows' media controls.</div>
            <button
              type="button"
              data-weight="heavy"
              className="lens-raised is-primary lm-empty-action"
              onClick={() =>
                music
                  .setConfig({ ...cfg, enabled: true })
                  .then((c) => {
                    setCfg(c);
                    return music.now();
                  })
                  .catch((e) => setProblem(String(e)))
              }
            >
              Turn on Lens Music
            </button>
            {problem && <div className="lm-empty-desc" role="status">{problem}</div>}
          </div>
        ) : (
          <div className="lm-empty-card">
            <Disc3 size={28} aria-hidden />
            <div className="lm-empty-title">Nothing is playing</div>
            <div className="lm-empty-desc">Play something in Spotify, Apple Music, your browser or any player that shows up in Windows' media controls.</div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={rootRef} className={`lm-np lm-mode-${mode} ${showQueue ? "" : "lm-no-queue"} ${caps.library ? "" : "lm-no-side"}`} style={rootStyle} data-tint={tint.fromArt ? "art" : "theme"}>
      {titleBar}
      <div className="lm-backdrop" aria-hidden>
        <div className="lm-hero-wash" />
        {cfg?.dither !== false && <div className="lm-dither" />}
      </div>

      {mode === "expanded" && caps.library && <Sidebar now={now} history={history} playlists={playlists} spotify={caps.library} />}
      {mode === "expanded" && caps.library && <PaneGrip {...sideGrip} label="Library width" className="lm-grip-side" />}

      <main className="lm-main">
        <header className="lm-hero">
          <img className="lm-art" src={art} alt={`Artwork for ${now.title}`} />
          <div className="lm-hero-text">
            <h1 className="lm-title">{main || "Untitled"}</h1>
            {sub && <div className="lm-subtitle">{sub}</div>}
            {artists.length > 0 && (
              <div className="lm-artists">
                <span className="lm-avatars" aria-hidden>
                  {artists.slice(0, 4).map((a) => <span key={a} className="lm-avatar">{initials(a)}</span>)}
                </span>
                <span className="lm-artist-line">{artists.join(", ").replace(/, ([^,]*)$/, " & $1")}</span>
              </div>
            )}
            {lyrics?.found && (
              <div className="lm-chips">
                <span className="lm-chip"><Mic2 size={12} aria-hidden />{lyrics.synced ? "Synced lyrics" : "Lyrics"}</span>
              </div>
            )}
            <div className="lm-actions">
              <button type="button" data-weight="medium" className="lens-raised" aria-pressed={heart}
                onClick={() => {
                  const on = toggleLike({ title: now.title, artist: now.artist, source: now.sourceLabel });
                  // With Spotify's API connected the heart also saves to Liked Songs there.
                  if (likeUri) music.spotifySave(likeUri, on).then(() => (setLiked(on), setProblem(null))).catch((e) => setProblem(`Couldn't ${on ? "save this to" : "remove this from"} Liked Songs on Spotify: ${connectError(e)}`));
                }}>
                <Heart size={15} fill={heart ? "currentColor" : "none"} aria-hidden /> {heart ? "Liked" : "Like"}
              </button>
              <button type="button" data-weight="medium" className="lens-raised" onClick={() => addToShelf(now)}>
                <Bookmark size={15} aria-hidden /> Add to Shelf
              </button>
              <button type="button" data-weight="medium" className="lens-raised" onClick={() => navigator.clipboard?.writeText(songText(now)).then(() => setCopied(true)).catch(oops("copy it"))}>
                <Copy size={15} aria-hidden /> {copied ? "Copied" : "Copy song"}
              </button>
            </div>
            {caps.note && <div className="lm-note">{caps.note}</div>}
            {problem && <div className="lm-note" role="alert">{problem}</div>}
          </div>
        </header>

        {showLyrics && (
          <Lyrics result={lyrics} position={position} offset={totalOffset} canSeek={now.controls.seek} enabled={!!cfg?.lyrics} onEnable={fixed ? undefined : enableLyrics}
            songOffset={songOffset} onNudge={nudge} onResetNudge={resetNudge}
            translateOn={!!cfg?.lyricsTranslate} translation={translation} translated={translated} view={view} onView={changeView} />
        )}
      </main>

      {showQueue && mode !== "compact" && <PaneGrip {...queueGrip} edge="left" label="Queue width" className="lm-grip-queue" />}
      {showQueue && mode !== "compact" && (
        <QueuePanel now={now} position={position} queue={queue} history={history} connected={caps.queue}
          sleepOpen={sleepOpen} setSleepOpen={setSleepOpen} />
      )}

      <PlayerBar now={now} position={position} mode={mode} onMode={changeMode} volume={volume} setVolume={setVolume}
        showLyrics={showLyrics} setShowLyrics={setShowLyrics} showQueue={showQueue} setShowQueue={setShowQueue} hasQueue={caps.queue}
        onImmersive={openImmersive} />
    </div>
  );
};

function songText(n: NP): string {
  return [n.title, n.artist].filter(Boolean).join(" — ");
}

/** "Add this song to Shelf": a text item (title, artist, album, source). */
function addToShelf(n: NP) {
  const text = [n.title, n.artist && `by ${n.artist}`, n.album && `from ${n.album}`, `(${n.sourceLabel})`].filter(Boolean).join(" ");
  invoke("shelf_add", {
    item: { kind: "text", title: songText(n), text, html: null, url: null, path: null, source_app: n.sourceLabel, tags: ["music"], local_only: null },
    shelf: null,
  }).catch(() => {});
}

// ------------------------------------------------------------------------------ sidebar

const Bars: React.FC = () => (
  <span className="lm-bars" aria-label="Playing"><i /><i /><i /></span>
);

/** Library: playlists (Spotify) and what played before this song. The playing song itself lives in
 *  the hero, and the app it plays in is picked in the title bar, so neither repeats here. */
const Sidebar: React.FC<{ now: NP; history: Played[]; playlists: PlaylistItem[]; spotify: boolean }> = ({ now, history, playlists, spotify }) => {
  const recents = history.filter((h, i) => !(i === 0 && h.title === now.title)).slice(0, 8);
  return (
    <aside className="lm-side" aria-label="Library">
      <div className="lm-side-head">Library</div>
      {spotify && playlists.length > 0 && (
        <>
          <div className="lm-side-section">Playlists <span className="lm-count">{playlists.length}</span></div>
          {playlists.slice(0, 12).map((p) => (
            <div key={p.uri} className="lm-side-row">
              {p.image ? <img className="lm-side-thumb" src={p.image} alt="" /> : <span className="lm-side-thumb"><ListMusic size={14} aria-hidden /></span>}
              <span className="lm-side-text"><span className="lm-side-title">{p.name}</span><span className="lm-side-sub">Playlist · {p.count}</span></span>
            </div>
          ))}
        </>
      )}
      <div className="lm-side-section">Played before <span className="lm-count">{recents.length}</span></div>
      {recents.map((h) => (
        <div key={`${h.title}-${h.atMs}`} className="lm-side-row">
          <img className="lm-side-thumb" src={placeholderArt(h.title + h.artist, 64)} alt="" />
          <span className="lm-side-text"><span className="lm-side-title">{h.title}</span><span className="lm-side-sub">{h.artist || h.sourceLabel}</span></span>
        </div>
      ))}
      {recents.length === 0 && <div className="lm-side-empty">Songs you play on this PC show up here.</div>}
    </aside>
  );
};

/** The window's own title bar: drag it to move the window, double-click it to maximise, and the
 *  traffic lights close, minimise and zoom, as on every Lens window (DESIGN.md §3.5). With more
 *  than one app playing, the source picker sits here so it's in one place. */
const TitleBar: React.FC<{
  now: NP | null; onClose?: () => void; onMinimize?: () => void; onMaximize?: () => void; controls?: { style?: string; order?: string };
}> = ({ now, onClose, onMinimize, onMaximize, controls }) => {
  const order = controls?.order === "green-yellow-red" || controls?.order === "red-yellow-green" ? controls.order : "yellow-green-red";
  const many = !!now?.hasSession && now.sessions.length > 1;
  return (
    <div className="lm-titlebar" data-tauri-drag-region>
      <span className="lm-tb-name" data-tauri-drag-region><LensMusicMark size={18} /> Lens Music</span>
      {many ? (
        <label className="lm-tb-source">
          <span className="lm-sr">Playing from</span>
          <select className="lens-pill-input is-small" value={now!.sessionId} onChange={(e) => music.selectSession(e.target.value)}>
            {now!.sessions.map((s) => <option key={s.id} value={s.id}>{s.label}{s.playing ? " · playing" : ""}</option>)}
          </select>
        </label>
      ) : now?.hasSession ? (
        <span className="lm-tb-from" data-tauri-drag-region>Playing from {now.sourceLabel}</span>
      ) : null}
      <span className="lm-spacer" data-tauri-drag-region />
      {onClose && (
        <div className="lm-winbtns" role="group" aria-label="Window buttons">
          <TrafficLights styleVariant={controls?.style || "traffic-classic"} order={order} onClose={onClose}
            onMinimize={() => onMinimize?.()} onMaximize={() => onMaximize?.()} />
        </div>
      )}
    </div>
  );
};

// ------------------------------------------------------------------------------ lyrics

type Translation = ReturnType<typeof useLyricTranslation>;
const VIEW_LABELS: [LyricsView, string][] = [["original", "Original"], ["translated", "Translated"], ["both", "Both"]];

const Lyrics: React.FC<{
  result: LyricsResult | null; position: number; offset: number; canSeek: boolean; enabled: boolean; onEnable?: () => void;
  songOffset: number; onNudge: (steps: number) => void; onResetNudge: () => void;
  translateOn: boolean; translation: Translation; translated: string[] | null; view: LyricsView; onView: (v: LyricsView) => void;
}> = ({ result, position, offset, canSeek, enabled, onEnable, songOffset, onNudge, onResetNudge, translateOn, translation, translated, view, onView }) => {
  const box = useRef<HTMLDivElement>(null);
  const lines = result?.lines ?? [];
  const synced = !!result?.synced;
  const cur = synced ? currentLine(lines, position, offset) : -1;
  const curRef = useRef(cur);
  curRef.current = cur;
  const scrollToCurrent = (smooth: boolean) => {
    const b = box.current;
    const el = b?.querySelector<HTMLElement>(`[data-i="${Math.max(0, curRef.current)}"]`);
    if (!el || !b || !synced) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    b.scrollTo({ top: Math.max(0, el.offsetTop - b.clientHeight * 0.3), behavior: smooth && !reduced ? "smooth" : "auto" });
  };
  useEffect(() => scrollToCurrent(true), [cur, synced]);
  // The box settles after the hero and the lines lay out (fonts, artwork, a window resize): keep
  // the current line in place then too, without animating.
  useEffect(() => {
    const b = box.current;
    if (!b || !synced || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => scrollToCurrent(false));
    ro.observe(b);
    if (b.firstElementChild) ro.observe(b.firstElementChild);
    return () => ro.disconnect();
  }, [synced, result]);
  if (!enabled) {
    return (
      <div className="lm-lyrics lm-lyrics-empty">
        <div className="lm-lyrics-off">
          <span>Lyrics are off.</span>
          {onEnable && <button type="button" data-weight="medium" className="lens-raised" onClick={onEnable}><Mic2 size={15} aria-hidden /> Show lyrics</button>}
        </div>
      </div>
    );
  }
  if (!result) return <div className="lm-lyrics lm-lyrics-empty">Looking for lyrics…</div>;
  if (result.instrumental) return <div className="lm-lyrics lm-lyrics-empty">Instrumental</div>;
  if (!result.found) return <div className="lm-lyrics lm-lyrics-empty">{result.note ?? "No lyrics for this track."}</div>;
  const hasTranslation = !!translated?.some((t) => t);
  const tools = (
    <div className="lm-lyric-tools" role="toolbar" aria-label="Lyrics options">
      {synced && (
        <span className="lm-lyric-nudge" role="group" aria-label="Lyric timing for this song">
          <button type="button" data-weight="medium" className="lens-raised is-small" aria-label="Lyrics later by half a second" onClick={() => onNudge(-1)}>−0.5 s</button>
          <span className="lm-mono lm-lyric-offset" aria-live="polite">{songOffset === 0 ? "In time" : `${songOffset > 0 ? "+" : "−"}${(Math.abs(songOffset) / 1000).toFixed(1)} s`}</span>
          <button type="button" data-weight="medium" className="lens-raised is-small" aria-label="Lyrics earlier by half a second" onClick={() => onNudge(1)}>+0.5 s</button>
          {songOffset !== 0 && <button type="button" data-weight="light" className="lens-raised is-small is-quiet" onClick={onResetNudge}>Reset</button>}
        </span>
      )}
      <span className="lm-spacer" />
      {translateOn && !hasTranslation && (
        <button type="button" data-weight="medium" className="lens-raised is-small" disabled={translation.status === "working" || translation.status === "asking"} onClick={() => void translation.translate()}>
          <Languages size={13} aria-hidden /> {translation.status === "working" ? "Translating…" : `Translate into ${translation.language}`}
        </button>
      )}
      {hasTranslation && (
        <span className="lm-lyric-views" role="radiogroup" aria-label="Lyrics shown">
          {VIEW_LABELS.map(([id, label]) => (
            <button key={id} type="button" role="radio" aria-checked={view === id} data-weight="medium" className={`lens-raised is-small ${view === id ? "is-on" : ""}`} onClick={() => onView(id)}>{label}</button>
          ))}
        </span>
      )}
    </div>
  );
  return (
    <>
    <div className="lm-lyric-head">
      {tools}
      {translation.proposal && (
        <div className="lm-lyric-consent">
          <ProposalApproval proposal={translation.proposal} onDecide={translation.decide} />
        </div>
      )}
      {translation.error && <div className="lm-note" role="alert">{translation.error}</div>}
    </div>
    <section className="lm-lyrics" ref={box} aria-label="Lyrics" aria-live="off">
      {lines.map((l, i) => {
        const t = (translated?.[i] ?? "").trim();
        const text = view === "translated" && t ? t : l.text || "♪";
        return (
          <button key={i} type="button" data-weight="light" data-i={i} data-state={synced ? lineState(i, cur) : "plain"}
            className="lm-line" style={synced ? lineStyle(i, cur) : undefined}
            disabled={!synced || !canSeek} onClick={() => music.control("seek", l.startMs)}>
            {text}
            {view === "both" && t && t !== l.text.trim() && <span className="lm-line-sub">{t}</span>}
          </button>
        );
      })}
      {hasTranslation && translation.saved && <div className="lm-credit lm-mono">Translated by {translation.saved.provider} · saved on this PC</div>}
      {result.source === "lrclib" && (
        <div className="lm-credit lm-mono">Lyrics from <a href="https://lrclib.net" onClick={(e) => e.preventDefault()}>LRCLIB</a></div>
      )}
    </section>
    </>
  );
};

const lineStyle = (i: number, cur: number): React.CSSProperties => ({ opacity: lineOpacity(i, cur) });

// ------------------------------------------------------------------------------ queue

/** What plays next. The playing song is in the hero and shuffle / repeat are on the player bar, so
 *  neither repeats here. Without a real queue it says why, offers Connect Spotify once, and (when the
 *  Library is hidden) shows what played before. */
const QueuePanel: React.FC<{
  now: NP; position: number; queue: Queue | null; history: Played[]; connected: boolean; sleepOpen: boolean; setSleepOpen: (v: boolean) => void;
}> = ({ now, position, queue, history, connected, sleepOpen, setSleepOpen }) => {
  const remainingTrack = Math.max(0, now.durationMs - position);
  const items = connected && queue ? queue.items : [];
  const total = connected ? queueRemaining(remainingTrack, items) : remainingTrack;
  const sleepLabel = now.sleepEndOfTrack ? "Pauses at the end of this song" : now.sleepAtMs ? `Pauses at ${new Date(now.sleepAtMs).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "";
  const recents = history.filter((h, i) => !(i === 0 && h.title === now.title)).slice(0, 12);
  const likes = useLikes();
  const [tab, setTab] = useState<"before" | "liked">("before");
  return (
    <aside className="lm-queue" aria-label={connected ? "Up next" : "Your songs"}>
      {connected ? (
        <div className="lm-q-head">
          <span className="lm-q-title">Up next</span>
          <span className="lm-q-count">{items.length} from Spotify</span>
        </div>
      ) : (
        <div className="lm-q-tabs" role="tablist" aria-label="Your songs">
          <button type="button" role="tab" data-weight="light" aria-selected={tab === "before"} className="lm-q-tab" onClick={() => setTab("before")}>Played before</button>
          <button type="button" role="tab" data-weight="light" aria-selected={tab === "liked"} className="lm-q-tab" onClick={() => setTab("liked")}>Liked <span className="lm-q-tab-n">{likes.length}</span></button>
        </div>
      )}

      {connected ? (
        <div className="lm-q-list">
          {items.length === 0 && <div className="lm-q-empty">Nothing queued. Spotify's AutoPlay picks the next song when this one ends.</div>}
          {items.map((t, i) => (
            <div key={`${t.uri}-${i}`} className="lm-q-row">
              {t.image ? <img className="lm-q-art" src={t.image} alt="" /> : <img className="lm-q-art" src={placeholderArt(t.uri, 96)} alt="" />}
              <span className="lm-q-text">
                <span className="lm-q-name">{t.title}{t.explicit && <span className="lm-explicit" aria-label="Explicit">E</span>}</span>
                <span className="lm-q-sub">{[t.artists, t.album].filter(Boolean).join(" – ")}</span>
              </span>
              <span className="lm-q-dur lm-mono">{formatTime(t.durationMs)}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="lm-q-list" role="tabpanel">
          {tab === "liked" ? (
            <>
              {likes.slice(0, 60).map((h) => (
                <div key={`${h.title}-${h.at}`} className="lm-q-row">
                  <img className="lm-q-art" src={placeholderArt(h.title + h.artist, 96)} alt="" />
                  <span className="lm-q-text"><span className="lm-q-name">{h.title}</span><span className="lm-q-sub">{[h.artist, h.source].filter(Boolean).join(" · ")}</span></span>
                </div>
              ))}
              {likes.length === 0 && <div className="lm-q-empty">No liked songs yet. Press Like on a song and it's kept here, on this PC.</div>}
            </>
          ) : (
          <div className="lm-q-recents">
            {recents.map((h) => (
              <div key={`${h.title}-${h.atMs}`} className="lm-q-row">
                <img className="lm-q-art" src={placeholderArt(h.title + h.artist, 96)} alt="" />
                <span className="lm-q-text"><span className="lm-q-name">{h.title}</span><span className="lm-q-sub">{[h.artist, h.sourceLabel].filter(Boolean).join(" · ")}</span></span>
              </div>
            ))}
            {recents.length === 0 && <div className="lm-q-empty">Songs you play on this PC show up here.</div>}
          </div>
          )}
        </div>
      )}

      <div className="lm-q-foot">
        <span className="lm-q-ends">
          {now.durationMs > 0 && <span className="lm-mono">{endTimeLabel(total, new Date())}</span>}
          {sleepLabel && <span className="lm-q-sleep">{sleepLabel}</span>}
        </span>
        <span className="lm-spacer" />
        <div className="lm-menu-wrap">
          <button type="button" data-weight="medium" className={`lens-raised is-small ${sleepLabel ? "is-on" : ""}`} aria-expanded={sleepOpen} aria-haspopup="menu" onClick={() => setSleepOpen(!sleepOpen)}>
            <Moon size={13} aria-hidden /> Sleep timer
          </button>
          {sleepOpen && (
            <div className="lm-menu" role="menu">
              {SLEEP_CHOICES.map((c) => (
                <button key={c.label} type="button" role="menuitem" data-weight="light" onClick={() => (music.sleep(c.minutes, !!c.end), setSleepOpen(false))}>{c.label}</button>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};

// ------------------------------------------------------------------------------ player bar

/** The player bar: what to show on the left, the transport in the middle, sound and window size on
 *  the right. The song's name is in the hero above, so the bar doesn't repeat it. */
const PlayerBar: React.FC<{
  now: NP; position: number; mode: NowPlayingMode; onMode: (m: NowPlayingMode) => void; volume: number | null; setVolume: (v: number) => void;
  showLyrics: boolean; setShowLyrics: (v: boolean) => void; showQueue: boolean; setShowQueue: (v: boolean) => void; hasQueue: boolean; onImmersive: () => void;
}> = ({ now, position, mode, onMode, volume, setVolume, showLyrics, setShowLyrics, showQueue, setShowQueue, hasQueue, onImmersive }) => {
  const playing = now.status === "playing";
  const dur = now.durationMs;
  const pct = dur > 0 ? Math.min(100, (position / dur) * 100) : 0;
  const repeat = now.repeat ?? "none";
  const nextRepeat = repeat === "none" ? 2 : repeat === "list" ? 1 : 0;
  const repeatLabel = repeat === "track" ? "Repeat: this song" : repeat === "list" ? "Repeat: all" : "Repeat: off";
  return (
    <div className="lm-bar" role="region" aria-label="Player">
      <div className="lm-bar-row">
        <div className="lm-bar-left">
          <button type="button" data-weight="medium" className="lens-raised is-small is-quiet" aria-pressed={showLyrics} onClick={() => setShowLyrics(!showLyrics)}><Mic2 size={14} aria-hidden /> Lyrics</button>
          {mode !== "compact" && (
            <button type="button" data-weight="medium" className="lens-raised is-small is-quiet" aria-pressed={showQueue} onClick={() => setShowQueue(!showQueue)}>{hasQueue ? <><ListMusic size={14} aria-hidden /> Up next</> : <><History size={14} aria-hidden /> Your songs</>}</button>
          )}
        </div>
        <div className="lm-transport">
          <button type="button" data-weight="medium" className="lens-raised is-icon is-quiet" aria-label="Shuffle" aria-pressed={!!now.shuffle} disabled={!now.controls.shuffle} onClick={() => music.control("shuffle", now.shuffle ? 0 : 1)}><Shuffle size={16} /></button>
          <button type="button" data-weight="medium" className="lens-raised is-icon" aria-label="Previous" disabled={!now.controls.prev} onClick={() => music.control("prev")}><SkipBack size={17} /></button>
          {/* The play button wears the song's progress as a ring, so where you are is part of it. */}
          <span className="lm-play-ring" data-playing={playing ? "" : undefined}>
            <svg className="lm-play-ring-svg" viewBox="0 0 60 60" aria-hidden="true">
              <circle className="lm-ring-track" cx="30" cy="30" r="28" />
              <circle className="lm-ring-fill" cx="30" cy="30" r="28" pathLength={100} strokeDasharray="100 100" strokeDashoffset={100 - pct} />
            </svg>
            <button type="button" data-weight="heavy" className="lens-raised is-icon is-primary lm-play" aria-label={playing ? "Pause" : "Play"} disabled={!(playing ? now.controls.pause : now.controls.play)} onClick={() => music.control("play_pause")}>
              {playing ? <Pause size={22} fill="currentColor" strokeWidth={2} /> : <Play size={22} fill="currentColor" strokeWidth={2} className="lm-play-glyph" />}
            </button>
          </span>
          <button type="button" data-weight="medium" className="lens-raised is-icon" aria-label="Next" disabled={!now.controls.next} onClick={() => music.control("next")}><SkipForward size={17} /></button>
          <button type="button" data-weight="medium" className="lens-raised is-icon is-quiet" aria-label={repeatLabel} aria-pressed={repeat !== "none"} disabled={!now.controls.repeat} onClick={() => music.control("repeat", nextRepeat)}>
            {repeat === "track" ? <Repeat1 size={16} /> : <Repeat size={16} />}
          </button>
        </div>
        <div className="lm-bar-right">
          <Volume2 size={16} aria-hidden className="lm-dim" />
          <input type="range" className="lm-vol" min={0} max={100} value={volume ?? 50} aria-label="Volume" disabled={volume === null}
            style={{ ["--lm-pct" as string]: `${volume ?? 50}%` }}
            onChange={(e) => {
              const v = Number(e.target.value);
              setVolume(v);
              invoke("set_volume_cmd", { level: v }).catch(() => {});
            }} />
          <button type="button" data-weight="medium" className="lens-raised is-icon is-small is-quiet" aria-label="Sound output" onClick={() => invoke("open_windows_setting_cmd", { uri: "ms-settings:sound" }).catch(oops("open Sound settings"))}><Speaker size={15} /></button>
          <span className="lm-bar-sep" aria-hidden />
          <button type="button" data-weight="medium" className="lens-raised is-icon is-small is-quiet" aria-label="Mini player" aria-pressed={mode === "compact"} onClick={() => onMode(mode === "compact" ? "expanded" : "compact")}><Minimize2 size={15} /></button>
          <button type="button" data-weight="medium" className="lens-raised is-icon is-small is-quiet" aria-label="Full screen" aria-pressed={mode === "fullscreen"} onClick={() => onMode(mode === "fullscreen" ? "expanded" : "fullscreen")}><Maximize2 size={15} /></button>
          <button type="button" data-weight="medium" className="lens-raised is-icon is-small is-quiet" aria-label="Immersive (F11)" onClick={onImmersive}><Expand size={15} /></button>
        </div>
      </div>
      <div className="lm-scrub">
        <span className="lm-mono lm-time">{formatTime(position)}</span>
        <input type="range" min={0} max={Math.max(1, dur)} value={Math.min(position, dur)} disabled={!now.controls.seek || dur <= 0}
          aria-label="Seek" style={{ ["--lm-pct" as string]: `${pct}%` }}
          onChange={(e) => music.control("seek", Number(e.target.value))} />
        <span className="lm-mono lm-time">-{formatTime(Math.max(0, dur - position))}</span>
      </div>
    </div>
  );
};

export default NowPlayingView;
