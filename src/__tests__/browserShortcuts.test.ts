// Every Chrome keyboard shortcut Lens Browser honours, and who answers it (Campton, 2026-12-07:
// "make sure same F-keys work in lens browser like chrome").
//
// Three places answer a key:
//   frame   the browser's own window has focus: BrowserSurface's keydown handler + `combo`.
//   page    a page (or a frame inside it) has focus: src-tauri/src/browser/keys.rs catches the key
//           before the page (WebView2 AcceleratorKeyPressed) and the frame runs it; the page
//           agent's LENS_KEYS is the fallback for runtimes without that event.
//           Keys web apps use for themselves (PAGE_FIRST_COMBOS) reach the page first, as in
//           Chrome, and Lens runs them when the page didn't.
//   engine  WebView2 does it itself, as Chrome does (Back, Forward, Print, Save as).
// This test reads those sources, so a shortcut can't quietly drop out of one of them.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { COMMANDS } from "../browser/commands";

const root = join(import.meta.dir, "../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const surface = read("src/browser/BrowserSurface.tsx");
const keysRs = read("src-tauri/src/browser/keys.rs");
const agent = read("src-tauri/src/browser/page_agent.js");

/** Quoted names inside a Rust `pub const NAME: &[&str] = &[ ... ];`. */
function rustList(name: string): Set<string> {
  const m = new RegExp(`pub const ${name}: &\\[&str\\] = &\\[([\\s\\S]*?)\\];`).exec(keysRs);
  expect(m).not.toBeNull();
  return new Set([...m![1].matchAll(/"([^"]+)"/g)].map((x) => x[1]));
}
const FRAME = rustList("FRAME_COMBOS");
const PAGE_FIRST = rustList("PAGE_FIRST_COMBOS");
const DEVTOOLS = rustList("DEVTOOLS_COMBOS");
const ENGINE = rustList("ENGINE_COMBOS");
const comboCases = new Set([...surface.matchAll(/case "([^"]+)":/g)].map((x) => x[1]));
const agentList = (name: string) => {
  const from = agent.indexOf(`const ${name} = {`);
  return new Set([...agent.slice(from, agent.indexOf("};", from)).matchAll(/"([a-z0-9+=/\-]+)": 1/g)].map((x) => x[1]));
};
const lensKeys = agentList("LENS_KEYS");
const agentPageFirst = agentList("PAGE_FIRST");
const listed = new Set(COMMANDS.flatMap((c) => c.keys ?? []).map((k) => k.toLowerCase()));

type Who = "lens" | "devtools" | "engine";
/** Chrome's shortcut → how Lens names it, who answers it in a page, how the shortcuts list writes it. */
const CHROME: [string, string, Who, string | null][] = [
  // F-keys
  ["F3", "f3", "lens", "f3"],
  ["Shift+F3", "shift+f3", "lens", "shift+f3"],
  ["F5", "f5", "lens", "f5"],
  ["Ctrl+F5", "ctrl+f5", "lens", "ctrl+f5"],
  ["F6", "f6", "lens", "f6"],
  ["F11", "f11", "lens", "f11"],
  ["F12", "f12", "devtools", "f12"],
  // Reload, address bar, home
  ["Ctrl+R", "ctrl+r", "lens", "ctrl+r"],
  ["Ctrl+Shift+R", "ctrl+shift+r", "lens", "ctrl+shift+r"],
  ["Ctrl+L", "ctrl+l", "lens", "ctrl+l"],
  ["Alt+D", "alt+d", "lens", "alt+d"],
  ["Alt+Home", "alt+home", "lens", "alt+home"],
  // Tabs and windows
  ["Ctrl+T", "ctrl+t", "lens", "ctrl+t"],
  ["Ctrl+N", "ctrl+n", "lens", "ctrl+n"],
  ["Ctrl+W", "ctrl+w", "lens", "ctrl+w"],
  ["Ctrl+Shift+T", "ctrl+shift+t", "lens", "ctrl+shift+t"],
  ["Ctrl+Shift+W", "ctrl+shift+w", "lens", "ctrl+shift+w"],
  ["Ctrl+Tab", "ctrl+tab", "lens", "ctrl+tab"],
  ["Ctrl+Shift+Tab", "ctrl+shift+tab", "lens", "ctrl+shift+tab"],
  ["Ctrl+PgDn", "ctrl+pagedown", "lens", "ctrl+pgdn"],
  ["Ctrl+PgUp", "ctrl+pageup", "lens", "ctrl+pgup"],
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`Ctrl+${n}`, `ctrl+${n}`, "lens", null] as [string, string, Who, null]),
  ["Ctrl+9", "ctrl+9", "lens", "ctrl+9"],
  // Find
  ["Ctrl+F", "ctrl+f", "lens", "ctrl+f"],
  ["Ctrl+G", "ctrl+g", "lens", "ctrl+g"],
  ["Ctrl+Shift+G", "ctrl+shift+g", "lens", "ctrl+shift+g"],
  // Zoom
  ["Ctrl+Plus", "ctrl+=", "lens", "ctrl+="],
  ["Ctrl+Minus", "ctrl+-", "lens", "ctrl+-"],
  ["Ctrl+0", "ctrl+0", "lens", "ctrl+0"],
  // Lists and data
  ["Ctrl+H", "ctrl+h", "lens", "ctrl+h"],
  ["Ctrl+J", "ctrl+j", "lens", "ctrl+j"],
  ["Ctrl+D", "ctrl+d", "lens", "ctrl+d"],
  ["Ctrl+Shift+O", "ctrl+shift+o", "lens", "ctrl+shift+o"],
  ["Ctrl+Shift+Delete", "ctrl+shift+delete", "lens", "ctrl+shift+delete"],
  // Developer tools
  ["Ctrl+Shift+I", "ctrl+shift+i", "devtools", "ctrl+shift+i"],
  ["Ctrl+Shift+J", "ctrl+shift+j", "devtools", null],
  ["Ctrl+Shift+C", "ctrl+shift+c", "devtools", null],
  // The engine's own, as in Chrome
  ["Alt+Left", "alt+left", "engine", "alt+left"],
  ["Alt+Right", "alt+right", "engine", "alt+right"],
  ["Ctrl+P", "ctrl+p", "engine", "ctrl+p"],
];

describe("Chrome's shortcuts in Lens Browser", () => {
  for (const [chrome, name, who, list] of CHROME) {
    test(`${chrome}`, () => {
      if (who === "lens") {
        expect(FRAME.has(name) || PAGE_FIRST.has(name)).toBe(true); // caught in a page before it, or after it left the key alone
        expect(comboCases.has(name) || /^ctrl\+[1-9]$/.test(name)).toBe(true); // the frame runs it
      } else if (who === "devtools") {
        expect(DEVTOOLS.has(name) || PAGE_FIRST.has(name)).toBe(true);
        expect(comboCases.has(name)).toBe(true); // also from the frame
      } else {
        expect(ENGINE.has(name)).toBe(true);
        expect(FRAME.has(name) || PAGE_FIRST.has(name)).toBe(false);
      }
      if (list) expect(listed.has(list)).toBe(true); // in the shortcuts list (Ctrl+/)
    });
  }

  test("the page agent's fallback forwards every Ctrl shortcut Lens takes", () => {
    // F-keys and Alt keys ride PLAIN_KEYS / ALT_KEYS / the F3 branch; Ctrl ones ride LENS_KEYS.
    // Ctrl+R and Ctrl+F5 are left to the engine there, which reloads on its own.
    const missing = [...FRAME, ...DEVTOOLS].filter((k) => k.startsWith("ctrl+") && k !== "ctrl+r" && k !== "ctrl+f5" && !lensKeys.has(k));
    expect(missing).toEqual([]);
    for (const k of ["F6: \"f6\"", "F11: \"f11\"", "F12: \"f12\"", "home: \"alt+home\"", "d: \"alt+d\""]) expect(agent).toContain(k);
  });

  test("web apps get their own keys first, and the browser's never leave it", () => {
    expect([...agentPageFirst].sort()).toEqual([...PAGE_FIRST].sort());
    for (const k of PAGE_FIRST) expect(FRAME.has(k) || DEVTOOLS.has(k) || lensKeys.has(k)).toBe(false);
    for (const k of ["ctrl+k", "ctrl+d", "ctrl+h", "ctrl+f", "ctrl+shift+c"]) expect(PAGE_FIRST.has(k)).toBe(true);
    for (const k of ["ctrl+t", "ctrl+w", "ctrl+l", "ctrl+tab", "ctrl+="]) expect(FRAME.has(k)).toBe(true);
    for (const k of PAGE_FIRST) expect(comboCases.has(k)).toBe(true);
  });

  test("nothing Lens takes is also left to the engine", () => {
    for (const k of ENGINE) expect(FRAME.has(k) || DEVTOOLS.has(k)).toBe(false);
  });

  test("F7 (caret browsing) is not claimed: WebView2 has no caret browsing", () => {
    expect(FRAME.has("f7") || DEVTOOLS.has("f7")).toBe(false);
  });
});
