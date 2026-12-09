// Lens Browser as a place to work, not only to browse: the "+" flyout at the foot of the left pane,
// Lens docs (pages made of blocks, kept on this PC) and the ways to talk to Lens with the AI you
// already pay for. Pure and tested (src/__tests__/browserWorkspace.test.ts).
// Study plan: docs/plans/browser-workspace.md.
//
// Talking to Lens through your own AI plan, the allowed way (see the plan's §5):
// - Claude: Lens never offers Claude sign-in or routes requests through a Claude plan
//   (code.claude.com/docs/en/legal-and-compliance). It opens Claude's own app with the ask typed
//   (Lens Magic's claude_via "app" hand-off), or claude.ai in a tab, where you are signed in yourself.
// - Gemini: Google bans third-party apps from using Gemini plan sign-ins (Gemini CLI terms,
//   Antigravity terms §6, Dec 2026). So Gemini opens in a tab, signed in as you, with the ask on
//   your clipboard; Gemini on a Google AI Studio key stays in Settings › Lens Magic.

// ------------------------------------------------------------------- the "+" flyout

export type CreateKind = "tab" | "doc" | "tasks" | "site" | "folder" | "space";

export interface CreateItem {
  kind: CreateKind;
  label: string;
  /** Shown as keys on the right, when there is a shortcut. */
  keys?: string;
}

/** What "+" makes, in the order the flyout lists it. Lens's own names: never another browser's. */
export const CREATE_ITEMS: readonly CreateItem[] = [
  { kind: "tab", label: "New tab", keys: "Ctrl+T" },
  { kind: "doc", label: "New doc", keys: "Ctrl+Alt+N" },
  { kind: "tasks", label: "New task list" },
  // Make a website from a template and download it (SiteStudio.tsx, docs/plans/site-studio.md).
  { kind: "site", label: "Site studio" },
  { kind: "folder", label: "New folder" },
  { kind: "space", label: "New space" },
];

// ------------------------------------------------------------------- talk to Lens

export type TalkId = "lens" | "claude-app" | "claude-web" | "gemini";

export interface TalkRoute {
  id: TalkId;
  label: string;
  /** One line under it: what you get and who pays. */
  sub: string;
}

export const TALK_ROUTES: readonly TalkRoute[] = [
  { id: "claude-app", label: "Claude app", sub: "Opens Claude with your question ready. Uses your Claude plan." },
  { id: "claude-web", label: "Claude on the web", sub: "Opens Claude in a new tab with your question filled in." },
  { id: "lens", label: "Lens", sub: "Answers here, with the AI you picked in Lens Magic." },
  { id: "gemini", label: "Gemini", sub: "Opens Gemini in a new tab. Your question is copied, ready to paste." },
];

export const CLAUDE_WEB = "https://claude.ai/new";
export const GEMINI_WEB = "https://gemini.google.com/app";

/** The page a web route opens, with the ask typed where the site allows it. Null for app routes. */
export function talkUrl(id: TalkId, ask: string): string | null {
  const q = ask.trim().slice(0, 2000);
  if (id === "claude-web") return q ? `${CLAUDE_WEB}?q=${encodeURIComponent(q)}` : CLAUDE_WEB;
  if (id === "gemini") return GEMINI_WEB;
  return null;
}

/** Whether a route needs the ask copied because the site has no way to take it typed. */
export const talkCopies = (id: TalkId): boolean => id === "gemini";

// ------------------------------------------------------------------- docs

export type BlockKind = "text" | "h1" | "h2" | "h3" | "todo" | "bullet" | "number" | "quote" | "callout" | "code" | "divider";

export interface Block {
  id: string;
  kind: BlockKind;
  text: string;
  /** Task blocks only. */
  done?: boolean;
}

export interface Doc {
  id: string;
  title: string;
  blocks: Block[];
  /** Created and last changed, ms since 1970. */
  created: number;
  at: number;
  /** Retired: the page's width is `pageW` now (kept so older docs load). */
  wide?: boolean;
  /** The page's width at 100%, dragged from its edges (PAGE.min–max); missing = PAGE.width. */
  pageW?: number;
  /** View zoom (ZOOMS). */
  zoom?: number;
}

export const DOCS_KEY = "lens.browser.docs";
export const MAX_DOCS = 300;
const MAX_BLOCKS = 2000;
const MAX_TEXT = 20000;

