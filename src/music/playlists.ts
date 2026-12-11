// Lens playlists and folders: kept on this PC only (localStorage), made of songs Lens has seen.
// Lens follows other players, so a playlist can't play by itself: with the optional Spotify
// connection the whole list is queued there; without it each song opens in the app it came from
// (ORION, 2026-12-09). Pure apart from load/save; tested in src/__tests__/musicPlaylists.test.ts.
import { songKey } from "./library";

export interface PlSong {
  title: string;
  artist: string;
  album: string;
  /** The app it played in ("Spotify", "Microsoft Edge"), so Open can go back there. */
  source: string;
  art: string | null;
  durationMs: number;
  /** A Spotify track URI when Lens learned it (from Spotify), so Play needs no search. */
  uri?: string;
  addedMs: number;
}
export interface Playlist {
  id: string;
  name: string;
  /** A picture the person chose (a small data URL); otherwise the first songs' covers. */
  cover: string | null;
  songs: PlSong[];
  /** The folder it sits in, or null at the top of the list. */
  folder: string | null;
  createdMs: number;
}
export interface PlFolder { id: string; name: string; open: boolean }
export interface PlStore { playlists: Playlist[]; folders: PlFolder[] }

export const PL_KEY = "lens.music.playlists.v1";
export const PL_EVENT = "lens-music-playlists";
const MAX_LISTS = 200;
const MAX_SONGS = 1000;
const empty = (): PlStore => ({ playlists: [], folders: [] });

const uid = (prefix: string) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const clean = (s: unknown, max = 200) => (typeof s === "string" ? s.trim().slice(0, max) : "");

/** Reads what was saved, dropping anything malformed (an old or hand-edited file never breaks Music). */
export function parseStore(raw: string | null): PlStore {
  try {
    const v = JSON.parse(raw ?? "null");
    if (!v || typeof v !== "object") return empty();
    const folders: PlFolder[] = (Array.isArray(v.folders) ? v.folders : [])
      .filter((f: PlFolder) => f && typeof f.id === "string" && clean(f.name))
      .map((f: PlFolder) => ({ id: f.id, name: clean(f.name, 80), open: f.open !== false }));
    const ids = new Set(folders.map((f) => f.id));
    const playlists: Playlist[] = (Array.isArray(v.playlists) ? v.playlists : [])
      .filter((p: Playlist) => p && typeof p.id === "string")
      .slice(0, MAX_LISTS)
      .map((p: Playlist) => ({
        id: p.id,
        name: clean(p.name, 80) || "Playlist",
        cover: typeof p.cover === "string" && p.cover.startsWith("data:image/") ? p.cover : null,
        folder: typeof p.folder === "string" && ids.has(p.folder) ? p.folder : null,
        createdMs: Number(p.createdMs) || 0,
        songs: (Array.isArray(p.songs) ? p.songs : [])
          .filter((s: PlSong) => s && clean(s.title))
          .slice(0, MAX_SONGS)
          .map((s: PlSong) => ({
            title: clean(s.title), artist: clean(s.artist), album: clean(s.album), source: clean(s.source, 60),
            art: typeof s.art === "string" ? s.art : null, durationMs: Number(s.durationMs) || 0,
            ...(typeof s.uri === "string" && /^spotify:track:[A-Za-z0-9]+$/.test(s.uri) ? { uri: s.uri } : {}),
            addedMs: Number(s.addedMs) || 0,
          })),
      }));
    return { playlists, folders };
  } catch {
    return empty(); // nothing saved yet, or not readable: start fresh rather than fail
  }
}

export function loadStore(): PlStore {
  try {
    return parseStore(localStorage.getItem(PL_KEY));
  } catch {
    return empty(); // storage blocked: playlists hold for this visit
  }
}

/** Saves, then tells this window and (through the storage event) every other one. */
export function saveStore(s: PlStore): PlStore {
  try {
    localStorage.setItem(PL_KEY, JSON.stringify(s));
  } catch {
    // storage full or blocked: the change holds for this visit; the page says nothing is lost yet
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PL_EVENT));
  return s;
}

