// Lens Browser language learning (docs/plans/language-learning.md): which words swap and how they
// are written, what language a page is in, the Lens Magic prompt and reply, and what the frame does
// with each request a page queues.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isLearnEvent, learnCsv, nextLearn, readKnown, readSave, readTranslate, runLearnEvent, type LearnDeps } from "../browser/learn";
import { LEARN_DEFAULTS, type MenuEvent } from "../browser/api";
import { learnSite, PANES } from "../browser/settings/panes";
// @ts-ignore classic scripts; attach globalThis.LensLearn and LensLearnWords
await import("../../src-tauri/src/browser/learn_logic.js");
// @ts-ignore
await import("../../src-tauri/src/browser/learn_words.js");
const L: any = (globalThis as any).LensLearn;
const W: any = (globalThis as any).LensLearnWords;
const src = (f: string) => readFileSync(join(import.meta.dir, "../../src-tauri/src/browser", f), "utf8");

const ev = (action: string, payload: unknown): MenuEvent => ({ action, selection: JSON.stringify(payload), linkUrl: "", imageUrl: "", hasVideo: false, isYouTube: false, url: "https://a.test/", title: "", videoTime: null, at: 0 });

describe("the starter word list", () => {
  test("every word has one translation per language and the list is current", () => {
    const g = JSON.parse(readFileSync(join(import.meta.dir, "../../tools/learn/glossary.json"), "utf8"));
    expect(W.langs).toEqual(g.langs);
    for (const row of Object.values(W.words) as unknown[][]) expect(row.length).toBe(g.langs.length + 1);
    expect(Object.keys(W.words).length).toBeGreaterThanOrEqual(120);
  });
  test("tab scripts stay ASCII", () => {
    for (const f of ["learn_words.js", "learn_logic.js", "learn_page.js"]) expect(/[^\x00-\x7f]/.test(src(f))).toBe(false);
  });
  test("lookup respects level and skips words spelled the same", () => {
    expect(L.lookup(W, "water", "es", 1)).toBe("agua");
    expect(L.lookup(W, "Water", "ja", 1)).toBe("水");
    expect(L.lookup(W, "water", "nl", 1)).toBe(null);
    expect(L.lookup(W, "garden", "fr", 1)).toBe(null);
    expect(L.lookup(W, "garden", "fr", 2)).toBe("jardin");
    expect(L.lookup(W, "zebra", "es", 3)).toBe(null);
    expect(L.lookup(W, "water", "xx", 1)).toBe(null);
  });
});

describe("which words swap", () => {
  const text = "The dog ran to the river. A cat sat by the water near the house, and a bird sang in the tree every morning with the sun in the sky.";
  const run = (density: string, extra: Record<string, unknown> = {}) => L.pick(L.tokenize(text), { words: W, lang: "es", level: 1, density, seed: "/a", ...extra });
  test("only listed words, the same ones every visit, never two close together", () => {
    const a = run("lots");
    expect(a.length).toBeGreaterThan(0);
    expect(run("lots")).toEqual(a);
    const toks = L.tokenize(text);
    for (const p of a) expect(L.lookup(W, toks[p.index].word, "es", 1)).not.toBe(null);
    for (let i = 1; i < a.length; i++) expect(a[i].index - a[i - 1].index).toBeGreaterThan(L.MIN_GAP);
  });
  test("more density never swaps fewer words over a long page", () => {
    const long = Array.from({ length: 30 }, () => text).join(" ");
    const n = (d: string) => L.pick(L.tokenize(long), { words: W, lang: "es", level: 1, density: d, seed: "/b" }).length;
    expect(n("few")).toBeLessThanOrEqual(n("some"));
    expect(n("some")).toBeLessThanOrEqual(n("lots"));
  });
  test("known words stay English, and a word swaps at most three times a page", () => {
    const long = Array.from({ length: 40 }, () => "the water and the water and the water and more water here").join(" ");
    const counts = new Map();
    const got = L.pick(L.tokenize(long), { words: W, lang: "es", level: 1, density: "lots", seed: "/c", counts });
    expect(got.length).toBeLessThanOrEqual(L.PER_WORD);
    expect(L.pick(L.tokenize(long), { words: W, lang: "es", level: 1, density: "lots", seed: "/c", known: new Set(["es:water"]) })).toEqual([]);
  });
  test("capitals follow the English in Latin scripts", () => {
    expect(L.matchCase("Water", "agua", "es")).toBe("Agua");
    expect(L.matchCase("WATER", "agua", "es")).toBe("AGUA");
    expect(L.matchCase("water", "Wasser", "de")).toBe("Wasser");
    expect(L.matchCase("Water", "水", "ja")).toBe("水");
  });
});

describe("what language a page is in", () => {
  test("by script and by common words", () => {
    expect(L.detect("The quick brown fox is on the hill and it was there for you this time.")).toBe("en");
    expect(L.detect("El perro de la casa es muy bueno y los gatos que viven en el barrio también.")).toBe("es");
    expect(L.detect("Le chat est dans la maison et les enfants sont pour une fois sur le jardin.")).toBe("fr");
    expect(L.detect("Der Hund und die Katze sind nicht mit den Kindern auf dem Hof, das ist auch gut.")).toBe("de");
    expect(L.detect("今日はいい天気ですね。")).toBe("ja");
    expect(L.detect("오늘은 날씨가 좋습니다")).toBe("ko");
    expect(L.detect("今天天气很好我们去公园")).toBe("zh");
    expect(L.detect("ok")).toBe("");
  });
  test("a page's text wins over a wrong lang attribute", () => {
    expect(L.pageLang("en", "El perro de la casa es muy bueno y los gatos que viven en el barrio.")).toBe("es");
    expect(L.pageLang("fr-CA", "")).toBe("fr");
  });
});

