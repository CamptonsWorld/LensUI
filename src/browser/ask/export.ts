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
