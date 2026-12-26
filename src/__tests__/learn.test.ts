// Lens Browser language learning (docs/plans/language-learning.md): which words swap and how they
// are written, what language a page is in, the Lens Magic prompt and reply, and what the frame does
// with each request a page queues.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isLearnEvent, languageName, learnCsv, nextLearn, readKnown, readSave, readTranslate, runLearnEvent, type LearnDeps } from "../browser/learn";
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
    // Words that are also verbs are all real entries.
    expect(W.guard).toEqual(g.guard);
    for (const w of W.guard) expect(W.words[w]).toBeDefined();
  });
  test("no entry is empty, and each language's column is in its own script", () => {
    const latin = /^[\p{Script=Latin}' -]+$/u;
    const script: Record<string, RegExp> = { ja: /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u30fc]+$/u, ko: /^[\p{Script=Hangul} ]+$/u, zh: /^\p{Script=Han}+$/u };
    for (const [en, row] of Object.entries(W.words) as [string, unknown[]][]) {
      W.langs.forEach((lang: string, i: number) => {
        const tr = String(row[i + 1]);
        if (!(script[lang] ?? latin).test(tr)) throw new Error(`${en} in ${lang}: ${tr}`);
      });
    }
  });
  test("tab scripts stay ASCII", () => {
    for (const f of ["learn_words.js", "learn_logic.js", "learn_page.js"]) expect(/[^\x00-\x7f]/.test(src(f))).toBe(false);
  });
  test("one language's slice, as pages get it, picks the same words as the whole list", () => {
    // What learn.rs `page_words` sends: { langs: [lang], guard, words: { en: [tier, tr] } }.
    const slice = (lang: string, level: number) => {
      const i = W.langs.indexOf(lang);
      const words: Record<string, unknown[]> = {};
      for (const [en, row] of Object.entries(W.words) as [string, unknown[]][]) if ((row[0] as number) <= level && String(row[i + 1]).toLowerCase() !== en) words[en] = [row[0], row[i + 1]];
      return { langs: [lang], guard: W.guard.filter((w: string) => w in words), words };
    };
    const text = "I read the book on a train by the water. Every morning the sun is in the sky near the garden and the house of my friend.";
    for (const [lang, level] of [["es", 1], ["nl", 2], ["ja", 3]] as [string, number][]) {
      const opts = { lang, level, density: "lots", seed: "/s" };
      expect(L.pick(L.tokenize(text), { ...opts, words: slice(lang, level) })).toEqual(L.pick(L.tokenize(text), { ...opts, words: W }));
    }
    expect(JSON.stringify(slice("ja", 3)).length).toBeLessThan(8000);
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
  const es = (t: string, extra: Record<string, unknown> = {}) => {
    const toks = L.tokenize(t);
    // Every listed word that may swap where it stands, whatever the dice say.
    return toks.filter((x: { word: string }, i: number) => L.lookup(W, x.word, "es", 3) && L.swappable(toks, i, new Set(W.guard))).map((x: { word: string }) => x.word);
  };
  test("words that are also verbs swap only where they are nouns", () => {
    expect(es("Book a demo with us and train your team today.")).toEqual(["today"]);
    expect(es("I read the book on a train by the water.")).toEqual(["book", "train", "water"]);
    expect(es("We shop here and they water it, but my friend's book is good.")).toEqual(["book"]);
  });
  test("names, web addresses and joined words stay as they are", () => {
    expect(es("We love Apple products and Red Hat and the Sky News team.")).toEqual([]);
    expect(es("Red Dead is out. Red is a colour.")).toEqual(["Red"]);
    expect(es("Today I think the sun is out.")).toEqual(["Today", "sun"]);
    expect(es("Visit book.com or water@example.com for an e-book or a man-made island.")).toEqual(["island"]);
    expect(es("The caf\u00e9 sells cr\u00e8me and a r\u00e9sum\u00e9 near the sea.")).toEqual(["sea"]);
    // A curly apostrophe keeps "dog\u2019s" one word instead of leaving a stray "s".
    expect(L.tokenize("the dog\u2019s bed").map((t: { word: string }) => t.word)).toEqual(["the", "dog\u2019s", "bed"]);
    expect(es("She said \u201cwater\u201d and (the sun) twice.")).toEqual(["sun"]);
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
  test("a language Lens can't recognise from its words is taken at the page's word", () => {
    // Catalan shares short words with Spanish; the page says Catalan, so Catalan it is.
    expect(L.pageLang("ca", "el gos de la casa es molt bo i els gats que viuen en el barri")).toBe("ca");
    expect(L.langName("ru")).toBe("Russian");
    expect(L.langName("fr")).toBe("French");
    expect(languageName("ru")).toBe("Russian");
    expect(languageName("zz")).toBe("");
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
  test("a text too long for one ask is left out whole, never cut", () => {
    const b = L.batches(["short", "x".repeat(L.BATCH_CHARS + 1), "also short"]);
    expect(b.flat().map(([i]: [number]) => i)).toEqual([0, 2]);
    expect(b.flat().every(([, t]: [number, string]) => t.length <= L.BATCH_CHARS)).toBe(true);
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
    // Any language a page can be in, and no more text than the page's queue lets through.
    expect(readTranslate(JSON.stringify({ id: "t123456789", from: "fil", to: "en", texts: ["a"] }))?.from).toBe("fil");
    expect(readTranslate(JSON.stringify({ id: "t1", to: "en", texts: Array(5).fill("a".repeat(5000)) }))).toBe(null);
    expect(readSave(JSON.stringify({ word: "water", tr: "agua", lang: "ru" }), 5)).toBe(null);
    expect(readSave(JSON.stringify({ word: "=cmd()", tr: "agua", lang: "es" }), 5)).toBe(null);
    expect(readSave(JSON.stringify({ word: "Water", tr: "agua", lang: "es", url: "javascript:alert(1)" }), 5)).toEqual({ word: "water", tr: "agua", lang: "es", url: "", at: 5 });
    expect(readKnown(JSON.stringify({ word: "water", lang: "es" }))).toBe("es:water");
    expect(readKnown(JSON.stringify({ word: "<b>", lang: "es" }))).toBe(null);
  });
  test("save, know and never update the settings once", () => {
    const on = { ...LEARN_DEFAULTS, on: true };
    const a = nextLearn(on, ev("learn_save", { word: "water", tr: "agua", lang: "es", url: "https://a.test/" }), 1)!;
    expect(a.saved.length).toBe(1);
    expect(nextLearn(a, ev("learn_save", { word: "water", tr: "agua", lang: "es" }), 2)).toBe(null);
    expect(nextLearn(a, ev("learn_known", { word: "water", lang: "es" }), 2)!.known).toEqual(["es:water"]);
    expect(nextLearn(a, ev("learn_never", { lang: "fr" }), 2)!.neverLangs).toEqual(["fr"]);
    // A page in a language Lens doesn't teach can still be told "never".
    expect(nextLearn(a, ev("learn_never", { lang: "ru" }), 2)!.neverLangs).toEqual(["ru"]);
  });
  test("nothing is kept while the setting it belongs to is off", () => {
    expect(nextLearn(LEARN_DEFAULTS, ev("learn_save", { word: "water", tr: "agua", lang: "es" }), 1)).toBe(null);
    expect(nextLearn(LEARN_DEFAULTS, ev("learn_known", { word: "water", lang: "es" }), 1)).toBe(null);
    expect(nextLearn({ ...LEARN_DEFAULTS, translate: "off" }, ev("learn_never", { lang: "fr" }), 1)).toBe(null);
  });
  test("two requests in one pass build on each other, and the never note names the language", async () => {
    let cur = { ...LEARN_DEFAULTS, on: true };
    const said: string[] = [];
    const d: LearnDeps = { learn: () => cur, save: (n) => { cur = n; }, flash: (m) => void said.push(m), now: () => 0, logic: L, ask: async () => "", reply: async () => {} };
    await runLearnEvent(ev("learn_save", { word: "water", tr: "agua", lang: "es" }), d);
    await runLearnEvent(ev("learn_known", { word: "water", lang: "es" }), d);
    await runLearnEvent(ev("learn_never", { lang: "fr" }), d);
    expect(cur.saved.length).toBe(1);
    expect(cur.known).toEqual(["es:water"]);
    expect(said).toEqual(["Saved to your words", "Lens won't offer to translate French pages again"]);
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
    // A runaway answer is cut to stay in proportion to what was asked.
    await runLearnEvent(ev("learn_translate", { id: "t9", from: "fr", to: "en", texts: ["Oui"] }), { ...d, ask: async () => JSON.stringify(["y".repeat(5000)]) });
    expect((replies[2] as { texts: string[] }).texts[0].length).toBe(200);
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
    expect(src("learn_page.js")).toContain("const { hear, attach } = port.kit;");
    expect(agent).toContain('{ __proto__: null, mode: "closed" }');
    // A page can call the agent itself: settings, replies and actions count only with Lens's key.
    expect(agent).toContain('const LEARN_KEY = "" /*__LENS_LEARN_KEY__*/;');
    expect(agent).toContain("if (c.learn && learnKeyed(c.learnKey)) setLearn(c.learn);");
    expect(agent).toContain("if (!learnKeyed(c.key)) return { ok: false };");
    expect(src("host.rs")).toContain("replacen(LEARN_KEY_SLOT, &learn_key, 1)");
    // Lens sends the key whenever it asks for what was chosen on a page: the page in front, the one beside it, and a link preview.
    const asks = src("../commands/browser.rs").split("\n").filter((l) => l.includes('"op": "events"'));
    expect(asks.length).toBe(3);
    for (const l of asks) expect(l).toContain('"key": crate::browser::learn::page_key()');
    expect(src("host.rs")).toContain('"learnKey": super::learn::page_key()');
    expect(src("host.rs")).toContain("{SITE_ACTIONS}\\n{LEARN_LOGIC}\\n{LEARN_PAGE}");
    // The word list doesn't ride on every page: one language arrives with the settings.
    expect(src("host.rs")).not.toContain("LEARN_WORDS");
    expect(src("learn_page.js")).not.toContain("LensLearnWords");
    expect(src("learn.rs")).toContain('"words": if p.on { page_words(&p.lang, p.level) } else { Value::Null },');
  });
});
