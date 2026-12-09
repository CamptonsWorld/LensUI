// Artist and album details from open music databases (MusicBrainz, Wikidata, Wikipedia, Cover Art
// Archive) for the library's artist and album pages. Rust does the lookups and caches them on this
// PC (src-tauri/src/music/catalog.rs); this file joins them with what played here. Pure helpers are
// tested in src/__tests__/musicCatalog.test.ts.
import { useEffect, useState } from "react";
import type { AlbumInfo, ArtistInfo, CatalogRelease, CatalogTrack } from "../types/generated";
import { music } from "./api";
import { quiet } from "../ui/oops";
import type { LibAlbum, LibSong } from "./library";

export type { AlbumInfo, ArtistInfo, CatalogRelease, CatalogTrack };

/** Titles as databases and players both write them: decorations off, punctuation and case aside. */
export function normTitle(s: string): string {
  let t = s.trim();
  for (const sep of [" - Remaster", " - remaster", " - Live", " - Mono", " - Single Version", " - Radio Edit", " - Bonus Track"]) {
    const i = t.indexOf(sep);
    if (i > 0) t = t.slice(0, i);
  }
  t = t.replace(/\s*[([](feat\.?|ft\.?|with|remaster(ed)?)\b[^)\]]*[)\]]/gi, "");
  return t.toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, "");
}

/** Album names without an edition decoration ("(Deluxe)", "- Single"), for matching. */
export function normAlbum(s: string): string {
  const t = s.replace(/\s+-\s+(Single|EP)$/i, "").replace(/\s*[([][^)\]]*\b(deluxe|remaster\w*|edition|expanded|anniversary|bonus|special|complete|reissue)\b[^)\]]*[)\]]\s*$/i, "");
  return normTitle(t).replace(/^the(?=.)/, "");
}

export interface TrackRow {
  disc: number;
  n: number;
  title: string;
  lengthMs: number;
  /** The song as played on this PC, when it was. */
  song: LibSong | null;
}

/** The album's full track list with the songs played here matched in; played songs the list
 * doesn't have (a bonus track, a different edition) follow at the end. */
export function albumRows(tracks: CatalogTrack[], played: LibSong[]): TrackRow[] {
  const left = new Map<string, LibSong>();
  for (const s of played) left.set(normTitle(s.title), s);
  const rows: TrackRow[] = tracks.map((t) => {
    const k = normTitle(t.title);
    const song = left.get(k) ?? null;
    if (song) left.delete(k);
    return { disc: t.disc, n: t.n, title: t.title, lengthMs: t.lengthMs, song };
  });
  for (const s of left.values()) rows.push({ disc: 0, n: 0, title: s.title, lengthMs: s.durationMs, song: s });
  return rows;
}

export interface Discography {
  albums: (CatalogRelease & { played: LibAlbum | null })[];
  /** EPs and singles. */
  smaller: (CatalogRelease & { played: LibAlbum | null })[];
}

/** An artist's releases split into albums and EPs/singles, each marked when it played here. */
export function discography(releases: CatalogRelease[], played: LibAlbum[]): Discography {
  const by = new Map(played.map((a) => [normAlbum(a.album), a] as const));
  const mark = (r: CatalogRelease) => ({ ...r, played: by.get(normAlbum(r.title)) ?? null });
  return {
    albums: releases.filter((r) => r.kind === "Album").map(mark),
    smaller: releases.filter((r) => r.kind !== "Album").map(mark),
  };
}

/** "Group · United States · 2009–2019", or "Since 1994". */
export function artistFacts(a: Pick<ArtistInfo, "kind" | "area" | "beginYear" | "endYear">): string[] {
  const out: string[] = [];
  if (a.kind && a.kind !== "Person" && a.kind !== "Other") out.push(a.kind);
  if (a.area) out.push(a.area);
  if (a.beginYear && a.endYear) out.push(`${a.beginYear}–${a.endYear}`);
  else if (a.beginYear && a.kind !== "Person") out.push(`Since ${a.beginYear}`);
  else if (a.beginYear) out.push(`Born ${a.beginYear}`);
  return out;
}

/** "11 songs · 42 min". */
export function albumLength(tracks: CatalogTrack[]): string {
  const n = tracks.length;
  const ms = tracks.reduce((t, x) => t + x.lengthMs, 0);
  const min = Math.round(ms / 60_000);
  const songs = `${n} ${n === 1 ? "song" : "songs"}`;
  if (!min) return songs;
  return `${songs} · ${min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`}`;
}

// ---------------------------------------------------------------------------------- hooks

const artists = new Map<string, ArtistInfo>();
const albums = new Map<string, AlbumInfo>();
const covers = new Map<string, string | null>();

/** Forgets what this window remembered (after the setting changes or the cache is cleared). */
export function forgetCatalog(): void {
  artists.clear();
  albums.clear();
  covers.clear();
}

function useLookup<T extends { found: boolean; off: boolean }>(key: string, memo: Map<string, T>, load: () => Promise<T>, enabled: boolean): T | null | "loading" {
  const [v, setV] = useState<T | null | "loading">(() => memo.get(key) ?? (enabled ? "loading" : null));
  useEffect(() => {
    if (!key) return setV(null);
    const hit = memo.get(key);
    if (hit) return setV(hit);
    let live = true;
    setV("loading");
    load()
      .then((r) => {
        if (r.found || r.off) memo.set(key, r);
        if (live) setV(r);
      })
      .catch(() => live && setV(null));
    return () => {
      live = false;
    };
  }, [key, enabled]);
  return v;
}

export function useArtistInfo(name: string, enabled: boolean): ArtistInfo | null | "loading" {
  return useLookup(`${enabled}\u0000${name.toLowerCase()}`, artists, () => music.catalogArtist(name), enabled);
}

export function useAlbumInfo(album: string, artist: string, enabled: boolean): AlbumInfo | null | "loading" {
  return useLookup(`${enabled}\u0000${album.toLowerCase()}\u0000${artist.toLowerCase()}`, albums, () => music.catalogAlbum(album, artist), enabled);
}

// Covers load two at a time, so opening a long discography doesn't fire twenty requests at once.
let running = 0;
const waiting: (() => void)[] = [];
function lane<T>(job: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const go = () => {
      running++;
      job().then(resolve, reject).finally(() => {
        running--;
        waiting.shift()?.();
      });
    };
    if (running < 2) go();
    else waiting.push(go);
  });
}

/** A release group's cover from the Cover Art Archive, or null. */
export function useCover(mbid: string | null | undefined, enabled: boolean): string | null {
  const [src, setSrc] = useState<string | null>(() => (mbid ? covers.get(mbid) ?? null : null));
  useEffect(() => {
    if (!mbid || !enabled) return setSrc(null);
    if (covers.has(mbid)) return setSrc(covers.get(mbid) ?? null);
    let live = true;
    lane(() => music.catalogCover(mbid))
      .then((c) => {
        covers.set(mbid, c);
        if (live) setSrc(c);
      })
      .catch(quiet); // a missing cover just shows the placeholder
    return () => {
      live = false;
    };
  }, [mbid, enabled]);
  return src;
}
