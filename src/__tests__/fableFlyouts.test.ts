// Fable pass, chunk C2 (Top Bar, Quick settings, flyouts, desktop tab, organiser): the bugs found stay fixed.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { thumbsWanted } from "../quicksettings/live";
import { maySwitchView } from "../surfaces/DesktopFolderSurface";
import { statsWanted } from "../surfaces/ControlCenterSurface";
import { escapeIsForWindow } from "../surfaces/OverviewSurface";
import { dndBlocks, keepWindowFor } from "../surfaces/NotificationOverlaySurface";

const read = (...p: string[]) => readFileSync(join(import.meta.dir, "..", ...p), "utf8");

describe("the desktop tab", () => {
  const src = read("surfaces", "DesktopFolderSurface.tsx");

  test("a view switch that ends after the drawer closed leaves the window alone", () => {
    expect(maySwitchView({ expanded: true, closing: false })).toBe(true);
    expect(maySwitchView({ expanded: true, closing: true })).toBe(false);
    expect(maySwitchView({ expanded: false, closing: false })).toBe(false);
    const sw = src.slice(src.indexOf("const switchMode"));
    expect(sw.indexOf("maySwitchView(")).toBeGreaterThan(-1);
    expect(sw.indexOf("maySwitchView(")).toBeLessThan(sw.indexOf("setNativeExpanded(true"));
  });

  test("a page that starts over tells Lens Core it is the tab again", () => {
    expect(src).toContain("void setNativeExpanded(false);");
  });

  test("a close lets the next view switch through", () => {
    const collapse = src.slice(src.indexOf("const collapse"), src.indexOf("const switchMode"));
    expect(collapse).toContain("switchingRef.current = false");
  });
});

describe("the organiser", () => {
  test("the preview after an undo is planned from the new desktop list", () => {
    const src = read("surfaces", "desktop", "OrganisePanel.tsx");
    expect(src).toContain("replanRef.current = u.restored > 0");
    const undo = src.slice(src.indexOf("replanRef.current = u.restored > 0") - 600, src.indexOf("replanRef.current = u.restored > 0"));
    expect(undo).not.toContain("setPlan(method ===");
  });
});

describe("Quick settings", () => {
  test("window thumbnails are asked for each time the flyout is shown", () => {
    expect(thumbsWanted(true, 2)).toBe(true);
    expect(thumbsWanted(false, 2)).toBe(false);
    expect(thumbsWanted(true, 0)).toBe(false);
    expect(read("quicksettings", "LiveRows.tsx")).toContain("}, [key, seen]);");
  });

  test("Night light says whether it is on", () => {
    expect(read("quicksettings", "LiveRows.tsx")).toContain('role="switch" aria-checked={enabled} aria-label="Night light"');
  });
});

describe("Settings", () => {
  const src = read("surfaces", "ControlCenterSurface.tsx");

  test("CPU, memory and apps are read only on their page, while it shows", () => {
    expect(statsWanted("tasks", false)).toBe(true);
    expect(statsWanted("tasks", true)).toBe(false);
    expect(statsWanted("appearance", false)).toBe(false);
    expect(src).toContain("statsWanted(");
  });

  test("no call is made for a status nothing shows", () => {
    expect(src).not.toContain("get_windhawk_status_cmd");
  });
});

describe("Overview", () => {
  test("Esc works when nothing in the window has focus", () => {
    expect(escapeIsForWindow("Escape", false)).toBe(true);
    expect(escapeIsForWindow("Escape", true)).toBe(false);
    expect(escapeIsForWindow("Enter", false)).toBe(false);
    expect(read("surfaces", "OverviewSurface.tsx")).toContain('window.addEventListener("keydown"');
  });
});

describe("notification toasts under Do not disturb", () => {
  test("a held-back notification does not hide a timer toast that is showing", () => {
    expect(dndBlocks(true, "message")).toBe(true);
    expect(dndBlocks(true, undefined)).toBe(true);
    expect(dndBlocks(true, "timer")).toBe(false);
    expect(dndBlocks(false, "message")).toBe(false);
    expect(keepWindowFor(1)).toBe(true);
    expect(keepWindowFor(0)).toBe(false);
  });
});

describe("small flyouts", () => {
  test("a failed copy says so once", () => {
    // oops() adds "Couldn't" itself: the toast read "Couldn't Couldn't copy that".
    for (const f of ["appMenu.ts"]) expect(read("menu", f)).not.toMatch(/oops\(\s*"Couldn/);
  });

  test("a hold to send stops when the note sheet closes", () => {
    expect(read("shelf", "NotePreview.tsx")).toContain("useEffect(() => holdEnd, []);");
  });

  test("Esc closes the desktop row's menu, then its flyout", () => {
    const src = read("deskrow", "DeskRow.tsx");
    const esc = src.slice(src.indexOf('e.key !== "Escape"'));
    expect(esc.indexOf("setMenu(null)")).toBeGreaterThan(-1);
    expect(esc.indexOf("setMenu(null)")).toBeLessThan(esc.indexOf("setOpen(null)"));
  });

  test("Top Bar actions that fail are written down", () => {
    const src = read("surfaces", "TopBarSurface.tsx");
    for (const cmd of ["open_quicksettings_tab_cmd", "switch_virtual_desktop_cmd"]) {
      const calls = src.split(`invoke("${cmd}"`).slice(1);
      expect(calls.length).toBeGreaterThan(0);
      for (const c of calls) expect(c.slice(0, 160)).toContain(".catch(");
    }
  });
});
