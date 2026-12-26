import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { BrowserView, Tab } from "../browser/api";
import { withTab } from "../browser/model";

const tab = (id: string, more: Partial<Tab> = {}): Tab => ({
  id, spaceId: "s", url: `https://${id}.test/`, title: id, pinned: false, muted: false, audible: false, life: "live", lastActiveMs: 1, order: 1, zoom: 1, scrollY: 0, ...more,
});
const view = (tabs: Tab[], activeTab: string, bookmarked = false) =>
  ({ bookmarked, live: [], downloads: [], unlocked: [], glance: null, pip: null, crashed: [], open: true, state: { tabs, activeTab, activeSpace: "s" } }) as unknown as BrowserView;

describe("one tab's news", () => {
  test("changes that tab and leaves every other one as it was", () => {
    const v = view([tab("a"), tab("b")], "a");
    const next = withTab(v, { tab: tab("b", { title: "(1) b", audible: true }), bookmarked: null });
    expect(next.state.tabs[1].title).toBe("(1) b");
    expect(next.state.tabs[0]).toBe(v.state.tabs[0]);
    expect(next.bookmarked).toBe(false);
  });
  test("the star follows the address of the tab in front only", () => {
    const v = view([tab("a"), tab("b")], "a");
    expect(withTab(v, { tab: tab("a", { url: "https://a.test/2" }), bookmarked: true }).bookmarked).toBe(true);
    // The person switched away while the message was on its way.
    expect(withTab(v, { tab: tab("b", { url: "https://b.test/2" }), bookmarked: true }).bookmarked).toBe(false);
  });
  test("draws nothing again when it says nothing new, or is about a tab that closed", () => {
    const v = view([tab("a")], "a");
    expect(withTab(v, { tab: tab("a"), bookmarked: false })).toBe(v);
    expect(withTab(v, { tab: tab("z", { title: "gone" }), bookmarked: null })).toBe(v);
  });
  test("the Dock listens for open and closed, not for every tab", () => {
    const src = readFileSync(join(import.meta.dir, "../dock/browserPin.ts"), "utf8");
    expect(src).toContain('"lens://browser/open"');
    expect(src).not.toContain('"lens://browser/state"');
  });
});
