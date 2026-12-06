// The Lens orb at the top left, its Lens menu and the Dashboard's home (docs/plans/lens-menu.md).
import { describe, expect, test, beforeEach } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ARM_MS, clickStep, LENS_MENU, LENS_MENU_ITEMS, nextIndex, POWER_OF } from "../lensmenu/model";
import { countLine, homeApps } from "../dashboard/home";
import { FINISH_SURFACES } from "../shell/flyoutFinish";

const ROOT = join(import.meta.dir, "..", "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

describe("Lens menu: what it holds", () => {
  test("About first, power last, and every id once", () => {
    expect(LENS_MENU[0][0].id).toBe("about");
    expect(LENS_MENU_ITEMS.map((i) => i.id)).toEqual(["about", "settings", "store", "ask", "forcequit", "sleep", "restart", "shutdown", "lock", "signout"]);
    expect(new Set(LENS_MENU_ITEMS.map((i) => i.id)).size).toBe(LENS_MENU_ITEMS.length);
  });
  test("restart, shut down and sign out need a second click; sleep and lock don't", () => {
    const by = Object.fromEntries(LENS_MENU_ITEMS.map((i) => [i.id, i]));
    for (const id of ["restart", "shutdown", "signout"] as const) {
      expect(clickStep(by[id], null)).toBe("arm");
      expect(clickStep(by[id], id)).toBe("run");
      expect(clickStep(by[id], "restart" === id ? "shutdown" : "restart")).toBe("arm");
    }
    for (const id of ["sleep", "lock", "about", "settings"] as const) expect(clickStep(by[id], null)).toBe("run");
    expect(ARM_MS).toBe(4000);
  });
  test("power rows map to power_action_cmd's own words", () => {
    expect(POWER_OF).toEqual({ sleep: "sleep", restart: "restart", shutdown: "shutdown", lock: "lock", signout: "signout" });
  });
  test("rows that open a window end in an ellipsis", () => {
    for (const i of LENS_MENU_ITEMS) expect(i.label.endsWith("…")).toBe(!!(i.opens || i.confirm));
  });
  test("arrow keys wrap", () => {
    expect(nextIndex(-1, "ArrowDown", 5)).toBe(0);
    expect(nextIndex(4, "ArrowDown", 5)).toBe(0);
    expect(nextIndex(0, "ArrowUp", 5)).toBe(4);
    expect(nextIndex(2, "End", 5)).toBe(4);
    expect(nextIndex(2, "Home", 5)).toBe(0);
  });
});

describe("Dashboard home", () => {
  const lens = [
    { id: "notes", short: "Notes" },
    { id: "timer", short: "Timer" },
  ];
  test("Lens's own apps first, then store apps on this PC by name", () => {
    const apps = homeApps(lens, [{ id: "z", name: "Zed" }, { id: "a", name: "Audacity" }, { id: "x", name: "Not here" }], { z: { version: "1" }, a: { version: "2" } });
    expect(apps.map((a) => a.key)).toEqual(["lens:notes", "lens:timer", "store:a", "store:z"]);
  });
  test("counts", () => {
    expect(countLine(0, "widget", "widgets")).toBe("");
    expect(countLine(1, "widget", "widgets")).toBe("1 widget");
    expect(countLine(3, "widget", "widgets")).toBe("3 widgets");
  });
});

describe("Store link", () => {
  const mem = new Map<string, string>();
  beforeEach(() => {
    mem.clear();
    (globalThis as any).localStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    };
  });
  test("a pending request is taken once, and only while fresh", async () => {
    const { PENDING_KEY, PENDING_MS, takePendingStore } = await import("../shell/openStore");
    mem.set(PENDING_KEY, JSON.stringify({ section: "apps", at: 1000 }));
    expect(takePendingStore(1000 + PENDING_MS)).toBe("apps");
    expect(takePendingStore(1000)).toBeNull();
    mem.set(PENDING_KEY, JSON.stringify({ section: "plugins", at: 1000 }));
    expect(takePendingStore(1001 + PENDING_MS)).toBeNull();
  });
});

describe("Wiring", () => {
  test("the orb is the first thing on the Top Bar; the right side has no orb or Dashboard button", () => {
    const bar = read("src/surfaces/TopBarSurface.tsx");
    const left = bar.indexOf('className="topbar-left"');
    expect(bar.indexOf("<LensOrbButton")).toBeGreaterThan(left);
    expect(bar.indexOf("<LensOrbButton")).toBeLessThan(bar.indexOf("Open Launcher"));
    expect(bar).not.toContain("<LensMagicButton />");
    expect(bar).not.toContain("<TopBarDashboardButton");
  });
  test("click opens Lens Browser (Home when picked), right-click the Lens menu", () => {
    const orb = read("src/topbar/LensOrbButton.tsx");
    expect(orb).toContain('invoke("browser_orb_toggle", { orbX: p?.x ?? null, orbY: p?.y ?? null })');
    expect(orb).toContain('invoke("toggle_dashboard")');
    expect(orb).toContain("onClick={() => void orbClick(opensHome, ref.current)}");
    expect(orb).toContain("onContextMenu");
    expect(orb).toContain('invoke("toggle_lens_menu", { anchorX })');
  });
  test("the menu window is declared, allowed, registered and wears the Dock's finish", () => {
    const conf = JSON.parse(read("src-tauri/tauri.conf.json"));
    const w = conf.app.windows.find((x: { label: string }) => x.label === "lensmenu");
    expect(w).toBeTruthy();
    expect(w.create).toBe(false);
    expect(w.transparent).toBe(true);
    expect(JSON.parse(read("src-tauri/capabilities/default.json")).windows).toContain("lensmenu");
    expect(read("src/main.tsx")).toContain('lensmenu: lazy(() => import("./lensmenu/LensMenu")');
    expect(read("src-tauri/src/lib.rs")).toContain("commands::lens_menu::toggle_lens_menu");
    expect(FINISH_SURFACES.has("lensmenu")).toBe(true);
    expect(read("src/lensmenu/LensMenu.tsx")).toContain('className="lens-ctx-menu lnm"');
  });
  test("the Dashboard always opens; the Magic lanes stay behind their flag", () => {
    const rs = read("src-tauri/src/commands/dashboard.rs");
    expect(rs).not.toContain("open refused");
    expect(read("src/dashboard/DashboardWindow.tsx")).toContain("const lanes = flags.dashboard ? (");
  });
  test("the Lens menu's store row still opens Lens Browser on the store", () => {
    expect(read("src/shell/openStore.ts")).toContain("emit(STORE_EVENT, { section })");
  });
});
