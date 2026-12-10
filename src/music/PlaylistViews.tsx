import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Ellipsis, Folder, FolderPlus, GripVertical, ImagePlus, ListMusic, ListPlus, Music2, Play, Plus, Search, SquareArrowOutUpRight, Trash2, X } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { music } from "./api";
import { formatTime } from "./model";
import type { LibSong } from "./library";
import { oops } from "../ui/oops";
import "./playlists.css";
import { Bars } from "./Bars";
import {
  PL_EVENT, PL_KEY, addSongs, createFolder, createPlaylist, inPlaylist, loadStore, mosaic, moveSong, moveToFolder, openPlace, openTarget,
  removeFolder, removePlaylist, removeSong, renameFolder, renamePlaylist, restorePlaylist, saveStore, setCover, shrinkCover, toggleFolder,
  type PlSong, type PlStore, type Playlist,
} from "./playlists";

// Lens playlists (ORION, 2026-12-09): made in the left pane, filled from anywhere (a song's menu,
// dragging a song onto a playlist, or searching on the playlist's own page), grouped in folders.
// Play queues the list on Spotify when that optional connection is on; otherwise each song opens
// where it played, and the page says so plainly (docs/plans/lens-music.md §Playlists).

/** The saved playlists, kept in step across every Lens window. */
export function usePlaylists(): [PlStore, (f: (s: PlStore) => PlStore) => void] {
  const [store, setStore] = useState<PlStore>(loadStore);
  useEffect(() => {
    const again = () => setStore(loadStore());
    const other = (e: StorageEvent) => e.key === PL_KEY && again();
    window.addEventListener(PL_EVENT, again);
    window.addEventListener("storage", other);
    return () => (window.removeEventListener(PL_EVENT, again), window.removeEventListener("storage", other));
  }, []);
  return [store, (f) => setStore(saveStore(f(loadStore())))];
}

export type SongRef = Omit<PlSong, "addedMs">;
const SONG_MIME = "application/x-lens-song";
const LIST_MIME = "application/x-lens-playlist";

/** Lets a song row be dragged onto a playlist in the left pane. */
export const dragSong = (song: SongRef) => ({
  draggable: true,
  onDragStart: (e: React.DragEvent) => {
    e.dataTransfer.setData(SONG_MIME, JSON.stringify(song));
    e.dataTransfer.setData("text/plain", [song.title, song.artist].filter(Boolean).join(" — "));
    e.dataTransfer.effectAllowed = "copy";
  },
});
const droppedSong = (e: React.DragEvent): SongRef | null => {
  try {
    const v = JSON.parse(e.dataTransfer.getData(SONG_MIME) || "null");
    return v && typeof v.title === "string" ? v : null;
  } catch {
    return null; // not a song: the drop does nothing
  }
};
const isSongDrag = (e: React.DragEvent) => e.dataTransfer.types.includes(SONG_MIME);
const isListDrag = (e: React.DragEvent) => e.dataTransfer.types.includes(LIST_MIME);

export const songFromLib = (s: LibSong): SongRef => ({ title: s.title, artist: s.artist, album: s.album, source: s.source, art: s.art, durationMs: s.durationMs });

/** "Add to playlist" menu items for one song, or for a whole album (`song` as a list, `name` for a
 *  new playlist made from it). */
export const AddToPlaylistItems: React.FC<{ song: SongRef | SongRef[]; name?: string; store: PlStore; update: (f: (s: PlStore) => PlStore) => void; onDone: (msg: string, open?: string) => void }> = ({ song, name, store, update, onDone }) => {
  const list = Array.isArray(song) ? song : [song];
  return (
    <>
      <div className="lm-menu-label" role="presentation">Add to playlist</div>
      {store.playlists.slice(0, 8).map((p) => {
        const there = list.length > 0 && list.every((x) => inPlaylist(p, x));
        return (
          <button key={p.id} type="button" role="menuitem" data-weight="light" disabled={there}
            onClick={() => { update((s) => addSongs(s, p.id, list)[0]); onDone(`Added to ${p.name}`); }}>
            <ListMusic size={14} aria-hidden /> {p.name}{there && <span className="lm-menu-note">Added</span>}
          </button>
        );
      })}
      <button type="button" role="menuitem" data-weight="light" disabled={list.length === 0}
        onClick={() => { let id = ""; update((s) => { const [n, made] = createPlaylist(s, { name, songs: list.map((x) => ({ ...x, addedMs: Date.now() })) }); id = made; return n; }); onDone("Made a new playlist", id); }}>
        <ListPlus size={14} aria-hidden /> {name ? `New playlist "${name}"` : "Make a new playlist"}
      </button>
    </>
  );
};

