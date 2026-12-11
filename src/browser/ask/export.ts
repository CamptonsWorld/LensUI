// "/export" in the Lens chat: this space's tabs as Markdown, folders as headings. Runs in Lens with
// no AI. Pure, unit-tested in src/__tests__/browserAsk.test.ts. Study plan: docs/plans/dia-parity.md.
import type { Folder, Tab } from "../api";
import { tabLabel } from "../model";

const line = (t: Tab) => `- [${tabLabel(t).replace(/[[\]]/g, "").replace(/\s+/g, " ").trim()}](${t.url.replace(/\)/g, "%29")})`;

export function tabsMarkdown(tabs: Tab[], folders: Folder[], space = "Tabs"): string {
  const open = tabs.filter((t) => !t.archivedMs && /^https?:/i.test(t.url)).sort((a, b) => a.order - b.order);
  if (!open.length) return "";
  const known = new Map(folders.map((f) => [f.id, f.name]));
  const pinned = open.filter((t) => t.pinned);
  const inFolder = (id: string) => open.filter((t) => !t.pinned && t.folderId === id);
  const loose = open.filter((t) => !t.pinned && !(t.folderId && known.has(t.folderId)));
  const parts = [`# ${space}`];
  if (pinned.length) parts.push(`## Pinned\n${pinned.map(line).join("\n")}`);
  for (const f of folders) {
    const ts = inFolder(f.id);
    if (ts.length) parts.push(`## ${f.name}\n${ts.map(line).join("\n")}`);
  }
  if (loose.length) parts.push(`${pinned.length || parts.length > 1 ? "## Open tabs\n" : ""}${loose.map(line).join("\n")}`);
  return parts.join("\n\n");
}

/** A file name stem from a chat answer's first words. */
export function stemOf(text: string): string {
  const words = text.replace(/[^\p{L}\p{N} -]/gu, " ").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  return (words.slice(0, 6).join(" ") || "Lens answer").slice(0, 50);
}

/** File extension per code block language; anything Windows would run on a double-click (and
 *  plain JavaScript, which it runs too) saves as .txt. */
const CODE_FILES: Record<string, string> = {
  python: "py", py: "py", typescript: "ts", ts: "ts", tsx: "tsx", jsx: "jsx", rust: "rs", rs: "rs", go: "go", golang: "go",
  java: "java", kotlin: "kt", kt: "kt", swift: "swift", c: "c", h: "h", cpp: "cpp", "c++": "cpp", hpp: "hpp", csharp: "cs", cs: "cs",
  ruby: "rb", rb: "rb", php: "php", lua: "lua", sql: "sql", css: "css", scss: "scss", html: "html", json: "json", yaml: "yaml",
  yml: "yml", toml: "toml", xml: "xml", markdown: "md", md: "md", csv: "csv", dart: "dart",
};

/** A code block's file: "code-python.py", or .txt when the language isn't safe to save as itself. */
export function codeFile(lang: string, text: string): { stem: string; ext: string } {
  const l = lang.trim().toLowerCase();
  const ext = CODE_FILES[l] ?? "txt";
  // A first-line comment naming the file ("# main.py", "// app.ts") gives the name.
  const named = /^\s*(?:#|\/\/|--|\/\*)\s*([\w.-]+)\.([a-z0-9+]+)\b/i.exec(text.split("\n", 1)[0] ?? "");
  const stem = named && named[2].toLowerCase() === ext ? named[1] : `code-${l.replace(/[^a-z0-9]+/g, "") || "snippet"}`;
  return { stem, ext };
}

/** A chat answer as plain text, for "Copy as plain text": no Markdown marks, links as their words,
 *  code blocks kept as their code. */
export function plainOf(md: string): string {
  const blocks = md.split(/^```[^\n]*\n?/m);
  return blocks
    .map((part, i) => {
      // Odd parts sat between fences: code, kept as written.
      if (i % 2 === 1) return part.replace(/\n$/, "");
      return part
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/^#{1,6}\s+/gm, "")
        .replace(/^>\s?/gm, "")
        .replace(/^(\s*)[-*+]\s+/gm, "$1• ")
        .replace(/(\*\*|__)(.+?)\1/g, "$2")
        .replace(/(^|[^\w*])\*(?!\s)([^*\n]+?)\*(?!\w)/g, "$1$2")
        .replace(/(^|[^\w_])_(?!\s)([^_\n]+?)_(?!\w)/g, "$1$2")
        .replace(/~~(.+?)~~/g, "$1")
        .replace(/`([^`\n]+)`/g, "$1")
        .replace(/^\s*([-*_])(\s*\1){2,}\s*$/gm, "");
    })
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** One line that points a follow-up ask at an answer: “Lens's first words…”. */
export function quoteOf(text: string, max = 90): string {
  const flat = plainOf(text).replace(/\s+/g, " ").trim();
  const cut = flat.length > max ? `${flat.slice(0, max).replace(/\s+\S*$/, "")}…` : flat;
  return `About “${cut}”: `;
}