let seq = 0;
export const newId = (p: string, now = Date.now()) => `${p}-${now.toString(36)}-${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const block = (kind: BlockKind = "text", text = ""): Block => ({ id: newId("b"), kind, text, ...(kind === "todo" ? { done: false } : {}) });

/** A new doc. A task list starts with one empty task. */
export function newDoc(kind: "doc" | "tasks" = "doc", now = Date.now()): Doc {
  return {
    id: newId("doc", now),
    title: kind === "tasks" ? "Tasks" : "",
    blocks: [block(kind === "tasks" ? "todo" : "text")],
    created: now,
    at: now,
  };
}

export const docTitle = (d: Pick<Doc, "title">): string => d.title.trim() || "Untitled";

/** Tasks done and total, for a list's row ("2 of 5"). */
export function taskCount(d: Doc): { done: number; total: number } {
  const t = d.blocks.filter((b) => b.kind === "todo");
  return { done: t.filter((b) => b.done).length, total: t.length };
}

const KINDS: readonly BlockKind[] = ["text", "h1", "h2", "h3", "todo", "bullet", "number", "quote", "callout", "code", "divider"];

/** Makes stored data safe to show: unknown kinds become text, long text is cut. Pure. */
export function cleanDoc(x: unknown): Doc | null {
  if (!x || typeof x !== "object") return null;
  const d = x as Partial<Doc>;
  if (typeof d.id !== "string" || !d.id) return null;
  const blocks = (Array.isArray(d.blocks) ? d.blocks : [])
    .slice(0, MAX_BLOCKS)
    .filter((b): b is Block => !!b && typeof b === "object" && typeof (b as Block).id === "string")
    .map((b) => ({
      id: b.id,
      kind: KINDS.includes(b.kind) ? b.kind : "text",
      text: typeof b.text === "string" ? b.text.slice(0, MAX_TEXT) : "",
      ...(b.kind === "todo" ? { done: b.done === true } : {}),
    }));
  const created = Number.isFinite(d.created) ? Number(d.created) : 0;
  return {
    id: d.id,
    title: typeof d.title === "string" ? d.title.slice(0, 300) : "",
    blocks: blocks.length ? blocks : [block()],
    created,
    at: Number.isFinite(d.at) ? Number(d.at) : created,
    ...(Number.isFinite(d.pageW) ? { pageW: Math.round(Math.min(1200, Math.max(560, Number(d.pageW)))) } : d.wide ? { pageW: 1200 } : {}),
    ...(Number.isFinite(d.zoom) ? { zoom: Math.min(1.5, Math.max(0.75, Number(d.zoom))) } : {}),
  };
}

type Store = Pick<Storage, "getItem" | "setItem">;
const store = (): Store | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

/** Every doc, newest change first. */
export function loadDocs(s: Store | null = store()): Doc[] {
  try {
    const raw = s?.getItem(DOCS_KEY);
    const xs = raw ? (JSON.parse(raw) as unknown[]) : [];
    return (Array.isArray(xs) ? xs : []).map(cleanDoc).filter((d): d is Doc => !!d).sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

export function saveDocs(docs: Doc[], s: Store | null = store()): void {
  try {
    s?.setItem(DOCS_KEY, JSON.stringify(docs.slice(0, MAX_DOCS)));
  } catch {
    // Storage full or blocked: the doc stays open in memory, nothing is thrown at the page.
  }
}

/** Puts a doc first (new or changed). Pure. */
export const upsertDoc = (docs: Doc[], d: Doc): Doc[] => [d, ...docs.filter((x) => x.id !== d.id)].slice(0, MAX_DOCS);
export const removeDoc = (docs: Doc[], id: string): Doc[] => docs.filter((x) => x.id !== id);

// ------------------------------------------------------------------- typing in blocks

/** Markdown you type at the start of a block turns it into that block ("# " a heading, "[] " a task). */
export function shortcutFor(text: string): { kind: BlockKind; text: string } | null {
  const rules: [RegExp, BlockKind][] = [
    [/^###\s/, "h3"],
    [/^##\s/, "h2"],
    [/^#\s/, "h1"],
    [/^\[\s?\]\s/, "todo"],
    [/^[-*]\s/, "bullet"],
    [/^1[.)]\s/, "number"],
    [/^>\s/, "quote"],
    [/^!\s/, "callout"],
    [/^```$/, "code"],
    [/^---$/, "divider"],
  ];
  for (const [re, kind] of rules) if (re.test(text)) return { kind, text: text.replace(re, "") };
  return null;
}

export interface SlashItem {
  kind: BlockKind;
  label: string;
  hint: string;
  words: string;
}

