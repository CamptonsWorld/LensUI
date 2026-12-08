// Lens Music's own library (src/music/library.ts): songs, albums and artists from this PC's plays.
import { describe, expect, test } from "bun:test";
import { findAlbum, findArtist, libraryAlbums, libraryArtists, librarySongs, mostPlayed, pinId } from "../music/library";

const h = (title: string, artist: string, album: string, atMs: number, sourceLabel = "Spotify", art: string | null = null) =>
  ({ title, artist, album, sourceLabel, durationMs: 200_000, atMs, art });

const HISTORY = [
  h("Glass Canyon", "Mira Vale", "Echo Field", 50),
  h("a browser video", "", "", 45, "Google Chrome"),
  h("Lantern", "North Arcade", "Low Orbit", 40, "Spotify", "data:lantern"),
  h("Glass Canyon", "Mira Vale", "Echo Field", 30, "Spotify", "data:glass"),
  h("Copper Skyline", "Mira Vale & North Arcade", "Copper Skyline – Single", 20),
  h("Welcome Home", "Mira Vale", "Echo Field", 10),
];

describe("library", () => {
  const songs = librarySongs(HISTORY);
  test("one row per song, counted, newest first, music only, covers kept", () => {
    expect(songs.map((s) => s.title)).toEqual(["Glass Canyon", "Lantern", "Copper Skyline", "Welcome Home"]);
    expect(songs[0].plays).toBe(2);
    expect(songs[0].art).toBe("data:glass");
  });
  test("albums group songs under the first credited artist", () => {
    const albums = libraryAlbums(songs);
    expect(albums.map((a) => a.album)).toEqual(["Echo Field", "Low Orbit", "Copper Skyline – Single"]);
    expect(albums[0].songs.length).toBe(2);
    expect(albums[0].plays).toBe(3);
    expect(findAlbum(songs, "echo field", "Mira Vale")?.album).toBe("Echo Field");
  });
  test("a song with two artists counts for both", () => {
    const north = findArtist(songs, "North Arcade")!;
    expect(north.songs.map((s) => s.title).sort()).toEqual(["Copper Skyline", "Lantern"]);
    expect(north.art).toBe("data:lantern");
    const mira = findArtist(songs, "mira vale")!;
    expect(mira.songs[0].title).toBe("Glass Canyon");
    expect(mira.albums.map((a) => a.album)).toContain("Echo Field");
    expect(libraryArtists(songs).map((a) => a.name)).toEqual(["Mira Vale", "North Arcade"]);
  });
  test("most played, and pins are named by what they point at", () => {
    expect(mostPlayed(songs, 1)[0].title).toBe("Glass Canyon");
    expect(pinId({ kind: "artist", name: "Mira Vale" })).toBe(pinId({ kind: "artist", name: " mira vale" }));
  });
});
