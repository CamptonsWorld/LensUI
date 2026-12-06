import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The tab script is one string of several files (host.rs page_agent_script). One clash, such as two
// branches each adding `const HL`, stops the whole page agent on every page, so parse it as Lens composes it.
const ROOT = join(import.meta.dir, "..", "..");
const PARTS = [
  "src-tauri/src/browser/magic_snip.js",
  "src-tauri/src/browser/page_menu.js",
  "src-tauri/src/browser/page_find.js",
  "src-tauri/src/browser/page_agent.js",
  "extensions/browser/src/content/marksLogic.js",
  "src-tauri/src/browser/site_actions.js",
  "src-tauri/src/browser/learn_logic.js",
  "src-tauri/src/browser/learn_page.js",
];

describe("tab script", () => {
  test("host.rs composes exactly these parts", () => {
    const host = readFileSync(join(ROOT, "src-tauri/src/browser/host.rs"), "utf8");
    expect(host).toContain("{MAGIC_SNIP_LOGIC}\\n{PAGE_MENU_LOGIC}\\n{PAGE_FIND_LOGIC}\\n{agent}\\n{MARKS_LOGIC}\\n{SITE_ACTIONS}\\n{LEARN_LOGIC}\\n{LEARN_PAGE}");
  });
  test("every part parses on its own and together", () => {
    const srcs = PARTS.map((p) => readFileSync(join(ROOT, p), "utf8"));
    for (const [i, s] of srcs.entries()) expect(() => new Function(s), PARTS[i]).not.toThrow();
    expect(() => new Function(srcs.join("\n"))).not.toThrow();
  });
});
