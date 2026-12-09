// The build loop for outside agents (docs/plans/browser-build-loop-tools.md): the page agent's
// console ring buffer behind lens_browser_console, and where reload and split are wired.
// The Rust side (parsing, gating, the text cap) is tested in src-tauri/src/control/tests.rs.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const agent = read("src-tauri/src/browser/page_agent.js");

type Line = { level: string; text: string; at: number; source: string };
type Listener = (e: Record<string, unknown>) => void;

// Runs the console section of the page agent against a fake window and console.
function load() {
  const start = agent.indexOf("// ---- Console for agents");
  const end = agent.indexOf("const visible = (el)");
  expect(start).toBeGreaterThan(0);
  expect(end).toBeGreaterThan(start);
  const seen: string[] = [];
  const console = {
    log: (...a: unknown[]) => seen.push(`log ${a.join(" ")}`),
    info: (...a: unknown[]) => seen.push(`info ${a.join(" ")}`),
    warn: (...a: unknown[]) => seen.push(`warn ${a.join(" ")}`),
    error: (...a: unknown[]) => seen.push(`error ${a.join(" ")}`),
    debug: (...a: unknown[]) => seen.push(`debug ${a.join(" ")}`),
  };
  const listeners: Record<string, Listener> = {};
  class FakeElement {
    tagName: string;
    id: string;
    src: string;
    constructor(tag: string, id = "", src = "") {
      this.tagName = tag;
      this.id = id;
      this.src = src;
    }
  }
  let clock = 0;
  const W = {
    console,
    Element: FakeElement,
    performance: { now: () => clock },
    addEventListener: (n: string, f: Listener) => (listeners[n] = f),
  };
  const D = { readyState: "complete" };
  const location = { href: "http://localhost:5173/" };
  const clip = (s: string, n: number) => (s && s.length > n ? s.slice(0, n) : s || "");
  const body = `${agent.slice(start, end)}\nreturn { conRead, conShort };`;
  const api = new Function("W", "D", "location", "clip", body)(W, D, location, clip) as {
    conRead: (c: Record<string, unknown>) => { doc: string; url: string; total: number; dropped: number; lines: Line[] };
    conShort: (v: unknown, depth: number) => string;
  };
  return { ...api, W, seen, listeners, FakeElement, tick: (ms: number) => (clock += ms) };
}

describe("lens_browser_console: the page agent's console", () => {
  test("keeps what the page logs and still passes it to the real console", () => {
    const { W, conRead, seen, tick } = load();
    tick(1250);
    W.console.log("ready", 3, { route: "/", ok: true });
    W.console.warn("slow");
    W.console.error(new TypeError("x is not a function"));
    expect(seen).toHaveLength(3);
    const r = conRead({});
    expect(r.url).toBe("http://localhost:5173/");
    expect(r.lines.map((l) => l.level)).toEqual(["log", "warn", "error"]);
    expect(r.lines[0].text).toBe("ready 3 {route: /, ok: true}");
    expect(r.lines[0].at).toBe(1.25);
    expect(r.lines[2].text.startsWith("TypeError: x is not a function")).toBe(true);
    expect(conRead({ errors: true }).lines).toHaveLength(1);
    expect(conRead({ limit: 2 }).lines.map((l) => l.level)).toEqual(["warn", "error"]);
  });

  test("is a ring of 200 lines, each cut to 1,000 characters", () => {
    const { W, conRead } = load();
    for (let i = 0; i < 260; i++) W.console.log(`line ${i} ${"x".repeat(3000)}`);
    const r = conRead({ limit: 500 });
    expect(r.total).toBe(200);
    expect(r.dropped).toBe(60);
    expect(r.lines).toHaveLength(200);
    expect(r.lines[0].text.startsWith("line 60 ")).toBe(true);
    expect(r.lines.every((l) => l.text.length <= 1000)).toBe(true);
    expect(conRead({}).lines).toHaveLength(50);
  });

  test("records uncaught errors, rejections and pages that failed to load", () => {
    const { listeners, conRead, FakeElement } = load();
    listeners.error({ target: undefined, message: "boom", filename: "http://localhost:5173/app.js", lineno: 12, colno: 5 });
    listeners.error({ target: new FakeElement("IMG", "", "http://localhost:5173/missing.png") });
    listeners.unhandledrejection({ reason: new Error("fetch failed") });
    const lines = conRead({ errors: true }).lines;
    expect(lines).toHaveLength(3);
    expect(lines[0].source).toBe("http://localhost:5173/app.js:12:5");
    expect(lines[1].text).toBe("Failed to load img http://localhost:5173/missing.png");
    expect(lines[2].text.startsWith("Uncaught (in promise) Error: fetch failed")).toBe(true);
  });

  test("shows values shallowly and survives values that throw", () => {
    const { conShort, W, conRead } = load();
    expect(conShort([1, [2, 3], { a: 1 }], 0)).toBe("[1, Array(2), {…}]");
    expect(conShort(Array.from({ length: 12 }, (_, i) => i), 0)).toBe("[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, …]");
    expect(conShort(null, 0)).toBe("null");
    expect(conShort(function named() {}, 0)).toBe("function named");
    // Getters are never run, so a getter that throws or logs costs nothing.
    const nasty = {};
    Object.defineProperty(nasty, "x", { enumerable: true, get: () => { throw new Error("no"); } });
    W.console.log(nasty);
    const loud = { a: 1 };
    Object.defineProperty(loud, "y", { enumerable: true, get: () => { W.console.log("inner"); return 1; } });
    W.console.log(loud);
    expect(conRead({}).lines.map((l) => l.text)).toEqual(["{x: (getter)}", "{a: 1, y: (getter)}"]);
  });
});

