// Second gap batch (2026-12-05 Fable pass): Chrome's shortcuts, a bookmark tile that switches to
// its open page, drag order, and an empty address bar on the new tab page.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dropIndex, openTabFor } from "../browser/model";
import type { BrowserState, Tab } from "../browser/api";

const surface = readFileSync("src/browser/BrowserSurface.tsx", "utf8");
const agent = readFileSync("src-tauri/src/browser/page_agent.js", "utf8");
const tab = (id: string, o: Partial<Tab> = {}) => ({ id, spaceId: "s1", url: `https://${id}.test/`, title: id, order: 0, lastActiveMs: 0, pinned: false, ...o }) as Tab;
const state = (tabs: Tab[]) => ({ tabs, activeSpace: "s1", activeTab: tabs[0]?.id ?? null, folders: [], spaces: [{ id: "s1" }] }) as unknown as BrowserState;

describe("shortcuts people expect from Chrome", () => {
  test("Ctrl+J opens Downloads and Lens chat moves to Ctrl+Shift+L", () => {
    expect(surface).toMatch(/case "ctrl\+j":[\s\S]{0,160}setPanel\(\(p\) => \(p === "downloads" \? null : "downloads"\)\)/);
    expect(surface).toMatch(/case "ctrl\+shift\+l":\s*if \(aiOn\) setChatView/);
  });
  test("Ctrl+PgUp/PgDn, Alt+D, F6, F11 and Ctrl+Shift+Delete are handled in the frame and on pages", () => {
    for (const k of ["ctrl+pageup", "ctrl+pagedown", "alt+d", "f6", "f11", "ctrl+shift+delete", "ctrl+shift+r"]) expect(surface).toContain(`case "${k}"`);
    for (const k of ["ctrl+pageup", "ctrl+pagedown", "ctrl+shift+delete", "ctrl+shift+l"]) expect(agent).toContain(`"${k}": 1`);
    expect(agent).toContain('const PLAIN_KEYS = { F6: "f6", F11: "f11" };');
  });
});

describe("tabs", () => {
  test("a tab dragged to the right lands where it was dropped", () => {
    const s = state([tab("a", { order: 0 }), tab("b", { order: 1 }), tab("c", { order: 2 })]);
    // Drag a before c: the backend lists [b, c] without a, so a goes to index 1.
    expect(dropIndex(s, "c", null, "a").index).toBe(1);
    expect(dropIndex(s, null, null, "a").index).toBe(2);
    expect(dropIndex(s, "b", null).index).toBe(1);
  });
  test("a bookmark tile switches to its page when it is already open", () => {
    const s = state([tab("a", { url: "https://mail.example/inbox", lastActiveMs: 1 }), tab("b", { url: "https://mail.example/inbox/#x", lastActiveMs: 5 }), tab("c", { url: "https://other.example", archivedMs: 3 })]);
    expect(openTabFor(s, "https://MAIL.example/inbox/")).toBe("b");
    expect(openTabFor(s, "https://mail.example/Inbox")).toBeNull();
    expect(openTabFor(s, "https://other.example")).toBeNull();
  });
  test("the new tab page leaves the address bar empty", () => {
    expect(surface).toContain("const blankAddr = showStart && !inSettings && !store;");
    expect(surface).toContain("const crumbs = blankAddr ? [] : breadcrumb(url);");
  });
});
