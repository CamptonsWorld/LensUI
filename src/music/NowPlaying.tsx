// Lens Now Playing: a rail (search, Lyrics / Played before / Liked, the apps playing), an
// artwork-tinted stage (big cover, Play and Shuffle, then lyrics or a song list) with the player bar
// floating at its foot, and a right column (Now Playing, then Playing Next or Played before).
// Works with any app that publishes a Windows media session. docs/MUSIC.md.
import { PaneGrip, usePaneWidth } from "../ui/PaneGrip";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { TrafficLights } from "../components/TrafficLights";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import {
  ArrowDownUp, ArrowLeft, ChevronDown, Disc as DiscIcon, Home, LibraryBig, UserRound, Copy, Disc3, Ellipsis, Expand, History, Heart, Languages, ListMusic, Maximize2, MessageSquareQuote, Minimize2, Moon, Mic2, Music2,
  ImageDown, PanelLeft, Pause, Play, Plus, Repeat, Repeat1, Search, Settings, Shuffle, SkipBack, SkipForward, Speaker, Volume2,
} from "lucide-react";
import { ProposalApproval } from "../approval/LocalApproval";
import { ImmersiveView, type ImmersiveFrom, type Rect } from "./Immersive";
import type { LyricsView } from "./immersiveModel";
import { heroBackgrounds, pickTint, tintInk, tintLook } from "./tint";
import { useScopedAccent } from "../themes/useScopedAccent";
import { useLyricTranslation } from "./useTranslation";
import { music, useNowPlaying, type LyricsResult, type MusicConfig, type Played, type PlaylistItem, type Queue } from "./api";
import {
  currentLine, endTimeLabel, formatTime, heroGradient, initials, connectError, lineOpacity, lineState, queueRemaining, sourceCaps, coverFor, playedSongs,
  splitArtists, splitTitle, hexToRgb, luminance, pickVivid, type NowPlaying as NP, type RGB,
} from "./model";
import { placeholderArt, samplePalette } from "./art";
import { LensMusicMark } from "./LensMusicMark";
import { LensLogo } from "../browser/LensLogo";
import { isLiked, toggleLike, useLikes, type LikedSong } from "./localLikes";
import { LiveCover } from "./LiveCover";
import { AlbumPage, ArtistPage, LibraryPage, type LibNav, type LibraryView, type ListCtx } from "./LibraryViews";
import { albumKey, emptyAlbum, emptyArtist, findAlbum, findArtist, libNorm as norm, libraryAlbums, libraryArtists, librarySongs, loadPins, pinId, togglePin, type LibSong, type Pin } from "./library";
import { SearchBox } from "./SearchBox";
import { lookAttrs } from "./looks";
import { cardLines, drawCard, shareCard } from "./lyricCard";
import "./looks.css";
import { forgetCatalog } from "./catalog";
import { AddToPlaylistItems, PlaylistPage, PlaylistRail, dragSong, songFromLib, usePlaylists, type SongRef } from "./PlaylistViews";
import type { PlStore } from "./playlists";
import "./music.css";
import { Bars } from "./Bars";
import { oops, quiet } from "../ui/oops";
import { toast } from "../ui/toastBus";

export type NowPlayingMode = "compact" | "expanded" | "fullscreen";

/** The side columns' starting widths (music.css's refine round; drag their edges to change). */
const RAIL_W = 196;
const QUEUE_W = 300;

/** The field Immersive's accent sits on: paper on light themes, near-black on dark. */
const IMM_FIELD_LIGHT = ["#f3f3f5", "#e4e4e8"];
const IMM_FIELD_DARK = ["#060607", "#1a1a1f"];

/** Lens's own accent (the theme's), read from the page. */
function themeAccent(): string {
  const v = typeof document !== "undefined" ? getComputedStyle(document.documentElement).getPropertyValue("--lens-accent").trim() : "";
  if (v.startsWith("#")) return v;
  // --lens-accent is a registered colour, so its computed value reads back as rgb(r, g, b), not
  // the hex that was set. Only the hex was understood before, so every theme came out as white.
  const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(v);
  return m ? `#${[m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("")}` : "#fafafa";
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
  /** Gallery: open on a library view or an artist's or album's page. */
  start?: { view?: StageView; page?: Pin; playlist?: string };
}

const SLEEP_CHOICES: { label: string; minutes: number | null; end?: boolean }[] = [
  { label: "15 minutes", minutes: 15 },
  { label: "30 minutes", minutes: 30 },
  { label: "45 minutes", minutes: 45 },
  { label: "1 hour", minutes: 60 },
  { label: "End of track", minutes: null, end: true },
  { label: "Off", minutes: null },
];

/** The field the window sits on. Dark themes use their own base when it is near black (the text
 *  is light). Light themes use their own paper (the text is dark), since ORION asked on 2026-12-12
 *  for Lens Music to follow light and dark themes. */
function cssBase(light: boolean): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--lens-pack-base").trim();
  const rgb = hexToRgb(v.startsWith("#") ? v : "");
  if (light) return rgb && luminance(rgb) > 0.6 ? v : "#f6f6f4";
  return rgb && luminance(rgb) < 0.12 ? v : "#0b0b0e";
}

