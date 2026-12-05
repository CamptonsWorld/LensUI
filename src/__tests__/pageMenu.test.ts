// Lens Browser's right-click menu (docs/plans/context-menu.md): every kind of click gets the rows
// that fit it and nothing else. Campton (2026-12-05): unselected text showed Summarise, Rewrite and
// Transcribe, and the browser's own rows (Back, Copy, Open link in new tab…) were missing.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-ignore — classic script; attaches globalThis.LensPageMenu
await import("../../src-tauri/src/browser/page_menu.js");
import { isPageMenuEvent, PAGE_MENU_ACTIONS, runPageMenu, searchAddress } from "../browser/pageMenu";

const PM: any = (globalThis as any).LensPageMenu;
const menu = (facts: any, flags: any = {}) => PM.build(PM.read(facts), flags);
const ids = (set: any) => set.groups.flat().map((r: any) => r.id);
const lens = (set: any) => set.lens.map((r: any) => r.id);
const all = (set: any) => [...ids(set), ...lens(set)];
const AI = ["ask", "summarise", "explain", "translate", "rewrite", "extract", "transcribe", "context_add"];

describe("the page (nothing else under the pointer)", () => {
  const set = menu({ canBack: true });
  test("the browser's own rows come first: Back, Forward, Reload, then Find, Print, Copy page link", () => {
    expect(set.groups.map((g: any) => g.map((r: any) => r.id))).toEqual([["back", "forward", "reload"], ["find", "print", "copy_page_link"]]);
  });
  test("Forward is greyed out when there's nowhere to go", () => {
    expect(set.groups[0].find((r: any) => r.id === "forward").disabled).toBe(true);
    expect(set.groups[0].find((r: any) => r.id === "back").disabled).toBe(false);
  });
  test("the Lens section says it acts on the page", () => {
    expect(set.lens.map((r: any) => r.label)).toEqual(["Ask about this page", "Summarise page", "Translate page", "Extract…", "Add page to Shelf", "Copy as Markdown", "Copy into context"]);
  });
  test("no video rows on a page without a video under the pointer", () => {
    expect(all(set)).not.toContain("transcribe");
    expect(all(set)).not.toContain("pip");
  });
});

describe("text that isn't selected", () => {
  test("is the page menu, not Rewrite or Explain (the bug in Campton's screenshot)", () => {
    const set = menu({ selection: "" });
    expect(set.title).toBe("Page");
    expect(all(set)).not.toContain("rewrite");
    expect(all(set)).not.toContain("explain");
    expect(all(set)).not.toContain("copy");
  });
});

describe("selected text", () => {
  const set = menu({ selection: "Lens is a calm desktop for Windows with a dock and a top bar" });
  test("Copy and Search the web, with the words in the label (cut short)", () => {
    expect(ids(set)).toEqual(["copy", "search_web"]);
    expect(set.groups[0][1].label).toBe("Search the web for “Lens is a calm desktop…”");
  });
  test("Lens rows about the selection, no page rows", () => {
    expect(lens(set)).toEqual(["ask", "explain", "translate", "summarise", "shelf_add", "copy_markdown"]);
    expect(all(set)).not.toContain("back");
    expect(set.lens[0].label).toBe("Ask about this");
  });
  test("selected text inside a link adds the link rows after", () => {
    const s = menu({ selection: "the guide", link: { url: "https://lens.example/guide", text: "the guide" } });
    expect(ids(s)).toEqual(["copy", "search_web", "open_link_tab", "copy_link", "save_link"]);
    expect(lens(s)).toContain("glance");
    expect(lens(s)).not.toContain("shelf_link");
  });
});

describe("a link", () => {
  const set = menu({ link: { url: "https://lens.example/guide", text: "Guide" } });
  test("Open in new tab, Copy link address, Save link as", () => {
    expect(ids(set)).toEqual(["open_link_tab", "copy_link", "save_link"]);
    expect(set.groups[0].map((r: any) => r.label)).toEqual(["Open link in new tab", "Copy link address", "Save link as…"]);
  });
  test("Lens: Peek at link and Add link to Shelf, no page AI rows", () => {
    expect(lens(set)).toEqual(["glance", "shelf_link"]);
  });
  test("a mailto: link can only be copied", () => {
    expect(ids(menu({ link: { url: "mailto:hi@lens.example" } }))).toEqual(["copy_link"]);
  });
  test("a javascript: link is ignored (it's not a place)", () => {
    expect(menu({ link: { url: "javascript:void(0)" } }).title).toBe("Page");
  });
});

