// Lens Browser language learning: the pure part (docs/plans/language-learning.md).
//
// Two things people turn on in Settings > Languages:
//   * Learn words while you browse: a few words on English pages swap to the language you are
//     learning, underlined; point at one for the original, hear it, save it or mark it known.
//   * Translate pages: a page in another language turns into yours, in place or side by side.
//
// No DOM here. `learn_page.js` walks the page and draws; this file decides which words swap, how a
// swapped word is written, what language a page is in, and the prompt and reply format used when
// Lens Magic does the translating. Classic script (no imports/exports), ASCII only (\u escapes):
// attaches a frozen globalThis.LensLearn. Also loaded by bun tests (src/__tests__/learn.test.ts).
(function (root) {
  "use strict";
  if (root.LensLearn) return;

  // The languages Lens offers, in the order the pickers show them. `speech` is the BCP 47 tag the
  // Windows voices use; `latin` says whether capitals mean anything when a word swaps in.
  const LANGS = Object.freeze([
    { code: "en", name: "English", native: "English", speech: "en-US", latin: true },
    { code: "es", name: "Spanish", native: "Espa\u00f1ol", speech: "es-ES", latin: true },
    { code: "fr", name: "French", native: "Fran\u00e7ais", speech: "fr-FR", latin: true },
    { code: "de", name: "German", native: "Deutsch", speech: "de-DE", latin: true },
    { code: "it", name: "Italian", native: "Italiano", speech: "it-IT", latin: true },
    { code: "pt", name: "Portuguese", native: "Portugu\u00eas", speech: "pt-BR", latin: true },
    { code: "nl", name: "Dutch", native: "Nederlands", speech: "nl-NL", latin: true },
    { code: "pl", name: "Polish", native: "Polski", speech: "pl-PL", latin: true },
    { code: "tr", name: "Turkish", native: "T\u00fcrk\u00e7e", speech: "tr-TR", latin: true },
    { code: "ja", name: "Japanese", native: "\u65e5\u672c\u8a9e", speech: "ja-JP", latin: false },
    { code: "ko", name: "Korean", native: "\ud55c\uad6d\uc5b4", speech: "ko-KR", latin: false },
    { code: "zh", name: "Chinese", native: "\u4e2d\u6587", speech: "zh-CN", latin: false },
  ].map(Object.freeze));

  /** "pt-BR" -> "pt", "zh-Hans-CN" -> "zh", junk -> "". */
  const base = (code) => {
    const m = /^([a-z]{2,3})(?:[-_]|$)/i.exec(String(code || "").trim());
    return m ? m[1].toLowerCase() : "";
  };
  const langOf = (code) => LANGS.find((l) => l.code === base(code)) || null;
  const langName = (code) => {
    const l = langOf(code);
    return l ? l.name : String(code || "");
  };

  // How often a word swaps: about one in every N words of running text, never two close together.
  const DENSITY = Object.freeze({ few: 70, some: 35, lots: 16 });
  const MIN_GAP = 5; // words between two swaps
  const PER_WORD = 3; // the same word swaps at most this many times on a page
  const PAGE_CAP = 400; // swaps on one page

  const WORD = /[A-Za-z][A-Za-z']*/g;

  /** Words in a run of text with where they start and end. English letters only. */
  function tokenize(text) {
    const out = [];
    const s = String(text || "");
    WORD.lastIndex = 0;
    let m;
    while ((m = WORD.exec(s))) out.push({ word: m[0], start: m.index, end: m.index + m[0].length });
    return out;
  }

  /** The starter list's translation of an English word, or null (not listed, above the level). */
  function lookup(words, en, lang, level) {
    if (!words) return null;
    const i = words.langs.indexOf(base(lang));
    if (i < 0) return null;
    const key = String(en || "").toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(words.words, key)) return null;
    const row = words.words[key];
    if (row[0] > (level || 1)) return null;
    const tr = row[i + 1];
    // A word spelled the same in both languages teaches nothing ("water" in Dutch).
    return tr && tr.toLowerCase() !== key ? tr : null;
  }

  /**
   * How a translation is written where the English word was: a capital at the start of a sentence
   * or a title stays a capital in Latin scripts; German nouns keep their own capital.
   */
  function matchCase(original, tr, lang) {
    const l = langOf(lang);
    if (!l || !l.latin || !tr) return tr;
    const o = String(original);
    if (o.length > 1 && o === o.toUpperCase()) return tr.toUpperCase();
    if (o[0] && o[0] !== o[0].toLowerCase()) return tr[0].toUpperCase() + tr.slice(1);
    return tr;
  }

  /** A small stable number from a string (FNV-1a), so a page swaps the same words every visit. */
  function hash(s) {
    let h = 0x811c9dc5;
    const t = String(s || "");
    for (let i = 0; i < t.length; i++) {
      h ^= t.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  /**
   * Which tokens of one run of text swap. `opts`: { words, lang, level, density, known (Set of
   * "lang:word"), counts (Map word -> swaps so far on the page, updated), total (swaps so far, read
   * and written through opts.total), seed }. Returns [{ index, tr }] in order.
   */
  function pick(tokens, opts) {
    const o = opts || {};
    const every = DENSITY[o.density] || DENSITY.some;
    const counts = o.counts || new Map();
    const known = o.known || new Set();
    const lang = base(o.lang);
    const picked = [];
    let since = MIN_GAP;
    for (let i = 0; i < tokens.length; i++) {
      since++;
      if ((o.total || 0) >= PAGE_CAP) break;
      if (since <= MIN_GAP) continue;
      const w = tokens[i].word;
      const key = w.toLowerCase();
      if (known.has(lang + ":" + key)) continue;
      if ((counts.get(key) || 0) >= PER_WORD) continue;
      const tr = lookup(o.words, key, lang, o.level);
      if (!tr) continue;
      // Spread swaps out: roughly one in `every` words, chosen the same way every visit. Listed
      // words are a small share of running text (about one in six), so the odds are scaled by that.
      const roll = hash((o.seed || "") + ":" + i + ":" + key) % every;
      if (roll >= 6) continue;
      picked.push({ index: i, tr: matchCase(w, tr, lang) });
      counts.set(key, (counts.get(key) || 0) + 1);
      o.total = (o.total || 0) + 1;
      since = 0;
    }
    return picked;
  }

  // Short, very common words per language: enough to tell a page's language from a paragraph
  // when the page doesn't say (no `lang`, or a wrong one) and the browser can't detect it.
  const STOP = Object.freeze({
    en: ["the", "and", "is", "are", "of", "to", "in", "that", "it", "with", "for", "you", "this", "was", "on"],
    es: ["el", "la", "los", "las", "de", "que", "y", "en", "un", "una", "es", "por", "con", "para", "del"],
    fr: ["le", "la", "les", "de", "des", "et", "est", "un", "une", "que", "dans", "pour", "pas", "du", "sur"],
    de: ["der", "die", "das", "und", "ist", "nicht", "ein", "eine", "zu", "mit", "den", "von", "auf", "sich", "auch"],
    it: ["il", "di", "che", "e", "la", "per", "un", "una", "non", "sono", "con", "del", "della", "gli", "le"],
    pt: ["o", "os", "de", "que", "e", "do", "da", "em", "um", "uma", "para", "com", "n\u00e3o", "na", "no"],
    nl: ["de", "het", "een", "en", "van", "is", "dat", "niet", "op", "te", "zijn", "voor", "met", "ook", "maar"],
    pl: ["i", "w", "nie", "na", "si\u0119", "to", "jest", "\u017ce", "z", "do", "jak", "co", "ale", "o", "tak"],
    tr: ["ve", "bir", "bu", "da", "de", "i\u00e7in", "ile", "ne", "gibi", "\u00e7ok", "daha", "olan", "ama", "mi", "en"],
  });

  /** The language a stretch of text is written in ("en", "ja"...), or "" when it can't tell. */
  function detect(text) {
    const s = String(text || "").slice(0, 4000);
    if (!s.trim()) return "";
    // Scripts first: kana means Japanese, hangul Korean, other CJK Chinese.
    const kana = (s.match(/[\u3040-\u30ff]/g) || []).length;
    const hangul = (s.match(/[\uac00-\ud7af]/g) || []).length;
    const han = (s.match(/[\u4e00-\u9fff]/g) || []).length;
    const letters = (s.match(/\p{L}/gu) || []).length || 1;
    if (kana / letters > 0.05) return "ja";
    if (hangul / letters > 0.2) return "ko";
    if (han / letters > 0.2) return "zh";
    const words = s.toLowerCase().match(/\p{L}+/gu) || [];
    if (words.length < 6) return "";
    let best = "";
    let bestScore = 0;
    for (const [code, list] of Object.entries(STOP)) {
      const set = new Set(list);
      let n = 0;
      for (const w of words) if (set.has(w)) n++;
      const score = n / words.length;
      if (score > bestScore) {
        best = code;
        bestScore = score;
      }
    }
    return bestScore >= 0.08 ? best : "";
  }

  /** Which way a page goes: the page's own claim, unless its text plainly says otherwise. */
  function pageLang(declared, sample) {
    const seen = detect(sample);
    const said = base(declared);
    if (!seen) return said;
    if (!said) return seen;
    return said === seen ? said : seen;
  }

  // ---- Lens Magic does the translating -----------------------------------------------------------

  const BATCH_CHARS = 5000;
  const BATCH_ITEMS = 40;

  /** Splits texts into batches small enough for one ask: [[i, text], ...] per batch. */
  function batches(texts) {
    const out = [];
    let cur = [];
    let size = 0;
    texts.forEach((t, i) => {
      const len = String(t).length;
      if (cur.length && (size + len > BATCH_CHARS || cur.length >= BATCH_ITEMS)) {
        out.push(cur);
        cur = [];
        size = 0;
      }
      cur.push([i, String(t).slice(0, BATCH_CHARS)]);
      size += len;
    });
    if (cur.length) out.push(cur);
    return out;
  }

  /** The ask for one batch: a JSON array in, the same array translated out. */
  function prompt(texts, from, to) {
    const src = from ? langName(from) : "whatever language it is in";
    return (
      "Translate each string in this JSON array from " + src + " into " + langName(to) + ".\n" +
      "Reply with only a JSON array of " + texts.length + " strings, in the same order. " +
      "Keep names, numbers, links, code and emoji as they are. Keep leading and trailing spaces.\n\n" +
      JSON.stringify(texts)
    );
  }

  /** The translations from a reply, or null when it isn't a usable array of the right length. */
  function parseReply(text, n) {
    const s = String(text || "");
    const a = s.indexOf("[");
    const b = s.lastIndexOf("]");
    if (a < 0 || b <= a) return null;
    try {
      const arr = JSON.parse(s.slice(a, b + 1));
      if (!Array.isArray(arr) || arr.length !== n) return null;
      return arr.map((x) => (typeof x === "string" ? x : String(x == null ? "" : x)));
    } catch (_) {
      return null;
    }
  }

  /** Keeps the spaces around a text node's words when its middle is swapped for a translation. */
  function keepSpaces(original, tr) {
    const o = String(original);
    const lead = /^\s*/.exec(o)[0];
    const trail = /\s*$/.exec(o)[0];
    return lead + String(tr).trim() + trail;
  }

  // ---- Saved words ---------------------------------------------------------------------------------

  const csvCell = (s) => {
    const t = String(s == null ? "" : s);
    return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };

  /**
   * Saved words as CSV that Anki, Quizlet and spreadsheets read: the word in the language you are
   * learning, the English, the language, the page it came from.
   */
  function csv(saved) {
    const rows = [["Word", "Meaning", "Language", "Page"]];
    for (const w of saved || []) rows.push([w.tr, w.word, langName(w.lang), w.url || ""]);
    return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  }

  /** Whether a site is on the "not on these sites" list (a host or any of its parents). */
  function skipped(host, list) {
    const h = String(host || "").toLowerCase().replace(/^www\./, "");
    return (list || []).some((s) => {
      const x = String(s || "").toLowerCase().replace(/^www\./, "").trim();
      return !!x && (h === x || h.endsWith("." + x));
    });
  }

  root.LensLearn = Object.freeze({
    LANGS,
    DENSITY,
    MIN_GAP,
    PER_WORD,
    PAGE_CAP,
    base,
    langOf,
    langName,
    tokenize,
    lookup,
    matchCase,
    hash,
    pick,
    detect,
    pageLang,
    batches,
    prompt,
    parseReply,
    keepSpaces,
    csv,
    skipped,
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
