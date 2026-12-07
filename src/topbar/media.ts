import type { MediaNowPlaying } from "../types/lens";

/** The Top Bar's media pill hears each change as a push (lens://media-now); this ask is the safety net. */
export const MEDIA_SAFETY_ASK_MS = 15_000;

/** Same pill on screen: art, words and play state. Keeps the old object so React skips the render. */
export function sameTopMedia(a: MediaNowPlaying | null, b: MediaNowPlaying | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.isPlaying === b.isPlaying &&
    a.title === b.title &&
    a.artist === b.artist &&
    a.sourceApp === b.sourceApp &&
    a.thumbnailDataUrl === b.thumbnailDataUrl
  );
}
