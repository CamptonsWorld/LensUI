// Ranking for the search box: frecency (how often and how lately, after Firefox's Places),
// typo-tolerant matching, and Chrome-style inline completion of the address. Pure; tested in
// src/__tests__/omniRank.test.ts.
import { TOP_SITES } from "./sites";

const DAY = 86_400_000;

/**
 * How often and how lately a page was visited. Firefox weights visits by age bucket
 * (4 days 100, 14 days 70, 31 days 50, 90 days 30, older 10); this does the same on the
 * visit count and last visit that Lens keeps.
 */
export function frecency(visits: number, lastVisitMs: number, now: number): number {
  const age = Math.max(0, now - lastVisitMs) / DAY;
  const w = age <= 4 ? 100 : age <= 14 ? 70 : age <= 31 ? 50 : age <= 90 ? 30 : 10;
  return Math.max(1, visits) * w;
}

/** 0 to about 1.7: frecency squashed so it nudges ranking without beating a better match. */
export const frecencyBoost = (f: number) => Math.log10(1 + f) / 3;

/** Edit distance with swaps counted as one (Damerau, optimal string alignment). */
export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** How many typos a word of this length may have and still match: none under 4 letters. */
const allowed = (n: number) => (n >= 8 ? 2 : n >= 4 ? 1 : 0);

/**
 * Does `q` look like a mistyped start of `word`? "yotube" → youtube, "gogle" → google,
 * "wikipeda" → wikipedia. Compares against the word's prefix of about the same length, so a
 * half-typed word with a slip still matches.
 */
export function fuzzyPrefix(q: string, word: string): boolean {
  const k = allowed(q.length);
  if (!k || !word) return false;
  for (let len = q.length - k; len <= q.length + k; len++) {
    if (len < 1 || len > word.length) continue;
    if (editDistance(q, word.slice(0, len), k) <= k) return true;
  }
  return false;
}

const stripWww = (h: string) => h.replace(/^www\./, "");

/** The labels of a host worth matching ("news.ycombinator.com" → news, ycombinator). */
export function hostWords(host: string): string[] {
  const parts = stripWww(host.toLowerCase()).split(".");
  return parts.length > 1 ? parts.slice(0, -1) : parts;
}

/** A host or title word is a near miss of what was typed (one word, letters only). */
export function fuzzyMatch(q: string, host: string, title = ""): boolean {
  const n = q.trim().toLowerCase();
  if (!/^[a-z0-9-]{4,}$/.test(n)) return false;
  return [...hostWords(host), ...title.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4)].some((w) => fuzzyPrefix(n, w));
}

export interface InlineCandidate {
  url: string;
  /** Higher wins (frecency, with a lift for bookmarks and open tabs). */
  weight: number;
}

const splitUrl = (url: string) => {
  const m = /^(?:[a-z]+:\/\/)?([^/?#]+)(.*)$/i.exec(url.trim());
  return m ? { host: m[1].toLowerCase(), rest: m[2] } : { host: "", rest: "" };
};

/**
 * What the address box completes `typed` to, Chrome style: the typed letters stay, the rest
 * shows selected. Completes to a site ("you" → "youtube.com") and, once a "/" is typed, to the
 * next part of a path the person has visited. Returns "" when nothing fits. Bundled well-known
 * sites count only from 2 letters, so one letter completes only to places the person goes.
 */
export function inlineComplete(typed: string, cands: InlineCandidate[], opts: { known?: boolean } = {}): string {
  const raw = typed;
  if (!raw || /\s/.test(raw) || /^[!?/]/.test(raw)) return "";
  const scheme = /^(https?:\/\/)/i.exec(raw)?.[1] ?? "";
  const body = raw.slice(scheme.length);
  if (!body) return "";
  const www = /^www\./i.test(body);
  const t = (www ? body.slice(4) : body).toLowerCase();
  if (!t || t.endsWith("..")) return "";
  const pathMode = t.includes("/");
  let best: { text: string; weight: number } | null = null;
  const consider = (text: string, weight: number) => {
    if (text.length <= t.length || !text.startsWith(t)) return;
    if (!best || weight > best.weight || (weight === best.weight && text.length < best.text.length)) best = { text, weight };
  };
  for (const c of cands) {
    const { host, rest } = splitUrl(c.url);
    if (!host) continue;
    const h = stripWww(host);
    if (!pathMode) consider(h, c.weight);
    else {
      const full = (h + rest).replace(/[?#].*$/, "");
      if (!full.startsWith(t)) continue;
      // Up to and including the next "/" after what was typed, or the whole path.
      const next = full.indexOf("/", t.length);
      consider(next === -1 ? full : full.slice(0, next + 1), c.weight);
    }
  }
  if (!pathMode && opts.known !== false && t.length >= 2) {
    for (const s of TOP_SITES) consider(s.host, 0.5 - s.rank / 1000);
  }
  if (!best) return "";
  const text = (best as { text: string }).text;
  return raw + text.slice(t.length);
}

/** Bundled sites that what was typed names or nearly names ("youtube", "yotube", "yt"). */
export function knownSites(q: string, n = 2): string[] {
  const t = q.trim().toLowerCase().replace(/^www\./, "");
  if (t.length < 2 || /[\s/]/.test(t)) return [];
  const hits: { host: string; score: number }[] = [];
  for (const s of TOP_SITES) {
    const words = hostWords(s.host);
    let score = 0;
    if (s.host.startsWith(t) || s.words.includes(t)) score = 3;
    else if (words.some((w) => w.startsWith(t))) score = 2;
    else if (t.length >= 4 && words.some((w) => fuzzyPrefix(t, w))) score = 1;
    if (score) hits.push({ host: s.host, score: score - s.rank / 1000 });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, n).map((h) => h.host);
}
