// "/organise" in the Lens chat: Lens suggests folders for this space's tabs. The model only gets
// numbered titles and sites (no page text), and its reply becomes a plan the person sees first.
// Applying uses the same path as the sidebar's Group by site (tabAi.applyProposal).
// Pure logic, unit-tested in src/__tests__/browserAsk.test.ts. Study plan: docs/plans/dia-parity.md.
import type { Tab } from "../api";
import { hostOf, tabLabel } from "../model";
import type { TabProposal } from "../tabAi";

/** Tabs that can move into a folder: open, not pinned, web pages. In the manual order. */
export function organisable(tabs: Tab[]): Tab[] {
  return tabs.filter((t) => !t.archivedMs && !t.pinned && /^https?:/i.test(t.url)).sort((a, b) => a.order - b.order).slice(0, 60);
}

export function organisePrompt(tabs: Tab[], extra = ""): string {
  const list = tabs.map((t, i) => `${i + 1}. ${tabLabel(t).replace(/\s+/g, " ").slice(0, 90)} (${hostOf(t.url)})`).join("\n");
  return [
    "Group these browser tabs into 2 to 6 folders by topic or task. Short folder names (1 to 3 words, sentence case).",
    "Leave a tab out if it fits nowhere. Each tab goes in one folder at most.",
    extra ? `The person also said: ${extra}` : "",
    'Reply with JSON only: {"folders":[{"name":"Trip to Lisbon","tabs":[1,4,5]}]}',
    `Tabs:\n${list}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** The model's reply as a plan, or null when it has nothing usable. Unknown numbers are dropped. */
export function parseOrganise(reply: string, tabs: Tab[]): TabProposal | null {
  const m = /\{[\s\S]*\}/.exec(reply);
  if (!m) return null;
  let data: unknown;
  try {
    data = JSON.parse(m[0]);
  } catch {
    return null;
  }
  const raw = (data as { folders?: unknown }).folders;
  if (!Array.isArray(raw)) return null;
  const used = new Set<string>();
  const folders: { name: string; tabs: string[] }[] = [];
  for (const f of raw.slice(0, 8)) {
    const name = typeof f?.name === "string" ? f.name.replace(/\s+/g, " ").trim().slice(0, 40) : "";
    const nums: unknown[] = Array.isArray(f?.tabs) ? f.tabs : [];
    const ids = nums
      .map((n) => tabs[Number(n) - 1]?.id)
      .filter((id): id is string => !!id && !used.has(id));
    ids.forEach((id) => used.add(id));
    if (name && ids.length) folders.push({ name, tabs: ids });
  }
  if (!folders.length) return null;
  const count = folders.reduce((n, f) => n + f.tabs.length, 0);
  return {
    kind: "group-site",
    title: `Sort ${count} tab${count === 1 ? "" : "s"} into ${folders.length} folder${folders.length === 1 ? "" : "s"}`,
    lines: folders.map((f) => ({ id: f.name, text: f.name, detail: `${f.tabs.length} tab${f.tabs.length === 1 ? "" : "s"}` })),
    close: [],
    archive: [],
    folders,
  };
}
