// Downloads the way Chrome does them (docs/plans/browser-downloads.md).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Download } from "../browser/api";
import { ago, amount, buttonLook, byDay, bytes, canRetry, fraction, justIn, mayAutoOpen, nextChange, pageLine, recent, sourceOf, statusLine, timeLeft } from "../browser/downloadModel";
import { EMPTY_LENS_TABS, frontOf, lensTabTitle, openLensTab } from "../browser/lensTabModel";

const MB = 1024 * 1024;
const NOW = new Date(2026, 11, 23, 15, 0).getTime();
const d = (over: Partial<Download>): Download => ({ id: 1, url: "https://a.test/file.zip", path: "C:\\dl\\file.zip", state: "done", startedMs: NOW - 5000, ...over });
const run = (over: Partial<Download> = {}) => d({ state: "downloading", received: 10 * MB, total: 40 * MB, speed: 2 * MB, pausable: true, ...over });
const src = (f: string) => readFileSync(join(import.meta.dir, "../..", f), "utf8");

describe("what a row says", () => {
  test("sizes read like Chrome's", () => {
    expect(bytes(512)).toBe("512 B");
    expect(bytes(1.25 * MB)).toBe("1.3 MB");
    expect(bytes(640 * MB)).toBe("640 MB");
    expect(amount(run())).toBe("10.0/40.0 MB");
    expect(amount(run({ total: null }))).toBe("10.0 MB");
    expect(amount(run({ received: 0, total: null }))).toBe("");
  });
  test("time left, in the largest unit that fits", () => {
    expect(timeLeft(run())).toBe("15 secs left");
    expect(timeLeft(run({ speed: 40 * MB }))).toBe("1 sec left");
    expect(timeLeft(run({ speed: 0.25 * MB }))).toBe("2 mins left");
    expect(timeLeft(run({ total: 40_000 * MB }))).toBe("6 hours left");
    expect(timeLeft(run({ speed: null }))).toBeNull();
    expect(timeLeft(run({ total: null }))).toBeNull();
  });
  test("each state in a few words", () => {
    expect(statusLine(run(), NOW)).toBe("10.0/40.0 MB • 15 secs left");
    expect(statusLine(run({ paused: true }), NOW)).toBe("10.0/40.0 MB • Paused");
    expect(statusLine(run({ openWhenDone: true }), NOW)).toBe("10.0/40.0 MB • Opens when done");
    expect(statusLine(run({ received: 0, total: null }), NOW)).toBe("Starting…");
    expect(statusLine(run({ received: 0, total: null, progress: 0.42 }), NOW)).toBe("42 %");
    expect(statusLine(d({ received: 2 * MB, endedMs: NOW - 3000 }), NOW)).toBe("2.0 MB • Done");
    expect(statusLine(d({ received: 2 * MB, endedMs: NOW - 5 * 60_000 }), NOW)).toBe("2.0 MB • 5 minutes ago");
    expect(statusLine(d({}), NOW, true)).toBe("Moved or deleted");
    expect(statusLine(d({ state: "failed", canceled: true }), NOW)).toBe("Cancelled");
    expect(statusLine(d({ state: "failed", error: "Not enough disk space" }), NOW)).toBe("Not enough disk space");
    expect(statusLine(d({ state: "failed" }), NOW)).toBe("Didn't finish");
    expect(pageLine(run(), NOW)).toBe("2.0 MB/s • 10.0 MB of 40.0 MB • 15 secs left");
    expect(ago(NOW - 3600_000, NOW)).toBe("1 hour ago");
  });
});

describe("the button", () => {
  test("a ring over everything that runs, a number from two", () => {
    expect(buttonLook([run()], NOW, 0)).toEqual({ show: true, active: true, ring: 0.25, count: 1 });
    const two = buttonLook([run(), run({ id: 2, received: 30 * MB })], NOW, 0);
    expect(two.ring).toBe(0.5);
    expect(two.count).toBe(2);
    expect(buttonLook([run({ total: null })], NOW, 0).ring).toBeNull();
    expect(buttonLook([run({ paused: true })], NOW, 0).active).toBe(false);
  });
  test("accent for a minute or until pressed, gone after an hour", () => {
    const at = (ms: number) => [d({ endedMs: NOW - ms })];
    expect(buttonLook(at(30_000), NOW, 0)).toEqual({ show: true, active: true, count: 0 });
    expect(buttonLook(at(30_000), NOW, NOW - 1000).active).toBe(false);
    expect(buttonLook(at(61_000), NOW, 0)).toEqual({ show: true, active: false, count: 0 });
    expect(buttonLook(at(61 * 60_000), NOW, 0).show).toBe(false);
    expect(buttonLook([], NOW, 0).show).toBe(false);
    // A list from before this version has no end times: it doesn't bring the button back.
    expect(buttonLook([d({})], NOW, 0).show).toBe(false);
    expect(nextChange(at(30_000), NOW)).toBe(30_020);
    expect(nextChange(at(2 * 60_000), NOW)).toBe(58 * 60_000 + 20);
    expect(nextChange(at(90 * 60_000), NOW)).toBeNull();
  });
});