describe("an image", () => {
  test("Open, Save, Copy image, Copy image address; Add image to Shelf", () => {
    const set = menu({ image: { src: "https://lens.example/cat.png", alt: "A cat" } });
    expect(ids(set)).toEqual(["open_image_tab", "save_image", "copy_image", "copy_image_url"]);
    expect(lens(set)).toEqual(["shelf_image"]);
    expect(set.title).toBe("Image");
  });
  test("an image in a link: the image rows, then the link rows", () => {
    const set = menu({ image: { src: "https://lens.example/cat.png" }, link: { url: "https://lens.example/cats" } });
    expect(set.groups.map((g: any) => g[0].id)).toEqual(["open_image_tab", "open_link_tab"]);
    expect(lens(set)).toEqual(["shelf_image", "glance"]);
  });
  test("an inline (data:) picture can be copied and saved, not opened in a tab", () => {
    expect(ids(menu({ image: { src: "data:image/png;base64,AAAA" } }))).toEqual(["copy_image"]);
  });
});

describe("a text field", () => {
  test("empty: Undo, Redo, then Paste and Select all (Cut and Copy greyed)", () => {
    const set = menu({ field: { hasSelection: false } });
    expect(set.groups.map((g: any) => g.map((r: any) => r.id))).toEqual([["undo", "redo"], ["cut", "copy", "paste", "select_all"]]);
    const g = set.groups[1];
    expect(g.find((r: any) => r.id === "cut").disabled).toBe(true);
    expect(g.find((r: any) => r.id === "paste").disabled).toBeFalsy();
    expect(set.lens).toEqual([]);
  });
  test("with text selected: Cut and Copy work, Lens offers Rewrite", () => {
    const set = menu({ field: { hasSelection: true }, selection: "teh quick fox" });
    expect(set.groups[1].find((r: any) => r.id === "cut").disabled).toBe(false);
    expect(lens(set)).toEqual(["rewrite", "translate", "explain"]);
    expect(ids(set)).not.toContain("search_web");
  });
  test("a password field: Paste and Select all only, never a Lens row", () => {
    const set = menu({ field: { password: true, hasSelection: true }, selection: "hunter2" });
    expect(ids(set)).toEqual(["undo", "redo", "paste", "select_all"]);
    expect(set.lens).toEqual([]);
  });
  test("a read-only field: Copy and Select all, no Rewrite", () => {
    const set = menu({ field: { readOnly: true, hasSelection: true }, selection: "abc" });
    expect(ids(set)).toEqual(["copy", "select_all"]);
    expect(lens(set)).not.toContain("rewrite");
  });
  test("a field inside a link is a field, not a link", () => {
    expect(ids(menu({ field: {}, link: { url: "https://x.example" } }))).not.toContain("open_link_tab");
  });
});

describe("a video", () => {
  test("Play or Pause, Mute, Loop, Picture in picture; Lens can transcribe", () => {
    const set = menu({ video: { paused: true, muted: false, loop: false } });
    expect(ids(set)).toEqual(["video_play", "video_mute", "video_loop", "pip"]);
    expect(set.groups[0].map((r: any) => r.label)).toEqual(["Play", "Mute", "Loop", "Picture in picture"]);
    expect(lens(set)).toEqual(["transcribe"]);
  });
  test("labels follow the video's state", () => {
    const set = menu({ video: { paused: false, muted: true, loop: true } });
    expect(set.groups[0].map((r: any) => r.label)).toEqual(["Pause", "Unmute", "Stop looping", "Picture in picture"]);
  });
  test("on YouTube the transcript row joins", () => {
    expect(lens(menu({ video: {}, isYouTube: true }))).toEqual(["transcribe", "yt_transcript"]);
  });
});

