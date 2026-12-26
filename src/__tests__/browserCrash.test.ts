import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (p: string) => readFileSync(join(import.meta.dir, "../..", p), "utf8").replace(/\r\n/g, "\n");

describe("a page that can't answer, and one that has gone", () => {
  const s = read("src/browser/BrowserSurface.tsx");
  test("only the engine's word makes a crash; a page that is busy is never covered", () => {
    expect(s).toContain("const crashed = !!tab && !!view?.crashed?.includes(tab.id);");
    expect(s).not.toContain("setCrashed");
    const overlay = s.slice(s.indexOf("const overlay ="), s.indexOf("\n", s.indexOf("const overlay =")));
    expect(overlay).toContain("crashed");
    expect(overlay).not.toContain("quietTab");
  });
  test("one ask at a time, so a slow page isn't counted out in three seconds", () => {
    const poll = s.slice(s.indexOf("const asking = useRef(false);"), s.indexOf("[live, activeId, activeLive]"));
    expect(poll).toContain("|| asking.current) return;");
    expect(poll).toContain("failures.current >= QUIET_ASKS");
  });
  test("the page beside this one can be opened again too", () => {
    expect(s).toContain('historyNav("reload", besideGone.id)');
  });
});