describe("the pop-out that comes by itself", () => {
  test("only once everything is in", () => {
    expect(justIn([run()], [d({})])).toEqual([1]);
    expect(justIn([run(), run({ id: 2 })], [d({}), run({ id: 2 })])).toEqual([]);
    expect(justIn([run(), run({ id: 2, paused: true })], [d({}), run({ id: 2, paused: true })])).toEqual([1]);
    expect(justIn([], [d({})])).toEqual([1]);
    expect(justIn([run()], [run({ received: 20 * MB })])).toEqual([]);
  });
  test("a failure shows; what you cancelled doesn't", () => {
    expect(justIn([run()], [d({ state: "failed", error: "x" })])).toEqual([1]);
    expect(justIn([run()], [d({ state: "failed", canceled: true })])).toEqual([]);
    expect(justIn([d({ state: "failed" })], [d({ state: "failed" })])).toEqual([]);
  });
});

describe("lists", () => {
  test("the pop-out has the last day, the page has it all by day", () => {
    const list = [d({ id: 1, startedMs: NOW - 26 * 3600_000 }), d({ id: 2 }), run({ id: 3, startedMs: NOW - 48 * 3600_000 })];
    expect(recent(list, NOW).map((x) => x.id)).toEqual([2, 3]);
    const days = byDay(list, NOW);
    expect(days.map((g) => g.label).slice(0, 2)).toEqual(["Today", "Yesterday"]);
    expect(days.length).toBe(3);
    expect(byDay(list, NOW, "FILE").length).toBe(3);
    expect(byDay(list, NOW, "nothing")).toEqual([]);
  });
  test("retry needs an address that can be asked again", () => {
    expect(canRetry(d({ state: "failed" }))).toBe(true);
    expect(canRetry(d({ state: "failed", url: "blob:https://a.test/1" }))).toBe(false);
    expect(canRetry(d({ state: "failed", url: "blob:https://a.test/1", resumable: true }))).toBe(true);
    expect(canRetry(d({}))).toBe(false);
    expect(sourceOf(d({ url: "blob:https://a.test/1" }))).toBe("a.test");
    expect(sourceOf(d({ url: "C:\\dl\\x.txt" }))).toBe("");
  });
  test("nothing that runs is offered to open by itself", () => {
    for (const n of ["a.exe", "a.msi", "a.js", "a.lnk", "a.docm", "noext"]) expect(mayAutoOpen(d({ path: `C:\\dl\\${n}` }))).toBe(false);
    for (const n of ["a.pdf", "a.png", "a.zip"]) expect(mayAutoOpen(d({ path: `C:\\dl\\${n}` }))).toBe(true);
    // Whatever the frame offers, Lens's own list has the last word: every kind here is in it too.
    const rust = src("src-tauri/src/browser/downloads.rs");
    const front = src("src/browser/downloadModel.ts").match(/const RUNS = \/\^\(\|([^)]*)\)\$\//)![1];
    for (const e of front.replace("html?", "htm|html").split("|")) expect(rust).toContain(`"${e}"`);
  });
  test("fraction falls back to a video's own progress", () => {
    expect(fraction(run())).toBe(0.25);
    expect(fraction(run({ total: null, progress: 0.4 }))).toBe(0.4);
    expect(fraction(run({ total: null }))).toBeNull();
  });
});

describe("wiring", () => {
  test("Ctrl+J opens the Downloads page as one tab", () => {
    expect(src("src/browser/BrowserSurface.tsx")).toMatch(/case "ctrl\+j":[\s\S]{0,160}openDownloads\(\)/);
    let st = openLensTab(EMPTY_LENS_TABS, "downloads", "all", "work", 1);
    st = openLensTab(st, "downloads", "all", "work", 2);
    expect(st.tabs.length).toBe(1);
    expect(lensTabTitle(frontOf(st, "work")!, [])).toBe("Downloads");
  });
  test("the pop-out shows through a live page instead of hiding it", () => {
    const surface = src("src/browser/BrowserSurface.tsx");
    const overlay = surface.match(/const overlay = [^\n]*/)![0];
    expect(overlay).not.toContain("dlOpen");
    expect(src("src/browser/Downloads.tsx")).toContain("useHole(ref, kit.live && !!at");
  });
  test("a row has no hover tip over the pop-out, and Try again keeps it open", () => {
    const ui = src("src/browser/Downloads.tsx");
    expect(ui).toMatch(/className="lb-dn-main"\s+data-no-tip/);
    expect(ui).toContain("Date.now() - retriedAt < RETRY_MS");
    expect(src("src-tauri/capabilities/browser.json")).toContain("core:webview:allow-set-webview-focus");
  });
  test("a button with a tip shows one, not two", () => {
    expect(src("src/browser/bolder.css")).toMatch(/\.lb-root \[data-tip\]:hover::after,\s*\.lb-root \[data-tip\]:focus-visible::after \{ content: none; \}/);
  });
  test("full screen holds the pop-out until you leave it", () => {
    expect(src("src/browser/BrowserSurface.tsx")).toContain("on ? dlHeld.current.push(...done) : show(done)");
  });
});
