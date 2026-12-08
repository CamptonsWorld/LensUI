// Lens chat round 2 (2026-12-07): projects, Files on the chat page, code skills and saving code.
// Pure helpers. Study plan: docs/plans/dia-parity.md.
import { describe, expect, test } from "bun:test";
import { addProject, fileChat, MAX_PROJECTS, removeProject, upsertChat, type StoredChat } from "../browser/chats";
import { addFiles, MAX_FILES, MAX_FILES_CHARS, removeFile, sizeOf } from "../browser/chatFiles";
import { codeFile } from "../browser/ask/export";
import { readableFile } from "../browser/ask/mentions";
import { BUILT_IN_SKILLS, parseSkill, allSkills } from "../browser/ask/skills";
import type { AgentItem } from "../browser/agent";

const chat = (id: string, project?: string): StoredChat => ({ id, title: id, items: [], at: 1, ...(project ? { project } : {}) }) as StoredChat;

describe("chat projects", () => {
  test("a chat files into a project and comes back out", () => {
    const list = [chat("a"), chat("b")];
    const filed = fileChat(list, "a", "p1");
    expect(filed[0].project).toBe("p1");
    expect(filed[1].project).toBeUndefined();
    expect("project" in fileChat(filed, "a", null)[0]).toBe(false);
  });

  test("a new message keeps the chat in its project", () => {
    const user: AgentItem = { kind: "user", key: "u1", text: "Plan the launch film", at: 5 };
    const list = upsertChat(fileChat(upsertChat([], "c1", [user]), "c1", "p1"), "c1", [user, { kind: "say", key: "s", text: "Sure", at: 6 }]);
    expect(list[0].project).toBe("p1");
  });

  test("project names are trimmed, never empty, and the list is capped", () => {
    expect(addProject([], "  Lens   launch ", "p1")).toEqual([{ id: "p1", name: "Lens launch", open: true }]);
    expect(addProject([], "   ", "p2")[0].name).toBe("New project");
    let many = addProject([], "x", "first");
    for (let i = 0; i < MAX_PROJECTS + 3; i++) many = addProject(many, `n${i}`, `p${i}`);
    expect(many.length).toBe(MAX_PROJECTS);
  });

  test("removing a project returns its chats to the dated list", () => {
    const out = removeProject([{ id: "p1", name: "A" }, { id: "p2", name: "B" }], [chat("a", "p1"), chat("b", "p2")], "p1");
    expect(out.projects.map((p) => p.id)).toEqual(["p2"]);
    expect(out.chats[0].project).toBeUndefined();
    expect(out.chats[1].project).toBe("p2");
  });
});

describe("Files on the chat page (kept on this PC)", () => {
  test("newest first, the same name replaces the older copy", () => {
    const one = addFiles([], [{ name: "a.md", text: "old" }], 1);
    const two = addFiles(one, [{ name: "b.py", text: "x" }, { name: "a.md", text: "new" }], 2);
    expect(two.map((f) => [f.name, f.text])).toEqual([["b.py", "x"], ["a.md", "new"]]);
    expect(removeFile(two, "a.md").map((f) => f.name)).toEqual(["b.py"]);
  });

  test("the oldest go past the count and size caps", () => {
    const many = addFiles([], Array.from({ length: MAX_FILES + 5 }, (_, i) => ({ name: `f${i}`, text: "x" })));
    expect(many.length).toBe(MAX_FILES);
    const big = "x".repeat(MAX_FILES_CHARS / 2 + 10);
    const out = addFiles(addFiles([], [{ name: "old", text: big }]), [{ name: "new", text: big }]);
    expect(out.map((f) => f.name)).toEqual(["new"]);
  });

  test("sizes read like Windows", () => {
    expect(sizeOf("x".repeat(840))).toBe("840 B");
    expect(sizeOf("x".repeat(12 * 1024))).toBe("12 KB");
  });
});

describe("coding", () => {
  test("code files can be attached", () => {
    expect(readableFile("dock.rs", "")).toBe(true);
    expect(readableFile("main.py", "")).toBe(true);
    expect(readableFile("photo.png", "image/png")).toBe(false);
  });

  test("a code block saves under its language, and never as something Windows runs", () => {
    expect(codeFile("python", "print(1)")).toEqual({ stem: "code-python", ext: "py" });
    expect(codeFile("ts", "// app.ts\nexport {}")).toEqual({ stem: "app", ext: "ts" });
    expect(codeFile("python", "# app.ts\n")).toEqual({ stem: "code-python", ext: "py" });
    for (const l of ["bat", "powershell", "ps1", "sh", "js", "javascript", "vbs", ""]) expect(codeFile(l, "x").ext).toBe("txt");
  });

  test("/code, /fix and /review are built in", () => {
    const names = BUILT_IN_SKILLS.map((s) => s.slash);
    expect(names).toEqual(expect.arrayContaining(["code", "fix", "review"]));
    expect(parseSkill("/fix this loop", allSkills([]))?.rest).toBe("this loop");
  });
});
