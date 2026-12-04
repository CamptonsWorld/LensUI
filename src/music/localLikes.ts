// Liked in Lens: a heart that works for every player, kept on this PC (no account, nothing sent).
// When Spotify's own API is connected the heart also saves to Liked Songs; without it this list is
// the whole feature. Shared across Lens windows through localStorage (same origin), live via the
// `storage` event.
import { useEffect, useState } from "react";

export interface LikedSong {
  title: string;
  artist: string;
  source: string;
  at: number;
}

const KEY = "lens.music.liked";
const MAX = 500;

export const songKey = (title: string, artist: string) => `${title.trim().toLowerCase()}\u0000${artist.trim().toLowerCase()}`;

export function readLikes(): LikedSong[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.title === "string") : [];
  } catch {
    return [];
  }
}

function write(list: LikedSong[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
    window.dispatchEvent(new Event("lens-music-likes"));
  } catch {
    /* storage full or blocked: the heart just doesn't stick */
  }
}

export function isLiked(list: LikedSong[], title: string, artist: string): boolean {
  const k = songKey(title, artist);
  return list.some((s) => songKey(s.title, s.artist) === k);
}

/** Likes or unlikes a song; returns whether it is liked now. */
export function toggleLike(song: { title: string; artist: string; source: string }): boolean {
  const list = readLikes();
  const k = songKey(song.title, song.artist);
  const has = list.some((s) => songKey(s.title, s.artist) === k);
  write(has ? list.filter((s) => songKey(s.title, s.artist) !== k) : [{ ...song, at: Date.now() }, ...list]);
  return !has;
}

/** The liked list, kept current across windows. */
export function useLikes(): LikedSong[] {
  const [list, setList] = useState<LikedSong[]>(() => (typeof localStorage === "undefined" ? [] : readLikes()));
  useEffect(() => {
    const on = () => setList(readLikes());
    window.addEventListener("storage", on);
    window.addEventListener("lens-music-likes", on);
    return () => {
      window.removeEventListener("storage", on);
      window.removeEventListener("lens-music-likes", on);
    };
  }, []);
  return list;
}
