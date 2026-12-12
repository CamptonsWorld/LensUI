// Video review 2026-12-04 wave 1: the pane's "Search anything" opens the address box, and an
// imported space's name reads cleanly at the top left.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { spaceLabel } from "../browser/Sidebar";

const surface = readFileSync(join(import.meta.dir, "../browser/BrowserSurface.tsx"), "utf8");

describe("Lens Browser review wave 1", () => {
  test("Search anything enters edit mode instead of focusing an input that isn't there", () => {
    expect(surface).toContain("onSearch={openSearch}");
    expect(surface).not.toContain("onSearch={() => addrRef.current?.focus()}");
    expect(surface).toMatch(/case "ctrl\+l":\s*openAddress\(\);/);
  });
  test("space names", () => {
    expect(spaceLabel("From Google Chrome")).toBe("Imported");
    expect(spaceLabel("from Arc")).toBe("Imported");
    expect(spaceLabel("Arc · Work")).toBe("Work");
    expect(spaceLabel("Google Chrome · School")).toBe("School");
    expect(spaceLabel("Personal")).toBe("Personal");
    expect(spaceLabel("  ")).toBe("Space");
    expect(spaceLabel(undefined)).toBe("Space");
  });
});

import { goesToNewTab } from "../browser/nav";
describe("the first search becomes a tab (2026-12-05)", () => {
  test("no tab yet, the new tab page, Search anything and Alt+Enter all open a tab", () => {
    expect(goesToNewTab({ newTab: false, fromSearch: false, startOpen: false, hasTab: false })).toBe(true);
    expect(goesToNewTab({ newTab: false, fromSearch: false, startOpen: true, hasTab: true })).toBe(true);
    expect(goesToNewTab({ newTab: false, fromSearch: true, startOpen: false, hasTab: true })).toBe(true);
    expect(goesToNewTab({ newTab: true, fromSearch: false, startOpen: false, hasTab: true })).toBe(true);
  });
  test("editing the open page's address (Ctrl+L) stays in that tab", () => {
    expect(goesToNewTab({ newTab: false, fromSearch: false, startOpen: false, hasTab: true })).toBe(false);
  });
  test("the pane's Search anything becomes a box you type in, right there", () => {
    const src = readFileSync("src/browser/BrowserSurface.tsx", "utf8");
    expect(src).toContain("onSearch={openSearch}");
    const body = src.slice(src.indexOf("const openSearch"), src.indexOf("const combo"));
    expect(body).toContain("setPaneSearch(true)");
    expect(body).toContain("setEditing(false)");
    expect(src).toMatch(/searchBox=\{paneSearch \? \([\s\S]{0,800}<SearchBox[\s\S]{0,300}autoFocus/);
    expect(readFileSync("src/browser/Sidebar.tsx", "utf8")).toContain("{props.searchBox ?? (");
  });
  test("the top left never names another browser", () => {
    const side = readFileSync("src/browser/Sidebar.tsx", "utf8");
    expect(side).not.toContain('<span className="lb-space-name">');
  });
});

describe("the page on screen always has a tab you can see (2026-12-05)", () => {
  const side = readFileSync("src/browser/Sidebar.tsx", "utf8");
  const strip = readFileSync("src/browser/TabStrip.tsx", "utf8");
  test("the find filter, collapsed folders and the count never hide the open page", () => {
    expect(side).toContain("!q || t.id === s.activeTab ||");
    expect(side).toContain("tabs.filter((t) => t.id === s.activeTab)");
    // The count is what the list holds: pinned tabs up in the tab row count only while they are
    // listed here (open, or the page on screen), so it never reads "Tabs 2" over one row.
    expect(side).toContain("listedPins + m.loose.length");
    expect(side).toContain("props.pinsInRow ? openPinned(m.pinned, s.activeTab, pinOpened).length : m.pinned.length");
  });
  test("the new tab page is its own tab in the row, and closing it keeps the tab underneath", () => {
    expect(strip).toContain('className="lb-stab is-active is-fresh"');
    expect(surface).toContain("fresh={showStart");
    expect(surface).toMatch(/case "ctrl\+w":[\s\S]{0,200}if \(startOpen && tab\) setStartOpen\(false\);/);
  });
  test("middle-click on a pinned tile closes it, like a tab", () => {
    expect(side).toContain("onAux={() => p.onClose(t.id)}");
  });
});
