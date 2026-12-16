// Lens Music Home (12-12): quick tiles, Picked for you, Rediscover, greeting; and the live cover's bars.
import { describe, expect, test } from "bun:test";
import { greeting, homeTiles, pickedForYou, rediscover, type LibAlbum } from "../music/library";
import { REST_BAR, VIZ_BARS, vizBars } from "../music/soundGlow";

const H = 3_600_000;
const NOW = 1_800_000_000_000;
const album = (name: string, plays: number, agoH: number): LibAlbum => ({ key: name.toLowerCase(), album: name, artist: "A", songs: [], plays, lastMs: NOW - agoH * H, art: null });

describe("home tiles", () => {
  test("liked, pins, playlists with songs (3 max), then albums; no repeats; 8 max", () => {
    const albums = [album("One", 3, 1), album("Two", 1, 2), album("Three", 1, 3), album("Four", 1, 4), album("Five", 1, 5), album("Six", 1, 6)];
    const pls = [{ id: "a", songs: [1] }, { id: "empty", songs: [] }, { id: "b", songs: [1] }, { id: "c", songs: [1] }, { id: "d", songs: [1] }];
    const t = homeTiles({ liked: 2, pins: [{ kind: "album", album: "One", artist: "A" }, { kind: "artist", name: "A" }], playlists: pls, albums });
    expect(t.map((x) => x.kind)).toEqual(["liked", "album", "artist", "playlist", "playlist", "playlist", "album", "album"]);
    expect(t.some((x) => x.kind === "playlist" && x.id === "empty")).toBe(false);
    expect(t.length).toBe(8);
  });
  test("no liked songs: no Liked tile", () => {
    expect(homeTiles({ liked: 0, pins: [], playlists: [], albums: [] })).toEqual([]);
  });
});

describe("picked for you and rediscover", () => {
  test("most played album that rested an hour", () => {
    expect(pickedForYou([album("Fresh", 9, 0.2), album("Rested", 4, 5), album("Old", 2, 50)], NOW)?.album).toBe("Rested");
  });
  test("everything just played: the most played", () => {
    expect(pickedForYou([album("A1", 1, 0.1), album("A2", 5, 0.2)], NOW)?.album).toBe("A2");
    expect(pickedForYou([], NOW)).toBeNull();
  });
  test("rediscover is three days or older, most played first", () => {
    expect(rediscover([album("New", 9, 2), album("Old", 1, 80), album("Older", 3, 200)], NOW).map((a) => a.album)).toEqual(["Older", "Old"]);
  });
  test("greeting by hour", () => {
    expect(greeting(new Date(2026, 11, 12, 9))).toBe("Good morning");
    expect(greeting(new Date(2026, 11, 12, 13))).toBe("Good afternoon");
    expect(greeting(new Date(2026, 11, 12, 22))).toBe("Good evening");
    expect(greeting(new Date(2026, 11, 12, 3))).toBe("Good evening");
  });
});

describe("live cover bars", () => {
  test("one height per bar, all within rest..1", () => {
    for (const l of [0, 0.3, 1, NaN, 5]) {
      const b = vizBars(l, 1234, { playing: true, reduced: false });
      expect(b.length).toBe(VIZ_BARS);
      for (const h of b) { expect(h).toBeGreaterThanOrEqual(REST_BAR * 0.6 - 1e-9); expect(h).toBeLessThanOrEqual(1); }
    }
  });
  test("louder is taller; neighbours differ; paused rests flat; reduced is still", () => {
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    expect(sum(vizBars(0.9, 500, { playing: true, reduced: false }))).toBeGreaterThan(sum(vizBars(0.2, 500, { playing: true, reduced: false })));
    expect(new Set(vizBars(0.8, 500, { playing: true, reduced: false }).map((x) => x.toFixed(3))).size).toBeGreaterThan(VIZ_BARS / 2);
    expect(new Set(vizBars(0.8, 500, { playing: false, reduced: false })).size).toBe(1);
    expect(vizBars(0.8, 100, { playing: true, reduced: true })).toEqual(vizBars(0.1, 9999, { playing: true, reduced: true }));
  });
});
