// Site studio (docs/plans/site-studio.md): Lens Browser's side of the talk with the sandboxed studio
// frame (src/browser/studioBridge.ts), the shim inside the frame (public/site-studio/lens-shim.js, run
// here in a small stand-in for a browser), the ways in (Create flyout, palette, Lens tabs), the
// vendored files and their credits, and the size the studio adds.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import {
  applyStore, isDarkColor, MAX_STUDIO_STORE, parseStudioMessage, savedNote, siteStem, STUDIO_SANDBOX, STUDIO_URL, studioFile, toBase64,
} from "../browser/studioBridge";
import { EMPTY_LENS_TABS, closeLensTab, frontOf, lensTabTitle, loadLensTabs, openLensTab, saveLensTabs } from "../browser/lensTabModel";
import { CREATE_ITEMS } from "../browser/workspace";
import { COMMANDS, planCommand, type CommandCtx } from "../browser/commands";
import type { BrowserState } from "../browser/api";

const ROOT = join(import.meta.dir, "../..");
const STUDIO = join(ROOT, "public/site-studio");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

describe("messages from the studio", () => {
  test("only the known shapes get through", () => {
    expect(parseStudioMessage({ lensStudio: 1, t: "hello" })).toEqual({ t: "hello" });
    expect(parseStudioMessage({ t: "hello" })).toBeNull();
    expect(parseStudioMessage({ lensStudio: 1, t: "run", cmd: "calc" })).toBeNull();
    expect(parseStudioMessage("hello")).toBeNull();
    expect(parseStudioMessage({ lensStudio: 1, t: "fetch", id: 1.5, path: "a" })).toBeNull();
    expect(parseStudioMessage({ lensStudio: 1, t: "fetch", id: 3, path: "sitetpl/cafe.json" })).toEqual({ t: "fetch", id: 3, path: "sitetpl/cafe.json" });
  });
  test("storage changes keep strings and removals only", () => {
    const m = parseStudioMessage({ lensStudio: 1, t: "store", changes: { a: "1", b: null, c: 4, ["k".repeat(300)]: "x" } });
    expect(m).toEqual({ t: "store", changes: { a: "1", b: null } });
  });
  test("a save is a page of HTML or a zip, nothing else", () => {
    expect(parseStudioMessage({ lensStudio: 1, t: "save", kind: "html", name: "Café", data: "<!doctype html>" })).toEqual({ t: "save", kind: "html", name: "Café", data: "<!doctype html>" });
    const buf = new ArrayBuffer(8);
    expect(parseStudioMessage({ lensStudio: 1, t: "save", kind: "zip", name: "x", data: buf })?.t).toBe("save");
    expect(parseStudioMessage({ lensStudio: 1, t: "save", kind: "exe", name: "x", data: "MZ" })).toBeNull();
    expect(parseStudioMessage({ lensStudio: 1, t: "save", kind: "zip", name: "x", data: "PK" })).toBeNull();
  });
});

describe("the studio's own files", () => {
  test("templates, fonts and backgrounds load; nothing else does", () => {
    expect(studioFile("sitetpl/catalog.json")).toBe("/site-studio/sitetpl/catalog.json");
    expect(studioFile("sitetpl/thumbs/cafe.webp")).toBe("/site-studio/sitetpl/thumbs/cafe.webp");
    expect(studioFile("assets/site-fonts/inter-latin-400-normal.woff2")).not.toBeNull();
    expect(studioFile("sitefx/three.min.js")).not.toBeNull();
    for (const bad of ["../index.html", "sitetpl/../../src/main.tsx", "index.html", "lens-shim.js", "sitetpl//x.json", "https://evil.example/x.json", "sitetpl\\x.json", "assets/site-fonts/a.exe"]) {
      expect(studioFile(bad)).toBeNull();
    }
  });
  test("every template the catalogue offers is there, with its picture", () => {
    const cat = JSON.parse(readFileSync(join(STUDIO, "sitetpl/catalog.json"), "utf8")) as { templates: { id: string; thumb?: string; retired?: boolean }[] };
    expect(cat.templates.length).toBeGreaterThanOrEqual(20);
    for (const t of cat.templates) {
      expect(t.retired).toBeUndefined();
      expect(studioFile(`sitetpl/${t.id}.json`)).not.toBeNull();
      expect(existsSync(join(STUDIO, `sitetpl/${t.id}.json`))).toBe(true);
      if (t.thumb) expect(existsSync(join(STUDIO, t.thumb))).toBe(true);
    }
  });
});

