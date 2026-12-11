// Lyric cards (src/music/lyricCard.ts): which lines go on the card, and how they wrap.
import { describe, expect, test } from "bun:test";
import { cardLines, wrapWords } from "../music/lyricCard";

describe("lyric cards", () => {
  test("words wrap to the width; a very long word is cut", () => {
    expect(wrapWords("the harbour lights are calling me home", 22)).toEqual(["the harbour lights are", "calling me home"]);
    expect(wrapWords("supercalifragilisticexpialidocious", 10)).toEqual(["supercali…"]);
  });
  test("a short line takes the next one with it; never more than six rows", () => {
    expect(cardLines(["Hold on", "to the night", "later"], 0)).toEqual(["Hold on", "to the night"]);
    expect(cardLines(["", "x"], 0)).toEqual([]);
    expect(cardLines(["a ".repeat(400)], 0).length).toBe(6);
  });
});
