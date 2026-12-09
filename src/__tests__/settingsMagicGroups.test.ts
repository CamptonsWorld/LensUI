// Settings › Lens Magic reads in three groups (Start here, Everyday, For AI apps and experts).
// The expert group is one row that is closed in Simple mode and open in Advanced; a search result
// or link to a section inside it always opens it. Nothing was removed: every section the registry
// lists is still on the page, and the page keeps the registry's order (DESIGN.md §4.3).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { groupStartsOpen } from "../settings/ui/SectionGroup";
import { PAGES } from "../settings/registry";

const page = readFileSync(join(import.meta.dir, "../settings/pages/AiCommandPage.tsx"), "utf8");
const EXPERT = ["connections", "mcp", "permissions", "safety", "presence", "agents", "packs", "rightclick", "transcription"];

describe("Lens Magic settings groups", () => {
  test("the expert group is closed in Simple, open in Advanced, and opens for a link into it", () => {
    expect(groupStartsOpen(true, EXPERT, null)).toBe(false);
    expect(groupStartsOpen(true, EXPERT, "voice")).toBe(false);
    expect(groupStartsOpen(true, EXPERT, "mcp")).toBe(true);
    expect(groupStartsOpen(false, EXPERT, null)).toBe(true);
  });
  test("every registry section is still on the page, in the registry's order", () => {
    const onPage = [...page.matchAll(/<Section id="(\w+)"/g)].map((m) => m[1]);
    const registry = PAGES.find((p) => p.id === "ai")!.sections.map((s) => s.id);
    // Voice moved to Settings › Hands-free (19 sections here now).
    expect(registry.length).toBe(19);
    // "claude" (Connect Claude) is reached from the engine section and has no row of its own in search.
    expect(onPage.filter((id) => id !== "claude")).toEqual(registry);
  });
  test("the expert group holds exactly the expert sections", () => {
    const fold = page.slice(page.indexOf('id="expert"'));
    expect([...fold.matchAll(/<Section id="(\w+)"/g)].map((m) => m[1])).toEqual(EXPERT);
    expect(page).toContain(`MAGIC_EXPERT_SECTIONS = ${JSON.stringify(EXPERT).replace(/,/g, ", ")}`);
  });
});
