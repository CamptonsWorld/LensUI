// Lens Music search suggestions: songs, artists, albums and playlists from this PC only, ranked as
// you type; recent searches and recently played before you type. Offline: nothing leaves the PC.
// Pure apart from the recent-search store; tested in src/__tests__/musicSearchSuggest.test.ts.
import type { LibAlbum, LibArtist, LibSong } from "./library";

export type Suggestion =
  | { kind: "song"; id: string; label: string; sub: string; art: string | null; song: LibSong }
  | { kind: "artist"; id: string; label: string; sub: string; art: string | null }
  | { kind: "album"; id: string; label: string; sub: string; art: string | null; artist: string }
  | { kind: "playlist"; id: string; label: string; sub: string; art: string | null }
  | { kind: "recent"; id: string; label: string; sub: string; art: null };

export interface SuggestSource { songs: LibSong[]; artists: LibArtist[]; albums: LibAlbum[]; playlists: { id: string; name: string; count: number }[] }

const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** How well `text` matches `q`: 3 whole start, 2 a word starts with it, 1 anywhere, 0 not at all. */
export function matchScore(text: string, q: string): number {
  const t = fold(text), k = fold(q).trim();
  if (!k) return 0;
  if (t.startsWith(k)) return 3;
  if (t.split(/[\s\-–—(\[/&,.]+/).some((w) => w.startsWith(k))) return 2;
  return t.includes(k) ? 1 : 0;
}

const plays = (n: number) => `${n} play${n === 1 ? "" : "s"}`;

/** Up to `max` suggestions for what's typed: the best matches first, a few of each kind. */
export function suggest(q: string, src: SuggestSource, max = 8): Suggestion[] {
  if (!q.trim()) return [];
  const rank = <T,>(list: T[], key: (x: T) => string[], weight: (x: T) => number) =>
    list.map((x) => ({ x, s: Math.max(...key(x).map((k, i) => matchScore(k, q) - i * 0.5)) }))
      .filter((r) => r.s > 0)
      .sort((a, b) => b.s - a.s || weight(b.x) - weight(a.x));
  const artists = rank(src.artists, (a) => [a.name], (a) => a.plays).slice(0, 2)
    .map(({ x, s }) => ({ s: s + 0.3, v: { kind: "artist", id: `artist:${x.key}`, label: x.name, sub: `Artist · ${plays(x.plays)}`, art: x.art } as Suggestion }));
  const albums = rank(src.albums, (a) => [a.album, a.artist], (a) => a.plays).slice(0, 2)
    .map(({ x, s }) => ({ s: s + 0.2, v: { kind: "album", id: `album:${x.key}`, label: x.album, sub: `Album · ${x.artist}`, art: x.art, artist: x.artist } as Suggestion }));
  const lists = rank(src.playlists, (p) => [p.name], (p) => p.count).slice(0, 2)
    .map(({ x, s }) => ({ s: s + 0.1, v: { kind: "playlist", id: `playlist:${x.id}`, label: x.name, sub: `Playlist · ${x.count} song${x.count === 1 ? "" : "s"}`, art: null } as Suggestion }));
  const songs = rank(src.songs, (x) => [x.title, x.artist, x.album], (x) => x.plays).slice(0, 5)
    .map(({ x, s }) => ({ s, v: { kind: "song", id: `song:${x.key}`, label: x.title, sub: x.artist || x.album, art: x.art, song: x } as Suggestion }));
  return [...artists, ...albums, ...lists, ...songs].sort((a, b) => b.s - a.s).slice(0, max).map((r) => r.v);
}

/** Before typing: recent searches, then what played last. */
export function idleSuggestions(recent: string[], songs: LibSong[]): Suggestion[] {
  const r: Suggestion[] = recent.slice(0, 5).map((t) => ({ kind: "recent", id: `recent:${t}`, label: t, sub: "Recent search", art: null }));
  const last = [...songs].sort((a, b) => b.lastMs - a.lastMs).slice(0, 4)
    .map((x): Suggestion => ({ kind: "song", id: `song:${x.key}`, label: x.title, sub: x.artist || x.album, art: x.art, song: x }));
  return [...r, ...last];
}

// ---- Recent searches (this PC only; the clear button in the list empties them).

export const RECENT_KEY = "lens.music.searches.v1";
export function loadRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).slice(0, 8) : [];
  } catch {
    return []; // nothing saved yet, or storage blocked
  }
}
export function rememberSearch(list: string[], q: string): string[] {
  const t = q.trim().slice(0, 80);
  if (t.length < 2) return list;
  const next = [t, ...list.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 8);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // storage blocked: the list holds for this visit
  }
  return next;
}
export function forgetSearches(): string[] {
  try {
    localStorage.removeItem(RECENT_KEY);
  } catch {
    // storage blocked: nothing was kept anyway
  }
  return [];
}