/** What "/" offers in an empty block. */
export const SLASH_ITEMS: readonly SlashItem[] = [
  { kind: "text", label: "Text", hint: "Plain writing", words: "paragraph plain" },
  { kind: "h1", label: "Heading 1", hint: "#", words: "title big h1" },
  { kind: "h2", label: "Heading 2", hint: "##", words: "subtitle h2" },
  { kind: "h3", label: "Heading 3", hint: "###", words: "small h3" },
  { kind: "todo", label: "Task", hint: "[]", words: "todo check checkbox" },
  { kind: "bullet", label: "Bulleted list", hint: "-", words: "list bullet unordered" },
  { kind: "number", label: "Numbered list", hint: "1.", words: "list ordered numbered" },
  { kind: "quote", label: "Quote", hint: ">", words: "quote citation" },
  { kind: "callout", label: "Callout", hint: "!", words: "note tip callout highlight" },
  { kind: "code", label: "Code", hint: "```", words: "code snippet" },
  { kind: "divider", label: "Divider", hint: "---", words: "line rule separator" },
];

/** "/" items matching what follows the slash. Pure. */
export function slashMatches(q: string): SlashItem[] {
  const s = q.replace(/^\//, "").trim().toLowerCase();
  if (!s) return [...SLASH_ITEMS];
  return SLASH_ITEMS.filter((i) => i.label.toLowerCase().includes(s) || i.words.includes(s));
}

const LISTS: readonly BlockKind[] = ["todo", "bullet", "number"];

/** Enter at `caret` in block `id`: splits it, and a list keeps going. Enter in an empty list item
 *  ends the list (it becomes text). Returns the blocks and the block to focus. Pure. */
export function splitAt(blocks: Block[], id: string, caret: number): { blocks: Block[]; focus: string; caret: number } {
  const i = blocks.findIndex((b) => b.id === id);
  if (i < 0) return { blocks, focus: id, caret };
  const b = blocks[i];
  if (LISTS.includes(b.kind) && !b.text) {
    const next = blocks.slice();
    next[i] = { id: b.id, kind: "text", text: "" };
    return { blocks: next, focus: b.id, caret: 0 };
  }
  const keep = b.text.slice(0, caret);
  const rest = b.text.slice(caret);
  const kind: BlockKind = LISTS.includes(b.kind) ? b.kind : "text";
  const nb = block(kind, rest);
  const next = blocks.slice();
  next.splice(i, 1, { ...b, text: keep }, nb);
  return { blocks: next.slice(0, MAX_BLOCKS), focus: nb.id, caret: 0 };
}

/** Backspace at the very start of block `id`: a styled block turns back into text first; text
 *  joins the block above. Returns null when nothing changes (the first plain block). Pure. */
export function joinUp(blocks: Block[], id: string): { blocks: Block[]; focus: string; caret: number } | null {
  const i = blocks.findIndex((b) => b.id === id);
  if (i < 0) return null;
  const b = blocks[i];
  if (b.kind !== "text") {
    const next = blocks.slice();
    next[i] = { id: b.id, kind: "text", text: b.text };
    return { blocks: next, focus: b.id, caret: 0 };
  }
  if (i === 0) return null;
  const prev = blocks[i - 1];
  const next = blocks.slice();
  if (prev.kind === "divider") {
    next.splice(i - 1, 1);
    return { blocks: next, focus: b.id, caret: 0 };
  }
  next.splice(i - 1, 2, { ...prev, text: prev.text + b.text });
  return { blocks: next, focus: prev.id, caret: prev.text.length };
}

/** The doc as Markdown, for Copy and for asking Lens about it. Pure. */
export function toMarkdown(d: Doc): string {
  let n = 0;
  const lines = d.blocks.map((b) => {
    n = b.kind === "number" ? n + 1 : 0;
    switch (b.kind) {
      case "h1": return `# ${b.text}`;
      case "h2": return `## ${b.text}`;
      case "h3": return `### ${b.text}`;
      case "todo": return `- [${b.done ? "x" : " "}] ${b.text}`;
      case "bullet": return `- ${b.text}`;
      case "number": return `${n}. ${b.text}`;
      case "quote": return `> ${b.text}`;
      case "callout": return `> **Note:** ${b.text}`;
      case "code": return "```\n" + b.text + "\n```";
      case "divider": return "---";
      default: return b.text;
    }
  });
  return [`# ${docTitle(d)}`, "", ...lines].join("\n").trimEnd() + "\n";
}

/** A short "when" for a doc row: "Just now", "5 min", "14:02", "Tue", "Sep 28". Pure. */
export function docWhen(at: number, now = Date.now()): string {
  const min = Math.floor((now - at) / 60000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min`;
  const a = new Date(at);
  const n = new Date(now);
  if (a.toDateString() === n.toDateString()) return `${String(a.getHours()).padStart(2, "0")}:${String(a.getMinutes()).padStart(2, "0")}`;
  if (now - at < 6 * 86400000) return a.toLocaleDateString("en-GB", { weekday: "short" });
  return a.toLocaleDateString("en-GB", { month: "short", day: "numeric" }).replace(/^(\d+) (\w+)$/, "$2 $1");
}

// ------------------------------------------------------------------- the page (Google Docs-like)

/** The page's width in px at 100% (Letter at 96 dpi), and the range the page's edges drag through. */
export const PAGE = { width: 816, min: 560, max: 1200 } as const;
export const ZOOMS = [0.75, 0.9, 1, 1.1, 1.25, 1.5] as const;
export const clampPage = (w: number) => Math.round(Math.min(PAGE.max, Math.max(PAGE.min, w)));
/** The next zoom step up (+1) or down (-1). Pure. */
export function zoomStep(z: number, dir: 1 | -1): number {
  const i = ZOOMS.findIndex((x) => x >= z - 0.001);
  const at = i < 0 ? ZOOMS.length - 1 : i;
  return ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, at + dir))];
}

/** Headings, for the outline beside the page. Pure. */
export const outlineOf = (d: Doc) => d.blocks.filter((b) => (b.kind === "h1" || b.kind === "h2" || b.kind === "h3") && b.text.trim()).map((b) => ({ id: b.id, level: Number(b.kind[1]), text: b.text.trim() }));

// ------------------------------------------------------------------- @ mentions

export interface Mention {
  id: string;
  kind: "doc" | "tab" | "date";
  label: string;
  /** What goes into the text. */
  insert: string;
}

/** Dates people mention most: today, tomorrow, next week. */
export function dateMentions(now = Date.now()): Mention[] {
  const fmt = (t: number) => new Date(t).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  return [
    { id: "date-today", kind: "date", label: `Today, ${fmt(now)}`, insert: `@${fmt(now)}` },
    { id: "date-tomorrow", kind: "date", label: `Tomorrow, ${fmt(now + 86400000)}`, insert: `@${fmt(now + 86400000)}` },
    { id: "date-week", kind: "date", label: `Next week, ${fmt(now + 7 * 86400000)}`, insert: `@${fmt(now + 7 * 86400000)}` },
  ];
}

/** What "@" offers for `q` (the text after @): other docs, open tabs, dates. Pure. */
export function mentionMatches(q: string, pool: Mention[], max = 8): Mention[] {
  const s = q.trim().toLowerCase();
  const hit = s ? pool.filter((m) => m.label.toLowerCase().includes(s)) : pool;
  return hit.slice(0, max);
}

/** The "@word" being typed just before the caret, if any (start index and the word). Pure. */
export function mentionAt(text: string, caret: number): { start: number; q: string } | null {
  const before = text.slice(0, caret);
  const m = /(^|\s)@([^\s@]{0,30})$/.exec(before);
  return m ? { start: caret - m[2].length - 1, q: m[2] } : null;
}

/** Writes a mention over the "@word" being typed. Pure. */
export function insertMention(text: string, at: { start: number; q: string }, m: Mention): { text: string; caret: number } {
  const end = at.start + 1 + at.q.length;
  const spaced = text[end] === " ";
  const ins = spaced ? m.insert : `${m.insert} `;
  return { text: text.slice(0, at.start) + ins + text.slice(end), caret: at.start + m.insert.length + 1 };
}

// ------------------------------------------------------------------- AI in the page

/** The ask sent with the doc when you ask Claude or Lens from inside it. Pure. */
export function docAsk(d: Doc, ask: string): string {
  const q = ask.trim() || "Help me improve this doc.";
  return `${q}\n\nThe doc, in Markdown:\n\n${toMarkdown(d).slice(0, 12000)}`;
}

/** An answer in Markdown back into blocks, so "Write with Lens" adds real headings, lists and tasks. Pure. */
export function blocksFromMarkdown(md: string): Block[] {
  const out: Block[] = [];
  let code: string[] | null = null;
  for (const raw of md.replace(/\r/g, "").split("\n")) {
    if (code) {
      if (/^```/.test(raw)) {
        out.push(block("code", code.join("\n")));
        code = null;
      } else code.push(raw);
      continue;
    }
    if (/^```/.test(raw)) {
      code = [];
      continue;
    }
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    const task = /^\s*[-*]\s\[( |x|X)\]\s(.*)$/.exec(line);
    if (task) {
      out.push({ ...block("todo", task[2]), done: task[1] !== " " });
      continue;
    }
    const num = /^\s*\d+[.)]\s(.*)$/.exec(line);
    if (num) {
      out.push(block("number", num[1]));
      continue;
    }
    const sc = shortcutFor(line.replace(/^\s+/, ""));
    out.push(sc ? block(sc.kind, sc.text) : block("text", line));
  }
  if (code) out.push(block("code", code.join("\n")));
  return out.slice(0, 400);
}