describe("drafts and saving", () => {
  test("drafts change key by key and stop at the cap", () => {
    expect(applyStore({ a: "1", b: "2" }, { a: null, c: "3" })).toEqual({ store: { b: "2", c: "3" }, full: false });
    const big = "x".repeat(MAX_STUDIO_STORE);
    expect(applyStore({ a: "1" }, { b: big })).toEqual({ store: { a: "1" }, full: true });
  });
  test("file names come from the site's name", () => {
    expect(siteStem("Marigold")).toBe("Marigold");
    expect(siteStem('  a/b\\c:*?"<>|  ')).toBe("a b c");
    expect(siteStem("")).toBe("My site");
    expect(savedNote("C:\\Users\\me\\Downloads\\Marigold (2).html")).toBe("Saved Marigold (2).html to Downloads.");
  });
  test("a zip goes to Lens as base64", () => {
    const buf = new Uint8Array([0x50, 0x4b, 3, 4, 255]).buffer;
    expect(toBase64(buf)).toBe(Buffer.from([0x50, 0x4b, 3, 4, 255]).toString("base64"));
  });
  test("light and dark are read from Lens's own colours", () => {
    expect(isDarkColor("rgb(9, 9, 11)")).toBe(true);
    expect(isDarkColor("#fafafa")).toBe(false);
    expect(isDarkColor("color(srgb 0.98 0.98 0.98)")).toBe(false);
    expect(isDarkColor("nonsense")).toBeNull();
  });
});

describe("ways in", () => {
  test("the Create flyout and the palette offer it", () => {
    expect(CREATE_ITEMS.find((i) => i.kind === "site")?.label).toBe("Site studio");
    const cmd = COMMANDS.find((c) => c.id === "site-studio");
    expect(cmd?.group).toBe("Lens");
    expect(cmd?.words).toContain("website");
    const ctx = { hasTab: false, tabs: 0, aiOn: false } as unknown as CommandCtx;
    expect(planCommand("site-studio", { tabs: [], activeTab: null } as unknown as BrowserState, ctx)).toEqual([{ do: "studio" }]);
  });
  test("it is a Lens tab, one per space, kept across restarts", () => {
    let st = openLensTab(EMPTY_LENS_TABS, "studio", "site", "s1", 1);
    st = openLensTab(st, "studio", "site", "s1", 2);
    expect(st.tabs.filter((t) => t.kind === "studio")).toHaveLength(1);
    expect(frontOf(st, "s1")?.kind).toBe("studio");
    expect(lensTabTitle(st.tabs[0], [])).toBe("Site studio");
    const mem = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    saveLensTabs(st);
    expect(loadLensTabs().tabs[0]?.kind).toBe("studio");
    expect(frontOf(closeLensTab(st, st.tabs[0].id), "s1")).toBeNull();
  });
  test("the frame is sandboxed with scripts only", () => {
    expect(STUDIO_SANDBOX).toBe("allow-scripts");
    expect(STUDIO_URL).toBe("/site-studio/index.html");
    const src = read("src/browser/SiteStudio.tsx");
    expect(src).toContain("sandbox={STUDIO_SANDBOX}");
    expect(src).not.toMatch(/allow-same-origin/);
  });
});

