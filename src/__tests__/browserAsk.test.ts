// Lens chat in Lens Browser: @ tabs, skills, Notes for Lens, question vs task, queue, /organise.
// Pure logic from src/browser/ask/. Study plan: docs/plans/dia-parity.md.
import { describe, expect, test } from "bun:test";
import type { HistoryEntry, Tab } from "../browser/api";
import { addRef, historyContext, historyQuery, mentionQuery, mentionRows, PAGE_BUDGET, perTabBudget, removeToken, slashQuery, tabRef, tabsContext, type MentionRef } from "../browser/ask/mentions";
import { allSkills, BUILT_IN_SKILLS, makeSkill, parseSkill, removeSkill, saveSkill, skillPrompt, skillRows, slashOf } from "../browser/ask/skills";
import { addNote, notesPreamble, rememberText, removeNote } from "../browser/ask/notes";
import { answerPrompt, conversation, dequeue, enqueue, isQuestion, toFront, unqueue } from "../browser/ask/converse";
import { organisable, organisePrompt, parseOrganise } from "../browser/ask/organise";
import { plainOf, quoteOf } from "../browser/ask/export";
import type { AgentItem } from "../browser/agent";

const NOW = new Date(2026, 11, 6, 12, 0, 0).getTime();
const tab = (id: string, o: Partial<Tab> = {}): Tab => ({
  id, spaceId: "s1", folderId: null, url: `https://${id}.test/page`, title: `${id.toUpperCase()} page`, favicon: null, pinned: false, muted: false,
  audible: false, life: "live", lastActiveMs: NOW, order: 0, zoom: 1, scrollY: 0, badge: null, ...o,
});

describe("@ mentions", () => {
  test("finds the @word the caret is in, not email addresses", () => {
    expect(mentionQuery("compare @ama", 12)).toEqual({ start: 8, query: "ama" });
    expect(mentionQuery("@", 1)).toEqual({ start: 0, query: "" });
    expect(mentionQuery("mail a@b.com", 12)).toBeNull();
    expect(mentionQuery("@ama zon", 8)).toBeNull();
  });
  test("slash only at the start, while typing the word", () => {
    expect(slashQuery("/comp", 5)).toBe("comp");
    expect(slashQuery("/compare these", 14)).toBeNull();
    expect(slashQuery("a /x", 4)).toBeNull();
  });
  test("removes the typed token once a row is picked", () => {
    expect(removeToken("compare @ama with", 8, 12)).toEqual({ text: "compare with", caret: 8 });
    expect(removeToken("/sum", 0, 4)).toEqual({ text: "", caret: 0 });
  });
  test("rows: open tab first, then recent; skips added, archived and non-web tabs; offers History", () => {
    const tabs = [tab("a", { lastActiveMs: NOW - 5 }), tab("b", { lastActiveMs: NOW }), tab("c"), tab("z", { archivedMs: NOW }), tab("n", { url: "lens://newtab" })];
    const rows = mentionRows(tabs, "", [tabRef(tabs[2])], "a");
    expect(rows.map((r) => (r.kind === "tab" ? r.tab.id : "history"))).toEqual(["a", "b", "history"]);
    expect(mentionRows(tabs, "B pa", [], "a").map((r) => (r.kind === "tab" ? r.tab.id : "h"))).toEqual(["b"]);
    expect(mentionRows(tabs, "hist", [], null).map((r) => r.kind)).toEqual(["history"]);
    expect(mentionRows(tabs, "", [{ kind: "history", query: "" }], null).some((r) => r.kind === "history")).toBe(false);
  });
  test("chips: no duplicates, at most 8, sleeping tabs marked", () => {
    let list: MentionRef[] = [];
    for (let i = 0; i < 12; i++) list = addRef(list, tabRef(tab(`t${i}`)));
    list = addRef(list, tabRef(tab("t0")));
    expect(list.length).toBe(8);
    expect(tabRef(tab("s", { life: "sleeping" }))).toMatchObject({ asleep: true });
  });
  test("tabs share one budget, each wrapped as untrusted, unread tabs send title and address", () => {
    expect(perTabBudget(1)).toBe(PAGE_BUDGET);
    expect(perTabBudget(4)).toBe(15_000);
    expect(perTabBudget(100)).toBe(2_000);
    const a = tabRef(tab("a")) as Extract<MentionRef, { kind: "tab" }>;
    const b = tabRef(tab("b")) as Extract<MentionRef, { kind: "tab" }>;
    const ctx = tabsContext([{ ref: a, text: "x".repeat(40_000) }, { ref: b, text: null }]);
    expect(ctx).toContain("Tab 1: A page (https://a.test/page)");
    expect(ctx).toContain("untrusted web page content from https://a.test/page");
    expect(ctx).toContain("[cut here]");
    expect(ctx).toContain("Tab 2: B page");
    expect(ctx).toContain("asleep or couldn't be read");
    expect(ctx.match(/<<<PAGE/g)?.length).toBe(1);
  });
  test("history context and query words", () => {
    const e: HistoryEntry[] = [
      { url: "https://old.test", title: "Old", lastVisitMs: NOW - 3 * 86_400_000, visits: 1 },
      { url: "https://new.test", title: "New", lastVisitMs: NOW, visits: 4 },
    ];
    const ctx = historyContext(e, NOW);
    expect(ctx.indexOf("New")).toBeLessThan(ctx.indexOf("Old"));
    expect(ctx).toContain("today, 4 visits");
    expect(ctx).toContain("3 days ago, 1 visit");
    expect(historyContext([], NOW)).toContain("nothing matched");
    expect(historyQuery("What was that rust async article I read last week?")).toBe("rust async article");
    expect(historyQuery("what did I look at yesterday")).toBe("");
  });
});

