// Lens Music's Played before: music only (browser videos and clips left out), covers matched by song.
// Same rules as src-tauri/src/music/history.rs::is_music.
import { describe, expect, test } from "bun:test";
import { coverFor, isMusic, playedSongs } from "../music/model";

const p = (title: string, artist: string, album: string, sourceLabel: string, durationMs = 200_000, art: string | null = null) =>
  ({ title, artist, album, sourceLabel, durationMs, atMs: 1, art });

describe("Played before keeps music only", () => {
  test("songs from music apps count", () => {
    expect(isMusic(p("Dancer on the Water", "Brothertiger", "Brothertiger", "Spotify"))).toBe(true);
    expect(isMusic(p("Song", "Band", "", "Spotify", 0))).toBe(true);
    expect(isMusic(p("Song", "Band", "", "Apple Music"))).toBe(true);
    expect(isMusic(p("Song", "Band", "", "YouTube Music"))).toBe(true);
  });
  test("browser videos, emoji titles, lectures and mixes don't", () => {
    expect(isMusic(p("this video proves ai brain chips exist", "", "", "Google Chrome", 85_000))).toBe(false);
    expect(isMusic(p("\u{1F3AE}", "Emilie Trahan", "", "Google Chrome", 54_000))).toBe(false);
    expect(isMusic(p("Lecture 4", "Open Course", "", "Microsoft Edge", 2_700_000))).toBe(false);
    expect(isMusic(p("A long mix", "DJ", "Mixes", "Spotify", 3_600_000))).toBe(false);
    expect(isMusic(p("Clip", "Someone", "", "YouTube", 40_000))).toBe(false);
  });
  test("music in a browser counts when it has song details", () => {
    expect(isMusic(p("Song", "Band", "Album", "Google Chrome"))).toBe(true);
    expect(isMusic(p("Song", "Band - Topic", "", "Microsoft Edge"))).toBe(true);
  });
  test("the song playing now isn't repeated at the head", () => {
    const list = [p("Now", "a", "x", "Spotify"), p("video", "", "", "Google Chrome"), p("Before", "b", "y", "Spotify")];
    expect(playedSongs(list, "Now").map((s) => s.title)).toEqual(["Before"]);
    expect(playedSongs(list, "Other").map((s) => s.title)).toEqual(["Now", "Before"]);
    expect(playedSongs(null, "Now")).toEqual([]);
  });
});

describe("covers", () => {
  test("own cover first, then one kept for the same song", () => {
    const known = [p("Glass Canyon", "Mira Vale", "Echo", "Spotify", 1, "data:a")];
    expect(coverFor("Glass Canyon", "Mira Vale", known, "data:own")).toBe("data:own");
    expect(coverFor("glass canyon", "mira vale", known)).toBe("data:a");
    expect(coverFor("Other", "Mira Vale", known)).toBeNull();
  });
});