describe("settings", () => {
  test("with the AI helper off, no AI row anywhere, the rest stays", () => {
    for (const facts of [{}, { selection: "x" }, { field: { hasSelection: true }, selection: "x" }, { video: {} }, { link: { url: "https://a.b" } }]) {
      const set = menu(facts, { ai: false });
      expect(lens(set).filter((id: string) => AI.includes(id))).toEqual([]);
      expect(ids(set).length).toBeGreaterThan(0);
    }
    expect(lens(menu({}, { ai: false }))).toEqual(["shelf_add", "copy_markdown"]);
  });
  test("transcripts off hides both transcript rows", () => {
    expect(lens(menu({ video: {}, isYouTube: true }, { transcripts: false }))).toEqual([]);
  });
  test("no row appears twice", () => {
    for (const facts of [{ selection: "a", link: { url: "https://a.b" }, image: { src: "https://a.b/c.png" } }, { video: {}, link: { url: "https://a.b" } }]) {
      const a = all(menu(facts));
      expect(new Set(a).size).toBe(a.length);
    }
  });
  test("every icon a row names is drawn by the page agent", () => {
    const agent = readFileSync(join(import.meta.dir, "../../src-tauri/src/browser/page_agent.js"), "utf8");
    const icons = new Set<string>();
    for (const facts of [{}, { selection: "a" }, { link: { url: "https://a.b" } }, { image: { src: "https://a.b/c.png" } }, { field: { hasSelection: true }, selection: "a" }, { video: {}, isYouTube: true }]) {
      const set = menu(facts);
      for (const r of [...set.groups.flat(), ...set.lens]) icons.add(r.icon);
    }
    for (const name of icons) expect(agent.includes(`    ${name}: '`) || agent.includes(`    "${name}": '`)).toBe(true);
  });
});

describe("Lens's side", () => {
  test("every Lens row the menu can send is handled by Lens, the AI rows by their quick prompts, the rest in the page", () => {
    const surface = readFileSync(join(import.meta.dir, "../browser/BrowserSurface.tsx"), "utf8");
    const sets = [{}, { selection: "a" }, { link: { url: "https://a.b" } }, { image: { src: "https://a.b/c.png" } }, { field: { hasSelection: true }, selection: "a" }, { video: {}, isYouTube: true }].map((f) => menu(f));
    const toLens = new Set<string>();
    for (const set of sets) for (const r of [...set.groups.flat(), ...set.lens]) if (r.run === "lens") toLens.add(r.id);
    const keyRows = ["back", "forward", "reload", "find"]; // sent as "key" events
    for (const id of toLens) {
      if (keyRows.includes(id)) continue;
      const handled = (PAGE_MENU_ACTIONS as readonly string[]).includes(id) || surface.includes(`  ${id}: `) || surface.includes(`case "${id}"`) || surface.includes(`"${id}") return void`);
      expect({ id, handled }).toEqual({ id, handled: true });
    }
    expect(surface).toContain("isPageMenuEvent(ev)");
  });
  test("Search the web uses the person's search engine", () => {
    expect(searchAddress("  lens  desktop ", "https://www.google.com/search?q={q}")).toBe("https://www.google.com/search?q=lens%20desktop");
    expect(searchAddress("x")).toBe("https://duckduckgo.com/?q=x");
    expect(searchAddress("   ")).toBeNull();
  });
  test("opening a link or image only follows web addresses", async () => {
    const opened: string[] = [];
    const deps = { openTab: (u: string) => opened.push(u), flash: () => {}, shelfAdd: async () => "" };
    const ev = (action: string, extra: any = {}) => ({ action, selection: "", linkUrl: "", imageUrl: "", hasVideo: false, isYouTube: false, url: "https://a.b", title: "A", videoTime: null, at: 1, ...extra });
    expect(await runPageMenu(ev("open_link_tab", { linkUrl: "javascript:alert(1)" }), deps)).toBe(true);
    expect(await runPageMenu(ev("open_image_tab", { imageUrl: "https://a.b/c.png" }), deps)).toBe(true);
    expect(opened).toEqual(["https://a.b/c.png"]);
    expect(await runPageMenu(ev("summarise"), deps)).toBe(false);
    expect(isPageMenuEvent(ev("copy_image"))).toBe(true);
  });
  test("the tab script carries the menu logic and the Lens mark slot", () => {
    const host = readFileSync(join(import.meta.dir, "../../src-tauri/src/browser/host.rs"), "utf8");
    const agent = readFileSync(join(import.meta.dir, "../../src-tauri/src/browser/page_agent.js"), "utf8");
    expect(host).toContain('include_str!("page_menu.js")');
    expect(host).toContain('include_str!("../../../docs/brand/lens-logo.svg")');
    expect(agent).toContain('"" /*__LENS_MARK__*/');
    expect(host).toContain('"\\"\\" /*__LENS_MARK__*/"');
  });
  test("the menu logic stays ASCII (the parity harness inlines it without a charset)", () => {
    const src = readFileSync(join(import.meta.dir, "../../src-tauri/src/browser/page_menu.js"), "utf8");
    expect(/^[\x00-\x7f]*$/.test(src)).toBe(true);
  });
});