export const NowPlayingView: React.FC<Props> = ({ mode: modeProp, onMode, onClose, onMinimize, onMaximize, windowControls, fixed, immersive: immersiveProp, demoTranslation, start }) => {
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
  // What the stage shows under the hero: the lyrics, or one of your song lists.
  const [view, setStageViewRaw] = useState<StageView>(start?.view ?? "history");
  // An artist's or an album's own page, over whatever the stage showed (Back returns to it).
  const [page, setPage] = useState<Pin | null>(start?.page ?? null);
  // A Lens playlist's page (its id), over the stage like an artist's page.
  const [plId, setPlId] = useState<string | null>(start?.playlist ?? null);
  const [plStore, plUpdate] = usePlaylists();
  const setStageView: React.Dispatch<React.SetStateAction<StageView>> = (v) => (setPage(null), setPlId(null), setStageViewRaw(v));
  const [pins, setPins] = useState<Pin[]>(loadPins);
  const [menu, setMenu] = useState<"view" | "song" | null>(null);
  // Where a right-click on the stage opened its View menu (in the stage's own coordinates).
  const [ctxAt, setCtxAt] = useState<{ x: number; y: number } | null>(null);
  const [query, setQuery] = useState("");
  const [showRail, setShowRail] = useState(true);
  const [showQueue, setShowQueue] = useState(true);
  const [sleepOpen, setSleepOpen] = useState(false);
  const [volume, setVolume] = useState<number | null>(null);
  const [liked, setLiked] = useState(false);
  const likes = useLikes();
  const songs = useMemo(() => librarySongs(history), [history]);
  const nav: LibNav = { artist: (name) => (setPlId(null), setPage({ kind: "artist", name })), album: (album, artist) => (setPlId(null), setPage({ kind: "album", album, artist })), liked: () => setStageView("liked") };
  const openPlaylist = (id: string) => (setPage(null), setPlId(id));
  const onPin = (p: Pin) => setPins((cur) => togglePin(cur, p));
  // Back and forward through what the stage showed, like a browser: Alt+Left and Alt+Right, the
  // mouse's side keys, and the Back key on a page. No buttons in the stage's top row (ORION, 12-09).
  type Spot = { view: StageView; page: Pin | null; plId: string | null };
  const here: Spot = { view, page, plId };
  const spotId = (x: Spot) => `${x.view}|${x.page ? pinId(x.page) : ""}|${x.plId ?? ""}`;
  const trail = useRef<{ back: Spot[]; fwd: Spot[]; last: Spot; moving: boolean }>({ back: [], fwd: [], last: here, moving: false });
  useEffect(() => {
    const t = trail.current;
    if (spotId(t.last) === spotId(here)) return;
    if (!t.moving) { t.back = [...t.back, t.last].slice(-50); t.fwd = []; }
    t.moving = false;
    t.last = here;
  });
  const goSpot = (x: Spot) => { trail.current.moving = true; setStageViewRaw(x.view); setPage(x.page); setPlId(x.plId); };
  const goBack = () => { const t = trail.current; const x = t.back.pop(); if (!x) return (setPage(null), setPlId(null)); t.fwd.push(t.last); goSpot(x); };
  const goForward = () => { const t = trail.current; const x = t.fwd.pop(); if (!x) return; t.back.push(t.last); goSpot(x); };
  useEffect(() => {
    const mouse = (e: MouseEvent) => { if (e.button === 3) (e.preventDefault(), goBack()); else if (e.button === 4) (e.preventDefault(), goForward()); };
    window.addEventListener("mouseup", mouse);
    return () => window.removeEventListener("mouseup", mouse);
  });
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [now?.trackKey]);
  // Something the person clicked didn't work (Spotify said no, the network is down): say so here.
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => setProblem(null), [now?.trackKey]);
  const rootRef = useRef<HTMLDivElement>(null);
  // This song's own lyric nudge (saved per song), on top of the global Timing offset.
  const [songOffset, setSongOffset] = useState(0);
  const [lyricView, setView] = useState<LyricsView>("original");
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
  // Settings › Music › Appearance: the panes it opens with (once), and a fresh read of the settings
  // whenever this window comes forward, so a change made in Settings shows here straight away.
  const panesSet = useRef(false);
  useEffect(() => {
    if (!cfg || panesSet.current) return;
    panesSet.current = true;
    setShowRail(cfg.lookRail !== false);
    setShowQueue(cfg.lookQueue !== false);
  }, [cfg]);
  useEffect(() => {
    if (fixed) return;
    const again = () => void music.config().then(setCfg).catch(quiet); // the next focus reads it again
    window.addEventListener("focus", again);
    return () => window.removeEventListener("focus", again);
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
      if (e.altKey && e.key === "ArrowLeft") return (e.preventDefault(), goBack());
      if (e.altKey && e.key === "ArrowRight") return (e.preventDefault(), goForward());
      if (e.key === " ") (e.preventDefault(), music.control("play_pause"));
      else if (e.key === "ArrowRight" && now?.controls.seek) music.control("seek", position + 5000);
      else if (e.key === "ArrowLeft" && now?.controls.seek) music.control("seek", Math.max(0, position - 5000));
      else if (e.key.toLowerCase() === "n") music.control("next");
      else if (e.key.toLowerCase() === "p") music.control("prev");
      else if (e.key.toLowerCase() === "l") setStageView((v) => (v === "lyrics" ? "history" : "lyrics"));
      else if (e.key.toLowerCase() === "q") setShowQueue((v) => !v);
      else if (e.key.toLowerCase() === "s" && mode !== "compact") setShowRail((v) => !v);
      else if (e.key.toLowerCase() === "m") changeMode(mode === "compact" ? "expanded" : "compact");
      else if (e.key.toLowerCase() === "f") changeMode(mode === "fullscreen" ? "expanded" : "fullscreen");
      else if (e.key === "Escape") mode === "fullscreen" ? changeMode("expanded") : onClose?.();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const light = typeof document !== "undefined" && document.documentElement.dataset.scheme === "light";
  const base = typeof document !== "undefined" ? cssBase(light) : "#09090b";
  const hero = useMemo(() => heroGradient(palette, base, light), [palette, base, light]);
  // Accents from the artwork, checked for 4.5:1 on every part of the hero; the theme accent otherwise.
  const heroBgs = useMemo(() => heroBackgrounds(palette, base, pickVivid(palette), light), [palette, base, light]);
  // Read on every render (the window re-renders while it plays), so a theme or accent change shows
  // at once. It used to be read only when the song or the setting changed, so with "Accent from
  // the cover" off Lens Music kept the old theme's accent until it was reopened.
  const ownAccent = themeAccent();
  const tint = useMemo(() => pickTint(cfg?.artTint === false ? [] : palette, heroBgs, ownAccent), [palette, heroBgs, cfg?.artTint, ownAccent]);
  // The tint feeds the accent tokens (switches, selected chips, fills, focus rings) at the theme's
  // strength, so they are contrast-checked on the hero like the rest of Lens's controls.
  const accentVars = useScopedAccent(tintLook(tint, heroBgs, light ? "light" : "dark"), tintInk(tint));
  // The library and the queue can be sized by dragging their edges (kept on this PC).
  const [sideW, sideGrip] = usePaneWidth("music-rail", RAIL_W, { min: 160, max: 320 });
  const queueDefault = QUEUE_W;
  const [queueW, queueGrip] = usePaneWidth("music-queue", queueDefault, { min: 260, max: 480 });
  const rootStyle = {
    ...(sideW !== RAIL_W ? { ["--lm-side-w" as string]: `${sideW}px` } : {}),
    ...(queueW !== queueDefault ? { ["--lm-queue-w" as string]: `${queueW}px` } : {}),
    ["--lm-hero" as string]: hero,
    ["--lens-accent" as string]: tint.accent,
    ["--lm-on-accent" as string]: tint.onAccent,
    ...accentVars,
  } as React.CSSProperties;
  // Immersive sits on its own field (paper on light themes, near-black on dark): checked against that.
  const immField = light ? IMM_FIELD_LIGHT : IMM_FIELD_DARK;
  const immTint = useMemo(() => pickTint(cfg?.artTint === false ? [] : palette, immField, ownAccent), [palette, immField, cfg?.artTint, ownAccent]);
  const immAccentVars = useScopedAccent(tintLook(immTint, immField, light ? "light" : "dark"), tintInk(immTint));
  const totalOffset = (cfg?.lyricsOffsetMs ?? 0) + songOffset;
  const { main, sub } = splitTitle(now?.title ?? "", now?.album ?? "");
  const artists = splitArtists(now?.artist ?? "");
  const playing = now?.status === "playing";
  const dur = now?.durationMs ?? 0;
  // Liked in Lens (on this PC, every player), or Liked Songs on Spotify when that is connected.
  const heart = !!now && (isLiked(likes, now.title, now.artist) || liked);

  const titleBar = (
    <TitleBar now={now} onClose={onClose} onMinimize={onMinimize} onMaximize={onMaximize} controls={windowControls} picker={mode === "compact"} />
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
        view={lyricView}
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
      <div ref={rootRef} className={`lm-np lm-mode-${mode} lm-empty${light ? " is-light" : ""}`} style={rootStyle}>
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

  const like = () => {
    const on = toggleLike({ title: now.title, artist: now.artist, source: now.sourceLabel });
    // With Spotify's API connected the heart also saves to Liked Songs there.
    if (likeUri) music.spotifySave(likeUri, on).then(() => (setLiked(on), setProblem(null))).catch((e) => setProblem(`Couldn't ${on ? "save this to" : "remove this from"} Liked Songs on Spotify: ${connectError(e)}`));
  };
  const pickView = (v: StageView) => setStageView(v);
  const libView = view === "home" || view === "songs" || view === "albums" || view === "artists";
  // With the catalogue on, any artist or album opens (a discography links to albums never played here).
  const catalog = !!cfg?.catalog;
  const artistPage = page?.kind === "artist" ? findArtist(songs, page.name) ?? (catalog ? emptyArtist(page.name) : null) : null;
  const albumPage = page?.kind === "album" ? findAlbum(songs, page.album, page.artist) ?? (catalog ? emptyAlbum(page.album, page.artist) : null) : null;
  const catalogProps = {
    catalog,
    onCatalog: () => { if (cfg && !fixed) music.setConfig({ ...cfg, catalog: true }).then((c) => (forgetCatalog(), setCfg(c))).catch(oops("turn on artist and album pages")); },
    open: (url: string) => { if (url && !fixed) void invoke("browser_open", { url }).catch(oops("open the link")); },
  };
  const plPage = plId ? plStore.playlists.find((x) => x.id === plId) ?? null : null;
  // What a playlist can add: every song played here, then liked songs Lens hasn't seen play.
  const pool: SongRef[] = [
    ...songs.map(songFromLib),
    ...likes.filter((l) => !songs.some((x) => x.title.toLowerCase() === l.title.toLowerCase() && x.artist.toLowerCase() === l.artist.toLowerCase()))
      .map((l) => ({ title: l.title, artist: l.artist, album: "", source: l.source, art: null, durationMs: 0 })),
  ];
  const playingRef: SongRef = { title: now.title, artist: now.artist, album: now.album, source: now.sourceLabel, art: now.artwork ?? null, durationMs: now.durationMs };
  const showLibrary = !!page || !!plPage || libView;
  // Library pages: playlists, Play on Spotify and the playing mark on rows.
  const listCtx: ListCtx = { store: plStore, update: plUpdate, onPlaylist: openPlaylist, spotify: !!spotify && caps.library, playing: now.status === "playing" && now.title ? { title: now.title, artist: now.artist } : null };
  const search = (q: string) => {
    setQuery(q);
    if (q && (view === "lyrics" || showLibrary)) setStageView("history");
  };
  const chips: [React.ReactNode, string][] = [
    [<Disc3 size={11} aria-hidden />, now.sourceLabel],
    [<ListMusic size={11} aria-hidden />, sub || now.album],
    [<History size={11} aria-hidden />, dur > 0 ? formatTime(dur) : ""],
  ].filter(([, t]) => !!t) as [React.ReactNode, string][];

  return (
    <div ref={rootRef} className={`lm-np lm-mode-${mode} ${showQueue ? "" : "lm-no-queue"} ${showRail ? "" : "lm-no-rail"}${light ? " is-light" : ""}`} style={rootStyle} data-tint={tint.fromArt ? "art" : "theme"}
      {...lookAttrs(cfg)}>
      {/* The artwork, blurred and dimmed, colours the whole window: rail, stage edges and the Now playing column. */}
      <div className="lm-backdrop" aria-hidden><img className="lm-backdrop-art" src={art} alt="" /></div>

      {mode !== "compact" && (
        <Rail now={now} view={page || plPage ? null : view} onView={pickView} query={query} onQuery={search} likes={likes.length} plays={playedSongs(history, now.title).length}
          pins={pins} page={page} nav={nav} plStore={plStore} plUpdate={plUpdate} plId={plPage ? plId : null} onPlaylist={openPlaylist} songs={songs}
          playlists={caps.library ? playlists : []} />
      )}
      {mode !== "compact" && showRail && <PaneGrip {...sideGrip} label="Sidebar width" className="lm-grip-side" />}

      <main className="lm-main" onClick={(e) => menu && !(e.target as HTMLElement).closest(".lm-menu-wrap") && setMenu(null)}
        onContextMenu={(e) => {
          if ((e.target as HTMLElement).closest("input, textarea, a, .lm-menu")) return; // their own menus
          e.preventDefault();
          const r = e.currentTarget.getBoundingClientRect();
          setCtxAt({ x: Math.min(e.clientX - r.left, r.width - 230), y: Math.min(e.clientY - r.top, r.height - 230) });
          setMenu("view");
        }}>
        <div className="lm-stage-bg" aria-hidden>
          <div className="lm-hero-wash" />
          {cfg?.dither !== false && <div className="lm-dither" />}
        </div>
        {/* The stage's top row (ORION, 12-09: no buttons here). Lyrics, the sidebar, the side column,
            full screen and the mini player are on keys (L, S, Q, F, M) and on a right-click of the
            stage; Back shows only on an artist or album page. */}
        <div className="lm-stage-tools" data-tauri-drag-region>
          {(page || plPage) && (
            <span className="lm-tool-group">
              <button type="button" data-weight="medium" className="lm-tool" aria-label="Back" data-tip="Back (Alt+Left)" onClick={goBack}><ArrowLeft size={16} /></button>
            </span>
          )}
        </div>
        {menu === "view" && ctxAt && (
          <div className="lm-menu lm-ctx" role="menu" aria-label="View" style={{ left: ctxAt.x, top: ctxAt.y }}
            onKeyDown={(e) => { if (e.key === "Escape") setMenu(null); }}>
            <button type="button" role="menuitemcheckbox" aria-checked={view === "lyrics"} data-weight="light" onClick={() => (setMenu(null), setStageView(view === "lyrics" ? "history" : "lyrics"))}><MessageSquareQuote size={14} aria-hidden /> Lyrics<kbd>L</kbd></button>
            {mode !== "compact" && <button type="button" role="menuitemcheckbox" aria-checked={showRail} data-weight="light" onClick={() => (setMenu(null), setShowRail(!showRail))}><PanelLeft size={14} aria-hidden /> Sidebar<kbd>S</kbd></button>}
            {mode !== "compact" && <button type="button" role="menuitemcheckbox" aria-checked={showQueue} data-weight="light" onClick={() => (setMenu(null), setShowQueue(!showQueue))}><ListMusic size={14} aria-hidden /> {caps.queue ? "Playing next" : "Side column"}<kbd>Q</kbd></button>}
            <button type="button" role="menuitem" data-weight="light" onClick={() => (setMenu(null), changeMode(mode === "fullscreen" ? "expanded" : "fullscreen"))}><Maximize2 size={14} aria-hidden /> {mode === "fullscreen" ? "Leave full screen" : "Full screen"}<kbd>F</kbd></button>
            <button type="button" role="menuitem" data-weight="light" onClick={() => (setMenu(null), changeMode(mode === "compact" ? "expanded" : "compact"))}><Minimize2 size={14} aria-hidden /> {mode === "compact" ? "Full player" : "Mini player"}<kbd>M</kbd></button>
          </div>
        )}

        {showLibrary ? (
          plPage ? (
            <PlaylistPage key={`pl:${plPage.id}`} playlist={plPage} update={plUpdate} pool={pool} spotify={spotify && caps.library}
              playing={now.title ? playingRef : null} onArtist={nav.artist} onGone={() => setPlId(null)} />
          ) : page ? (
            artistPage ? <ArtistPage key={`ar:${artistPage.name}`} artist={artistPage} likes={likes} nav={nav} pins={pins} onPin={onPin} ctx={listCtx} {...catalogProps} />
              : albumPage ? <AlbumPage key={`al:${albumPage.album}`} album={albumPage} likes={likes} nav={nav} pins={pins} onPin={onPin} ctx={listCtx} {...catalogProps} />
              : <section className="lm-lib"><div className="lm-q-empty lm-lib-empty">Lens hasn't seen {page.kind === "artist" ? page.name : page.album} play on this PC yet.</div></section>
          ) : <LibraryPage key={`lib:${view}`} view={view as LibraryView} songs={songs} likes={likes} nav={nav} ctx={listCtx} pins={pins} />
        ) : (<>
        <header className="lm-hero">
          <img className="lm-art" src={art} alt={`Artwork for ${now.title}`} />
          <div className="lm-hero-text">
            <h1 className="lm-title">{main || "Untitled"}</h1>
            {artists.length > 0 && (
              <div className="lm-artists">
                <span className="lm-avatars" aria-hidden>
                  {artists.slice(0, 3).map((a) => <span key={a} className="lm-avatar">{initials(a)}</span>)}
                </span>
                <span className="lm-artist-line">{artists.map((a, i) => (
                  <React.Fragment key={a}>{i > 0 && (i === artists.length - 1 ? " & " : ", ")}<button type="button" data-weight="light" className="lm-link" onClick={() => nav.artist(a)}>{a}</button></React.Fragment>
                ))}</span>
              </div>
            )}
            <div className="lm-chips">
              {chips.map(([icon, c]) => c === now.album && c
                ? <button key={c} type="button" data-weight="light" className="lm-chip lm-chip-link" onClick={() => nav.album(now.album, now.artist)}>{icon}{c}</button>
                : <span key={c} className="lm-chip">{icon}{c}</span>)}
              {lyrics?.found && <button type="button" data-weight="light" className="lm-chip lm-chip-link" onClick={() => setStageView("lyrics")}><Mic2 size={11} aria-hidden />{lyrics.synced ? "Synced lyrics" : "Lyrics"}</button>}
            </div>
            <div className="lm-actions">
              <button type="button" data-weight="heavy" className="lens-raised is-primary lm-pill" disabled={!(playing ? now.controls.pause : now.controls.play)} onClick={() => music.control("play_pause")}>
                {playing ? <Pause size={15} fill="currentColor" aria-hidden /> : <Play size={15} fill="currentColor" aria-hidden />} {playing ? "Pause" : "Play"}
              </button>
              <button type="button" data-weight="medium" className="lens-raised is-primary lm-pill" aria-pressed={!!now.shuffle} disabled={!now.controls.shuffle} onClick={() => music.control("shuffle", now.shuffle ? 0 : 1)}>
                <Shuffle size={15} aria-hidden /> Shuffle
              </button>
              <span className="lm-spacer" />
              <button type="button" data-weight="medium" className="lens-raised lm-pill is-tint" onClick={() => addToShelf(now)}>
                <Plus size={15} aria-hidden /> Add to Shelf
              </button>
              <span className="lm-menu-wrap">
                <button type="button" data-weight="medium" className="lens-raised is-icon lm-pill-round is-tint" aria-label="Song options" data-tip="Song options" aria-haspopup="menu" aria-expanded={menu === "song"} onClick={() => setMenu(menu === "song" ? null : "song")}><Ellipsis size={16} /></button>
                {menu === "song" && (
                  <div className="lm-menu lm-menu-down" role="menu">
                    <button type="button" role="menuitem" data-weight="light" onClick={() => (setMenu(null), like())}><Heart size={14} fill={heart ? "currentColor" : "none"} aria-hidden /> {heart ? "Unlike" : "Like"}</button>
                    <button type="button" role="menuitem" data-weight="light" onClick={() => { setMenu(null); navigator.clipboard?.writeText(songText(now)).then(() => setCopied(true)).catch(oops("copy it")); }}><Copy size={14} aria-hidden /> {copied ? "Copied" : "Copy song"}</button>
                    <AddToPlaylistItems song={playingRef} store={plStore} update={plUpdate} onDone={(_, id) => { setMenu(null); if (id) openPlaylist(id); }} />
                  </div>
                )}
              </span>
            </div>
            {caps.note && <div className="lm-note">{caps.note}</div>}
            {problem && <div className="lm-note" role="alert">{problem}</div>}
          </div>
        </header>

        {view === "lyrics" ? (
          <Lyrics key="lyrics" result={lyrics} position={position} offset={totalOffset} canSeek={now.controls.seek} enabled={!!cfg?.lyrics} onEnable={fixed ? undefined : enableLyrics}
            songOffset={songOffset} onNudge={nudge} onResetNudge={resetNudge}
            translateOn={!!cfg?.lyricsTranslate} translation={translation} translated={translated} view={lyricView} onView={changeView}
            song={{ title: now.title, artist: now.artist, art: now.artwork ?? null }} />
        ) : (
          <SongList key={`list:${view}`} kind={view as "history" | "liked"} now={now} history={history} likes={likes} query={query} onClear={() => setQuery("")} store={plStore} update={plUpdate} onPlaylist={openPlaylist} />
        )}
        </>)}

        <PlayerBar now={now} position={position} volume={volume} setVolume={setVolume}
          art={art}
          liked={heart} onLike={like} onImmersive={openImmersive}
          lyricsOn={view === "lyrics"} onLyrics={() => setStageView(view === "lyrics" ? "history" : "lyrics")}
          queueOn={mode !== "compact" ? showQueue : null} queueLabel={caps.queue ? "Playing next" : "Side column"} onQueue={() => setShowQueue(!showQueue)}
          onSong={() => { setPage(null); setPlId(null); if (libView) setStageView("history"); }}
          onAlbum={now.album ? () => nav.album(now.album, now.artist) : undefined} onArtist={nav.artist} />
      </main>

      {showQueue && mode !== "compact" && <PaneGrip {...queueGrip} edge="left" label="Queue width" className="lm-grip-queue" />}
      {showQueue && mode !== "compact" && (
        <QueuePanel now={now} art={art} position={position} queue={queue} history={history} connected={caps.queue} likes={view === "history" ? likes : null}
          sleepOpen={sleepOpen} setSleepOpen={setSleepOpen}
          lyrics={view === "lyrics" && !showLibrary ? null : lyrics} offset={totalOffset} canSeek={now.controls.seek}
          live={cfg?.liveVisual !== false} onSong={() => { setPage(null); setPlId(null); if (libView) setStageView("history"); }} />
      )}
      {titleBar}
    </div>
  );
};

export type StageView = "lyrics" | "history" | "liked" | LibraryView;

function songText(n: NP): string {
  return [n.title, n.artist].filter(Boolean).join(" — ");
}

/** "Add this song to Shelf": a text item (title, artist, album, source). */
function addToShelf(n: NP) {
  const text = [n.title, n.artist && `by ${n.artist}`, n.album && `from ${n.album}`, `(${n.sourceLabel})`].filter(Boolean).join(" ");
  invoke("shelf_add", {
    item: { kind: "text", title: songText(n), text, html: null, url: null, path: null, source_app: n.sourceLabel, tags: ["music"], local_only: null },
    shelf: null,
  }).then(() => toast.success("Added to the Shelf")).catch(oops("add that to the Shelf"));
}

// ------------------------------------------------------------------------------ sidebar


/** The rail: search your songs, what the stage shows (Home, Liked, Recent), the apps
 *  playing right now (pick one to control it) and, with Spotify's library, your playlists. */
const Rail: React.FC<{
  now: NP; view: StageView | null; onView: (v: StageView) => void; query: string; onQuery: (q: string) => void; likes: number; plays: number; playlists: PlaylistItem[];
  pins: Pin[]; page: Pin | null; nav: LibNav;
  plStore: PlStore; plUpdate: (f: (s: PlStore) => PlStore) => void; plId: string | null; onPlaylist: (id: string) => void;
  songs: LibSong[];
}> = ({ now, view, onView, query, onQuery, likes, plays, playlists, pins, page, nav: go, plStore, plUpdate, plId, onPlaylist, songs }) => {
  const sugSource = useMemo(() => ({
    songs, artists: libraryArtists(songs), albums: libraryAlbums(songs),
    playlists: plStore.playlists.map((p) => ({ id: p.id, name: p.name, count: p.songs.length })),
  }), [songs, plStore]);
  const nav: [StageView, React.ReactNode, string, number | null][] = [
    // Home, Liked, Recent (ORION, 12-09). Lyrics lives on the stage's own button and the L key.
    ["home", <Home size={16} aria-hidden />, "Home", null],
    ["liked", <Heart size={16} aria-hidden />, "Liked", likes],
    ["history", <History size={16} aria-hidden />, "Recent", plays],
  ];
  const library: [StageView, React.ReactNode, string][] = [
    ["songs", <Music2 size={16} aria-hidden />, "Songs"],
    ["albums", <DiscIcon size={16} aria-hidden />, "Albums"],
    ["artists", <UserRound size={16} aria-hidden />, "Artists"],
  ];
  return (
    <aside className="lm-rail" aria-label="Your music">
      <SearchBox query={query} onQuery={onQuery} source={sugSource} onArtist={go.artist} onAlbum={go.album} onPlaylist={onPlaylist} />
      <div className="lm-rail-section">Your music <ChevronDown size={13} aria-hidden /></div>
      <nav className="lm-nav" aria-label="Show">
        {nav.map(([id, icon, label, n]) => (
          <button key={id} type="button" data-weight="light" className="lm-nav-item" aria-current={view === id ? "page" : undefined} onClick={() => onView(id)}>
            {icon}<span className="lm-nav-label">{label}</span>{n !== null && n > 0 && <span className="lm-nav-n">{n}</span>}
          </button>
        ))}
      </nav>
      <div className="lm-rail-section">Library <LibraryBig size={13} aria-hidden /></div>
      <nav className="lm-nav" aria-label="Library">
        {library.map(([id, icon, label]) => (
          <button key={id} type="button" data-weight="light" className="lm-nav-item" aria-current={view === id ? "page" : undefined} onClick={() => onView(id)}>
            {icon}<span className="lm-nav-label">{label}</span>
          </button>
        ))}
      </nav>
      <PlaylistRail store={plStore} update={plUpdate} current={plId} onOpen={onPlaylist}
        playing={now.status === "playing" && now.title ? { title: now.title, artist: now.artist } : null} />
      {pins.length > 0 && (
        <>
          <div className="lm-rail-section">Pins <ChevronDown size={13} aria-hidden /></div>
          <nav className="lm-nav" aria-label="Pins">
            {pins.map((p) => {
              // Like a library row: the cover (or the artist's latest cover), what it is, and the
              // moving bars when the song playing now is from it.
              const art = p.kind === "artist" ? sugSource.artists.find((a) => a.key === norm(p.name))?.art
                : sugSource.albums.find((a) => a.key === albumKey(p.album, p.artist))?.art;
              const live = now.status === "playing" && (p.kind === "artist"
                ? splitArtists(now.artist).some((a) => norm(a) === norm(p.name))
                : norm(now.album) === norm(p.album));
              return (
                <button key={pinId(p)} type="button" data-weight="light" className="lm-nav-item lm-pin-item" aria-current={page && pinId(page) === pinId(p) ? "page" : undefined}
                  onClick={() => (p.kind === "artist" ? go.artist(p.name) : go.album(p.album, p.artist))}>
                  {art ? <img className={`lm-pl-thumb${p.kind === "artist" ? " is-round" : ""}`} src={art} alt="" />
                    : <span className={`lm-pl-thumb lm-pin-blank${p.kind === "artist" ? " is-round" : ""}`} aria-hidden>{p.kind === "artist" ? <UserRound size={13} /> : <DiscIcon size={13} />}</span>}
                  <span className="lm-nav-label lm-nav-two">
                    <span>{p.kind === "artist" ? p.name : p.album}</span>
                    <small>{p.kind === "artist" ? "Artist" : `Album · ${p.artist}`}</small>
                  </span>
                  {live && <Bars />}
                </button>
              );
            })}
          </nav>
        </>
      )}
      <div className="lm-rail-section">Playing in <ChevronDown size={13} aria-hidden /></div>
      <div className="lm-nav" role="radiogroup" aria-label="Playing in">
        {now.sessions.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={x.id === now.sessionId} data-weight="light" className="lm-nav-item" onClick={() => music.selectSession(x.id)}>
            <Disc3 size={16} aria-hidden /><span className="lm-nav-label">{x.label}</span>{x.playing && <Bars />}
          </button>
        ))}
      </div>
      {playlists.length > 0 && (
        <>
          <div className="lm-rail-section">On Spotify <ChevronDown size={13} aria-hidden /></div>
          <div className="lm-nav">
            {playlists.slice(0, 12).map((pl) => (
              <div key={pl.uri} className="lm-nav-item is-static">
                <ListMusic size={16} aria-hidden /><span className="lm-nav-label">{pl.name}</span><span className="lm-nav-n">{pl.count}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <span className="lm-spacer" />
      {/* Bottom left: only the Lens orb, and it opens Music's settings (ORION, 12-09). */}
      <div className="lm-rail-brand" data-tauri-drag-region>
        <button type="button" data-weight="light" className="lm-rail-orb" aria-label="Settings" data-tip="Settings"
          onClick={() => invoke("open_surface", { label: "settings" }).then(() => emit("lens://settings-tab", "music")).catch(oops("open Settings"))}>
          <LensLogo size={26} className="lm-rail-logo" />
        </button>
      </div>
    </aside>
  );
};

/** The stage's song list, laid out like an album's track list: everything played on this PC, or
 *  what you liked. The song playing now is in the hero, so Played before leaves it out. */
const SongList: React.FC<{
  kind: "history" | "liked"; now: NP; history: Played[]; likes: LikedSong[]; query: string; onClear: () => void;
  store: PlStore; update: (f: (s: PlStore) => PlStore) => void; onPlaylist: (id: string) => void;
}> = ({ kind, now, history, likes, query, onClear, store, update, onPlaylist }) => {
  const q = query.trim().toLowerCase();
  const [sort, setSort] = useState<"recent" | "az">("recent");
  const [open, setOpen] = useState<string | null>(null);
  const liked = useLikes();
  const known = history ?? [];
  const rows: { key: string; title: string; artist: string; album: string; source: string; at: number; dur: number; art: string | null }[] = kind === "history"
    ? playedSongs(history, now.title).map((h) => ({ key: `${h.title}-${h.atMs}`, title: h.title, artist: h.artist, album: h.album, source: h.sourceLabel, at: h.atMs, dur: h.durationMs, art: coverFor(h.title, h.artist, known, h.art) }))
    : likes.map((h) => ({ key: `${h.title}-${h.at}`, title: h.title, artist: h.artist, album: "", source: h.source, at: h.at, dur: 0, art: coverFor(h.title, h.artist, known) }));
  const rowRef = (r: (typeof rows)[number]): SongRef => ({ title: r.title, artist: r.artist, album: r.album, source: r.source, art: r.art, durationMs: r.dur });
  const found = q ? rows.filter((r) => `${r.title} ${r.artist}`.toLowerCase().includes(q)) : rows;
  const shown = sort === "az" ? [...found].sort((x, y) => x.title.localeCompare(y.title)) : found;
  const focusSearch = () => document.querySelector<HTMLInputElement>(".lm-search input")?.focus();
  return (
    <section className="lm-list" aria-label={kind === "history" ? "Recent" : "Liked"}>
      <div className="lm-list-head">
        <button type="button" data-weight="light" className="lm-tool is-bare" aria-label="Search your songs" data-tip="Search your songs" onClick={focusSearch}><Search size={16} /></button>
        {q && <span className="lm-list-n">{shown.length} of {rows.length} match "{query.trim()}"</span>}
        {q && <button type="button" data-weight="light" className="lens-raised is-small is-quiet" onClick={onClear}>Clear search</button>}
        <span className="lm-spacer" />
        <button type="button" data-weight="light" className="lm-tool is-bare" aria-label={sort === "az" ? "Sort by most recent" : "Sort A to Z"} data-tip={sort === "az" ? "Sort by most recent" : "Sort A to Z"} onClick={() => setSort(sort === "az" ? "recent" : "az")}><ArrowDownUp size={16} /></button>
      </div>
      <div className="lm-list-rows" role="list">
        {shown.map((r, i) => {
          const isLike = kind === "liked" || isLiked(liked, r.title, r.artist);
          return (
            <div key={r.key} role="listitem" className="lm-row" {...dragSong(rowRef(r))}>
              <span className="lm-row-i lm-mono">{i + 1}</span>
              <Cover src={r.art} className="lm-row-art" />
              <span className="lm-row-title">{r.title}{isLike && <Heart size={12} fill="currentColor" className="lm-row-heart" aria-label="Liked" />}</span>
              <span className="lm-row-artist">{r.artist}</span>
              <span className="lm-row-meta"><b>{r.source}</b><span>{agoLabel(r.at)}</span></span>
              <span className="lm-row-dur lm-mono">{r.dur > 0 ? formatTime(r.dur) : ""}</span>
              <span className="lm-menu-wrap">
                <button type="button" data-weight="light" className="lm-tool is-bare" aria-label={`Options for ${r.title}`} data-tip={`Options for ${r.title}`} aria-haspopup="menu" aria-expanded={open === r.key} onClick={() => setOpen(open === r.key ? null : r.key)}><Ellipsis size={16} /></button>
                {open === r.key && (
                  <div className="lm-menu" role="menu">
                    <button type="button" role="menuitem" data-weight="light" onClick={() => (setOpen(null), toggleLike({ title: r.title, artist: r.artist, source: r.source }))}><Heart size={14} fill={isLike ? "currentColor" : "none"} aria-hidden /> {isLike ? "Unlike" : "Like"}</button>
                    <button type="button" role="menuitem" data-weight="light" onClick={() => { setOpen(null); navigator.clipboard?.writeText([r.title, r.artist].filter(Boolean).join(" — ")).catch(oops("copy it")); }}><Copy size={14} aria-hidden /> Copy song</button>
                    <AddToPlaylistItems song={rowRef(r)} store={store} update={update} onDone={(_, id) => { setOpen(null); if (id) onPlaylist(id); }} />
                  </div>
                )}
              </span>
            </div>
          );
        })}
        {shown.length === 0 && (
          <div className="lm-q-empty">
            {q ? `Nothing here matches "${query.trim()}".` : kind === "history" ? "Songs you play on this PC show up here." : "No liked songs yet. Press Like on a song and it's kept here, on this PC."}
          </div>
        )}
      </div>
    </section>
  );
};

/** A song's cover, or a quiet note tile when Lens never saw one (no made-up colours). */
const Cover: React.FC<{ src: string | null | undefined; className: string }> = ({ src, className }) =>
  src ? <img className={className} src={src} alt="" loading="lazy" /> : <span className={`${className} lm-cover-none`} aria-hidden><Music2 size={14} /></span>;

/** "5 min ago", "2 h ago", "3 days ago". */
function agoLabel(at: number): string {
  if (!at) return "";
  const m = Math.max(0, Math.round((Date.now() - at) / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

/** The window's own title bar: drag it to move the window, double-click it to maximise, and the
 *  traffic lights close, minimise and zoom, as on every Lens window (DESIGN.md §3.5). With more
 *  than one app playing, the source picker sits here so it's in one place. */
const TitleBar: React.FC<{
  now: NP | null; onClose?: () => void; onMinimize?: () => void; onMaximize?: () => void; controls?: { style?: string; order?: string }; picker?: boolean;
}> = ({ now, onClose, onMinimize, onMaximize, controls, picker }) => {
  const order = controls?.order === "green-yellow-red" || controls?.order === "red-yellow-green" ? controls.order : "yellow-green-red";
  // The rail lists the apps playing; without the rail (compact) the picker sits here instead.
  const many = !!picker && !!now?.hasSession && now.sessions.length > 1;
  return (
    <div className="lm-titlebar" data-tauri-drag-region>
      {!picker && !now?.hasSession && <span className="lm-tb-name" data-tauri-drag-region><LensMusicMark size={18} /> Lens Music</span>}
      {many ? (
        <label className="lm-tb-source">
          <span className="lm-sr">Playing from</span>
          <select className="lens-pill-input is-small" value={now!.sessionId} onChange={(e) => music.selectSession(e.target.value)}>
            {now!.sessions.map((s) => <option key={s.id} value={s.id}>{s.label}{s.playing ? " · playing" : ""}</option>)}
          </select>
        </label>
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
  /** For lyric cards: the song and its cover. */
  song: { title: string; artist: string; art: string | null };
}> = ({ result, position, offset, canSeek, enabled, onEnable, songOffset, onNudge, onResetNudge, translateOn, translation, translated, view, onView, song }) => {
  const box = useRef<HTMLDivElement>(null);
  const [cardNote, setCardNote] = useState<string | null>(null);
  useEffect(() => setCardNote(null), [song.title]);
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
  // A lyric card of this line (and the next when it's short): copied, or saved when it can't be.
  const makeCard = (at: number) => {
    const shown = lines.map((l, i) => (view === "translated" && translated?.[i]?.trim() ? translated[i]!.trim() : l.text));
    const picked = cardLines(shown, at);
    if (!picked.length) return setCardNote("That line has no words to put on a card.");
    setCardNote("Making the card…");
    const accent = getComputedStyle(box.current ?? document.body).getPropertyValue("--lens-accent-ui").trim() || "#ffffff";
    drawCard({ lines: picked, title: song.title, artist: song.artist }, song.art, accent)
      .then((b) => shareCard(b, `${song.title} - lyric card`))
      .then((how) => setCardNote(how === "copied" ? "Lyric card copied. Paste it anywhere." : "Lyric card saved to your Downloads folder."))
      .catch((e) => setCardNote(String(e instanceof Error ? e.message : e)));
  };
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
      <button type="button" data-weight="medium" className="lens-raised is-small" onClick={() => makeCard(Math.max(0, cur))}>
        <ImageDown size={13} aria-hidden /> Lyric card
      </button>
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
      {cardNote && <div className="lm-note" role="status">{cardNote} <span className="lm-note-hint">Right-click any line for a card of it.</span></div>}
    </div>
    <section className="lm-lyrics" ref={box} aria-label="Lyrics" aria-live="off">
      {lines.map((l, i) => {
        const t = (translated?.[i] ?? "").trim();
        const text = view === "translated" && t ? t : l.text || "♪";
        return (
          <button key={i} type="button" data-weight="light" data-i={i} data-state={synced ? lineState(i, cur) : "plain"}
            className="lm-line" style={synced ? lineStyle(i, cur) : undefined}
            disabled={!synced || !canSeek} onClick={() => music.control("seek", l.startMs)}
            onContextMenu={(e) => (e.preventDefault(), e.stopPropagation(), makeCard(i))}>
            {text}
            {view === "both" && t && t !== l.text.trim() && <span className="lm-line-sub">{t}</span>}
          </button>
        );
      })}
      {hasTranslation && translation.saved && <div className="lm-credit lm-mono">Translated by {translation.saved.provider} · saved on this PC</div>}
      {result.source === "lrclib" && (
        <div className="lm-credit lm-mono">Lyrics from LRCLIB</div>
      )}
    </section>
    </>
  );
};

const lineStyle = (i: number, cur: number): React.CSSProperties => ({ opacity: lineOpacity(i, cur) });

// ------------------------------------------------------------------------------ queue

/** The right column: the song playing now, then what plays next (Spotify's queue, when its library
 *  is connected) or what played before it, and when it all ends, with the sleep timer. */
const SIDE_TAB = "lens.music.sideTab.v1";

/** Lyrics in the side column: the current line bright and kept in view; a click on a line seeks
 *  there when the player allows it. */
const SideLyrics: React.FC<{ result: LyricsResult; position: number; offset: number; canSeek: boolean }> = ({ result, position, offset, canSeek }) => {
  const box = useRef<HTMLDivElement>(null);
  const lines = result.lines ?? [];
  const cur = result.synced ? currentLine(lines, position, offset) : -1;
  useEffect(() => {
    const b = box.current;
    const el = b?.querySelector<HTMLElement>(`[data-i="${Math.max(0, cur)}"]`);
    if (!b || !el || cur < 0) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    b.scrollTo({ top: Math.max(0, el.offsetTop - b.clientHeight * 0.3), behavior: reduced ? "auto" : "smooth" });
  }, [cur]);
  return (
    <div className="lm-q-lyrics" ref={box} role="tabpanel" aria-label="Lyrics">
      {lines.map((l, i) => (
        <button key={i} type="button" data-weight="light" data-i={i} className={`lm-q-line${i === cur ? " is-now" : i < cur ? " is-past" : ""}`}
          disabled={!result.synced || !canSeek} onClick={() => music.control("seek", l.startMs)}>{l.text || "♪"}</button>
      ))}
    </div>
  );
};

const QueuePanel: React.FC<{
  now: NP; art: string; position: number; queue: Queue | null; history: Played[]; connected: boolean; sleepOpen: boolean; setSleepOpen: (v: boolean) => void;
  /** Set while the stage lists Played before: this column shows Liked then, so nothing shows twice. */
  likes: LikedSong[] | null;
  /** The song's lyrics for the column's Lyrics tab (null while the stage itself shows them). */
  lyrics: LyricsResult | null; offset: number; canSeek: boolean;
  /** Settings › Music › Live cover: Now playing as a big, moving cover (LiveCover.tsx). */
  live?: boolean; onSong?: () => void;
}> = ({ now, art, position, queue, history, connected, sleepOpen, setSleepOpen, likes, lyrics, offset, canSeek, live, onSong }) => {
  // The column's second tab: the lyrics beside whatever page the stage shows (ORION's reference, 12-09).
  const [tab, setTabRaw] = useState<"list" | "lyrics">(() => (localStorage.getItem(SIDE_TAB) === "lyrics" ? "lyrics" : "list"));
  const setTab = (t: "list" | "lyrics") => { setTabRaw(t); try { localStorage.setItem(SIDE_TAB, t); } catch { /* private mode: the tab just isn't kept */ } };
  const hasLyrics = !!lyrics?.found && (lyrics.lines?.length ?? 0) > 0;
  const showLyrics = tab === "lyrics" && hasLyrics;
  const remainingTrack = Math.max(0, now.durationMs - position);
  const items = connected && queue ? queue.items : [];
  const total = connected ? queueRemaining(remainingTrack, items) : remainingTrack;
  const sleepLabel = now.sleepEndOfTrack ? "Pauses at the end of this song" : now.sleepAtMs ? `Pauses at ${new Date(now.sleepAtMs).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "";
  const recents = playedSongs(history, now.title).slice(0, 12);
  const known = history ?? [];
  // Liked replaces Played before here only when there is something liked to show.
  const showLiked = !connected && !!likes && likes.length > 0;
  const rows = showLiked
    ? likes!.slice(0, 12).map((h) => ({ key: `${h.title}-${h.at}`, art: coverFor(h.title, h.artist, known), title: h.title, sub: [h.artist, h.source].filter(Boolean).join(" – "), explicit: false }))
    : connected
    ? items.map((t, i) => ({ key: `${t.uri}-${i}`, art: t.image || coverFor(t.title, t.artists, known), title: t.title, sub: [t.artists, t.album].filter(Boolean).join(" – "), explicit: t.explicit }))
    : recents.map((h) => ({ key: `${h.title}-${h.atMs}`, art: coverFor(h.title, h.artist, known, h.art), title: h.title, sub: [h.artist, h.album || h.sourceLabel].filter(Boolean).join(" – "), explicit: false }));
  return (
    <aside className="lm-queue" aria-label={connected ? "Playing next" : "Recent"}>
      <div className="lm-q-pills">
        <span className="lm-tool-group">
          <button type="button" data-weight="medium" className="lm-tool" aria-label="Shuffle" data-tip="Shuffle" aria-pressed={!!now.shuffle} disabled={!now.controls.shuffle} onClick={() => music.control("shuffle", now.shuffle ? 0 : 1)}><Shuffle size={15} /></button>
          <button type="button" data-weight="medium" className="lm-tool" aria-label={now.repeat === "track" ? "Repeat: this song" : now.repeat === "list" ? "Repeat: all" : "Repeat: off"} data-tip={now.repeat === "track" ? "Repeat: this song" : now.repeat === "list" ? "Repeat: all" : "Repeat: off"} aria-pressed={(now.repeat ?? "none") !== "none"} disabled={!now.controls.repeat}
            onClick={() => music.control("repeat", (now.repeat ?? "none") === "none" ? 2 : now.repeat === "list" ? 1 : 0)}>{now.repeat === "track" ? <Repeat1 size={15} /> : <Repeat size={15} />}</button>
        </span>
      </div>
      <div className="lm-q-head"><span className="lm-q-title">Now playing</span></div>
      {live ? (
        <LiveCover art={art} title={now.title} artist={now.artist} album={now.album} playing={now.status === "playing"} onOpen={onSong} />
      ) : (
      <div className="lm-q-row is-now">
        <img className="lm-q-art" src={art} alt="" />
        <span className="lm-q-text">
          <span className="lm-q-name">{now.title}</span>
          <span className="lm-q-sub">{[now.artist, now.album].filter(Boolean).join(" – ")}</span>
        </span>
        {now.status === "playing" && <Bars />}
      </div>
      )}

      <div className="lm-q-head is-next">
        {hasLyrics ? (
          <span className="lm-q-tabs" role="tablist" aria-label="Side column">
            <button type="button" role="tab" data-weight="light" className="lm-q-tab" aria-selected={!showLyrics} onClick={() => setTab("list")}>{connected ? "Playing next" : showLiked ? "Liked" : "Recent"}</button>
            <button type="button" role="tab" data-weight="light" className="lm-q-tab" aria-selected={showLyrics} onClick={() => setTab("lyrics")}>Lyrics</button>
          </span>
        ) : <span className="lm-q-title">{connected ? "Playing next" : showLiked ? "Liked" : "Recent"}</span>}
        {!showLyrics && <span className="lm-q-count">{connected ? `${items.length} from Spotify` : showLiked ? `${likes!.length} on this PC` : `${recents.length} on this PC`}</span>}
      </div>
      {showLyrics ? <SideLyrics result={lyrics!} position={position} offset={offset} canSeek={canSeek} /> : (
      <div className="lm-q-list">
        {rows.map((r, i) => (
          <div key={r.key} className="lm-q-row">
            <span className="lm-q-i lm-mono">{i + 1}</span>
            <Cover src={r.art} className="lm-q-art" />
            <span className="lm-q-text">
              <span className="lm-q-name">{r.title}{r.explicit && <span className="lm-explicit" aria-label="Explicit">E</span>}</span>
              <span className="lm-q-sub">{r.sub}</span>
            </span>
          </div>
        ))}
        {rows.length === 0 && (
          <div className="lm-q-empty">{connected ? "Nothing queued. Spotify's AutoPlay picks the next song when this one ends." : showLiked ? "No liked songs yet. Press Like on a song and it's kept here, on this PC." : "Songs you play on this PC show up here."}</div>
        )}
      </div>
      )}

      <div className="lm-q-foot">
        <div className="lm-menu-wrap">
          <button type="button" data-weight="medium" className={`lens-raised is-small lm-ends ${sleepLabel ? "is-on" : ""}`} aria-expanded={sleepOpen} aria-haspopup="menu" aria-label="Sleep timer" data-tip="Sleep timer" onClick={() => setSleepOpen(!sleepOpen)}>
            {now.durationMs > 0 && <span className="lm-mono">{endTimeLabel(total, new Date())}</span>}
            <Moon size={13} aria-hidden />
          </button>
          {sleepOpen && (
            <div className="lm-menu lm-menu-left" role="menu">
              {SLEEP_CHOICES.map((c) => (
                <button key={c.label} type="button" role="menuitem" data-weight="light" onClick={() => (music.sleep(c.minutes, !!c.end), setSleepOpen(false))}>{c.label}</button>
              ))}
            </div>
          )}
        </div>
        {sleepLabel && <span className="lm-q-sleep">{sleepLabel}</span>}
      </div>
    </aside>
  );
};

// ------------------------------------------------------------------------------ player bar

/** The player bar floats at the foot of the stage: the seek line on top; the transport and Like on
 *  the left; the song in the middle; sound and Immersive on the right. Lyrics and window size are on
 *  the stage's toolbar. As the bar narrows it gives way in steps (musicAlign.css): the volume
 *  slider folds into its icon, the song text shortens, then Shuffle, Repeat and Sound output move
 *  into More, so nothing ever sits on top of anything else. */
const PlayerBar: React.FC<{
  now: NP; position: number; volume: number | null; setVolume: (v: number) => void;
  art: string; liked: boolean; onLike: () => void; onImmersive: () => void;
  /** Lyrics on the stage, and the side column (null where there is none, the mini player). */
  lyricsOn: boolean; onLyrics: () => void; queueOn: boolean | null; queueLabel: string; onQueue: () => void;
  /** The now-playing box (ORION, 12-09: "this should be clickable too"): the cover and title go to the
   *  playing song on the stage, the album and each artist open their own pages. */
  onSong?: () => void; onAlbum?: () => void; onArtist?: (name: string) => void;
}> = ({ now, position, volume, setVolume, art, liked, onLike, onImmersive, lyricsOn, onLyrics, queueOn, queueLabel, onQueue, onSong, onAlbum, onArtist }) => {
  const playing = now.status === "playing";
  const dur = now.durationMs;
  const [more, setMore] = useState(false);
  const volRef = useRef<HTMLInputElement>(null);
  const pct = dur > 0 ? Math.min(100, (position / dur) * 100) : 0;
  const repeat = now.repeat ?? "none";
  const nextRepeat = repeat === "none" ? 2 : repeat === "list" ? 1 : 0;
  const repeatLabel = repeat === "track" ? "Repeat: this song" : repeat === "list" ? "Repeat: all" : "Repeat: off";
  return (
    <div className="lm-bar" role="region" aria-label="Player">
      <div className="lm-scrub">
        <span className="lm-mono lm-time">{formatTime(position)}</span>
        <input type="range" min={0} max={Math.max(1, dur)} value={Math.min(position, dur)} disabled={!now.controls.seek || dur <= 0}
          aria-label="Seek" style={{ ["--lm-pct" as string]: `${pct}%` }}
          onChange={(e) => music.control("seek", Number(e.target.value))} />
        <span className="lm-mono lm-time">-{formatTime(Math.max(0, dur - position))}</span>
      </div>
      <div className="lm-bar-row">
        <div className="lm-transport">
          <button type="button" data-weight="medium" className="lm-bar-btn" aria-label="Shuffle" data-tip="Shuffle" aria-pressed={!!now.shuffle} disabled={!now.controls.shuffle} onClick={() => music.control("shuffle", now.shuffle ? 0 : 1)}><Shuffle size={16} /></button>
          <button type="button" data-weight="medium" className="lm-bar-btn" aria-label="Previous" data-tip="Previous" disabled={!now.controls.prev} onClick={() => music.control("prev")}><SkipBack size={17} fill="currentColor" /></button>
          <span className="lm-play-ring" data-playing={playing ? "" : undefined}>
            <button type="button" data-weight="heavy" className="lens-raised is-icon is-primary lm-play" aria-label={playing ? "Pause" : "Play"} data-tip={playing ? "Pause" : "Play"} disabled={!(playing ? now.controls.pause : now.controls.play)} onClick={() => music.control("play_pause")}>
              {playing ? <Pause size={18} fill="currentColor" strokeWidth={2} /> : <Play size={18} fill="currentColor" strokeWidth={2} className="lm-play-glyph" />}
            </button>
          </span>
          <button type="button" data-weight="medium" className="lm-bar-btn" aria-label="Next" data-tip="Next" disabled={!now.controls.next} onClick={() => music.control("next")}><SkipForward size={17} fill="currentColor" /></button>
          <button type="button" data-weight="medium" className="lm-bar-btn" aria-label={repeatLabel} data-tip={repeatLabel} aria-pressed={repeat !== "none"} disabled={!now.controls.repeat} onClick={() => music.control("repeat", nextRepeat)}>
            {repeat === "track" ? <Repeat1 size={16} /> : <Repeat size={16} />}
          </button>
          <span className="lm-bar-sep" aria-hidden />
          <button type="button" data-weight="medium" className="lm-bar-btn lm-bar-like" aria-label={liked ? "Unlike" : "Like"} data-tip={liked ? "Unlike" : "Like"} aria-pressed={liked} onClick={onLike}><Heart size={16} fill={liked ? "currentColor" : "none"} /></button>
        </div>
        <div className={`lm-bar-song${onSong ? " is-live" : ""}`}>
          {onSong && <button type="button" data-weight="light" className="lm-bar-open" aria-label={`Show ${now.title || "the playing song"}`} data-tip="Show the playing song" onClick={onSong} />}
          <img className="lm-bar-art" src={art} alt="" />
          <span className="lm-bar-text">
            <span className="lm-bar-name">{now.title}</span>
            <span className="lm-bar-sub">
              {now.album && (onAlbum
                ? <button type="button" data-weight="light" className="lm-bar-link" onClick={onAlbum}>{now.album}</button>
                : now.album)}
              {now.album && now.artist ? " – " : ""}
              {onArtist
                ? splitArtists(now.artist).map((a, i, all) => (
                  <React.Fragment key={a}>{i > 0 && (i === all.length - 1 ? " & " : ", ")}<button type="button" data-weight="light" className="lm-bar-link" onClick={() => onArtist(a)}>{a}</button></React.Fragment>
                ))
                : now.artist}
            </span>
          </span>
        </div>
        <div className="lm-bar-right">
          <span className="lm-volwrap">
            <button type="button" data-weight="light" className="lm-vol-key" aria-label={`Volume ${volume ?? 50}%`} onClick={() => volRef.current?.focus()}><Volume2 size={16} /></button>
            <input ref={volRef} type="range" className="lm-vol" min={0} max={100} value={volume ?? 50} aria-label="Volume" disabled={volume === null}
              style={{ ["--lm-pct" as string]: `${volume ?? 50}%` }}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                invoke("set_volume_cmd", { level: v }).catch(quiet); // the next change tries again
              }} />
          </span>
          <button type="button" data-weight="medium" className="lm-bar-btn lm-bar-extra" aria-label="Lyrics (L)" data-tip="Lyrics (L)" aria-pressed={lyricsOn} onClick={onLyrics}><Mic2 size={15} /></button>
          {queueOn !== null && <button type="button" data-weight="medium" className="lm-bar-btn lm-bar-extra" aria-label={`${queueLabel} (Q)`} data-tip={`${queueLabel} (Q)`} aria-pressed={queueOn} onClick={onQueue}><ListMusic size={15} /></button>}
          <button type="button" data-weight="medium" className="lm-bar-btn lm-bar-out lm-bar-extra" aria-label="Sound output" data-tip="Sound output" onClick={() => invoke("open_windows_setting_cmd", { uri: "ms-settings:sound" }).catch(oops("open Sound settings"))}><Speaker size={15} /></button>
          <span className="lm-bar-morewrap" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setMore(false); }}
            onKeyDown={(e) => { if (e.key === "Escape") setMore(false); }}>
            <button type="button" data-weight="medium" className="lm-bar-btn lm-bar-more" aria-label="More" data-tip="More" aria-expanded={more} onClick={() => setMore(!more)}><Ellipsis size={16} /></button>
            {more && (
              <span className="lm-bar-menu" role="menu" aria-label="More">
                <button type="button" role="menuitemcheckbox" aria-checked={!!now.shuffle} data-weight="light" className="lm-bar-menu-item" disabled={!now.controls.shuffle} onClick={() => music.control("shuffle", now.shuffle ? 0 : 1)}><Shuffle size={15} aria-hidden /> Shuffle</button>
                <button type="button" role="menuitem" data-weight="light" className="lm-bar-menu-item" disabled={!now.controls.repeat} onClick={() => music.control("repeat", nextRepeat)}>{repeat === "track" ? <Repeat1 size={15} aria-hidden /> : <Repeat size={15} aria-hidden />} {repeatLabel}</button>
                <button type="button" role="menuitemcheckbox" aria-checked={lyricsOn} data-weight="light" className="lm-bar-menu-item" onClick={() => { setMore(false); onLyrics(); }}><Mic2 size={15} aria-hidden /> Lyrics</button>
                {queueOn !== null && <button type="button" role="menuitemcheckbox" aria-checked={queueOn} data-weight="light" className="lm-bar-menu-item" onClick={() => { setMore(false); onQueue(); }}><ListMusic size={15} aria-hidden /> {queueLabel}</button>}
                <button type="button" role="menuitem" data-weight="light" className="lm-bar-menu-item" onClick={() => { setMore(false); invoke("open_windows_setting_cmd", { uri: "ms-settings:sound" }).catch(oops("open Sound settings")); }}><Speaker size={15} aria-hidden /> Sound output</button>
              </span>
            )}
          </span>
          <button type="button" data-weight="medium" className="lm-bar-btn" aria-label="Immersive (F11)" data-tip="Immersive (F11)" onClick={onImmersive}><Expand size={15} /></button>
        </div>
      </div>
    </div>
  );
};

export default NowPlayingView;