describe("the shim inside the frame", () => {
  // A small stand-in for the frame's browser: enough for lens-shim.js to run.
  function frame() {
    const sent: Record<string, unknown>[] = [];
    const listeners: Record<string, ((e: unknown) => void)[]> = {};
    const parent = { postMessage: (m: Record<string, unknown>) => void sent.push(m) };
    class Anchor { download = ""; href = ""; click() { return "native"; } }
    const doc = {
      baseURI: "http://tauri.localhost/site-studio/index.html",
      documentElement: {},
      body: { classList: { toggle() {}, remove() {} }, style: { setProperty() {}, removeProperty() {} }, appendChild() {} },
      addEventListener() {},
      createElement: () => ({ setAttribute() {}, appendChild() {} }),
      hidden: false,
    };
    const win: Record<string, unknown> = {
      document: doc, location: { search: "" }, HTMLAnchorElement: Anchor, URL, Promise, Map, Object, Array, JSON, String, Response,
      setTimeout: (f: () => void, ms: number) => (ms >= 3000 ? 0 : setTimeout(f, ms)), clearTimeout, requestAnimationFrame: (f: () => void) => f(),
      MutationObserver: class { observe() {} },
      fetch: () => Promise.resolve(new Response("native")),
      addEventListener: (t: string, f: (e: unknown) => void) => void (listeners[t] = [...(listeners[t] ?? []), f]),
    };
    win.window = win;
    win.parent = parent;
    vm.createContext(win);
    vm.runInContext(readFileSync(join(STUDIO, "lens-shim.js"), "utf8"), win);
    const deliver = (data: unknown, source: unknown = parent) => (listeners.message ?? []).forEach((f) => f({ source, data }));
    return { win, sent, deliver, parent };
  }
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  test("says hello, takes the drafts Lens hands over, and sends changes back", async () => {
    const f = frame();
    expect(f.sent[0]).toEqual({ lensStudio: 1, t: "hello" });
    f.deliver({ lensStudio: 1, t: "init", store: { "tribecode.sitedesigner.local": "{}" }, theme: { dark: true } });
    const ls = f.win.localStorage as Storage;
    expect(ls.getItem("tribecode.sitedesigner.local")).toBe("{}");
    ls.setItem("tribecode.sitedesigner.draft.local", "{\"cfg\":1}");
    ls.removeItem("tribecode.sitedesigner.local");
    await wait(450);
    expect(f.sent.at(-1)).toEqual({ lensStudio: 1, t: "store", changes: { "tribecode.sitedesigner.draft.local": "{\"cfg\":1}", "tribecode.sitedesigner.local": null } });
  });
  test("ignores messages from anyone but Lens Browser", () => {
    const f = frame();
    f.deliver({ lensStudio: 1, t: "init", store: { a: "evil" } }, {});
    expect((f.win.localStorage as Storage).getItem("a")).toBeNull();
  });
  test("asks Lens for its own files and refuses the network", async () => {
    const f = frame();
    const fetchFn = f.win.fetch as (u: string) => Promise<Response>;
    const got = fetchFn("sitetpl/cafe.json");
    const ask = f.sent.at(-1) as { t: string; id: number; path: string };
    expect(ask).toMatchObject({ t: "fetch", path: "sitetpl/cafe.json" });
    f.deliver({ lensStudio: 1, t: "fetched", id: ask.id, ok: true, body: new TextEncoder().encode("{\"v\":1}").buffer });
    expect(await (await got).json()).toEqual({ v: 1 });
    await expect(fetchFn("https://fonts.googleapis.com/css?family=Inter")).rejects.toThrow("offline");
  });
  test("a download becomes a save request for Lens", async () => {
    // The shim reads blob: addresses with the fetch it found at the start (here it answers "native").
    const f2 = frame();
    const A = f2.win.HTMLAnchorElement as new () => { download: string; href: string; click(): unknown };
    const a = new A();
    a.download = "index.html";
    a.href = "blob:http://tauri.localhost/1";
    (f2.win as { TribeSiteDesigner?: unknown }).TribeSiteDesigner = { cfg: () => ({ name: "Marigold" }) };
    a.click();
    await wait(20);
    expect(f2.sent.at(-1)).toMatchObject({ t: "save", kind: "html", name: "Marigold", data: "native" });
    const b = new A();
    expect(b.click()).toBe("native");
  });
});

describe("vendored from TribeCode", () => {
  const page = readFileSync(join(STUDIO, "index.html"), "utf8");
  const scripts = [...page.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
  test("the page has no inline script (Lens's page policy allows none) and every script is there", () => {
    expect(page).not.toMatch(/<script>(?!<\/script>)|<script(?![^>]*\bsrc=)[^>]*>/);
    expect(page).not.toMatch(/\son[a-z]+=/i);
    expect(scripts[0]).toBe("lens-shim.js");
    expect(scripts.at(-1)).toBe("lens-boot.js");
    for (const s of scripts) expect(existsSync(join(STUDIO, s))).toBe(true);
  });
  test("each copied file keeps TribeCode's MIT header, and the licence and credits travel with it", () => {
    for (const s of scripts.filter((x) => !x.startsWith("lens-"))) {
      expect(readFileSync(join(STUDIO, s), "utf8").slice(0, 400)).toContain("MIT License, Copyright (c) 2026 CamptonsWorld and TribeCode contributors");
    }
    expect(readFileSync(join(STUDIO, "LICENSE-TribeCode.txt"), "utf8")).toContain("MIT License");
    const notice = readFileSync(join(STUDIO, "NOTICE-TribeCode.txt"), "utf8");
    for (const credit of ["OpenPage", "ThreeUI", "Start Bootstrap", "Lucide", "Open Color"]) expect(notice).toContain(credit);
    expect(readFileSync(join(STUDIO, "sitefx/LICENSE-threeui.txt"), "utf8")).toContain("Meng To");
    const third = read("docs/THIRD_PARTY_NOTICES.md");
    for (const credit of ["TribeCode", "OpenPage", "ThreeUI", "Three.js", "Lucide", "Open Color", "SIL Open Font License"]) expect(third).toContain(credit);
  });
  test("nothing in the app imports the studio, so it stays out of the main bundle", () => {
    const hits: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d)) {
        const p = join(d, e);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(tsx?|css)$/.test(e) && !p.includes("__tests__") && /from ["'][^"']*site-studio|import\(["'][^"']*site-studio/.test(readFileSync(p, "utf8"))) hits.push(p);
      }
    };
    walk(join(ROOT, "src"));
    expect(hits).toEqual([]);
  });
  test("the studio adds at most 3 MB to the install", () => {
    let n = 0;
    const walk = (d: string) => { for (const e of readdirSync(d)) { const p = join(d, e); const s = statSync(p); if (s.isDirectory()) walk(p); else n += s.size; } };
    walk(STUDIO);
    expect(n).toBeLessThan(3 * 1024 * 1024);
  });
});