/** A playlist's cover: the picked picture, or up to four of its songs' covers, or a quiet tile. */
export const PlCover: React.FC<{ p: Playlist; className: string }> = ({ p, className }) => {
  if (p.cover) return <img className={className} src={p.cover} alt="" />;
  const m = mosaic(p);
  if (m.length >= 4) return <span className={`${className} lm-pl-mosaic`} aria-hidden>{m.map((a) => <img key={a} src={a} alt="" />)}</span>;
  if (m.length > 0) return <img className={className} src={m[0]} alt="" />;
  return <span className={`${className} lm-cover-none`} aria-hidden><ListMusic size={14} /></span>;
};

// ---------------------------------------------------------------------------------- Left pane

export const PlaylistRail: React.FC<{
  store: PlStore; update: (f: (s: PlStore) => PlStore) => void; current: string | null; onOpen: (id: string) => void;
  /** The song playing now: a playlist holding it shows the moving bars. */
  playing?: { title: string; artist: string } | null;
}> = ({ store, update, current, onOpen, playing }) => {
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ p: Playlist; at: number } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo]);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 1200);
    return () => clearTimeout(t);
  }, [flash]);

  const newPlaylist = (folder: string | null = null) => {
    let id = "";
    update((s) => { const [n, made] = createPlaylist(s, { folder }); id = made; return n; });
    setAdding(false);
    onOpen(id);
  };
  const newFolder = () => {
    let id = "";
    update((s) => { const [n, made] = createFolder(s); id = made; return n; });
    setAdding(false);
    setRenaming(id);
  };
  const del = (p: Playlist) => {
    setMenu(null);
    setUndo({ p, at: store.playlists.findIndex((x) => x.id === p.id) });
    update((s) => removePlaylist(s, p.id));
  };
  const drop = (e: React.DragEvent, target: { playlist?: string; folder?: string | null }) => {
    e.preventDefault();
    setOver(null);
    const song = droppedSong(e);
    if (song && target.playlist) {
      const id = target.playlist;
      update((s) => addSongs(s, id, [song])[0]);
      setFlash(id);
      return;
    }
    const list = e.dataTransfer.getData(LIST_MIME);
    if (list && target.folder !== undefined) update((s) => moveToFolder(s, list, target.folder ?? null));
  };

  const name = (id: string, value: string, save: (v: string) => void) => (
    <input className="lm-pl-rename" defaultValue={value} aria-label="Name" autoFocus maxLength={80}
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") (e.currentTarget.value = value, e.currentTarget.blur());
      }}
      onBlur={(e) => { save(e.currentTarget.value); setRenaming((r) => (r === id ? null : r)); }} />
  );

  const item = (p: Playlist, nested: boolean) => (
    <div key={p.id} className={`lm-pl-item${nested ? " is-nested" : ""}${over === p.id ? " is-over" : ""}${flash === p.id ? " is-flash" : ""}`}
      onDragOver={(e) => { if (isSongDrag(e)) (e.preventDefault(), setOver(p.id)); }} onDragLeave={() => setOver((o) => (o === p.id ? null : o))}
      onDrop={(e) => drop(e, { playlist: p.id })}
      onContextMenu={(e) => (e.preventDefault(), e.stopPropagation(), setMenu(p.id))}>
      {renaming === p.id ? (
        <span className="lm-nav-item is-editing"><PlCover p={p} className="lm-pl-thumb" />{name(p.id, p.name, (v) => update((s) => renamePlaylist(s, p.id, v)))}</span>
      ) : (
        <button type="button" data-weight="light" className="lm-nav-item" aria-current={current === p.id ? "page" : undefined}
          draggable onDragStart={(e) => (e.dataTransfer.setData(LIST_MIME, p.id), (e.dataTransfer.effectAllowed = "move"))}
          onClick={() => onOpen(p.id)} onDoubleClick={() => setRenaming(p.id)}>
          <PlCover p={p} className="lm-pl-thumb" /><span className="lm-nav-label">{p.name}</span>
          {playing && p.songs.some((x) => x.title.toLowerCase() === playing.title.toLowerCase() && x.artist.toLowerCase() === playing.artist.toLowerCase())
            ? <Bars /> : p.songs.length > 0 && <span className="lm-nav-n">{p.songs.length}</span>}
        </button>
      )}
      {menu === p.id && (
        <div className="lm-menu lm-menu-down lm-pl-menu" role="menu" aria-label={p.name} onMouseLeave={() => setMenu(null)}>
          <button type="button" role="menuitem" data-weight="light" onClick={() => (setMenu(null), onOpen(p.id))}>Open</button>
          <button type="button" role="menuitem" data-weight="light" onClick={() => (setMenu(null), setRenaming(p.id))}>Rename</button>
          {store.folders.length > 0 && <div className="lm-menu-label" role="presentation">Move to</div>}
          {store.folders.filter((f) => f.id !== p.folder).map((f) => (
            <button key={f.id} type="button" role="menuitem" data-weight="light" onClick={() => (setMenu(null), update((s) => moveToFolder(s, p.id, f.id)))}><Folder size={14} aria-hidden /> {f.name}</button>
          ))}
          {p.folder && <button type="button" role="menuitem" data-weight="light" onClick={() => (setMenu(null), update((s) => moveToFolder(s, p.id, null)))}>Out of the folder</button>}
          <button type="button" role="menuitem" data-weight="light" className="is-danger" onClick={() => del(p)}><Trash2 size={14} aria-hidden /> Delete playlist</button>
        </div>
      )}
    </div>
  );

  const loose = store.playlists.filter((p) => !p.folder);
  return (
    <>
      <div className="lm-rail-section lm-pl-head">
        <span>Playlists</span>
        <span className="lm-menu-wrap">
          <button type="button" data-weight="light" className="lm-pl-add" aria-label="New playlist or folder" data-tip="New playlist or folder" aria-haspopup="menu" aria-expanded={adding} onClick={() => setAdding(!adding)}><Plus size={14} /></button>
          {adding && (
            <div className="lm-menu lm-menu-down lm-pl-menu" role="menu" onMouseLeave={() => setAdding(false)}>
              <button type="button" role="menuitem" data-weight="light" onClick={() => newPlaylist()}><ListPlus size={14} aria-hidden /> New playlist</button>
              <button type="button" role="menuitem" data-weight="light" onClick={newFolder}><FolderPlus size={14} aria-hidden /> New folder</button>
            </div>
          )}
        </span>
      </div>
      <nav className="lm-nav lm-pl-nav" aria-label="Playlists"
        onDragOver={(e) => { if (isListDrag(e)) e.preventDefault(); }} onDrop={(e) => { if (isListDrag(e)) drop(e, { folder: null }); }}>
        {store.playlists.length === 0 && store.folders.length === 0 && (
          <button type="button" data-weight="light" className="lm-nav-item lm-pl-first" onClick={() => newPlaylist()}>
            <span className="lm-pl-thumb lm-pl-thumb-add" aria-hidden><Plus size={14} /></span><span className="lm-nav-label">New playlist</span>
          </button>
        )}
        {store.folders.map((f) => {
          const inside = store.playlists.filter((p) => p.folder === f.id);
          return (
            <div key={f.id} className={`lm-pl-folder${over === f.id ? " is-over" : ""}`}
              onDragOver={(e) => { if (isListDrag(e)) (e.preventDefault(), e.stopPropagation(), setOver(f.id)); }} onDragLeave={() => setOver((o) => (o === f.id ? null : o))}
              onDrop={(e) => { if (isListDrag(e)) (e.stopPropagation(), drop(e, { folder: f.id })); }}
              onContextMenu={(e) => (e.preventDefault(), e.stopPropagation(), setMenu(f.id))}>
              {renaming === f.id ? (
                <span className="lm-nav-item is-editing"><Folder size={16} aria-hidden />{name(f.id, f.name, (v) => update((s) => renameFolder(s, f.id, v)))}</span>
              ) : (
                <button type="button" data-weight="light" className="lm-nav-item" aria-expanded={f.open} onClick={() => update((s) => toggleFolder(s, f.id))} onDoubleClick={() => setRenaming(f.id)}>
                  {f.open ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}<Folder size={15} aria-hidden /><span className="lm-nav-label">{f.name}</span>
                  {!f.open && inside.length > 0 && <span className="lm-nav-n">{inside.length}</span>}
                </button>
              )}
              {menu === f.id && (
                <div className="lm-menu lm-menu-down lm-pl-menu" role="menu" aria-label={f.name} onMouseLeave={() => setMenu(null)}>
                  <button type="button" role="menuitem" data-weight="light" onClick={() => (setMenu(null), newPlaylist(f.id))}><ListPlus size={14} aria-hidden /> New playlist here</button>
                  <button type="button" role="menuitem" data-weight="light" onClick={() => (setMenu(null), setRenaming(f.id))}>Rename</button>
                  <button type="button" role="menuitem" data-weight="light" onClick={() => (setMenu(null), update((s) => removeFolder(s, f.id)))}>Remove folder (keeps its playlists)</button>
                </div>
              )}
              {f.open && inside.map((p) => item(p, true))}
              {f.open && inside.length === 0 && <div className="lm-pl-hint">Drag playlists here</div>}
            </div>
          );
        })}
        {loose.map((p) => item(p, false))}
      </nav>
      {undo && (
        <div className="lm-pl-undo" role="status">
          <span>Deleted {undo.p.name}</span>
          <button type="button" data-weight="light" className="lm-link" onClick={() => { const u = undo; setUndo(null); update((s) => restorePlaylist(s, u.p, u.at)); }}>Undo</button>
        </div>
      )}
    </>
  );
};

