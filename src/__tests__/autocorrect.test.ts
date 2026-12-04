import { describe, expect, test } from "bun:test";
import { correct, smartQuote, learnFromUndo, DEFAULT_OPTIONS, type Fix } from "../autocorrect/engine";

/** Types `text` then `trigger` and returns the box's text after the correction. */
function typed(text: string, trigger = " ", opts = DEFAULT_OPTIONS): string {
  const fix = correct(text, trigger, opts);
  return (fix ? text.slice(0, text.length - fix.from) + fix.to : text) + trigger;
}

describe("autocorrect: replace as you type", () => {
  test("common typos, keeping the capitals typed", () => {
    expect(typed("I saw teh")).toBe("I saw the ");
    expect(typed("Hello. Teh")).toBe("Hello. The ");
    expect(typed("so TEH")).toBe("so THE ");
    expect(typed("we recieve", ".")).toBe("we receive.");
    expect(typed("and adn")).toBe("and and ");
  });
  test("i on its own becomes I, contractions too", () => {
    expect(typed("so i")).toBe("so I ");
    expect(typed("so i'm")).toBe("so I'm ");
    expect(typed("we dont")).toBe("we don't ");
  });
  test("symbols", () => {
    expect(typed("Lens (c)")).toBe("Lens © ");
    expect(typed("Lens (tm)")).toBe("Lens ™ ");
    expect(typed("a -->")).toBe("a → ");
    expect(typed("wait...")).toBe("wait… ");
  });
  test("the person's own list wins, and a kept word is left alone", () => {
    expect(typed("ask cmp", " ", { ...DEFAULT_OPTIONS, custom: { cmp: "Campton" } })).toBe("ask Campton ");
    expect(typed("I saw teh", " ", { ...DEFAULT_OPTIONS, keep: ["teh"] })).toBe("I saw teh ");
  });
  test("never touches addresses, paths or code", () => {
    expect(typed("go to www.teh.com")).toBe("go to www.teh.com ");
    expect(typed("C:\\teh")).toBe("C:\\teh ");
    expect(typed("mail me@teh.org")).toBe("mail me@teh.org ");
    expect(typed("const a_b")).toBe("const a_b ");
  });
});

describe("autocorrect: capitals", () => {
  test("first letter of a sentence", () => {
    expect(typed("hello")).toBe("Hello ");
    expect(typed("It works. next")).toBe("It works. Next ");
    expect(typed("Really? yes")).toBe("Really? Yes ");
    expect(typed("Line one\nline")).toBe("Line one\nLine ");
  });
  test("not after an abbreviation, an initial or a list number", () => {
    expect(typed("Meet Mr. smith")).toBe("Meet Mr. smith ");
    expect(typed("Fruit, e.g. apples")).toBe("Fruit, e.g. apples ");
    expect(typed("By J. doe")).toBe("By J. doe ");
    expect(typed("Roughly approx. ten")).toBe("Roughly approx. ten ");
  });
  test("mid-sentence words are left alone", () => {
    expect(typed("This is fine")).toBe("This is fine ");
  });
  test("TWo INitial CApitals", () => {
    expect(typed("Call THursday", " ")).toBe("Call Thursday ");
    expect(typed("the LEns")).toBe("the Lens ");
    expect(typed("the USA")).toBe("the USA ");
  });
  test("names of days", () => {
    expect(typed("See you monday")).toBe("See you Monday ");
  });
  test("cAPS lOCK accident", () => {
    expect(typed("so hELLO")).toBe("so Hello ");
  });
  test("each rule can be turned off", () => {
    const off = { ...DEFAULT_OPTIONS, sentenceCaps: false, dayNames: false };
    expect(typed("hello", " ", off)).toBe("hello ");
    expect(typed("See you monday", " ", off)).toBe("See you monday ");
    expect(typed("I saw teh", " ", { ...DEFAULT_OPTIONS, on: false })).toBe("I saw teh ");
  });
});

describe("autocorrect: AutoFormat as you type", () => {
  test("dashes and fractions", () => {
    expect(typed("well--yes")).toBe("well—yes ");
    expect(typed("A -")).toBe("A – ");
    expect(typed("add 1/2")).toBe("add ½ ");
    expect(typed("page 11/2")).toBe("page 11/2 ");
  });
  test("smart quotes open after a space and close after a letter", () => {
    expect(smartQuote("She said ", '"')).toBe("“");
    expect(smartQuote("She said “hi", '"')).toBe("”");
    expect(smartQuote("don", "'")).toBe("’");
    expect(smartQuote("", "'")).toBe("‘");
    expect(smartQuote("x", '"', { ...DEFAULT_OPTIONS, smartQuotes: false })).toBeNull();
  });
});

describe("autocorrect: undo", () => {
  test("a fix says what to put back", () => {
    const fix = correct("I saw teh", " ") as Fix;
    expect(fix.undo).toBe("teh");
    expect(fix.from).toBe(3);
  });
  test("undoing the same fix twice stops it, like Word", () => {
    const counts = new Map<string, number>();
    const fix = correct("I saw teh", " ") as Fix;
    let keep = learnFromUndo(fix, counts, []);
    expect(keep).toEqual([]);
    keep = learnFromUndo(fix, counts, keep);
    expect(keep).toEqual(["teh"]);
  });
});
