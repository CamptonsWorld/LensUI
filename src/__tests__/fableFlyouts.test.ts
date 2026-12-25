// Fable pass, chunk C2 (Top Bar, Quick settings, flyouts, desktop tab, organiser): the bugs found stay fixed.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { withManual } from "../hooks/useDnd";
import { thumbsWanted } from "../quicksettings/live";
import { dndBlocks, escapeIsForWindow, keepWindowFor, maySwitchView, statsWanted } from "../surfaces/surfaceRules";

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
    for (const asked of ["timer", "alarm", "told", "answer"]) expect(dndBlocks(true, asked)).toBe(false);
    expect(dndBlocks(false, "message")).toBe(false);
    expect(keepWindowFor(1)).toBe(true);
    expect(keepWindowFor(0)).toBe(false);
  });

  // Continuity audit C1: the bell, the Calendar pane and the toast window kept their own copy
  // ("lens_dnd" in localStorage) beside Lens Core's switch. Opening the bell pushed the stale copy
  // back (Do not disturb switched off by itself) and toasts stayed hidden after it was turned off.
  test("Lens Core is the only place Do not disturb lives", () => {
    const files = (readdirSync(join(import.meta.dir, ".."), { recursive: true }) as string[]).filter(
      (f) => /\.(ts|tsx)$/.test(f) && !f.includes("__tests__")
    );
    const copies = files.filter((f) => read(f).includes("lens_dnd") && !f.endsWith(join("hooks", "useDnd.ts")));
    expect(copies).toEqual([]);
    // The old copy is only ever removed, never read.
    const hook = read("hooks", "useDnd.ts");
    expect(hook).not.toMatch(/getItem\(OLD_KEY\)|setItem\(OLD_KEY/);
    for (const f of [["components", "NotificationCenterPane.tsx"], ["components", "CalendarClockPane.tsx"]]) {
      const src = read(...f);
      expect({ f, usesHook: src.includes("useDnd()"), setsItself: src.includes('"set_dnd_cmd"') }).toEqual({ f, usesHook: true, setsItself: false });
    }
    // The toast window asks Lens Core when a notification arrives.
    expect(read("surfaces", "NotificationOverlaySurface.tsx")).toContain('invoke<DndStatus>("get_dnd_status_cmd")');
    // The hook follows the change event and only writes when the person flips the switch.
    expect(hook).toContain('listen(DND_CHANGED, () => reload())');
    expect(hook.match(/"set_dnd_cmd"/g)?.length).toBe(1);
    expect(hook.slice(hook.indexOf("const set = useCallback"))).toContain('"set_dnd_cmd"');
  });

  test("a flipped switch shows at once the way Lens Core will report it", () => {
    const off = { active: false, manual: false, scheduled: false, fullscreen: false, reason: "", untilMin: null };
    expect(withManual(off, true)).toMatchObject({ manual: true, active: true, reason: "manual" });
    expect(withManual(null, true)).toMatchObject({ manual: true, active: true });
    expect(withManual({ ...off, manual: true, active: true, reason: "manual" }, false)).toMatchObject({ manual: false, active: false, reason: "" });
    // Quiet hours keep Lens quiet when the switch goes off.
    const quiet = { ...off, manual: true, active: true, scheduled: true, reason: "manual", untilMin: 420 };
    expect(withManual(quiet, false)).toMatchObject({ manual: false, active: true, reason: "schedule", untilMin: 420 });
    // A full-screen app only counts while the switch is off.
    expect(withManual({ ...off, fullscreen: true, active: true, reason: "fullscreen" }, true)).toMatchObject({ fullscreen: false, reason: "manual" });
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
