// The right-click menu in Lens's own windows (docs/plans/context-menu.md, wave 2): the same rows
// as Lens Browser's menu where they fit an app, nothing where nothing fits, and surfaces with their
// own menus keep them.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { appMenu, APP_ROWS, placeAt } from "../menu/appMenuModel";

const ids = (m: ReturnType<typeof appMenu>) => (m ? [...m.groups.flat(), ...m.lens].map((r) => r.id) : null);
const src = (p: string) => readFileSync(join(import.meta.dir, "..", p), "utf8");

describe("what a right-click in a Lens window gets", () => {
  test("a field with a word selected: Undo, Redo, Cut, Copy, Paste, Select all, then Add to Shelf", () => {
    const m = appMenu({ selection: "teh", field: { password: false, readOnly: false, hasSelection: true } })!;
    expect(ids(m)).toEqual(["undo", "redo", "cut", "copy", "paste", "select_all", "shelf_add"]);
    expect(m.groups[1].map((r) => r.label)).toEqual(["Cut", "Copy", "Paste", "Select all"]);
    expect(m.lens[0].label).toBe("Add to Shelf");
  });
  test("an empty field: Cut and Copy greyed, no Lens section", () => {
    const m = appMenu({ selection: "", field: { password: false, readOnly: false, hasSelection: false } })!;
    expect(m.groups[1].find((r) => r.id === "cut")!.disabled).toBe(true);
    expect(m.lens).toEqual([]);
  });
  test("a password field: Paste and Select all, never the Shelf", () => {
    expect(ids(appMenu({ selection: "hunter2", field: { password: true, readOnly: false, hasSelection: true } }))).toEqual(["undo", "redo", "paste", "select_all"]);
  });
  test("selected text: Copy, Search the web, Add to Shelf", () => {
    expect(ids(appMenu({ selection: "Lens keeps your desktop calm", field: null }))).toEqual(["copy", "search_web", "shelf_add"]);
  });
  test("anywhere else nothing fits, so there is no menu (not WebView2's Back / Refresh / Print)", () => {
    expect(appMenu({ selection: "", field: null })).toBeNull();
  });
  test("no AI row and no browser-only row ever shows in a Lens window", () => {
    for (const f of [{ selection: "x", field: null }, { selection: "x", field: { password: false, readOnly: false, hasSelection: true } }]) {
      for (const id of ids(appMenu(f))!) expect([...APP_ROWS, "shelf_add"]).toContain(id);
    }
  });
  test("labels and order are the browser's (one catalogue: page_menu.js)", () => {
    const PM = (globalThis as any).LensPageMenu;
    const browser = PM.build(PM.read({ selection: "x" }), { ai: false }).groups[0].map((r: any) => r.label);
    expect(appMenu({ selection: "x", field: null })!.groups[0].map((r) => r.label)).toEqual(browser);
  });
});

describe("placement", () => {
  test("down-right of the pointer when it fits, flipped at the edges", () => {
    expect(placeAt(100, 100, 220, 300, 1000, 800)).toEqual({ left: 100, top: 100, fromLeft: true, fromTop: true });
    const p = placeAt(950, 750, 220, 300, 1000, 800);
    expect([p.left, p.top, p.fromLeft, p.fromTop]).toEqual([730, 450, false, false]);
  });
});

describe("wiring", () => {
  test("every window installs it, the dev server keeps WebView2's menu for Inspect", () => {
    const main = src("main.tsx");
    expect(main).toContain('installAppMenu({ nativeElsewhere: window.location.port === "1420" })');
  });
  test("it listens in the bubble phase and steps aside for a menu a surface already drew", () => {
    const m = src("menu/appMenu.ts");
    expect(m).toContain("if (e.defaultPrevented || e.shiftKey) return;");
    expect(m).not.toMatch(/addEventListener\("contextmenu",[^)]*,\s*true\)/);
  });
  test("the drawing loads only on the first right-click", () => {
    expect(src("menu/appMenu.ts")).toContain('import("./AppMenuView")');
    expect(src("main.tsx")).not.toContain("AppMenuView");
  });
  test("it wears the Dock's finish (.lens-ctx-menu) and the Lens mark at hero quality", () => {
    const v = src("menu/AppMenuView.tsx");
    expect(v).toContain('className="lens-ctx-menu lens-app-menu"');
    expect(v).toContain("<LensMark size={18} />");
  });
  test("Paste reads the clipboard through Lens, only when picked", () => {
    expect(src("menu/appMenu.ts")).toContain('invoke<string | null>("menu_clipboard_text")');
    expect(readFileSync(join(import.meta.dir, "../../src-tauri/src/lib.rs"), "utf8")).toContain("commands::browser_menu::menu_clipboard_text");
  });
});
