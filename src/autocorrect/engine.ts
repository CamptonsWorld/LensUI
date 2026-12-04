/**
 * Lens autocorrect: the rules Word applies as you type (File › Options › Proofing › AutoCorrect),
 * as pure functions with no DOM, so Lens windows and Lens Browser tabs share one engine.
 *
 *   const fix = correct(textBeforeCaret, "space", options);
 *   if (fix) replace the last fix.from characters with fix.to (undo puts fix.undo back)
 *
 * The engine only looks at the text before the caret and the character just typed (a "trigger":
 * space, punctuation, Enter). It corrects the word that trigger just finished, never earlier text.
 * Plan: docs/plans/qa-languages-autocorrect.md §3.
 */
import { REPLACEMENTS_EN, ABBREVIATIONS_EN } from "./lists";

export interface AutocorrectOptions {
  on: boolean;
  /** Correct TWo INitial CApitals → Two Initial Capitals. */
  twoCaps: boolean;
  /** Capitalize the first letter of sentences. */
  sentenceCaps: boolean;
  /** Capitalize names of days (monday → Monday). */
  dayNames: boolean;
  /** cAPS lOCK accident: hELLO → Hello. */
  capsLock: boolean;
  /** Replace text as you type: the built-in list plus the person's own. */
  replace: boolean;
  /** "straight" → “smart” quotes. */
  smartQuotes: boolean;
  /** -- → —, and " - " → " – ". */
  dashes: boolean;
  /** 1/2 → ½, 1/4 → ¼, 3/4 → ¾. */
  fractions: boolean;
  /** The person's own replacements, checked before the built-in list. */
  custom: Record<string, string>;
  /** Words the person has told Lens not to touch (filled by undoing the same fix twice). */
  keep: string[];
  /** Abbreviations after which a capital is not forced (e.g., approx.). Added to the built-in list. */
  abbreviations: string[];
}

export const DEFAULT_OPTIONS: AutocorrectOptions = {
  on: true,
  twoCaps: true,
  sentenceCaps: true,
  dayNames: true,
  capsLock: true,
  replace: true,
  smartQuotes: true,
  dashes: true,
  fractions: true,
  custom: {},
  keep: [],
  abbreviations: [],
};

/** A correction: replace the last `from` characters before the caret with `to`. */
export interface Fix {
  from: number;
  to: string;
  /** What the person typed, for Ctrl+Z / Backspace right after. */
  undo: string;
  rule: "replace" | "twoCaps" | "sentenceCaps" | "dayNames" | "capsLock" | "dashes" | "fractions";
}

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const FRACTIONS: Record<string, string> = { "1/2": "½", "1/4": "¼", "3/4": "¾", "1/3": "⅓", "2/3": "⅔" };
// Characters that end a word (and so trigger a correction of it).
const WORD_END = /[\s.,;:!?)\]}"'”’]/;
// A word is letters, digits and inner apostrophes; symbols like (c) and --> are matched separately.
const TRAILING_TOKEN = /(\S+)$/;

/** True when `ch` (the character just typed) finishes a word. */
export function isTrigger(ch: string): boolean {
  return ch.length === 1 && WORD_END.test(ch);
}

