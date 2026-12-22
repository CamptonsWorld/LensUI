// Lens Mobile's phone page (src-tauri/src/mobile/page) against the PC's own rules
// (src-tauri/src/mobile/proto.rs): every button on the page asks for something the PC accepts.
// The click-through with a pretend PC is tools/parity/mobile/buttons.mjs.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lensBrowserIconSvg } from "../icons/lensApps";
import { THEME_PACKS } from "../themes/packs";

const root = join(import.meta.dir, "../..");
const page = (f: string) => readFileSync(join(root, "src-tauri/src/mobile/page", f), "utf8");
const proto = readFileSync(join(root, "src-tauri/src/mobile/proto.rs"), "utf8");
const html = page("index.html");
const attr = (name: string) => [...html.matchAll(new RegExp(`data-${name}="([^"]+)"`, "g"))].map((m) => m[1]);

describe("Lens Mobile page", () => {
  test("Lens buttons are actions the PC runs", () => {
    const allowed = /LENS_ACTIONS: \[&str; \d+\] = \[([^\]]+)\]/.exec(proto)![1].match(/"([a-z_]+)"/g)!.map((s) => s.slice(1, -1));
    for (const a of attr("lens")) expect(allowed).toContain(a);
  });

  test("keys and shortcuts are keys the PC knows", () => {
    const named = [...proto.matchAll(/^\s+"([a-z]+)" => VK_/gm)].map((m) => m[1]);
    const ok = (k: string) => named.includes(k) || /^[a-z0-9]$/.test(k) || /^f([1-9]|1[0-2])$/.test(k);
    for (const k of attr("key")) expect(ok(k)).toBe(true);
    for (const c of attr("combo")) {
      const parts = c.split("+");
      expect(ok(parts.pop()!)).toBe(true);
      for (const m of parts) expect(["ctrl", "alt", "shift", "win"]).toContain(m);
    }
  });

  test("media buttons and games are ones the PC plays", () => {
    for (const m of attr("media")) expect(proto).toContain(`"${m}" => "${m}"`);
    for (const g of attr("game")) expect(proto).toContain(`"${g}"`);
  });

  test("the phone's Lens Browser icon is the Dock's", () => {
    expect(page("lens-browser.svg")).toBe(lensBrowserIconSvg());
  });

  test("the themes the phone offers are Lens's built-in packs", () => {
    const sent = JSON.parse(readFileSync(join(root, "src-tauri/src/mobile/packs.json"), "utf8"));
    expect(sent).toEqual(THEME_PACKS.map((p) => ({ id: p.id, label: p.label, base: p.base ?? "#09090B", accent: p.accent, light: p.scheme === "light" })));
  });

  test("nothing in the gear lives in one mode only", () => {
    // Simple and Advanced are one sheet (DESIGN.md 4.3): Advanced only opens #sadv.
    expect(html.match(/id="sadv"/g)!.length).toBe(1);
    expect(html).toContain('data-mode="simple"');
    expect(page("mobile.js")).toContain('prefs.mode === "advanced" || moreOpen');
  });

  test("Lens's own app icons (URL-encoded SVG) are shown", () => {
    expect(page("mobile.js")).toContain("(;base64)?,");
  });
});
