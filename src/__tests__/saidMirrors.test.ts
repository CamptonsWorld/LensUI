// What Lens Core and the windows each keep a copy of, for the sentences people say
// (src-tauri/src/ai/everyday.rs and said.rs). The two copies have to agree.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SAID_TOOLS } from "../ai/contract";
import { pickMenuIconSize } from "../dock/advanced";
import { DOCK_STYLES, dockStyleIconSize } from "../dock/styles";
import { WEB_SEARCH_URL } from "../search/engine";
import { sampleConfig } from "./fixtures";

const rust = (file: string) => readFileSync(join(import.meta.dir, "../../src-tauri/src", file), "utf8");

describe("the sentences only a person can say", () => {
  const core = rust("ai/everyday.rs");

  test("search knows every tool Lens Core has for them, with the same risk", () => {
    const listed = [...core.matchAll(/ToolSpec \{ name: "(\w+)", risk: Risk::(\w+)/g)].map((m) => [m[1], m[2].toLowerCase()] as const);
    expect(listed.length).toBeGreaterThan(10);
    expect(Object.entries(SAID_TOOLS).sort()).toEqual(listed.map(([name, risk]) => [name, risk as "low" | "confirm"] as [string, "low" | "confirm"]).sort());
  });

  test("a web search by saying so is the same search as Lens search's own web row", () => {
    expect(core).toContain(`"${WEB_SEARCH_URL}"`);
  });
});

describe("the Dock's icon size by saying so", () => {
  const caps = Object.fromEntries(
    [...rust("ai/said.rs").match(/const STYLE_CAPS[^=]*= &\[(.*?)\];/s)![1].matchAll(/\("(\w+)", (\d+)\.0\)/g)].map((m) => [m[1], Number(m[2])]),
  );

  test("each style shows icons as big as Lens Core thinks it does", () => {
    for (const { id } of DOCK_STYLES) expect([id, dockStyleIconSize(id, 96)]).toEqual([id, caps[id] ?? 96]);
  });

  test("a size goes where the Dock's own menu puts it", () => {
    for (const { id } of DOCK_STYLES) {
      const c = sampleConfig();
      const cap = caps[id] ?? 96;
      const at = (size: number) => pickMenuIconSize({ ...c, dock: { ...c.dock, style: id, iconSize: 44, iconSizes: {} } }, size).dock;
      expect(at(cap).iconSize).toBe(cap);
      if (cap < 96) expect(at(cap + 1)).toMatchObject({ iconSize: 44, iconSizes: { [id]: cap + 1 } });
    }
  });
});