describe("Lens Magic translating", () => {
  test("batches stay small and keep every index once", () => {
    const texts = Array.from({ length: 95 }, (_, i) => `Line ${i} ` + "x".repeat(200));
    const b = L.batches(texts);
    expect(b.length).toBeGreaterThan(2);
    expect(b.flat().map(([i]: [number]) => i)).toEqual(texts.map((_, i) => i));
    for (const x of b) expect(x.length).toBeLessThanOrEqual(40);
  });
  test("the prompt names both languages; replies must be an array of the right length", () => {
    const p = L.prompt(["Bonjour", "Merci"], "fr", "en");
    expect(p).toContain("French");
    expect(p).toContain("English");
    expect(p).toContain('["Bonjour","Merci"]');
    expect(L.parseReply('Sure:\n["Hello", "Thanks"]', 2)).toEqual(["Hello", "Thanks"]);
    expect(L.parseReply('["Hello"]', 2)).toBe(null);
    expect(L.parseReply("no array", 1)).toBe(null);
    expect(L.keepSpaces("  Bonjour ", "Hello")).toBe("  Hello ");
  });
});

describe("what the frame does with a page's request", () => {
  test("only the four kinds, checked", () => {
    expect(isLearnEvent(ev("learn_save", {}))).toBe(true);
    expect(isLearnEvent(ev("copy_link", {}))).toBe(false);
    expect(readTranslate(JSON.stringify({ id: "t1", from: "fr", to: "en", texts: ["a"] }))).toEqual({ id: "t1", from: "fr", to: "en", texts: ["a"] });
    expect(readTranslate(JSON.stringify({ id: "x1", to: "en", texts: ["a"] }))).toBe(null);
    expect(readTranslate(JSON.stringify({ id: "t1", to: "english", texts: ["a"] }))).toBe(null);
    expect(readTranslate(JSON.stringify({ id: "t1", to: "en", texts: Array(41).fill("a") }))).toBe(null);
    expect(readSave(JSON.stringify({ word: "Water", tr: "agua", lang: "es", url: "javascript:alert(1)" }), 5)).toEqual({ word: "water", tr: "agua", lang: "es", url: "", at: 5 });
    expect(readKnown(JSON.stringify({ word: "water", lang: "es" }))).toBe("es:water");
    expect(readKnown(JSON.stringify({ word: "<b>", lang: "es" }))).toBe(null);
  });
  test("save, know and never update the settings once", () => {
    const a = nextLearn(LEARN_DEFAULTS, ev("learn_save", { word: "water", tr: "agua", lang: "es", url: "https://a.test/" }), 1)!;
    expect(a.saved.length).toBe(1);
    expect(nextLearn(a, ev("learn_save", { word: "water", tr: "agua", lang: "es" }), 2)).toBe(null);
    expect(nextLearn(a, ev("learn_known", { word: "water", lang: "es" }), 2)!.known).toEqual(["es:water"]);
    expect(nextLearn(a, ev("learn_never", { lang: "fr" }), 2)!.neverLangs).toEqual(["fr"]);
  });
  test("a translation goes to Lens Magic and back, with one retry for a broken reply", async () => {
    const replies: unknown[] = [];
    const answers = ["not json", '["Hello","Thanks"]'];
    const d: LearnDeps = {
      learn: () => LEARN_DEFAULTS, save: () => {}, flash: () => {}, now: () => 0, logic: L,
      ask: async () => answers.shift()!,
      reply: async (r) => void replies.push(r),
    };
    await runLearnEvent(ev("learn_translate", { id: "t7", from: "fr", to: "en", texts: ["Bonjour", "Merci"] }), d);
    expect(replies).toEqual([{ id: "t7", texts: ["Hello", "Thanks"] }]);
    await runLearnEvent(ev("learn_translate", { id: "t8", from: "fr", to: "en", texts: ["Bonjour"] }), { ...d, ask: async () => { throw new Error("Lens Magic is off."); } });
    expect(replies[1]).toEqual({ id: "t8", error: "Lens Magic is off." });
  });
  test("saved words export as CSV Anki reads", () => {
    expect(learnCsv([{ word: "water", tr: "agua", lang: "es", url: "https://a.test/x,y", at: 0 }])).toBe('Word,Meaning,Language,Page\r\nagua,water,Spanish,"https://a.test/x,y"\r\n');
  });
});

describe("Settings › Languages", () => {
  test("has its own section, and sites are kept as hosts", () => {
    expect(PANES.some((p) => p.id === "languages" && p.label === "Languages")).toBe(true);
    expect(learnSite("https://www.Example.com/path")).toBe("example.com");
    expect(learnSite("news.example.co.uk")).toBe("news.example.co.uk");
    expect(learnSite("not a site")).toBe(null);
  });
  test("the page agent hands over its learn port once and lets only learn kinds through", () => {
    const agent = src("page_agent.js");
    expect(agent).toContain('"__lensLearnPort"');
    expect(agent).toContain('const LEARN_KINDS = ["learn_translate", "learn_save", "learn_known", "learn_never"]');
    expect(src("learn_page.js")).toContain('{ mode: "closed" }');
    expect(src("host.rs")).toContain("{LEARN_LOGIC}\\n{LEARN_WORDS}\\n{LEARN_PAGE}");
  });
});