// ---------------------------------------------------------------------------------- The page

export const PlaylistPage: React.FC<{
  playlist: Playlist; update: (f: (s: PlStore) => PlStore) => void;
  /** Songs Lens has seen (Recent and Liked), to add from. */
  pool: SongRef[];
  /** The song playing now, to add with one click. */
  playing: SongRef | null;
  spotify: boolean;
  onArtist: (name: string) => void;
  onGone: () => void;
}> = ({ playlist: p, update, pool, playing, spotify, onArtist, onGone }) => {
  const [title, setTitle] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const find = useRef<HTMLInputElement>(null);
  useEffect(() => (setNote(null), setQ(""), setTitle(false)), [p.id]);
  // A new, empty playlist lands with its name ready to type, then the song search.
  const fresh = p.songs.length === 0 && Date.now() - p.createdMs < 4000;
  useEffect(() => { if (fresh) setTitle(true); }, [p.id]);

  const total = p.songs.reduce((a, s) => a + s.durationMs, 0);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = pool.filter((s) => !inPlaylist(p, s));
    if (!t) return list.slice(0, 8);
    return list.filter((s) => `${s.title} ${s.artist} ${s.album}`.toLowerCase().includes(t)).slice(0, 30);
  }, [q, pool, p]);

  const add = (s: SongRef) => update((st) => addSongs(st, p.id, [s])[0]);
  const playAll = () => {
    setBusy(true);
    setNote(null);
    music.spotifyPlayList(p.songs.map((s) => ({ title: s.title, artist: s.artist, uri: s.uri ?? null })))
      .then((r) => setNote(r.missing.length ? `Playing ${r.playing} on Spotify. It couldn't find ${r.missing.length === 1 ? `"${r.missing[0]}"` : `${r.missing.length} songs`}.` : `Playing ${r.playing} song${r.playing === 1 ? "" : "s"} on Spotify.`))
      .catch((e) => setNote(String(e)))
      .finally(() => setBusy(false));
  };
  const open = (s: PlSong) => void invoke("launch_app_cmd", { path: openTarget(s) }).catch(oops(`open it in ${openPlace(s.source)}`));
  const pick = (f: File | undefined) => {
    if (!f) return;
    shrinkCover(f).then((c) => update((s) => setCover(s, p.id, c))).catch(oops("use that picture"));
  };

  return (
    <section className="lm-lib lm-pl" aria-label={`Playlist ${p.name}`}>
      <header className="lm-pl-top">
        <button type="button" data-weight="light" className="lm-pl-cover" aria-label="Choose a picture" data-tip="Choose a picture" onClick={() => file.current?.click()}>
          <PlCover p={p} className="lm-pl-cover-img" />
          <span className="lm-pl-cover-cta"><ImagePlus size={18} aria-hidden /> Choose picture</span>
        </button>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ""))} />
        <div className="lm-pl-text">
          <span className="lm-pl-kind">Playlist</span>
          {title ? (
            <input className="lm-pl-title-input lm-title" defaultValue={p.name} aria-label="Playlist name" autoFocus maxLength={80}
              onFocus={(e) => e.currentTarget.select()}
              onKeyDown={(e) => { if (e.key === "Enter") (e.currentTarget.blur(), find.current?.focus()); if (e.key === "Escape") (e.currentTarget.value = p.name, e.currentTarget.blur()); }}
              onBlur={(e) => { const v = e.currentTarget.value; update((s) => renamePlaylist(s, p.id, v)); setTitle(false); }} />
          ) : (
            <h1 className="lm-title lm-pl-title"><button type="button" data-weight="light" className="lm-pl-title-btn" onClick={() => setTitle(true)}>{p.name}</button></h1>
          )}
          <div className="lm-pl-meta">
            {p.songs.length} song{p.songs.length === 1 ? "" : "s"}{total > 0 && ` · ${Math.max(1, Math.round(total / 60000))} min`} · On this PC
          </div>
          <div className="lm-actions">
            {spotify ? (
              <button type="button" data-weight="heavy" className="lens-raised is-primary lm-pill" disabled={busy || p.songs.length === 0} onClick={playAll}>
                <Play size={15} fill="currentColor" aria-hidden /> {busy ? "Starting…" : "Play on Spotify"}
              </button>
            ) : null}
            {playing && (
              <button type="button" data-weight="medium" className="lens-raised lm-pill is-tint" disabled={inPlaylist(p, playing)} onClick={() => add(playing)}>
                <Plus size={15} aria-hidden /> {inPlaylist(p, playing) ? "Playing song added" : "Add the playing song"}
              </button>
            )}
            <span className="lm-spacer" />
            <span className="lm-menu-wrap">
              <button type="button" data-weight="medium" className="lens-raised is-icon lm-pill-round is-tint" aria-label="Playlist options" data-tip="Playlist options" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Ellipsis size={16} /></button>
              {menu && (
                <div className="lm-menu lm-menu-down" role="menu" onMouseLeave={() => setMenu(false)}>
                  <button type="button" role="menuitem" data-weight="light" onClick={() => (setMenu(false), setTitle(true))}>Rename</button>
                  <button type="button" role="menuitem" data-weight="light" onClick={() => (setMenu(false), file.current?.click())}><ImagePlus size={14} aria-hidden /> Choose picture</button>
                  {p.cover && <button type="button" role="menuitem" data-weight="light" onClick={() => (setMenu(false), update((s) => setCover(s, p.id, null)))}>Use the songs' covers</button>}
                  <button type="button" role="menuitem" data-weight="light" className="is-danger" onClick={() => { setMenu(false); update((s) => removePlaylist(s, p.id)); onGone(); }}><Trash2 size={14} aria-hidden /> Delete playlist</button>
                </div>
              )}
            </span>
          </div>
          {note && <div className="lm-pl-note" role="status">{note}</div>}
          {!spotify && p.songs.length > 0 && (
            <div className="lm-pl-note">
              Lens can't start a list in other apps, so each song opens where it played.{" "}
              <button type="button" data-weight="light" className="lm-link" onClick={() => void invoke("open_surface", { label: "settings" }).then(() => emit("lens://settings-tab", "music")).catch(oops("open Settings"))}>Connect Spotify</button> to play the whole list.
            </div>
          )}
        </div>
      </header>

      <div className="lm-lib-body">
      {p.songs.length > 0 && (
        <div className="lm-list-rows lm-lib-rows lm-pl-rows" role="list">
          {p.songs.map((s, i) => (
            <div key={`${s.title}\u0000${s.artist}`} role="listitem" className={`lm-row lm-pl-row${drag === i ? " is-dragging" : ""}`}
              draggable onDragStart={(e) => (setDrag(i), e.dataTransfer.setData("text/plain", s.title), (e.dataTransfer.effectAllowed = "move"))}
              onDragEnd={() => setDrag(null)} onDragOver={(e) => { if (drag !== null) e.preventDefault(); }}
              onDrop={(e) => { e.preventDefault(); if (drag !== null) update((st) => moveSong(st, p.id, drag, i)); setDrag(null); }}
              onKeyDown={(e) => {
                if (e.altKey && e.key === "ArrowUp" && i > 0) (e.preventDefault(), update((st) => moveSong(st, p.id, i, i - 1)));
                if (e.altKey && e.key === "ArrowDown" && i < p.songs.length - 1) (e.preventDefault(), update((st) => moveSong(st, p.id, i, i + 1)));
              }}>
              <span className="lm-pl-grip" aria-hidden><GripVertical size={14} /></span>
              <span className="lm-row-i lm-mono">{i + 1}</span>
              {s.art ? <img className="lm-row-art" src={s.art} alt="" loading="lazy" /> : <span className="lm-row-art lm-cover-none" aria-hidden><Music2 size={14} /></span>}
              <span className="lm-row-title">{s.title}</span>
              <span className="lm-row-artist">{s.artist ? <button type="button" data-weight="light" className="lm-link" onClick={() => onArtist(s.artist)}>{s.artist}</button> : null}</span>
              <span className="lm-row-dur lm-mono">{s.durationMs > 0 ? formatTime(s.durationMs) : ""}</span>
              <button type="button" data-weight="light" className="lm-tool is-bare" aria-label={`Open ${s.title} in ${openPlace(s.source)}`} data-tip={`Open in ${openPlace(s.source)}`} onClick={() => open(s)}><SquareArrowOutUpRight size={15} /></button>
              <button type="button" data-weight="light" className="lm-tool is-bare" aria-label={`Remove ${s.title}`} data-tip="Remove" onClick={() => update((st) => removeSong(st, p.id, i))}><X size={15} /></button>
            </div>
          ))}
        </div>
      )}

      <div className="lm-pl-find">
        <div className="lm-pl-find-head">{p.songs.length === 0 ? "Find songs for this playlist" : "Add more"}</div>
        <label className="lm-search lm-pl-search">
          <Search size={14} aria-hidden />
          <input ref={find} className="lens-pill-input is-small" type="search" placeholder="Search songs you've played" aria-label="Search songs to add" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="lm-list-rows" role="list">
          {results.map((s) => (
            <div key={`${s.title}\u0000${s.artist}`} role="listitem" className="lm-row lm-pl-pick">
              {s.art ? <img className="lm-row-art" src={s.art} alt="" loading="lazy" /> : <span className="lm-row-art lm-cover-none" aria-hidden><Music2 size={14} /></span>}
              <span className="lm-row-title">{s.title}</span>
              <span className="lm-row-artist">{s.artist}</span>
              <button type="button" data-weight="medium" className="lens-raised is-small lm-pl-add-btn" onClick={() => add(s)}><Plus size={13} aria-hidden /> Add</button>
            </div>
          ))}
          {results.length === 0 && (
            <div className="lm-q-empty">{q.trim() ? `Nothing you've played matches "${q.trim()}".` : pool.length === 0 ? "Songs you play on this PC show up here to add." : "Every song you've played is in this playlist."}</div>
          )}
        </div>
      </div>
      </div>
    </section>
  );
};
