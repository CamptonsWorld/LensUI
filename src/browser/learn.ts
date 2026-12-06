// Lens Browser language learning, the frame's half (docs/plans/language-learning.md). The page
// script (src-tauri/src/browser/learn_page.js) queues four kinds of request through the page agent;
// this file checks each one and acts: translate with Lens Magic, save a word, mark one known, stop
// offering a language. Everything it keeps lives in Settings › Languages (prefs `learn`).
import type { LearnPrefs, MenuEvent, SavedWord } from "./api";
import { quiet } from "../ui/oops";

export const LEARN_KINDS = ["learn_translate", "learn_save", "learn_known", "learn_never"] as const;
export type LearnKind = (typeof LEARN_KINDS)[number];

export const isLearnEvent = (ev: MenuEvent): ev is MenuEvent & { action: LearnKind } => (LEARN_KINDS as readonly string[]).includes(ev.action);

// A page can be in any language ("ru", "fil"); words are only learnt in the ones Lens teaches.
const CODE = /^[a-z]{2,3}$/;
const LANG_NAMES: Record<string, string> = { es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese", nl: "Dutch", pl: "Polish", tr: "Turkish", ja: "Japanese", ko: "Korean", zh: "Chinese" };
const learns = (lang: string) => Object.prototype.hasOwnProperty.call(LANG_NAMES, lang);
/** What one request may carry in all, the same cap the page's queue has. */
export const ASK_CHARS = 20000;
const clipStr = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

export interface TranslateAsk {
  id: string;
  from: string;
  to: string;
  texts: string[];
}

/** The page's request, checked: a short id, language codes, at most 40 strings and 20,000 characters in all. */
export function readTranslate(selection: string): TranslateAsk | null {
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(selection);
  } catch {
    return null;
  }
  const id = clipStr(v.id, 24);
  const to = clipStr(v.to, 4);
  const from = clipStr(v.from, 4);
  if (!/^t\d{1,9}$/.test(id) || !CODE.test(to) || (from && !CODE.test(from))) return null;
  if (!Array.isArray(v.texts) || !v.texts.length || v.texts.length > 40) return null;
  const texts = v.texts.map((t) => clipStr(t, 6000));
  if (texts.reduce((n, t) => n + t.length, 0) > ASK_CHARS) return null;
  return { id, from, to, texts };
}

