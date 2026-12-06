// Lens Browser ad blocking, element hiding: the page agent's "cosmetic" op and how Lens calls it.
// The selectors themselves are tested in src-tauri/src/browser/blocklist/rules.rs.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const dir = join(import.meta.dir, "../../src-tauri/src/browser");
const agent = readFileSync(join(dir, "page_agent.js"), "utf8");
const host = readFileSync(join(dir, "host.rs"), "utf8");

// A tiny DOM: enough for the op's <style> handling.
type El = { tag: string; textContent: string; parentNode: El | null; children: El[]; removeChild(c: El): void };
function el(tag: string): El {
  const e: El = {
    tag,
    textContent: "",
    parentNode: null,
    children: [],
    removeChild(c) {
      e.children = e.children.filter((x) => x !== c);
      c.parentNode = null;
    },
  };
  return e;
}

function load() {
  const start = agent.indexOf("let adCss");
  const end = agent.indexOf("const agent = Object.freeze");
  expect(start).toBeGreaterThan(0);
  const html = el("html");
  const listeners: Record<string, () => void> = {};
  const D = { documentElement: html as El | null, addEventListener: (n: string, f: () => void) => (listeners[n] = f) };
  const W = { addEventListener: (n: string, f: () => void) => (listeners[n] = f) };
  const natCreate = function (this: unknown, tag: string) {
    return el(tag);
  };
  const natAppend = function (this: El, c: El) {
    if (c.parentNode) c.parentNode.removeChild(c);
    this.children.push(c);
    c.parentNode = this;
    return c;
  };
  const textSetter = function (this: El, v: string) {
    this.textContent = v;
  };
  const clip = (s: string, n: number) => (s && s.length > n ? s.slice(0, n) : s || "");
  const handlers: Record<string, (c: Record<string, unknown>) => unknown> = {};
  new Function("D", "W", "natCreate", "natAppend", "textSetter", "clip", "handlers", agent.slice(start, end))(D, W, natCreate, natAppend, textSetter, clip, handlers);
  return { html, D, listeners, run: (c: Record<string, unknown>) => handlers.cosmetic(c) as { on: boolean } };
}

describe("element hiding in the page agent", () => {
  test("adds one style sheet to <html> and reports it", () => {
    const { html, run } = load();
    expect(run({})).toEqual({ on: false });
    expect(run({ css: ".ad{display:none!important}" })).toEqual({ on: true });
    expect(html.children).toHaveLength(1);
    expect(html.children[0].tag).toBe("style");
    expect(html.children[0].textContent).toBe(".ad{display:none!important}");
    expect(run({})).toEqual({ on: true });
    run({ css: ".ad,.b{display:none!important}" });
    expect(html.children).toHaveLength(1);
  });

  test("puts the sheet back on DOMContentLoaded when the page replaced it, and waits for <html>", () => {
    const { html, D, listeners, run } = load();
    D.documentElement = null;
    expect(run({ css: ".ad{display:none!important}" })).toEqual({ on: false });
    D.documentElement = html;
    listeners.DOMContentLoaded();
    expect(html.children).toHaveLength(1);
    html.removeChild(html.children[0]);
    listeners.load();
    expect(html.children).toHaveLength(1);
  });

  test("an empty sheet takes the hiding off", () => {
    const { html, run } = load();
    run({ css: ".ad{display:none!important}" });
    expect(run({ css: "" })).toEqual({ on: false });
    expect(html.children).toHaveLength(0);
  });
});

describe("how Lens calls it", () => {
  test("the agent uses natives captured before page scripts run", () => {
    const captured = agent.indexOf("const natCreate = Document.prototype.createElement");
    expect(captured).toBeGreaterThan(0);
    expect(captured).toBeLessThan(agent.indexOf("let adCss"));
    expect(agent).toContain("handlers.cosmetic =");
  });

  test("at page start and again after load, only through the blocklist's own check", () => {
    expect(host).toContain("PageLoadEvent::Started =>");
    expect(host.match(/blocklist::cosmetic_for\(/g)?.length).toBe(2);
    expect(host).toContain('json!({ "op": "cosmetic", "css": css })');
  });
});
