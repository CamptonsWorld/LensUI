// Chat with your tabs: `@` in the Lens chat composer adds open tabs (or your history) to an ask.
// Pure logic, unit-tested in src/__tests__/browserAsk.test.ts. Study plan: docs/plans/dia-parity.md.
//
// Every tab's text is wrapped as untrusted on its own, so one page can't pose as the person or as
// another tab, and all mentioned tabs share the budget one page used to have.
import type { HistoryEntry, Tab } from "../api";
import { wrapUntrusted } from "../guard";
import { hostOf, tabLabel } from "../model";

/** What a chip in the composer stands for. */
export type MentionRef =
  | { kind: "tab"; id: string; title: string; url: string; asleep?: boolean }
  | { kind: "history"; query: string }
  /** A text file attached from this PC (read in the frame; nothing is uploaded anywhere else). */
  | { kind: "file"; name: string; text: string };

/** Biggest text file the composer takes (characters kept after reading). */
export const FILE_MAX = 200_000;
/** Kinds of file the composer reads as text. */
/** Code a chat can read (2026-12-07, Campton: "add coding capabilities"). */
export const CODE_EXT = "js,jsx,mjs,cjs,ts,tsx,py,rs,go,java,kt,swift,c,h,cpp,hpp,cs,rb,php,lua,sh,ps1,bat,sql,css,scss,vue,svelte,toml,dart,r,gradle,dockerfile";
export const FILE_ACCEPT = `.txt,.md,.markdown,.csv,.tsv,.json,.html,.htm,.xml,.log,.yaml,.yml,.ini,.srt,.vtt,${CODE_EXT.split(",").map((e) => `.${e}`).join(",")},text/*`;

/** True when a picked file can be read as text here. */
export function readableFile(name: string, type: string): boolean {
  if (type.startsWith("text/") || /\.(txt|md|markdown|csv|tsv|json|html?|xml|log|ya?ml|ini|srt|vtt)$/i.test(name)) return true;
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return name.includes(".") && CODE_EXT.split(",").includes(ext);
}

/** Attached files as untrusted blocks, each cut to its share of the budget. */
export function filesContext(files: Extract<MentionRef, { kind: "file" }>[], share: number): string {
  return files
    .map((f) => `File: ${f.name}\n${wrapUntrusted(`the file ${f.name}`, f.text.length > share ? `${f.text.slice(0, share)}\n[cut here]` : f.text)}`)
    .join("\n\n");
}

/** The page budget a single ask had (AgentPanel's 60,000), shared by every tab in an ask. */
export const PAGE_BUDGET = 60_000;
/** A tab never gets less than this, so ten tabs still say something each. */
const MIN_PER_TAB = 2_000;
export const MAX_MENTIONS = 8;

/**
 * The `@word` the caret is in, if any: `@` at the start or after a space, then letters with no
 * space. `null` when the caret isn't in one (an email address like a@b.com is not a mention).
 */
export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const m = /(^|\s)@([^\s@]{0,40})$/.exec(before);
  if (!m) return null;
  return { start: caret - m[2].length - 1, query: m[2] };
}

/** The `/word` at the very start of the input (a skill), while it is still being typed. */
export function slashQuery(text: string, caret: number): string | null {
  const m = /^\/([a-z0-9-]{0,30})$/i.exec(text.slice(0, caret));
  return m ? m[1].toLowerCase() : null;
}

/** Takes the typed `@query` (or `/query`) out of the input once a row is picked. */
export function removeToken(text: string, start: number, caret: number): { text: string; caret: number } {
  const next = (text.slice(0, start) + text.slice(caret)).replace(/^\s+/, "").replace(/\s{2,}/g, " ");
  return { text: next, caret: Math.min(start, next.length) };
}

/** A row in the `@` list. */
export type MentionRow = { kind: "tab"; tab: Tab } | { kind: "history" };

/**
 * Tabs that match what follows `@`, by title or site: the open tab first, then most recently
 * used. Tabs already added are left out. "History" is offered when the query fits it.
 */
