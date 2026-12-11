// Lens Music's catalogue helpers: joining MusicBrainz track lists and discographies with what
// played on this PC (src/music/catalog.ts). The lookups themselves are tested in Rust
// (src-tauri/src/music/catalog.rs) against real answers.
import { describe, expect, test } from "bun:test";
import { albumLength, albumRows, artistFacts, discography, normAlbum, normTitle } from "../music/catalog";
import { libraryAlbums, librarySongs } from "../music/library";

const T0 = 1_700_000_000_000;
const played = librarySongs([
  { title: "Kyoto", artist: "Phoebe Bridgers", album: "Punisher", sourceLabel: "Spotify", durationMs: 184_000, atMs: T0 },
  { title: "Garden Song - Remastered 2021", artist: "Phoebe Bridgers", album: "Punisher (Deluxe)", sourceLabel: "Spotify", durationMs: 219_000, atMs: T0 - 1000 },
  { title: "Kyoto", artist: "Phoebe Bridgers", album: "Punisher", sourceLabel: "Spotify", durationMs: 184_000, atMs: T0 - 2000 },
  { title: "Bonus Song", artist: "Phoebe Bridgers", album: "Punisher", sourceLabel: "Spotify", durationMs: 100_000, atMs: T0 - 3000 },
  { title: "Motion Sickness", artist: "Phoebe Bridgers", album: "Stranger in the Alps", sourceLabel: "Spotify", durationMs: 230_000, atMs: T0 - 4000 },
]);
const tracks = [
  { disc: 1, n: 1, title: "DVD Menu", lengthMs: 69_931 },
  { disc: 1, n: 2, title: "Garden Song", lengthMs: 219_813 },
  { disc: 1, n: 3, title: "Kyoto", lengthMs: 184_524 },
];

describe("matching names", () => {
  test("titles ignore player decorations, case and punctuation", () => {
    expect(normTitle("Garden Song - Remastered 2021")).toBe(normTitle("garden song"));
    expect(normTitle("Kyoto (feat. Someone)")).toBe("kyoto");
    expect(normTitle("Rock & Roll")).toBe(normTitle("Rock and Roll"));
  });
  test("albums ignore edition decorations but keep real titles", () => {
    expect(normAlbum("Punisher (Deluxe Edition)")).toBe(normAlbum("Punisher"));
    expect(normAlbum("Motion Sickness - Single")).toBe(normAlbum("Motion Sickness"));
    expect(normAlbum("The Wall")).toBe(normAlbum("Wall"));
    expect(normAlbum("1989 (Taylor's Version)")).not.toBe(normAlbum("1989"));
  });
});

describe("album pages", () => {
  test("the full track list marks songs played here, extra played songs follow", () => {
    const rows = albumRows(tracks, played.filter((s) => s.album.startsWith("Punisher")));
    expect(rows.map((r) => [r.title, r.song?.plays ?? 0])).toEqual([["DVD Menu", 0], ["Garden Song", 1], ["Kyoto", 2], ["Bonus Song", 1]]);
    expect(rows[3].disc).toBe(0);
  });
  test("length line", () => {
    expect(albumLength(tracks)).toBe("3 songs · 8 min");
    expect(albumLength([])).toBe("0 songs");
    expect(albumLength(Array.from({ length: 20 }, (_, i) => ({ disc: 1, n: i, title: "x", lengthMs: 240_000 })))).toBe("20 songs · 1 h 20 min");
  });
});

describe("artist pages", () => {
  test("discography splits albums from EPs and singles and marks what played here", () => {
    const d = discography(
      [
        { mbid: "a", title: "Punisher", kind: "Album", year: 2020 },
        { mbid: "b", title: "Stranger in the Alps", kind: "Album", year: 2017 },
        { mbid: "c", title: "Killer", kind: "EP", year: 2015 },
      ],
      libraryAlbums(played),
    );
    expect(d.albums.map((r) => [r.title, !!r.played])).toEqual([["Punisher", true], ["Stranger in the Alps", true]]);
    expect(d.smaller.map((r) => r.title)).toEqual(["Killer"]);
  });
  test("facts read naturally for people and groups", () => {
    expect(artistFacts({ kind: "Person", area: "United States", beginYear: 1994, endYear: null })).toEqual(["United States", "Born 1994"]);
    expect(artistFacts({ kind: "Group", area: "", beginYear: 2009, endYear: null })).toEqual(["Group", "Since 2009"]);
    expect(artistFacts({ kind: "Group", area: "UK", beginYear: 1962, endYear: 1970 })).toEqual(["Group", "UK", "1962–1970"]);
  });
});
