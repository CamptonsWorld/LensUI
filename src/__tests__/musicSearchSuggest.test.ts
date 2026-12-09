// Lens Music search suggestions (src/music/searchSuggest.ts): this PC's songs, artists, albums and playlists.
import { describe, expect, test } from "bun:test";
import { libraryAlbums, libraryArtists, librarySongs } from "../music/library";
import { idleSuggestions, matchScore, rememberSearch, suggest } from "../music/searchSuggest";

const at = 1_700_000_000_000;
const history = [
  { title: "Glass Canyon", artist: "Mira Vale", album: "Echo Field", sourceLabel: "Spotify", durationMs: 200_000, atMs: at },
  { title: "Glass Canyon", artist: "Mira Vale", album: "Echo Field", sourceLabel: "Spotify", durationMs: 200_000, atMs: at - 1000 },
  { title: "Slow Static", artist: "North Arcade", album: "Low Orbit", sourceLabel: "Spotify", durationMs: 180_000, atMs: at - 2000 },
  { title: "Mirage", artist: "Café Lumière", album: "Dunes", sourceLabel: "Spotify", durationMs: 180_000, atMs: at - 3000 },
];
const songs = librarySongs(history);
const src = { songs, artists: libraryArtists(songs), albums: libraryAlbums(songs), playlists: [{ id: "p1", name: "Mirror moods", count: 3 }] };

describe("search suggestions", () => {
  test("whole start beats a word start beats anywhere; accents don't matter", () => {
    expect(matchScore("Mira Vale", "mir")).toBe(3);
    expect(matchScore("North Arcade", "arc")).toBe(2);
    expect(matchScore("Glass Canyon", "anyo")).toBe(1);
    expect(matchScore("Café Lumière", "cafe")).toBe(3);
    expect(matchScore("Glass", "zz")).toBe(0);
  });

  test("an artist, an album, a playlist and songs, best first", () => {
    const got = suggest("mir", src);
    expect(got[0]).toMatchObject({ kind: "artist", label: "Mira Vale" });
    expect(got.map((s) => s.kind)).toContain("playlist");
    expect(got.map((s) => s.label)).toContain("Mirage");
    expect(suggest("", src)).toEqual([]);
  });

  test("before typing: recent searches, then what played last", () => {
    const idle = idleSuggestions(["mira"], songs);
    expect(idle[0]).toMatchObject({ kind: "recent", label: "mira" });
    expect(idle[1]).toMatchObject({ kind: "song", label: "Glass Canyon" });
  });

  test("recent searches skip one letter and repeats", () => {
    let r = rememberSearch([], "m");
    expect(r).toEqual([]);
    r = rememberSearch(rememberSearch(r, "Mira"), "mira");
    expect(r).toEqual(["mira"]);
  });
});