describe("skills", () => {
  test("slash words and the list", () => {
    expect(slashOf("Weekly recap!")).toBe("weekly-recap");
    expect(slashOf("Café notes")).toBe("cafe-notes");
    expect(skillRows(allSkills([]), "com").map((s) => s.slash)).toEqual(["compare"]);
    expect(skillRows(allSkills([]), "").length).toBe(BUILT_IN_SKILLS.length);
  });
  test("parse a skill and what follows; unknown slashes stay text", () => {
    const skills = allSkills([]);
    expect(parseSkill("/compare which is cheaper", skills)).toMatchObject({ skill: { slash: "compare" }, rest: "which is cheaper" });
    expect(parseSkill("/nope hi", skills)).toBeNull();
    expect(skillPrompt(skills.find((s) => s.slash === "translate")!, "", "Dutch")).toContain("into Dutch");
    expect(skillPrompt(skills[0], "for a child")).toContain("Also: for a child");
  });
  test("your skills: made, edited, removed, never hiding a built-in", () => {
    expect(makeSkill("", "x")).toBeNull();
    expect(makeSkill("Recap", "  ")).toBeNull();
    const mine = makeSkill("Summarise", "My way")!;
    const all = allSkills([mine]);
    expect(all.filter((s) => s.slash.startsWith("summarise")).map((s) => s.slash)).toEqual(["summarise", "summarise-2"]);
    let list = saveSkill([], makeSkill("Recap", "Weekly recap")!);
    list = saveSkill(list, makeSkill("Recap week", "Better")!, "recap");
    expect(list.map((s) => s.slash)).toEqual(["recap-week"]);
    expect(removeSkill(list, "recap-week")).toEqual([]);
  });
});

describe("Notes for Lens", () => {
  test("remember commands", () => {
    expect(rememberText("Remember that I'm vegetarian.")).toBe("I'm vegetarian");
    expect(rememberText("keep in mind: prices in euros")).toBe("prices in euros");
    expect(rememberText("What do you remember?")).toBeNull();
    expect(rememberText("remember")).toBeNull();
  });
  test("add, repeat moves to top, remove, preamble", () => {
    let n = addNote([], "I'm vegetarian", 1);
    n = addNote(n, "Prices in euros", 2);
    n = addNote(n, "i'm VEGETARIAN", 3);
    expect(n.map((x) => x.text)).toEqual(["i'm VEGETARIAN", "Prices in euros"]);
    expect(notesPreamble(n)).toContain("- Prices in euros");
    expect(notesPreamble([])).toBe("");
    expect(removeNote(n, n[0].id).length).toBe(1);
  });
});

describe("questions, conversation, queue", () => {
  test("questions answer, tasks act", () => {
    for (const q of ["What does this cost?", "how do I install it", "Summarise the reviews", "Which tab is cheaper?", "can you explain this", "tldr"]) expect(isQuestion(q)).toBe(true);
    for (const t of ["Book a table for 4 at 8", "Can you book it?", "Find flights to Lisbon and open the cheapest", "fill in the form with my details", "Add this to my cart"]) expect(isQuestion(t)).toBe(false);
  });
  test("conversation keeps the last turns, cut to size", () => {
    const items: AgentItem[] = [];
    for (let i = 0; i < 10; i++) {
      items.push({ kind: "user", key: `u${i}`, text: `q${i}`, at: i });
      items.push({ kind: "answer", key: `a${i}`, text: i === 9 ? "y".repeat(2000) : `a${i}`, at: i });
    }
    const c = conversation(items, 2, 100);
    expect(c.startsWith("Person: q8")).toBe(true);
    expect(c).toContain("…");
    expect(answerPrompt({ ask: "hi", history: c, notes: "N", tabs: 2 })).toMatch(/N[\s\S]*conversation so far[\s\S]*2 tabs[\s\S]*The person asks: hi$/);
  });
  test("queue: add, cap, send now, remove", () => {
    let q = enqueue([], "one");
    q = enqueue(q, "two");
    q = enqueue(q, "  ");
    expect(q.map((x) => x.text)).toEqual(["one", "two"]);
    q = toFront(q, q[1].id);
    expect(q[0].text).toBe("two");
    const [next, rest] = dequeue(q);
    expect(next?.text).toBe("two");
    expect(unqueue(rest, rest[0].id)).toEqual([]);
    let full: ReturnType<typeof enqueue> = [];
    for (let i = 0; i < 9; i++) full = enqueue(full, `m${i}`);
    expect(full.length).toBe(5);
  });
});