/** "New playlist", then "New playlist 2", … so names never clash. */
export function nextName(s: PlStore, base = "New playlist"): string {
  const taken = new Set(s.playlists.map((p) => p.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base} ${i}`.toLowerCase())) return `${base} ${i}`;
}

export function createPlaylist(s: PlStore, opts: { name?: string; folder?: string | null; songs?: PlSong[] } = {}): [PlStore, string] {
  const id = uid("pl_");
  const p: Playlist = { id, name: clean(opts.name, 80) || nextName(s), cover: null, songs: dedupe(opts.songs ?? []), folder: opts.folder ?? null, createdMs: Date.now() };
  return [{ ...s, playlists: [p, ...s.playlists].slice(0, MAX_LISTS) }, id];
}

const edit = (s: PlStore, id: string, f: (p: Playlist) => Playlist): PlStore => ({ ...s, playlists: s.playlists.map((p) => (p.id === id ? f(p) : p)) });

export const renamePlaylist = (s: PlStore, id: string, name: string) => (clean(name, 80) ? edit(s, id, (p) => ({ ...p, name: clean(name, 80) })) : s);
export const setCover = (s: PlStore, id: string, cover: string | null) => edit(s, id, (p) => ({ ...p, cover }));
export const removePlaylist = (s: PlStore, id: string): PlStore => ({ ...s, playlists: s.playlists.filter((p) => p.id !== id) });
/** Puts a removed playlist back where it was (Undo). */
export const restorePlaylist = (s: PlStore, p: Playlist, at: number): PlStore => {
  const list = s.playlists.filter((x) => x.id !== p.id);
  list.splice(Math.max(0, Math.min(at, list.length)), 0, p);
  return { ...s, playlists: list };
};

const has = (songs: PlSong[], x: { title: string; artist: string }) => songs.some((s) => songKey(s.title, s.artist) === songKey(x.title, x.artist));
function dedupe(songs: PlSong[]): PlSong[] {
  const out: PlSong[] = [];
  for (const s of songs) if (!has(out, s)) out.push(s);
  return out.slice(0, MAX_SONGS);
}
export const inPlaylist = (p: Playlist, x: { title: string; artist: string }) => has(p.songs, x);

/** Adds songs at the end, skipping ones already there. Returns how many were new. */
export function addSongs(s: PlStore, id: string, songs: Omit<PlSong, "addedMs">[]): [PlStore, number] {
  let added = 0;
  const next = edit(s, id, (p) => {
    const list = [...p.songs];
    for (const x of songs) {
      if (!clean(x.title) || has(list, x)) continue;
      list.push({ ...x, addedMs: Date.now() });
      added++;
    }
    return { ...p, songs: list.slice(0, MAX_SONGS) };
  });
  return [next, added];
}
export const removeSong = (s: PlStore, id: string, index: number) => edit(s, id, (p) => ({ ...p, songs: p.songs.filter((_, i) => i !== index) }));
export function moveSong(s: PlStore, id: string, from: number, to: number): PlStore {
  return edit(s, id, (p) => {
    if (from === to || from < 0 || from >= p.songs.length) return p;
    const list = [...p.songs];
    const [x] = list.splice(from, 1);
    list.splice(Math.max(0, Math.min(to, list.length)), 0, x);
    return { ...p, songs: list };
  });
}

// ---- Folders: group playlists in the left pane. Removing a folder keeps its playlists.

export function createFolder(s: PlStore, name?: string): [PlStore, string] {
  const id = uid("fd_");
  const taken = new Set(s.folders.map((f) => f.name.toLowerCase()));
  let n = clean(name, 80) || "New folder";
  for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${clean(name, 80) || "New folder"} ${i}`;
  return [{ ...s, folders: [...s.folders, { id, name: n, open: true }] }, id];
}
export const renameFolder = (s: PlStore, id: string, name: string): PlStore =>
  clean(name, 80) ? { ...s, folders: s.folders.map((f) => (f.id === id ? { ...f, name: clean(name, 80) } : f)) } : s;
export const toggleFolder = (s: PlStore, id: string): PlStore => ({ ...s, folders: s.folders.map((f) => (f.id === id ? { ...f, open: !f.open } : f)) });
export const removeFolder = (s: PlStore, id: string): PlStore => ({
  folders: s.folders.filter((f) => f.id !== id),
  playlists: s.playlists.map((p) => (p.folder === id ? { ...p, folder: null } : p)),
});
export const moveToFolder = (s: PlStore, playlistId: string, folder: string | null): PlStore =>
  folder && !s.folders.some((f) => f.id === folder) ? s : edit(s, playlistId, (p) => ({ ...p, folder }));

/** Up to four different covers for a playlist without its own picture. */
export function mosaic(p: Playlist): string[] {
  const seen = new Set<string>();
  for (const x of p.songs) if (x.art && !seen.has(x.art)) seen.add(x.art);
  return [...seen].slice(0, 4);
}

// ---- Opening a song where it came from (no Spotify connection, or a song Spotify can't find).

/** Where Open sends a song: a search for it in the app or site it played in. */
export function openTarget(song: { title: string; artist: string; source: string }): string {
  const q = [song.title, song.artist].filter(Boolean).join(" ");
  const src = song.source.toLowerCase();
  if (src.includes("spotify")) return `spotify:search:${encodeURIComponent(q)}`;
  if (src.includes("apple music") || src.includes("itunes")) return `https://music.apple.com/search?term=${encodeURIComponent(q)}`;
  if (src.includes("deezer")) return `https://www.deezer.com/search/${encodeURIComponent(q)}`;
  if (src.includes("tidal")) return `https://listen.tidal.com/search?q=${encodeURIComponent(q)}`;
  if (src.includes("soundcloud")) return `https://soundcloud.com/search?q=${encodeURIComponent(q)}`;
  if (src.includes("amazon")) return `https://music.amazon.com/search/${encodeURIComponent(q)}`;
  // Browsers and anything else: YouTube Music, where most browser listening happens.
  return `https://music.youtube.com/search?q=${encodeURIComponent(q)}`;
}
/** The name Open uses in its label ("Open in Spotify"). */
export function openPlace(source: string): string {
  const s = source.toLowerCase();
  if (s.includes("spotify")) return "Spotify";
  if (s.includes("apple music") || s.includes("itunes")) return "Apple Music";
  if (s.includes("deezer")) return "Deezer";
  if (s.includes("tidal")) return "TIDAL";
  if (s.includes("soundcloud")) return "SoundCloud";
  if (s.includes("amazon")) return "Amazon Music";
  return "YouTube Music";
}

/** Shrinks a picked picture to a square cover (data URL), so a playlist stays small on disk. */
export function shrinkCover(file: Blob, size = 320): Promise<string> {
  return new Promise((ok, fail) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const k = Math.min(img.width, img.height);
      c.getContext("2d")?.drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, 0, 0, size, size);
      URL.revokeObjectURL(url);
      ok(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => (URL.revokeObjectURL(url), fail(new Error("That file isn't a picture Lens can read.")));
    img.src = url;
  });
}
