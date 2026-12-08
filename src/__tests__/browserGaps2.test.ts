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
    expect(agent).toContain('const PLAIN_KEYS = { F6: "f6", F11: "f11", F12: "f12" };');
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

import { geometry } from "../browser/tabModes";
import { applyDraft, initialDraft, summary } from "../browser/setupFlow";
describe("Campton's 2026-12-05 night notes", () => {
  const side = readFileSync("src/browser/Sidebar.tsx", "utf8");
  const strip = readFileSync("src/browser/TabStrip.tsx", "utf8");
  const setup = readFileSync("src/browser/BrowserSetup.tsx", "utf8");
  const host = readFileSync("src-tauri/src/browser/host.rs", "utf8");
  test("tabs can be dragged (Tauri's file-drop handler is off on the frame's webview)", () => {
    expect(host).toContain(".disable_drag_drop_handler()");
  });
  test("the + sits right after the newest tab, inside the row", () => {
    const row = strip.slice(strip.indexOf('className="lb-strip-tabs"'), strip.indexOf("{chips.map"));
    expect(row).toContain("lb-strip-new");
  });
  test("the site mixer shows only when it matters, and picture in picture only while something plays", () => {
    expect(surface).toContain("!blankAddr && siteMatters ? (");
    // 2026-12-06: a playing video here, or another tab playing (popped out from here).
    expect(surface).toContain("nav.videoPlaying");
    expect(surface).toMatch(/\{pipFrom \? \(\s*<button[^>]*aria-label=\{pipFrom\.id/);
  });
  test("setup shows the full-fidelity orb, never the flat nebula", () => {
    expect(setup).not.toMatch(/lb-setup-orb|is-orb"|lb-pv-orb/);
    expect(setup).toContain('<LensLogo size={112} className="lb-setup-logo" />');
  });
  test("the tab row can sit above or under the address bar, or be off, in setup and in the frame", () => {
    expect(geometry("vertical", "dynamic", "comfortable", true, true).rows).toEqual(["strip", "toolbar"]);
    expect(geometry("vertical", "dynamic", "comfortable", true).rows).toEqual(["toolbar", "strip"]);
    const s = { appearance: {}, searchUrl: "x", blockTrackers: true } as never;
    const d = { ...initialDraft(s), tabRow: "above" as const };
    const a = applyDraft(s, d).appearance!;
    expect([a.tabRow, a.tabRowAbove]).toEqual([true, true]);
    expect(applyDraft(s, { ...d, tabRow: "off" }).appearance!.tabRow).toBe(false);
    expect(summary(d, s)).toContain("Tabs in the left pane and a row above the address bar");
    // Where tabs live (2026-12-07): the address can move into the pane, tabs can live only there.
    const paneAddr = { ...d, tabRow: "off" as const, extra: { layout: { ...(applyDraft(s, d).appearance!.layout ?? {}), addressInSidebar: true } as never } };
    expect(summary(paneAddr, s)).toContain("Tabs and the address in the left pane");
    expect(applyDraft(s, paneAddr).appearance!.layout?.addressInSidebar).toBe(true);
    expect(applyDraft(s, paneAddr).appearance!.tabRow).toBe(false);
    expect(initialDraft(s).tabRow).toBe("below");
    expect(surface).toContain('{(horizontal || tabRow) && geo.rows[0] === "strip" ? strip : null}');
  });
  test("no Lens Browser wordmark under the orb", () => {
    expect(readFileSync("src/browser/Pages.tsx", "utf8")).toContain('<h1 className="lb-sr">{title}</h1>');
    expect(side).toContain("searchBox?: React.ReactNode;");
  });
});

describe("the collapsed pane's hover preview, like Claude's sidebar", () => {
  test("hovering Show sidebar floats the pane over a still of the page; a click docks it", () => {
    expect(surface).toContain("onPointerEnter={() => { if (!horizontal) peekSoon(); }}");
    expect(surface).toContain("{(sideOpen || peek) && !horizontal ? peekWrap(");
    expect(surface).toContain("onKeepOpen={() => { peekEnd(); setSideOpen(true); }}");
    expect(surface).toContain("const overlay = peek ||");
    expect(surface).toContain('<img className="lb-peek-still" src={peekStill}');
    expect(readFileSync("src-tauri/src/commands/browser.rs", "utf8")).toContain("pub async fn browser_page_still()");
  });
  test("leaving, it slides back out on the close curve instead of snapping away, and hovering back reverses it", () => {
    expect(surface).toContain('className={peekLeaving ? "lb-peek is-leaving" : "lb-peek"}');
    expect(surface).toContain("onTransitionEnd={peekGone}");
    const css = readFileSync("src/browser/bolder.css", "utf8");
    expect(css).toContain(".lb-root .lb-peek.is-leaving { opacity: 0; transform: translateX(-16px); transition-delay: 260ms; }");
    expect(css).toMatch(/\.lb-peek \{ transition: opacity var\(--lens-dur-close/);
  });
});

import { suggestions, zeroSuggestions } from "../browser/nav";
describe("the address bar drops down the moment it's clicked", () => {
  const tabs = [tab("a", { url: "https://a.test/", lastActiveMs: 9 }), tab("b", { url: "https://b.test/", lastActiveMs: 5 }), tab("c", { url: "https://c.test/", lastActiveMs: 7 })];
  const history = [{ url: "https://news.test/", title: "News", visits: 9, lastVisitMs: 1 }, { url: "https://b.test/", title: "B", visits: 3, lastVisitMs: 1 }] as never[];
  const bookmarks = [{ id: "k", url: "https://docs.test/", title: "Docs", createdMs: 1 }] as never[];
  test("other open tabs first (most recent), then most visited, then bookmarks, no repeats", () => {
    const rows = zeroSuggestions({ tabs, history, bookmarks, activeTab: "a" });
    expect(rows.map((r) => r.key)).toEqual(["tab-c", "tab-b", "h-https://news.test/", "bm-k"]);
    expect(suggestions("", { zero: true, tabs, history, bookmarks, activeTab: "a" }).length).toBe(4);
  });
  test("the box opens on click and nothing is highlighted until you move to a row", () => {
    const box = readFileSync("src/browser/SearchBox.tsx", "utf8");
    expect(surface).toContain("open: editing && !!s && (addrStill !== undefined || !live),");
    expect(box).toContain("setSelIndex(zero ? -1 : defaultRow(rows));");
    expect(box).toContain("open: focused,");
  });
});
