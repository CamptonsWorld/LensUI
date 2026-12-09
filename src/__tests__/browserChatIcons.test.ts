// Lens chat's icons are one outline set (2026-12-08, Campton: "make icon pack of chat more like
// this type"): Lucide, sizes from chatIcons.ts, one 1.75 px line at any size (DESIGN.md §2.3).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ICON, ICON_LINE_PX } from "../browser/chatIcons";

const src = (f: string) => readFileSync(join(import.meta.dir, "..", "browser", f), "utf8");
const BRAND = /^(LensLogo|LensOrb|LensMark|Avatar)$/;

describe("chat icons", () => {
  test("sizes are generous; the 1.75 px line is 2.1-3 in Lucide units, bold like the frame (DESIGN.md §2.3)", () => {
    expect(Object.values(ICON)).toEqual([14, 16, 18, 20]);
    for (const size of Object.values(ICON)) {
      const units = (ICON_LINE_PX * 24) / size;
      expect(units).toBeGreaterThanOrEqual(2);
      expect(units).toBeLessThanOrEqual(3);
    }
  });
  test("every Lucide icon in the chat takes its size from chatIcons.ts", () => {
    for (const f of ["ChatPage.tsx", "AgentPanel.tsx", "ask/AskComposer.tsx"]) {
      for (const m of src(f).matchAll(/<([A-Z]\w*) size=\{(\d+)\}/g)) {
        if (BRAND.test(m[1])) continue;
        // The finish screen's big check is a mark, not a control.
        if (f === "ChatPage.tsx" && m[1] === "Check" && m[2] === "26") continue;
        throw new Error(`${f}: <${m[1]} size={${m[2]}}> should use ICON`);
      }
    }
    expect(src("Sidebar.tsx")).toContain('aria-label="New chat with Lens" onClick={props.onNewChat}><SquarePen size={ICON.sm} />');
  });
  test("one line for all of them, round ends, never scaled with the icon", () => {
    const css = src("chatPage.css");
    expect(css).toContain(`svg.lucide { stroke-width: ${ICON_LINE_PX}; stroke-linecap: round; stroke-linejoin: round; }`);
    expect(css).toContain("svg.lucide > * { vector-effect: non-scaling-stroke; }");
    expect(css).toMatch(/:is\(\.lb-cp, \.lb-agent, \.lb-ask, \.lb-hchats\)/);
  });
});