/** Whether the text before `index` ends a sentence (so the next word gets a capital). */
function sentenceStart(text: string, index: number, abbreviations: Set<string>): boolean {
  const before = text.slice(0, index);
  if (!before.trim()) return true; // first word in the box
  const m = before.match(/(\S+)\s+$/);
  if (!m) return false;
  const prev = m[1];
  if (/\n\s*$/.test(before) && !/[,;:]$/.test(prev)) return true; // a new line
  if (!/[.!?]["”’)\]]*$/.test(prev)) return false;
  const bare = prev.replace(/["”’)\]]+$/, "").toLowerCase();
  if (abbreviations.has(bare)) return false;
  // Single letters with a dot (initials, "p.") and things like "3." in a list are not sentence ends.
  if (/^[a-z]\.$/.test(bare) || /^\d+\.$/.test(bare)) return false;
  return true;
}

/**
 * The correction for the word the trigger just finished, or null.
 * `before` is the text up to the caret, without the trigger; `trigger` is the character typed.
 */
export function correct(before: string, trigger: string, opts: AutocorrectOptions = DEFAULT_OPTIONS): Fix | null {
  if (!opts.on || !isTrigger(trigger)) return null;
  const m = before.match(TRAILING_TOKEN);
  if (!m) return null;
  const token = m[1];
  const start = before.length - token.length;
  const keep = new Set(opts.keep.map((k) => k.toLowerCase()));
  if (keep.has(token.toLowerCase())) return null;
  // Never touch addresses, paths, emails, code-ish tokens.
  if (/[@\\/]|^https?:|^www\.|[{}<>=_`#$%^&*|~]/.test(token) && !FRACTIONS[token] && !/^[-<>=]+$/.test(token) && !/^\(.+\)$/.test(token)) return null;

  // Replace text as you type (the person's list first, then the built-in one). Matches the whole
  // token, keeping the case the person typed (Teh → The).
  if (opts.replace) {
    const hit = lookup(token, opts.custom) ?? lookup(token, REPLACEMENTS_EN);
    if (hit !== null && hit !== token) return { from: token.length, to: hit, undo: token, rule: "replace" };
  }
  // An ellipsis typed at the end of a word ("wait...").
  if (opts.replace && /[^.]\.\.\.$/.test(token)) return { from: 3, to: "…", undo: "...", rule: "replace" };
  if (opts.fractions && FRACTIONS[token] && /\s|^/.test(before[start - 1] ?? " ")) {
    return { from: token.length, to: FRACTIONS[token], undo: token, rule: "fractions" };
  }
  if (opts.dashes) {
    // "word--word" or "--" alone → em dash; " - " between words → en dash.
    if (token === "--" || /^[A-Za-z]+--[A-Za-z]+$/.test(token)) {
      return { from: token.length, to: token.replace("--", "—"), undo: token, rule: "dashes" };
    }
    if (token === "-" && /\S\s$/.test(before.slice(0, start)) && /\s/.test(trigger)) {
      return { from: 1, to: "–", undo: "-", rule: "dashes" };
    }
  }

  // The rest work on the word itself, without punctuation stuck to its front ("(monday").
  const wm = token.match(/^([("'“‘[]*)([A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ'’]*)$/);
  if (!wm) return null;
  const lead = wm[1];
  const word = wm[2];
  const fix = (to: string, rule: Fix["rule"]): Fix => ({ from: word.length, to, undo: word, rule });

  // cAPS lOCK: first letter small, the rest capitals (at least 3 letters).
  if (opts.capsLock && word.length >= 3 && /^[a-zà-ÿ][A-ZÀ-Þ]+$/.test(word.replace(/['’]/g, ""))) {
    return fix(word[0].toUpperCase() + word.slice(1).toLowerCase(), "capsLock");
  }
  // TWo INitial CApitals: two capitals then at least two small letters.
  if (opts.twoCaps && /^[A-ZÀ-Þ]{2}[a-zß-ÿ]{2,}$/.test(word.replace(/['’]/g, ""))) {
    return fix(word[0] + word.slice(1).toLowerCase(), "twoCaps");
  }
  if (opts.dayNames && DAYS.includes(word.toLowerCase()) && word[0] !== word[0].toUpperCase()) {
    return fix(word[0].toUpperCase() + word.slice(1), "dayNames");
  }
  if (opts.sentenceCaps && /^[a-zß-ÿ]/.test(word)) {
    const abbreviations = new Set([...ABBREVIATIONS_EN, ...opts.abbreviations.map((a) => a.toLowerCase())]);
    // Only once the person has started a second sentence or a new line; the first word in a box is
    // left alone if the box is a single line of a search-like field (the attach layer decides that).
    if (sentenceStart(before, start + lead.length, abbreviations) && word.length > 0) {
      // "i" on its own is handled by the replace list (i → I); don't capitalise "e.g" pieces.
      if (/^(e\.g|i\.e)$/i.test(word)) return null;
      return fix(word[0].toUpperCase() + word.slice(1), "sentenceCaps");
    }
  }
  return null;
}

/** Looks a token up in a list, keeping the person's capitalisation: Teh → The, TEH → THE. */
function lookup(token: string, list: Record<string, string>): string | null {
  if (Object.prototype.hasOwnProperty.call(list, token)) return list[token];
  const lower = token.toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(list, lower)) return null;
  const to = list[lower];
  // Symbols and entries with their own capitals (i → I, (tm) → ™) are used as they are.
  if (to !== to.toLowerCase() || !/[a-z]/i.test(to)) return to;
  if (token === token.toUpperCase() && token.length > 1) return to.toUpperCase();
  if (token[0] === token[0].toUpperCase()) return to[0].toUpperCase() + to.slice(1);
  return to;
}

/**
 * Smart quotes for the quote character just typed, given the text before it: an opening quote
 * after a space, line start or opening bracket; otherwise a closing one (also apostrophes: don’t).
 */
export function smartQuote(before: string, quote: '"' | "'", opts: AutocorrectOptions = DEFAULT_OPTIONS): string | null {
  if (!opts.on || !opts.smartQuotes) return null;
  const prev = before.slice(-1);
  const opening = prev === "" || /[\s([{“‘—–-]/.test(prev);
  if (quote === '"') return opening ? "“" : "”";
  return opening ? "‘" : "’";
}

/**
 * Word stops making a correction after it is undone twice for the same word. Returns the new keep
 * list (unchanged until the second undo).
 */
export function learnFromUndo(fix: Fix, undoCounts: Map<string, number>, keep: string[]): string[] {
  const key = fix.undo.toLowerCase();
  const n = (undoCounts.get(key) ?? 0) + 1;
  undoCounts.set(key, n);
  if (n >= 2 && !keep.some((k) => k.toLowerCase() === key) && fix.rule === "replace") return [...keep, fix.undo];
  return keep;
}