export function mentionRows(tabs: Tab[], query: string, taken: MentionRef[], activeId?: string | null): MentionRow[] {
  const q = query.trim().toLowerCase();
  const have = new Set(taken.filter((r) => r.kind === "tab").map((r) => (r as { id: string }).id));
  const hits = tabs
    .filter((t) => !t.archivedMs && !have.has(t.id) && /^https?:/i.test(t.url))
    .filter((t) => !q || tabLabel(t).toLowerCase().includes(q) || hostOf(t.url).includes(q))
    .sort((a, b) => (a.id === activeId ? -1 : b.id === activeId ? 1 : b.lastActiveMs - a.lastActiveMs))
    .slice(0, 7)
    .map((tab): MentionRow => ({ kind: "tab", tab }));
  const wantsHistory = !taken.some((r) => r.kind === "history") && (!q || "history".startsWith(q));
  return wantsHistory ? [...hits, { kind: "history" }] : hits;
}

export const tabRef = (t: Tab): MentionRef => ({ kind: "tab", id: t.id, title: tabLabel(t), url: t.url, asleep: t.life === "sleeping" });

/** Adds a chip unless it's already there, keeping at most MAX_MENTIONS. */
export function addRef(list: MentionRef[], ref: MentionRef): MentionRef[] {
  const same = (r: MentionRef) =>
    r.kind === "tab" && ref.kind === "tab" ? r.id === ref.id : r.kind === "file" && ref.kind === "file" ? r.name === ref.name : r.kind === ref.kind && r.kind === "history";
  if (list.some(same)) return list;
  return [...list, ref].slice(0, MAX_MENTIONS);
}

/** Each tab's share of the page budget. */
export function perTabBudget(n: number): number {
  if (n <= 1) return PAGE_BUDGET;
  return Math.max(MIN_PER_TAB, Math.floor(PAGE_BUDGET / n));
}

/** What a tab read gave back: its text, or null when it couldn't be read (asleep, closed). */
export interface TabRead {
  ref: Extract<MentionRef, { kind: "tab" }>;
  text: string | null;
}

/**
 * The page context for an ask with several tabs: one untrusted block per tab, numbered so the
 * answer can say "tab 2". A tab that couldn't be read sends its title and address only.
 */
export function tabsContext(reads: TabRead[], budget = perTabBudget(reads.length)): string {
  return reads
    .map((r, i) => {
      const head = `Tab ${i + 1}: ${r.ref.title} (${r.ref.url})`;
      if (!r.text) return `${head}\n[This tab is asleep or couldn't be read. Only its title and address are known.]`;
      const body = r.text.length > budget ? `${r.text.slice(0, budget)}\n[cut here]` : r.text;
      return `${head}\n${wrapUntrusted(r.ref.url, body)}`;
    })
    .join("\n\n");
}

/** Recent history as plain lines for `@history` (titles and addresses only, newest first). */
export function historyContext(entries: HistoryEntry[], now = Date.now()): string {
  if (!entries.length) return "Browsing history: nothing matched.";
  const day = (ms: number) => {
    const d = Math.floor((now - ms) / 86_400_000);
    return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
  };
  const lines = [...entries]
    .sort((a, b) => b.lastVisitMs - a.lastVisitMs)
    .slice(0, 60)
    .map((e) => `- ${(e.title || hostOf(e.url) || e.url).replace(/\s+/g, " ").slice(0, 120)} (${e.url.slice(0, 200)}), ${day(e.lastVisitMs)}, ${e.visits} visit${e.visits === 1 ? "" : "s"}`);
  return `Pages from the person's browsing history on this PC (titles and addresses only):\n${lines.join("\n")}`;
}

/** The words to search history for: the ask without filler, or "" for "recent". */
export function historyQuery(ask: string): string {
  const STOP = new Set("a an the i me my we our you your it is are was were be to of in on for at by with from that this these those what which who when where why how did do does find show tell about last week yesterday today recently recent page pages site sites history visited saw seen look looked read open opened went go".split(" "));
  const words = ask.toLowerCase().replace(/[^\p{L}\p{N}\s.-]/gu, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
  return words.slice(0, 4).join(" ");
}