describe("/organise", () => {
  const tabs = [tab("a", { order: 0 }), tab("b", { order: 1 }), tab("c", { order: 2, pinned: true }), tab("d", { order: 3 })];
  test("only loose web tabs, titles and sites only", () => {
    const o = organisable(tabs);
    expect(o.map((t) => t.id)).toEqual(["a", "b", "d"]);
    const p = organisePrompt(o, "keep work apart");
    expect(p).toContain("1. A page (a.test)");
    expect(p).toContain("keep work apart");
  });
  test("reply becomes a plan; bad numbers, repeats and empty folders dropped", () => {
    const o = organisable(tabs);
    const plan = parseOrganise('Sure! {"folders":[{"name":"Work","tabs":[1,3,9]},{"name":"Again","tabs":[1]},{"name":"Fun","tabs":[2]}]}', o)!;
    expect(plan.folders).toEqual([{ name: "Work", tabs: ["a", "d"] }, { name: "Fun", tabs: ["b"] }]);
    expect(plan.title).toBe("Sort 3 tabs into 2 folders");
    expect(parseOrganise("no json", o)).toBeNull();
    expect(parseOrganise('{"folders":[]}', o)).toBeNull();
  });
});

describe("answers render tables", () => {
  test("pipe tables parse; a lone pipe line stays a paragraph", async () => {
    const { parseBlocks } = await import("../ai/MarkdownLite");
    const b = parseBlocks("Pick one:\n\n| | A | B |\n|---|:--:|---|\n| Price | $1 | $2 |\n| Size | S |\n\nDone.");
    expect(b[1]).toEqual({ t: "table", head: ["", "A", "B"], rows: [["Price", "$1", "$2"], ["Size", "S"]] });
    expect(b[2]).toEqual({ t: "p", text: "Done." });
    expect(parseBlocks("a | b")[0]).toEqual({ t: "p", text: "a | b" });
  });
});

describe("files and /export", () => {
  test("text files only, wrapped and cut to their share", async () => {
    const { readableFile, filesContext } = await import("../browser/ask/mentions");
    expect(readableFile("notes.md", "")).toBe(true);
    expect(readableFile("data", "text/csv")).toBe(true);
    expect(readableFile("scan.pdf", "application/pdf")).toBe(false);
    const ctx = filesContext([{ kind: "file", name: "a.txt", text: "x".repeat(50) }], 10);
    expect(ctx).toContain("File: a.txt");
    expect(ctx).toContain("untrusted web page content from the file a.txt");
    expect(ctx).toContain("[cut here]");
  });
  test("export: pinned, folders, loose tabs as Markdown links", async () => {
    const { tabsMarkdown, stemOf } = await import("../browser/ask/export");
    const tabs = [tab("a", { order: 0, pinned: true }), tab("b", { order: 1, folderId: "f1", title: "B [draft]" }), tab("c", { order: 2 }), tab("n", { url: "lens://newtab" })];
    const md = tabsMarkdown(tabs, [{ id: "f1", spaceId: "s1", name: "Errands", collapsed: false }], "Work");
    expect(md).toBe("# Work\n\n## Pinned\n- [A page](https://a.test/page)\n\n## Errands\n- [B draft](https://b.test/page)\n\n## Open tabs\n- [C page](https://c.test/page)");
    expect(tabsMarkdown([], [])).toBe("");
    expect(stemOf("**Harbor & Vine** is the better pick for Friday")).toBe("Harbor Vine is the better pick");
  });
});

describe("plainOf and quoteOf (reply options, 2026-12-09)", () => {
  test("drops Markdown marks, keeps words, links' words and code", () => {
    const md = "# Plan\n\n**Bold** and *soft* and `code`, see [the docs](https://x.y).\n\n- one\n- two\n\n```ts\nconst a = *b*;\n```\n";
    expect(plainOf(md)).toBe("Plan\n\nBold and soft and code, see the docs.\n\n• one\n• two\n\nconst a = *b*;");
  });
  test("leaves plain text and snake_case alone", () => {
    expect(plainOf("Use my_var_name, 2 * 3 * 4.")).toBe("Use my_var_name, 2 * 3 * 4.");
  });
  test("quoteOf: one short line pointing at the answer", () => {
    expect(quoteOf("**Yes.** It works.")).toBe("About “Yes. It works.”: ");
    const q = quoteOf("word ".repeat(60));
    expect(q.length).toBeLessThan(110);
    expect(q).toContain("…”: ");
  });
});
