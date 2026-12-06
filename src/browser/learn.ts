// Lens Browser language learning, the frame's half (docs/plans/language-learning.md). The page
// script (src-tauri/src/browser/learn_page.js) queues four kinds of request through the page agent;
// this file checks each one and acts: translate with Lens Magic, save a word, mark one known, stop
// offering a language. Everything it keeps lives in Settings › Languages (prefs `learn`).
import type { LearnPrefs, MenuEvent, SavedWord } from "./api";

export const LEARN_KINDS = ["learn_translate", "learn_save", "learn_known", "learn_never"] as const;
export type LearnKind = (typeof LEARN_KINDS)[number];

export const isLearnEvent = (ev: MenuEvent): ev is MenuEvent & { action: LearnKind } => (LEARN_KINDS as readonly string[]).includes(ev.action);

const CODE = /^[a-z]{2}$/;
const clipStr = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

export interface TranslateAsk {
  id: string;
  from: string;
  to: string;
  texts: string[];
}

/** The page's request, checked: a short id, language codes, at most 40 strings of 6000 characters. */
export function readTranslate(selection: string): TranslateAsk | null {
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(selection);
  } catch {
    return null;
  }
  const id = clipStr(v.id, 24);
  const to = clipStr(v.to, 3);
  const from = clipStr(v.from, 3);
  if (!/^t\d{1,9}$/.test(id) || !CODE.test(to) || (from && !CODE.test(from))) return null;
  if (!Array.isArray(v.texts) || !v.texts.length || v.texts.length > 40) return null;
  const texts = v.texts.map((t) => clipStr(t, 6000));
  return { id, from, to, texts };
}

/** A saved word from the card, checked, or null. */
export function readSave(selection: string, now: number): SavedWord | null {
  try {
    const v = JSON.parse(selection) as Record<string, unknown>;
    const word = clipStr(v.word, 80).toLowerCase().trim();
    const tr = clipStr(v.tr, 120).trim();
    const lang = clipStr(v.lang, 3);
    const url = /^https?:\/\//i.test(clipStr(v.url, 2048)) ? clipStr(v.url, 2048) : "";
    if (!word || !tr || !CODE.test(lang)) return null;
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
    const lang = clipStr(v.lang, 3);
    return word && CODE.test(lang) && /^[\p{L}' -]+$/u.test(word) ? `${lang}:${word}` : null;
  } catch {
    return null;
  }
}

/** The settings after one page request (null when nothing changes). Pure. */
export function nextLearn(cur: LearnPrefs, ev: MenuEvent, now: number): LearnPrefs | null {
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
      const lang = clipStr((JSON.parse(ev.selection) as Record<string, unknown>).lang, 3);
      if (!CODE.test(lang) || cur.neverLangs.includes(lang)) return null;
      return { ...cur, neverLangs: [...cur.neverLangs, lang] };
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
      if (ev.action === "learn_never") d.flash("Lens won't offer to translate that language again");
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
      await d.reply(out ? { id: ask.id, texts: out } : { id: ask.id, error: "The translation came back in pieces. Try a larger model in Settings › Lens Magic." });
    } catch (e) {
      await d.reply({ id: ask.id, error: e instanceof Error ? e.message : String(e) }).catch(() => {});
    }
  });
  queue = job.catch(() => {});
  return job;
}

const csvCell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const LANG_NAMES: Record<string, string> = { es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese", nl: "Dutch", pl: "Polish", tr: "Turkish", ja: "Japanese", ko: "Korean", zh: "Chinese" };

/** Saved words as CSV that Anki, Quizlet and spreadsheets import: word, meaning, language, page. */
export function learnCsv(saved: SavedWord[]): string {
  const rows = [["Word", "Meaning", "Language", "Page"], ...saved.map((w) => [w.tr, w.word, LANG_NAMES[w.lang] ?? w.lang, w.url])];
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