describe("lens_browser_console: values that could freeze the page", () => {
  test("typed arrays, buffers, Maps and Sets are shown by size only", () => {
    const { conShort } = load();
    expect(conShort(new Uint8Array(50_000_000), 0)).toBe("Uint8Array(50000000)");
    expect(conShort(new DataView(new ArrayBuffer(8)), 0)).toBe("DataView(8)");
    expect(conShort(new ArrayBuffer(16), 0)).toBe("ArrayBuffer(16)");
    expect(conShort(new Map([[1, 2]]), 0)).toBe("Map(1)");
    expect(conShort(new Set([1, 2, 3]), 0)).toBe("Set(3)");
  });

  test("a big object stops after 10 keys without listing the rest", () => {
    const { conShort } = load();
    let seen = 0;
    const big = new Proxy({} as Record<string, number>, {
      ownKeys: () => { seen++; return Array.from({ length: 12 }, (_, i) => `k${i}`); },
      getOwnPropertyDescriptor: (_t, k) => ({ value: Number(String(k).slice(1)), enumerable: true, configurable: true, writable: true }),
    });
    expect(conShort(big, 0)).toBe("{k0: 0, k1: 1, k2: 2, k3: 3, k4: 4, k5: 5, k6: 6, k7: 7, k8: 8, k9: 9, …}");
    expect(seen).toBeLessThanOrEqual(1);
  });

  test("Proxy traps that throw are left out, and get traps never run", () => {
    const { conShort, W, conRead } = load();
    let gets = 0;
    const sneaky = new Proxy({ a: 1, b: 2 }, { get: (t, k) => { gets++; return Reflect.get(t, k); } });
    expect(conShort(sneaky, 0)).toBe("{a: 1, b: 2}");
    expect(gets).toBe(0);
    const hostile = new Proxy({ a: 1 }, { getOwnPropertyDescriptor: () => { throw new Error("trap"); } });
    expect(conShort(hostile, 0)).toBe("{…}");
    const worse = new Proxy({}, { ownKeys: () => { throw new Error("trap"); } });
    W.console.log(worse);
    expect(conRead({}).lines[0].text).toBe("{…}");
    // A Proxy that throws before Lens gets to its keys still leaves a line.
    const odd = new Proxy({}, { getPrototypeOf: () => { throw new Error("trap"); } });
    W.console.log(odd);
    expect(conRead({}).lines[1].text).toBe("(a value Lens couldn't read)");
  });
});

describe("the build loop is wired everywhere the browser tools are", () => {
  test("catalogue, docs and the command line list all three tools", () => {
    const catalogue = JSON.parse(read("src/control/catalogue.json")) as { tools: { name: string; capability: string }[] };
    const caps = Object.fromEntries(catalogue.tools.map((t) => [t.name, t.capability]));
    expect(caps.lens_browser_reload).toBe("browse");
    expect(caps.lens_browser_console).toBe("read_pages");
    expect(caps.lens_browser_split).toBe("browse");
    const forAgents = read("LENS_FOR_AGENTS.md");
    const cli = read("src-tauri/src/agent_cli.rs");
    for (const name of ["lens_browser_reload", "lens_browser_console", "lens_browser_split"]) {
      expect(forAgents).toContain(name);
      expect(cli).toContain(`"${name}"`);
    }
  });
  test("the console op is on the page agent and split goes through the same tab model", () => {
    expect(agent).toContain("console: (c) => conRead(c)");
    expect(agent).toContain("const CON_MAX = 200;");
    const control = read("src-tauri/src/browser/agent_control.rs");
    expect(control).toContain("r.state.split_with(&beside, &fresh)");
    expect(read("src-tauri/src/control/browser.rs")).toContain('"lens_browser_split" => {');
  });
});
