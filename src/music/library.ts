// Lens Music's own library: built only from what Lens saw on this PC (Played before, Liked and the
// covers it kept). Lens follows other players, so there is no catalogue here: a song is in the
// library because it played. Pure; tested in src/__tests__/musicLibrary.test.ts.
import { isMusic, splitArtists } from "./model";

export interface PlayedEntry { title: string; artist: string; album: string; sourceLabel: string; durationMs: number; atMs: number; art?: string | null }

export interface LibSong {
  key: string;
  title: string;
  artist: string;
  album: string;
  source: string;
  durationMs: number;
  plays: number;
  lastMs: number;
  art: string | null;
}
export interface LibAlbum { key: string; album: string; artist: string; songs: LibSong[]; plays: number; lastMs: number; art: string | null }
export interface LibArtist { key: string; name: string; songs: LibSong[]; albums: LibAlbum[]; plays: number; lastMs: number; art: string | null }

const norm = (s: string) => s.trim().toLowerCase();
/** Library matching: trimmed, lower case. */
export const libNorm = norm;
export const songKey = (title: string, artist: string) => `${norm(title)}\u0000${norm(artist)}`;
export const albumKey = (album: string, artist: string) => `${norm(album)}\u0000${norm(mainArtist(artist))}`;
/** The first credited artist: "A, B & C" files under A. */
export const mainArtist = (artist: string) => splitArtists(artist)[0] ?? artist.trim();

/** Every song played on this PC once, with how often and when last (newest first). */
export function librarySongs(history: PlayedEntry[] | null | undefined): LibSong[] {
  const by = new Map<string, LibSong>();
  for (const h of (history ?? []).filter(isMusic)) {
    const k = songKey(h.title, h.artist);
    const s = by.get(k);
    if (s) {
      s.plays++;
      if (!s.art && h.art) s.art = h.art;
      if (!s.album && h.album) s.album = h.album;
      if (!s.durationMs && h.durationMs) s.durationMs = h.durationMs;
    } else {
      by.set(k, { key: k, title: h.title, artist: h.artist, album: h.album, source: h.sourceLabel, durationMs: h.durationMs, plays: 1, lastMs: h.atMs, art: h.art ?? null });
    }
  }
  return [...by.values()].sort((a, b) => b.lastMs - a.lastMs);
}

/** Songs grouped by album (songs without an album are left out), newest first. */
export function libraryAlbums(songs: LibSong[]): LibAlbum[] {
  const by = new Map<string, LibAlbum>();
  for (const s of songs) {
    if (!s.album.trim()) continue;
    const k = albumKey(s.album, s.artist);
    const a = by.get(k) ?? { key: k, album: s.album, artist: mainArtist(s.artist), songs: [], plays: 0, lastMs: 0, art: null };
    a.songs.push(s);
    a.plays += s.plays;
    a.lastMs = Math.max(a.lastMs, s.lastMs);
    a.art = a.art ?? s.art;
    by.set(k, a);
  }
  return [...by.values()].sort((a, b) => b.lastMs - a.lastMs);
}

/** Every credited artist, with their songs (a song with two artists counts for both), newest first. */
export function libraryArtists(songs: LibSong[]): LibArtist[] {
  const by = new Map<string, LibArtist>();
  const albums = libraryAlbums(songs);
  for (const s of songs) {
    for (const name of splitArtists(s.artist)) {
      const k = norm(name);
      const a = by.get(k) ?? { key: k, name, songs: [], albums: [], plays: 0, lastMs: 0, art: null };
      a.songs.push(s);
      a.plays += s.plays;
      a.lastMs = Math.max(a.lastMs, s.lastMs);
      a.art = a.art ?? s.art;
      by.set(k, a);
    }
  }
  for (const a of by.values()) {
    a.albums = albums.filter((al) => norm(al.artist) === a.key || al.songs.some((s) => splitArtists(s.artist).some((n) => norm(n) === a.key)));
    a.songs.sort((x, y) => y.plays - x.plays || y.lastMs - x.lastMs);
  }
  return [...by.values()].sort((a, b) => b.lastMs - a.lastMs);
}

export function findArtist(songs: LibSong[], name: string): LibArtist | null {
  return libraryArtists(songs).find((a) => a.key === norm(name)) ?? null;
}
export function findAlbum(songs: LibSong[], album: string, artist: string): LibAlbum | null {
  return libraryAlbums(songs).find((a) => a.key === albumKey(album, artist)) ?? null;
}

/** A page for an artist or album Lens hasn't seen play: the catalogue fills it in. */
export function emptyArtist(name: string): LibArtist {
  return { key: norm(name), name: name.trim(), songs: [], albums: [], plays: 0, lastMs: 0, art: null };
}
export function emptyAlbum(album: string, artist: string): LibAlbum {
  return { key: albumKey(album, artist), album: album.trim(), artist: artist.trim(), songs: [], plays: 0, lastMs: 0, art: null };
}

/** Most played first (ties: most recent). */
export function mostPlayed<T extends { plays: number; lastMs: number }>(list: T[], n: number): T[] {
  return [...list].sort((a, b) => b.plays - a.plays || b.lastMs - a.lastMs).slice(0, n);
}

// ---- Pins: songs, albums and artists kept at the top of the rail (on this PC).

export type Pin = { kind: "artist"; name: string } | { kind: "album"; album: string; artist: string };
const PINS = "lens.music.pins.v1";
export const pinId = (p: Pin) => (p.kind === "artist" ? `artist:${norm(p.name)}` : `album:${albumKey(p.album, p.artist)}`);

export function loadPins(): Pin[] {
  try {
    const v = JSON.parse(localStorage.getItem(PINS) ?? "[]");
    return Array.isArray(v) ? v.filter((p) => p && (p.kind === "artist" || p.kind === "album")).slice(0, 24) : [];
  } catch {
    return []; // nothing saved yet, or storage blocked
  }
}
export function togglePin(pins: Pin[], p: Pin): Pin[] {
  const id = pinId(p);
  const next = pins.some((x) => pinId(x) === id) ? pins.filter((x) => pinId(x) !== id) : [p, ...pins].slice(0, 24);
  try {
    localStorage.setItem(PINS, JSON.stringify(next));
  } catch {
    // storage blocked: the pin holds for this visit
  }
  return next;
}
