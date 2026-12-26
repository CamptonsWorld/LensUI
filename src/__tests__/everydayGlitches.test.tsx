// Batch 3 of the whole-app fixes (docs/plans/whole-app-fixes.md).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EMPTY_STORE, takeSaved, type MagicStore } from "../lensmagic/magicApi";

const read = (p: string) => readFileSync(join(import.meta.dir, "../..", p), "utf8").replace(/\r\n/g, "\n");

describe("Make it yours keeps what you are still typing", () => {
  const skill = { id: "s-1", name: "Plain", description: "", instructions: "Short words.", enabled: false, source: "you" as const };
  const store = (over: Partial<MagicStore>): MagicStore => ({ ...EMPTY_STORE, ...over });

  test("a new skill or an empty step isn't dropped by the save", () => {
    const blank = { ...skill, id: "s-2", name: "", instructions: "" };
    const mine = store({
      skills: [skill, blank],
      routines: [{ id: "r-1", name: "Focus ", steps: ["volume 20", ""] }],
    });
    const saved = store({ skills: [skill], routines: [{ id: "r-1", name: "Focus", steps: ["volume 20"] }] });
    expect(takeSaved(mine, saved)).toEqual(mine);
  });

  test("a cleared name stays cleared while you type the next one", () => {
    const mine = store({ routines: [{ id: "r-1", name: "", steps: ["volume 20"] }] });
    const saved = store({ routines: [{ id: "r-1", name: "New routine", steps: ["volume 20"] }] });
    expect(takeSaved(mine, saved).routines[0].name).toBe("");
  });

  test("a change made somewhere else still shows", () => {
    const mine = store({ skills: [skill, { ...skill, id: "s-3", name: "Gone" }] });
    const saved = store({ skills: [{ ...skill, enabled: true }, { ...skill, id: "s-4", name: "New" }] });
    expect(takeSaved(mine, saved).skills.map((s) => [s.id, s.enabled])).toEqual([["s-1", true], ["s-4", false]]);
  });
});

describe("Spoken commands do what they say", () => {
  test("every action sent to a page has a page that listens for it", () => {
    const rust = read("src-tauri/src/voice/mod.rs");
    const sent = [...rust.matchAll(/apply_ui\("([a-z_]+)"/g)].map((m) => m[1]);
    expect(sent.length).toBeGreaterThan(0);
    const pages = read("src/voice/useConversation.ts") + read("src/voice/useVoiceHud.ts");
    for (const action of new Set(sent)) expect(pages).toContain(`action === "${action}"`);
  });
});

describe("Lens Chat keeps what you send", () => {
  test("every change starts from the chats as they are now, not as they were when the page was drawn", () => {
    const s = read("src/chat/LensChat.tsx");
    const body = s.slice(s.indexOf("export const LensChat"), s.indexOf("// --- the conversation"));
    // One place hands the list on, and it works from the newest one.
    expect(body.match(/onChats\(/g)).toHaveLength(1);
    expect(body).toContain("latest.current = fn(latest.current);\n      onChats(latest.current);");
    expect(body).toContain("const update = useCallback((id: string, fn: (c: Chat) => Chat) => change(");
  });
});
