// Instant answers' card (docs/plans/lens-voice.md §5.5): what it shows and how long it stays.
// Pure, so the card, the Command palette and the tests share one reading of an answer.

import type { VoiceAnswer, VoiceAnswerRoute } from "./contract";

export interface AnswerLink {
  title: string;
  url: string;
  site: string;
  snippet: string;
}

export interface AnswerView {
  /** "Define", "Spell", "Synonyms", "About", "Search", "Weather". */
  tag: string;
  heading: string;
  sub: string;
  lines: string[];
  links: AnswerLink[];
  /** Only Wikipedia's own image host is shown. */
  image: string | null;
  /** "From Wikipedia · 240 ms", "From this PC". */
  source: string;
  /** The source page, https only. */
  sourceUrl: string | null;
  /** "Tell me more" makes sense (a topic or a word, not a search or the weather). */
  more: boolean;
  /** What "Tell me more" asks the person's model. */
  moreAsk: string;
}

const TAGS: Record<string, string> = {
  define: "Define",
  spell: "Spell",
  synonyms: "Synonyms",
  summary: "About",
  search: "Search",
  weather: "Weather",
};

export const safeHttps = (u: string | null | undefined): string | null => (u && /^https:\/\/[^\s]+$/i.test(u) ? u : null);

export function answerView(a: VoiceAnswer): AnswerView {
  const kind = a.kind || "summary";
  const fromPc = a.source === "This PC";
  const timing = !fromPc && a.ms > 0 ? (a.cached ? " · saved copy" : ` · ${a.ms < 1000 ? `${a.ms} ms` : `${(a.ms / 1000).toFixed(1)} s`}`) : "";
  const image = safeHttps(a.image);
  return {
    tag: TAGS[kind] ?? "Answer",
    heading: a.title,
    sub: a.subtitle,
    lines: (a.lines ?? []).slice(0, 4),
    links: (a.links ?? []).filter((l) => safeHttps(l.url)).slice(0, 3),
    image: image && image.startsWith("https://upload.wikimedia.org/") ? image : null,
    source: fromPc ? "From this PC" : `From ${a.source}${timing}`,
    sourceUrl: safeHttps(a.sourceUrl),
    more: kind === "summary" || kind === "define",
    moreAsk: kind === "define" ? `explain the word ${a.title} with an example` : `tell me more about ${a.title}`,
  };
}

/** How long the card stays when nobody touches it: long enough to read, never forever. */
export function dwellMs(a: VoiceAnswer): number {
  const chars = (a.lines ?? []).join(" ").length + (a.links ?? []).reduce((n, l) => n + l.title.length + l.snippet.length, 0);
  return Math.round(Math.min(20_000, Math.max(6_000, 4_000 + chars * 45)));
}

/** A short line for the Dock chip and screen readers. */
export function answerChip(route: VoiceAnswerRoute, a: VoiceAnswer): string {
  const first = a.lines?.[0] ?? a.links?.[0]?.title ?? a.spoken;
  const head = route.kind === "weather" ? `Weather in ${a.title}` : a.title;
  return first ? `${head}: ${first}` : head;
}

/** A cheap first look for Command: only text shaped like a lookup is sent to `voice_lookup`
 *  (the Rust router has the final word). Keeps the palette from asking the web per keystroke. */
const LOOKUP =
  /^(define|definition of|meaning of|what does .+ mean|how do (you|i) spell|spell|synonyms? (for|of)|another word for|google|look ?up|search (the web|online|google) for|what('s| is) (a |an |the )?\S|who('s| is| was) \S|tell me about|(what('s| is) the )?weather|forecast)/i;

export function looksLikeLookup(q: string): boolean {
  const t = q.trim();
  return t.length >= 4 && t.length <= 160 && LOOKUP.test(t) && !/^spell ?check/i.test(t);
}
