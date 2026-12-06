// Lens Browser as a place to work (docs/plans/browser-workspace.md): the foot's "+" flyout, Lens docs
// made of blocks, talking to Lens with the AI you already use, and sizing the left pane by its edge.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  block, cleanDoc, CREATE_ITEMS, docTitle, joinUp, loadDocs, newDoc, removeDoc, saveDocs, shortcutFor, slashMatches, splitAt,
  talkCopies, talkUrl, taskCount, TALK_ROUTES, toMarkdown, upsertDoc, DOCS_KEY, type Block,
} from "../browser/workspace";
import { SIDEBAR_WIDTH } from "../browser/api";

const surface = readFileSync("src/browser/BrowserSurface.tsx", "utf8");
const sidebar = readFileSync("src/browser/Sidebar.tsx", "utf8");
const css = readFileSync("src/browser/workspace.css", "utf8");
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("the + flyout", () => {
  test("makes a tab, doc, task list, folder and space, in Lens's own words", () => {
    expect(CREATE_ITEMS.map((i) => i.kind)).toEqual(["tab", "doc", "tasks", "folder", "space"]);
    // Never another browser's names for things.
    for (const i of CREATE_ITEMS) expect(i.label).not.toMatch(/easel|boost|little arc/i);
  });
  test("sits in the left pane's foot and is wired to the browser", () => {
    expect(sidebar).toContain("<CreateFlyout");
    expect(surface).toContain("make={make}");
    expect(surface).toMatch(/e\.altKey && e\.ctrlKey && \(e\.key === "n"/);
  });
});

describe("talking to Lens with your own AI", () => {
  test("Claude opens its own app or claude.ai; Lens never signs in to a Claude plan", () => {
    expect(TALK_ROUTES.map((r) => r.id)).toEqual(["lens", "claude-app", "claude-web", "gemini"]);
    expect(talkUrl("claude-web", "plan my week & more")).toBe("https://claude.ai/new?q=plan%20my%20week%20%26%20more");
    expect(talkUrl("claude-app", "x")).toBeNull();
    expect(surface).toMatch(/claude_via: "app"[^\n]*handoff: true/);
  });
  test("Gemini opens in a tab signed in as you, with the question copied (its site takes no typed ask)", () => {
    expect(talkUrl("gemini", "hello")).toBe("https://gemini.google.com/app");
    expect(talkCopies("gemini")).toBe(true);
    expect(talkCopies("claude-web")).toBe(false);
  });
});

describe("Lens docs", () => {
  test("a task list starts with a task; titles fall back to Untitled", () => {
    const t = newDoc("tasks", 1000);
    expect(t.blocks[0].kind).toBe("todo");
    expect(docTitle(newDoc("doc"))).toBe("Untitled");
    expect(taskCount({ ...t, blocks: [{ ...t.blocks[0], done: true }, block("todo")] })).toEqual({ done: 1, total: 2 });
  });
  test("Markdown at the start of a block turns it into that block", () => {
    expect(shortcutFor("# Hi")).toEqual({ kind: "h1", text: "Hi" });
    expect(shortcutFor("## ")).toEqual({ kind: "h2", text: "" });
    expect(shortcutFor("[] buy milk")).toEqual({ kind: "todo", text: "buy milk" });
    expect(shortcutFor("- a")).toEqual({ kind: "bullet", text: "a" });
    expect(shortcutFor("1. a")).toEqual({ kind: "number", text: "a" });
    expect(shortcutFor("---")).toEqual({ kind: "divider", text: "" });
    expect(shortcutFor("plain #hashtag")).toBeNull();
  });
  test("/ finds block kinds by name or word", () => {
    expect(slashMatches("/").length).toBeGreaterThan(8);
    expect(slashMatches("/todo").map((i) => i.kind)).toEqual(["todo"]);
    expect(slashMatches("/head").map((i) => i.kind)).toEqual(["h1", "h2", "h3"]);
  });
  test("Enter splits a block and keeps a list going; Enter in an empty item ends the list", () => {
    const a: Block = { id: "a", kind: "bullet", text: "hello world" };
    const r = splitAt([a], "a", 5);
    expect(r.blocks.map((b) => [b.kind, b.text])).toEqual([["bullet", "hello"], ["bullet", " world"]]);
    expect(r.focus).toBe(r.blocks[1].id);
    const e = splitAt([{ id: "e", kind: "todo", text: "", done: false }], "e", 0);
    expect(e.blocks).toEqual([{ id: "e", kind: "text", text: "" }]);
    expect(splitAt([{ id: "h", kind: "h1", text: "Title" }], "h", 5).blocks[1].kind).toBe("text");
  });
  test("Backspace at the start undoes a kind, then joins the block above", () => {
    const blocks: Block[] = [{ id: "a", kind: "text", text: "ab" }, { id: "b", kind: "quote", text: "cd" }];
    const one = joinUp(blocks, "b")!;
    expect(one.blocks[1]).toEqual({ id: "b", kind: "text", text: "cd" });
    const two = joinUp(one.blocks, "b")!;
    expect(two.blocks).toEqual([{ id: "a", kind: "text", text: "abcd" }]);
    expect(two).toMatchObject({ focus: "a", caret: 2 });
    expect(joinUp([{ id: "a", kind: "text", text: "" }], "a")).toBeNull();
  });
  test("copies as Markdown", () => {
    const d = { ...newDoc("doc", 0), title: "Plan", blocks: [{ id: "1", kind: "h2", text: "Goals" }, { id: "2", kind: "todo", text: "Ship", done: true }, { id: "3", kind: "number", text: "a" }, { id: "4", kind: "number", text: "b" }] as Block[] };
    expect(toMarkdown(d)).toBe("# Plan\n\n## Goals\n- [x] Ship\n1. a\n2. b\n");
  });
  test("kept on this PC, newest first, and bad stored data can't break the page", () => {
    const s = mem();
    const a = { ...newDoc("doc", 1), id: "a", at: 1 };
    const b = { ...newDoc("doc", 2), id: "b", at: 2 };
    saveDocs(upsertDoc(upsertDoc([], a), b), s);
    expect(loadDocs(s).map((d) => d.id)).toEqual(["b", "a"]);
    expect(removeDoc(loadDocs(s), "a").map((d) => d.id)).toEqual(["b"]);
    s.setItem(DOCS_KEY, "not json");
    expect(loadDocs(s)).toEqual([]);
    expect(cleanDoc({ id: "x", blocks: [{ id: "1", kind: "script", text: 5 }] })?.blocks[0]).toEqual({ id: "1", kind: "text", text: "" });
    expect(cleanDoc({ title: "no id" })).toBeNull();
  });
});

describe("sizing the left pane", () => {
  test("its edge drags, keys size it, and there is more room than before", () => {
    expect(SIDEBAR_WIDTH.max).toBeGreaterThanOrEqual(440);
    expect(sidebar).toContain("<SideGrip");
    const grip = readFileSync("src/browser/SideGrip.tsx", "utf8");
    expect(grip).toContain('role="separator"');
    expect(grip).toContain("ArrowRight");
    expect(css).toContain("cursor: col-resize");
  });
  test("motion respects reduced motion", () => {
    expect(css).toContain("prefers-reduced-motion");
  });
});

describe("Lens Browser on the Dock after a fresh install", () => {
  test("is the first default pin and an ordinary pin you can remove", () => {
    const cfg = readFileSync("src-tauri/src/config.rs", "utf8");
    expect(cfg).toMatch(/pinned_apps: vec!\[\s*\/\/[^\n]*\n\s*crate::config::browser_pin\(\),/);
  });
});
