// What people write in Lens Forum, turned into a tree the screen draws. Never HTML: the tree has
// only the kinds below, so nothing a person types can become a script, a style or a tracking
// picture. A small, familiar Markdown: bold, italic, strike, code, links, quotes, lists, headings,
// code blocks and @lens:XXXX-XXXX mentions. Reference: docs/FORUM.md §5.

export type Inline =
  | { t: "text"; text: string }
  | { t: "bold" | "italic" | "strike"; children: Inline[] }
  | { t: "code"; text: string }
  | { t: "link"; href: string; children: Inline[] }
  | { t: "mention"; short: string };

export type Block =
  | { t: "p"; children: Inline[] }
  | { t: "h"; level: 2 | 3; children: Inline[] }
  | { t: "quote"; blocks: Block[] }
  | { t: "list"; ordered: boolean; items: Inline[][] }
  | { t: "pre"; text: string; lang?: string }
  | { t: "rule" };

/** Links may go to the web or into Lens, and nowhere else (no javascript:, data:, file:). */
export function safeHref(raw: string): string | null {
  const href = raw.trim();
  if (/^https?:\/\/[^\s<>"]+$/i.test(href) || /^lens:\/\/[a-z0-9/?=&._%-]+$/i.test(href)) return href;
  return null;
}

const MENTION = /^@(lens:[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4})\b/;
const URL_AT = /^https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]]/i;

export function inline(src: string, depth = 0): Inline[] {
  const out: Inline[] = [];
  let text = "";
  const flush = () => {
    if (text) out.push({ t: "text", text });
    text = "";
  };
  const wrap = (mark: string, kind: "bold" | "italic" | "strike", i: number): number | null => {
    if (depth > 4 || !src.startsWith(mark, i)) return null;
    const end = src.indexOf(mark, i + mark.length);
    const inner = end < 0 ? "" : src.slice(i + mark.length, end);
    if (!inner.trim() || inner !== inner.trim()) return null;
    flush();
    out.push({ t: kind, children: inline(inner, depth + 1) });
    return end + mark.length;
  };
  for (let i = 0; i < src.length; ) {
    const c = src[i];
    if (c === "\\" && i + 1 < src.length && /[\\`*_~\[\]@]/.test(src[i + 1])) {
      text += src[i + 1];
      i += 2;
      continue;
    }
    if (c === "`") {
      const end = src.indexOf("`", i + 1);
      if (end > i + 1) {
        flush();
        out.push({ t: "code", text: src.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    const next = (c === "*" && (wrap("**", "bold", i) ?? (/\w/.test(src[i - 1] ?? "") ? null : wrap("*", "italic", i)))) || (c === "_" && !/\w/.test(src[i - 1] ?? "") && wrap("_", "italic", i)) || (c === "~" && wrap("~~", "strike", i)) || null;
    if (next) {
      i = next;
      continue;
    }
    if (c === "[") {
      const m = /^\[([^\]\n]{1,300})\]\(([^)\s]{1,2000})\)/.exec(src.slice(i));
      const href = m && safeHref(m[2]);
      if (m && href) {
        flush();
        out.push({ t: "link", href, children: depth > 4 ? [{ t: "text", text: m[1] }] : inline(m[1], depth + 1).filter((n) => n.t !== "link") });
        i += m[0].length;
        continue;
      }
    }
    if (c === "h" && !/\w/.test(src[i - 1] ?? "")) {
      const m = URL_AT.exec(src.slice(i));
      const href = m && safeHref(m[0]);
      if (m && href) {
        flush();
        out.push({ t: "link", href, children: [{ t: "text", text: m[0] }] });
        i += m[0].length;
        continue;
      }
    }
    if (c === "@" && !/\w/.test(src[i - 1] ?? "")) {
      const m = MENTION.exec(src.slice(i));
      if (m) {
        flush();
        out.push({ t: "mention", short: m[1] });
        i += m[0].length;
        continue;
      }
    }
    text += c;
    i++;
  }
  flush();
  return out;
}

export function parse(source: string, depth = 0): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ t: "p", children: inline(para.join("\n")) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = /^```\s*([a-z0-9+#-]{0,20})\s*$/i.exec(line);
    if (fence) {
      flush();
      const body: string[] = [];
      for (i++; i < lines.length && !/^```\s*$/.test(lines[i]); i++) body.push(lines[i]);
      blocks.push({ t: "pre", text: body.join("\n"), lang: fence[1] || undefined });
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    const h = /^(#{1,3})\s+(.+)$/.exec(line);
    if (h) {
      flush();
      blocks.push({ t: "h", level: h[1].length <= 2 ? 2 : 3, children: inline(h[2].trim()) });
      continue;
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) {
      flush();
      blocks.push({ t: "rule" });
      continue;
    }
    if (/^>\s?/.test(line)) {
      flush();
      const inner: string[] = [];
      for (; i < lines.length && /^>\s?/.test(lines[i]); i++) inner.push(lines[i].replace(/^>\s?/, ""));
      i--;
      blocks.push({ t: "quote", blocks: depth >= 3 ? [{ t: "p", children: inline(inner.join("\n")) }] : parse(inner.join("\n"), depth + 1) });
      continue;
    }
    const item = /^\s{0,3}([-*]|\d{1,3}[.)])\s+(.+)$/.exec(line);
    if (item) {
      flush();
      const ordered = /\d/.test(item[1]);
      const items: Inline[][] = [];
      for (; i < lines.length; i++) {
        const m = /^\s{0,3}([-*]|\d{1,3}[.)])\s+(.+)$/.exec(lines[i]);
        if (!m || /\d/.test(m[1]) !== ordered) break;
        items.push(inline(m[2]));
      }
      i--;
      blocks.push({ t: "list", ordered, items });
      continue;
    }
    para.push(line);
  }
  flush();
  return blocks;
}

/** The plain words of a post (for the list's one line, search and screen readers). */
export function plain(blocks: Block[]): string {
  const ofInline = (ns: Inline[]): string => ns.map((n) => (n.t === "text" || n.t === "code" ? n.text : n.t === "mention" ? `@${n.short}` : ofInline(n.children))).join("");
  const ofBlock = (b: Block): string => (b.t === "p" || b.t === "h" ? ofInline(b.children) : b.t === "quote" ? "" : b.t === "list" ? b.items.map(ofInline).join(" ") : "");
  return blocks.map(ofBlock).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

/** A reply that starts by quoting someone: "> **Rhea wrote**" and their words. */
export function quoteOf(authorName: string, text: string): string {
  const lines = text.trim().split("\n").slice(0, 12);
  return [`> **${authorName.replace(/[*_`\\]/g, "")} wrote**`, ...lines.map((l) => `> ${l}`), "", ""].join("\n");
}