/** A saved word from the card, checked, or null. */
export function readSave(selection: string, now: number): SavedWord | null {
  try {
    const v = JSON.parse(selection) as Record<string, unknown>;
    const word = clipStr(v.word, 80).toLowerCase().trim();
    const tr = clipStr(v.tr, 120).trim();
    const lang = clipStr(v.lang, 4);
    const url = /^https?:\/\//i.test(clipStr(v.url, 2048)) ? clipStr(v.url, 2048) : "";
    if (!word || !tr || !learns(lang) || !/^[\p{L}' -]+$/u.test(word)) return null;
    return { word, tr, lang, url, at: now };
  } catch {
    return null;
  }
}

/** "lang:word" from "I know it", or null. */
export function readKnown(selection: string): string | null {
  try {
    const v = JSON.parse(selection) as Record<string, unknown>;
    const word = clipStr(v.word, 60).toLowerCase().trim();
    const lang = clipStr(v.lang, 4);
    return word && learns(lang) && /^[\p{L}' -]+$/u.test(word) ? `${lang}:${word}` : null;
  } catch {
    return null;
  }
}

/** "fr" -> "French", for any language the engine can name. */
export function languageName(code: string): string {
  if (learns(code)) return LANG_NAMES[code];
  if (code === "en") return "English";
  try {
    const n = new Intl.DisplayNames(["en"], { type: "language" }).of(code);
    if (n && n.toLowerCase() !== code) return n;
  } catch {
    // not a tag the engine knows
  }
  return "";
}

/**
 * The settings after one page request (null when nothing changes). Pure. Words are only kept
 * while learning is on, and a language is only dropped while pages are offered translation: a
 * request that could not have come from Lens's own card or note changes nothing.
 */
export function nextLearn(cur: LearnPrefs, ev: MenuEvent, now: number): LearnPrefs | null {
  if ((ev.action === "learn_save" || ev.action === "learn_known") && !cur.on) return null;
  if (ev.action === "learn_never" && cur.translate === "off") return null;
  if (ev.action === "learn_save") {
    const w = readSave(ev.selection, now);
    if (!w || cur.saved.some((x) => x.lang === w.lang && x.word === w.word)) return null;
    return { ...cur, saved: [...cur.saved, w].slice(-2000) };
  }
  if (ev.action === "learn_known") {
    const k = readKnown(ev.selection);
    if (!k || cur.known.includes(k)) return null;
    return { ...cur, known: [...cur.known, k].slice(-5000) };
  }
  if (ev.action === "learn_never") {
    try {
      const lang = clipStr((JSON.parse(ev.selection) as Record<string, unknown>).lang, 4);
      if (!CODE.test(lang) || cur.neverLangs.includes(lang)) return null;
      return { ...cur, neverLangs: [...cur.neverLangs, lang].slice(-100) };
    } catch {
      return null;
    }
  }
  return null;
}

export interface LearnDeps {
  learn(): LearnPrefs;
  save(next: LearnPrefs): void;
  /** One translation pass with Lens Magic: resolves with the reply text. */
  ask(prompt: string): Promise<string>;
  /** Hands the page its answer. */
  reply(r: { id: string; texts?: string[]; error?: string }): Promise<void>;
  flash(msg: string): void;
  now(): number;
  /** LensLearn's prompt and reply format (learn_logic.js), injected so tests use the real one. */
  logic: { prompt(texts: string[], from: string, to: string): string; parseReply(text: string, n: number): string[] | null };
}

// One translation at a time: a local model answers faster one batch after another than all at once.
let queue: Promise<void> = Promise.resolve();

export function runLearnEvent(ev: MenuEvent, d: LearnDeps): Promise<void> {
  if (ev.action !== "learn_translate") {
    const next = nextLearn(d.learn(), ev, d.now());
    if (next) {
      d.save(next);
      if (ev.action === "learn_save") d.flash("Saved to your words");
      if (ev.action === "learn_never") {
        const name = languageName(next.neverLangs[next.neverLangs.length - 1] ?? "");
        d.flash(name ? `Lens won't offer to translate ${name} pages again` : "Lens won't offer to translate pages in that language again");
      }
    }
    return Promise.resolve();
  }
  const ask = readTranslate(ev.selection);
  if (!ask) return Promise.resolve();
  const job = queue.then(async () => {
    try {
      let out = d.logic.parseReply(await d.ask(d.logic.prompt(ask.texts, ask.from, ask.to)), ask.texts.length);
      // One retry: small local models sometimes drop a line or add a comment.
      if (!out) out = d.logic.parseReply(await d.ask(d.logic.prompt(ask.texts, ask.from, ask.to)), ask.texts.length);
      // A reply stays in proportion to what was asked, so one page update never grows without limit.
      if (out) out = out.map((t, i) => t.slice(0, Math.max(200, ask.texts[i].length * 4)));
      await d.reply(out ? { id: ask.id, texts: out } : { id: ask.id, error: "That translation didn't come back whole. Try a bigger model in Settings › Lens Magic." });
    } catch (e) {
      // The tab that asked may be gone by now (closed or moved on): then there is nobody to tell.
      await d.reply({ id: ask.id, error: e instanceof Error ? e.message : String(e) }).catch(quiet);
    }
  });
  // The queue only keeps order; each job reports its own failure to its page above.
  queue = job.catch(quiet);
  return job;
}

const csvCell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Saved words as CSV that Anki, Quizlet and spreadsheets import: word, meaning, language, page. */
export function learnCsv(saved: SavedWord[]): string {
  const rows = [["Word", "Meaning", "Language", "Page"], ...saved.map((w) => [w.tr, w.word, LANG_NAMES[w.lang] ?? w.lang, w.url])];
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
