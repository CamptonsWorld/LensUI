// Read aloud v2 (docs/plans/tab-tools.md): Lens reads a page, the reader view or a selection out
// loud one sentence at a time, lights the sentence being read (CSS Custom Highlight API, nothing in
// the page is wrapped), and goes on paragraph by paragraph. Speed and voice come from the player
// in the toolbar. The splitting and the player's rules are pure and tested with a stand-in
// speechSynthesis (src/__tests__/browserReadAloud.test.ts).

export interface Sentence {
  /** Index of the block (paragraph, heading, list item) it comes from. */
  block: number;
  /** Character offsets in that block's raw text (what the page highlights). */
  start: number;
  end: number;
  /** What is spoken: the same text, spaces tidied. */
  text: string;
}

/** Words that end in a full stop without ending the sentence. */
const ABBR = new Set(["mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "vs", "etc", "e.g", "i.e", "eg", "ie", "no", "fig", "approx", "inc", "ltd", "co", "mt", "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec"]);

/** Longer than this is spoken in parts: long utterances stall in some Windows voices. */
export const MAX_PART = 260;

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** Splits one block of text into sentences with their offsets. */
export function splitSentences(text: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  const ends = /[.!?…]+["'”’)\]]*(?=\s|$)|[。！？]+/g;
  let from = 0;
  let m: RegExpExecArray | null;
  const push = (a: number, b: number) => {
    while (a < b && /\s/.test(text[a])) a++;
    while (b > a && /\s/.test(text[b - 1])) b--;
    if (b > a && /[\p{L}\p{N}]/u.test(text.slice(a, b))) out.push(...longParts(text, a, b));
  };
  while ((m = ends.exec(text))) {
    const end = m.index + m[0].length;
    if (m[0][0] === ".") {
      const word = /([\p{L}.]+)$/u.exec(text.slice(from, m.index))?.[1] ?? "";
      if (ABBR.has(word.toLowerCase()) || /^\p{Lu}$/u.test(word)) continue;
    }
    const next = /\S/.exec(text.slice(end));
    if (next && /\p{Ll}/u.test(next[0])) continue;
    push(from, end);
    from = end;
  }
  push(from, text.length);
  return out;
}

/** A very long sentence, in parts at a comma, semicolon or colon (else a space). */
function longParts(text: string, a: number, b: number): { start: number; end: number }[] {
  const parts: { start: number; end: number }[] = [];
  while (b - a > MAX_PART) {
    const slice = text.slice(a, a + MAX_PART);
    let cut = Math.max(slice.lastIndexOf(", "), slice.lastIndexOf("; "), slice.lastIndexOf(": "));
    if (cut < MAX_PART / 3) cut = slice.lastIndexOf(" ");
    if (cut <= 0) cut = MAX_PART - 1;
    parts.push({ start: a, end: a + cut + 1 });
    a += cut + 1;
    while (a < b && /\s/.test(text[a])) a++;
  }
  if (b > a) parts.push({ start: a, end: b });
  return parts;
}

/** Everything to read, from `start` (where the selection begins, or the top). */
export function buildQueue(blocks: string[], start: { block: number; offset: number } = { block: 0, offset: 0 }): Sentence[] {
  const q: Sentence[] = [];
  blocks.forEach((raw, block) => {
    if (block < start.block) return;
    for (const s of splitSentences(raw)) {
      let a = s.start;
      if (block === start.block) {
        if (s.end <= start.offset) continue;
        a = Math.max(a, start.offset);
        while (a < s.end && /\s/.test(raw[a])) a++;
      }
      const text = tidy(raw.slice(a, s.end));
      if (text) q.push({ block, start: a, end: s.end, text });
    }
  });
  return q;
}

// ---- Speed and voice ----

export const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export function nextSpeed(rate: number): number {
  const i = SPEEDS.findIndex((s) => Math.abs(s - rate) < 0.01);
  return SPEEDS[(i + 1) % SPEEDS.length];
}

export const clampSpeed = (r: number) => (Number.isFinite(r) ? Math.max(0.75, Math.min(2, r)) : 1);

export const speedLabel = (r: number) => `${Number(clampSpeed(r).toFixed(2))}×`;

export interface VoiceLike {
  voiceURI: string;
  name: string;
  lang: string;
  default?: boolean;
  localService?: boolean;
}

/** Voices for the page's language (Windows' Natural voices first), or every voice when none match. */
export function voicesFor<V extends VoiceLike>(voices: V[], lang: string): V[] {
  const want = (lang || "").toLowerCase().split(/[-_]/)[0];
  const same = want ? voices.filter((v) => v.lang.toLowerCase().split(/[-_]/)[0] === want) : [];
  const list = same.length ? same : voices;
  const rank = (v: V) => (/natural/i.test(v.name) ? 0 : v.default ? 1 : 2);
  return [...list].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** The voice to use: the one picked before when it suits the language, else the best match. */
export function pickVoice<V extends VoiceLike>(voices: V[], lang: string, saved?: string | null): V | null {
  const list = voicesFor(voices, lang);
  return list.find((v) => v.voiceURI === saved) ?? list[0] ?? null;
}

/** "Microsoft Aria Online (Natural) - English (United States)" reads as "Aria (Natural)". */
export function voiceLabel(v: VoiceLike): string {
  const m = /^Microsoft\s+(.+?)(?:\s+Online)?(\s+\(Natural\))?\s+-\s+/i.exec(v.name);
  return m ? `${m[1]}${m[2] ?? ""}`.trim() : v.name;
}

// ---- The player ----

/** Where the words come from: the page (its agent lights the sentence), the reader view, or plain text. */
export interface ReadSource {
  kind: "page" | "reader" | "text";
  title: string;
  lang: string;
  blocks: string[];
  start?: { block: number; offset: number };
  mark(s: Sentence): void;
  clear(): void;
}

export interface UtteranceLike {
  text: string;
  rate: number;
  lang: string;
  voice: unknown;
  onend: ((e?: unknown) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
}

export interface SynthLike {
  speak(u: UtteranceLike): void;
  cancel(): void;
  getVoices(): VoiceLike[];
}

export interface ReadState {
  status: "idle" | "playing" | "paused";
  kind: ReadSource["kind"] | null;
  title: string;
  /** The sentence being read, from 0, and how many there are. */
  index: number;
  total: number;
  rate: number;
  voice: string | null;
  lang: string;
}

export const IDLE_READ: ReadState = { status: "idle", kind: null, title: "", index: 0, total: 0, rate: 1, voice: null, lang: "" };

/** Speaks a queue one sentence per utterance. Pause cancels and remembers the sentence, so play
 *  starts it again (Windows' pause and resume are unreliable). A turn counter drops the events a
 *  cancelled utterance fires late. */
export class ReadAloud {
  private queue: Sentence[] = [];
  private src: ReadSource | null = null;
  private turn = 0;
  state: ReadState;

  constructor(
    private synth: SynthLike,
    private make: (text: string) => UtteranceLike,
    private onChange: (s: ReadState) => void,
    init: Partial<Pick<ReadState, "rate" | "voice">> = {},
  ) {
    this.state = { ...IDLE_READ, rate: clampSpeed(init.rate ?? 1), voice: init.voice ?? null };
  }

  private set(p: Partial<ReadState>) {
    this.state = { ...this.state, ...p };
    this.onChange(this.state);
  }

  /** Starts reading a source from its start (the selection) and returns how many sentences. */
  start(src: ReadSource): number {
    this.halt();
    this.src = src;
    this.queue = buildQueue(src.blocks, src.start);
    if (!this.queue.length) {
      this.set({ ...IDLE_READ, rate: this.state.rate, voice: this.state.voice });
      return 0;
    }
    const voice = pickVoice(this.synth.getVoices(), src.lang, this.state.voice);
    this.set({ status: "playing", kind: src.kind, title: src.title, index: 0, total: this.queue.length, lang: src.lang, voice: voice?.voiceURI ?? this.state.voice });
    this.speakAt(0);
    return this.queue.length;
  }

  private speakAt(i: number) {
    const s = this.queue[i];
    if (!s || !this.src) return this.stop();
    const turn = ++this.turn;
    const u = this.make(s.text);
    u.rate = this.state.rate;
    if (this.src.lang) u.lang = this.src.lang;
    const v = this.synth.getVoices().find((x) => x.voiceURI === this.state.voice);
    if (v) u.voice = v;
    u.onend = () => {
      if (turn !== this.turn) return;
      if (i + 1 >= this.queue.length) return this.stop();
      this.set({ index: i + 1 });
      this.speakAt(i + 1);
    };
    u.onerror = (e) => {
      if (turn !== this.turn || e?.error === "interrupted" || e?.error === "canceled") return;
      this.stop();
    };
    this.src.mark(s);
    this.synth.speak(u);
  }

  private halt() {
    this.turn++;
    this.synth.cancel();
  }

  play() {
    if (this.state.status !== "paused" || !this.src) return;
    this.set({ status: "playing" });
    this.speakAt(this.state.index);
  }

  pause() {
    if (this.state.status !== "playing") return;
    this.halt();
    this.set({ status: "paused" });
  }

  toggle() {
    if (this.state.status === "playing") this.pause();
    else this.play();
  }

  stop() {
    this.halt();
    this.src?.clear();
    this.src = null;
    this.queue = [];
    this.set({ status: "idle", index: 0, total: 0, kind: null, title: "" });
  }

  /** A new speed starts the sentence being read again at that speed. */
  setRate(rate: number) {
    this.set({ rate: clampSpeed(rate) });
    if (this.state.status === "playing") {
      this.halt();
      this.speakAt(this.state.index);
    }
  }

  setVoice(uri: string) {
    this.set({ voice: uri });
    if (this.state.status === "playing") {
      this.halt();
      this.speakAt(this.state.index);
    }
  }

  /** Skips a sentence forward (1) or back (-1). */
  skip(dir: 1 | -1) {
    if (this.state.status === "idle") return;
    const i = Math.max(0, Math.min(this.queue.length - 1, this.state.index + dir));
    this.set({ index: i });
    if (this.state.status === "playing") {
      this.halt();
      this.speakAt(i);
    } else this.src?.mark(this.queue[i]);
  }
}

// ---- Highlights in the frame's own document (the reader view) ----

/** A DOM range over characters `start`–`end` of `el`'s text, or null. */
export function rangeIn(el: Node, start: number, end: number): Range | null {
  const doc = el.ownerDocument ?? document;
  const walk = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const r = doc.createRange();
  let n = 0;
  let started = false;
  for (let t = walk.nextNode() as Text | null; t; t = walk.nextNode() as Text | null) {
    const len = t.data.length;
    if (!started && start <= n + len) { r.setStart(t, Math.max(0, start - n)); started = true; }
    if (started && end <= n + len) { r.setEnd(t, Math.max(0, end - n)); return r; }
    n += len;
  }
  return started ? r : null;
}

/** Character offset of (node, offset) inside `el`'s text. */
export function offsetIn(el: Node, node: Node, offset: number): number {
  const walk = (el.ownerDocument ?? document).createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let n = 0;
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    if (t === node) return n + offset;
    n += (t as Text).data.length;
  }
  return 0;
}

const HL = "lens-read";

/** The reader view as a source: its headings, paragraphs and list items, lit in place. */
export function readerSource(root: Element, meta: { title: string; lang: string }): ReadSource {
  const els = Array.from(root.querySelectorAll<HTMLElement>(".lb-reader-col h1, .lb-reader-col h2, .lb-reader-col h3, .lb-reader-col h4, .lb-reader-col h5, .lb-reader-col h6, .lb-reader-col p, .lb-reader-col li")).filter((el) => !el.classList.contains("lb-reader-note"));
  let start = { block: 0, offset: 0 };
  const sel = root.ownerDocument.getSelection?.();
  if (sel && sel.rangeCount && !sel.isCollapsed) {
    const r = sel.getRangeAt(0);
    const i = els.findIndex((el) => el.contains(r.startContainer));
    if (i >= 0) start = { block: i, offset: offsetIn(els[i], r.startContainer, r.startOffset) };
  }
  const highlights = (globalThis as { CSS?: { highlights?: Map<string, unknown> } }).CSS?.highlights;
  const Highlight = (globalThis as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
  return {
    kind: "reader",
    title: meta.title,
    lang: meta.lang,
    blocks: els.map((el) => el.textContent ?? ""),
    start,
    mark(s) {
      const el = els[s.block];
      if (!el || !el.isConnected) return;
      const r = rangeIn(el, s.start, s.end);
      if (r && highlights && Highlight) highlights.set(HL, new Highlight(r));
      const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView?.({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    },
    clear() {
      highlights?.delete(HL);
    },
  };
}

/** Plain text (Magic snip's Read aloud): paragraphs, nothing to light. */
export function textSource(text: string, lang: string, title = "Selection"): ReadSource {
  return { kind: "text", title, lang, blocks: text.split(/\n\s*\n/).filter((b) => b.trim()), mark() {}, clear() {} };
}
