// Lens setup (docs/SETUP.md): when it opens, and that Skip and Finish write only what they say.
import { presetById } from "../studio/backdrop/engine/presets";
import { describe, expect, it, test } from "bun:test";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  applyChoices,
  compareVersions,
  describeChoices,
  describeWindows,
  EXTRAS,
  STORE_PIN,
  extrasFor,
  startingExtras,
  looksFor,
  markSeen,
  NO_CHOICES,
  setupReason,
  skipped,
  suggestFromDesktop,
  isLightLook,
  DEFAULT_DARK_LOOK,
  DEFAULT_LIGHT_LOOK,
  whatsNewSince,
  pagesFor,
  FULL_FIRST_RUN,
  WALLPAPER_CHOICES,
  withWallpaperScene,
  whatsNewView,
  highlightKind,
  quickSum,
  type SetupStatus,
} from "../setup/flow";
import { sceneById } from "../playground/registry";
import { applyThemePack, packById } from "../themes/packs";
import { FEATURED_LOOKS } from "../themes/featured";
import { sampleConfig } from "./fixtures";
import { parseChangelog, render } from "../../tools/setup/whats-new.mjs";

const status = (s: Partial<SetupStatus>): SetupStatus => ({ version: "0.3.0", seenVersion: "", onboardingCompleted: false, forced: false, ...s });

/** Every leaf path whose value differs between two configs. */
function changedPaths(a: unknown, b: unknown, prefix = ""): string[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)]);
    return [...keys].flatMap((k) => changedPaths((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], prefix ? `${prefix}.${k}` : k));
  }
  return [prefix];
}

describe("when setup opens", () => {
  test("first launch, a new version, or the launcher asking; never otherwise", () => {
    expect(setupReason(status({}))).toBe("first");
    expect(setupReason(status({ onboardingCompleted: true, seenVersion: "0.3.0" }))).toBeNull();
    expect(setupReason(status({ onboardingCompleted: true, seenVersion: "0.2.0" }))).toBe("update");
    expect(setupReason(status({ onboardingCompleted: true, seenVersion: "" }))).toBe("update");
    expect(setupReason(status({ onboardingCompleted: true, seenVersion: "0.3.0", forced: true }))).toBe("forced");
    expect(setupReason(null)).toBeNull();
  });

  test("versions compare numerically", () => {
    expect(compareVersions("0.10.0", "0.9.2")).toBe(1);
    expect(compareVersions("0.3.0", "0.3.0")).toBe(0);
    expect(compareVersions("", "0.1.0")).toBe(-1);
  });
});

describe("Skip and Finish", () => {
  test("skipping after an update, and finishing with no choices, change only the seen markers", () => {
    const fresh = { ...sampleConfig(), onboardingCompleted: false, setupSeenVersion: "" };
    const out = applyChoices(fresh, NO_CHOICES, "0.3.0");
    expect(changedPaths(fresh, out).sort()).toEqual(["onboardingCompleted", "settingsMode", "setupSeenVersion"]);
    expect(markSeen(fresh, "0.3.0")).toEqual(out);
    const old = { ...sampleConfig(), onboardingCompleted: true, setupSeenVersion: "0.2.0" };
    expect(changedPaths(old, skipped(old, "0.3.0"))).toEqual(["setupSeenVersion"]);
  });

  test("skipping a first setup leaves other apps' windows to Windows", () => {
    const fresh = { ...sampleConfig(), onboardingCompleted: false, setupSeenVersion: "" };
    expect(fresh.windowControls.enabled).toBe(true);
    const out = skipped(fresh, "0.3.0");
    expect(out.onboardingCompleted).toBe(true);
    expect(changedPaths(fresh, out).sort()).toEqual(["onboardingCompleted", "settingsMode", "setupSeenVersion", "windowControls.enabled", "windowControls.frameStyle"]);
    expect(out.windowControls).toMatchObject({ enabled: false, frameStyle: "windows" });
    // Rust takes that frame style for hands off (win_dwm_engine.rs, "windows_own_frames…").
    expect(readFileSync(join(import.meta.dir, "../../src-tauri/src/commands/theme.rs"), "utf8")).toContain('"windows" => win_dwm_engine::Frames::Windows');
    expect(describeWindows(out, NO_CHOICES)).toEqual([]);
  });

  test("Skip keeps what was picked in Settings already, and nothing a theme brought", () => {
    // Settings can be open while the first setup isn't done (setup closed, then the next start).
    const fresh = { ...sampleConfig(), onboardingCompleted: false, setupSeenVersion: "" };
    const after = (config: typeof fresh) => {
      const { enabled, frameStyle, style, order } = skipped(config, "0.3.0").windowControls;
      return { enabled, frameStyle, style, order };
    };
    const own = (windowControls: Partial<typeof fresh.windowControls>) => ({ ...fresh, windowControls: { ...fresh.windowControls, ...windowControls } });
    expect(after(own({ order: "red-yellow-green" }))).toMatchObject({ enabled: true, order: "red-yellow-green", frameStyle: "windows" });
    expect(after(own({ frameStyle: "neon" }))).toMatchObject({ enabled: false, frameStyle: "neon" });
    expect(after(own({ enabled: false }))).toMatchObject({ enabled: false, frameStyle: "windows" });
    for (const id of ["hyprland-neon", "alabaster-daylight", "obsidian"]) expect(after(applyThemePack(fresh, id))).toMatchObject({ enabled: false, frameStyle: "windows" });
  });

  test("the Done page of a first setup says what other apps' windows get without a pick", () => {
    const fresh = { ...sampleConfig(), onboardingCompleted: false, setupSeenVersion: "" };
    const lines = (choices: typeof NO_CHOICES) => describeWindows(applyChoices(fresh, choices, "0.3.0"), choices);
    expect(lines(NO_CHOICES)).toEqual([expect.stringMatching(/^Window buttons on your other apps: /), "Window frames on your other apps: Lens's colours"]);
    // A pick has a line of its own already (describeChoices).
    expect(lines({ extras: {}, windowButtons: "ryg" })).toEqual(["Window frames on your other apps: Lens's colours"]);
    expect(lines({ extras: {}, windowButtons: "native" })).toEqual(["Window frames on your other apps: Lens's colours"]);
    // Windows 10 can only make a title bar dark or light.
    const ten = describeWindows(applyChoices(fresh, NO_CHOICES, "0.3.0"), NO_CHOICES, false);
    expect(ten.at(-1)).toBe("Title bars on your other apps: dark or light, like your theme");
    expect(ten.join()).not.toContain("colours");
  });

  test("a first setup leaves Settings on Simple unless the person picked a mode", () => {
    const fresh = { ...sampleConfig(), onboardingCompleted: false, setupSeenVersion: "", settingsMode: "" as const };
    expect(markSeen(fresh, "0.7.3").settingsMode).toBe("simple");
    expect(applyChoices(fresh, NO_CHOICES, "0.7.3").settingsMode).toBe("simple");
    expect(markSeen({ ...fresh, settingsMode: "advanced" }, "0.7.3").settingsMode).toBe("advanced");
    // Someone set up before Simple existed keeps what they knew ("What's new" on an update).
    const old = { ...fresh, onboardingCompleted: true, setupSeenVersion: "0.6.0" };
    expect(markSeen(old, "0.7.3").settingsMode).toBe("");
  });

  test("the setup's defaults are the floating Dock: skipping never changes the Dock", () => {
    const base = sampleConfig();
    expect(applyChoices(base, NO_CHOICES, "0.3.0").dock).toEqual(base.dock);
  });

  test("Finish writes only the picked keys", () => {
    const base = sampleConfig();
    const out = applyChoices(base, { extras: { runOnStartup: true }, dockEdge: "left" }, "0.3.0");
    expect(out.func.runOnStartup).toBe(true);
    expect(out.dock.position).toBe("left");
    for (const p of changedPaths(base, out)) expect(["dock.position", "func.runOnStartup", "onboardingCompleted", "settingsMode", "setupSeenVersion"]).toContain(p);
  });

  test("a look never changes the Dock unless a Dock was picked", () => {
    const base = sampleConfig();
    const look = FEATURED_LOOKS.find((l) => l.dock.style !== base.dock.style)!;
    const out = applyChoices(base, { extras: {}, look: look.id }, "0.3.0");
    expect(out.theme.preset).toBe(look.id);
    expect(out.dock.style).toBe(base.dock.style);
    const picked = applyChoices(base, { extras: {}, look: look.id, dockStyle: "taskbar" }, "0.3.0");
    expect(picked.dock.style).toBe("taskbar");
  });

  test("Day & night sets a schedule with one light and one dark look", () => {
    const out = applyChoices(sampleConfig(), { extras: {}, look: "catppuccin-mocha", scheme: "auto" }, "0.3.0");
    expect(out.themeSchedule?.enabled).toBe(true);
    expect(out.themeSchedule?.nightPack).toBe("catppuccin-mocha");
    expect(out.themeSchedule?.dayPack).toBe("alabaster-daylight");
  });

  test("an accent choice sets custom or Windows accent", () => {
    expect(applyChoices(sampleConfig(), { extras: {}, accent: "#22c55e" }, "1").theme).toMatchObject({ accentMode: "custom", customAccent: "#22c55e" });
    expect(applyChoices(sampleConfig(), { extras: {}, accent: "windows" }, "1").theme.accentMode).toBe("windows");
  });
});

describe("Apps page", () => {
  const timer = { id: "lens-app-timer", name: "Lens Timer", path: "lens-app:timer", iconHint: null };
  const notes = { id: "lens-app-notes", name: "Lens Notes", path: "lens-app:notes", iconHint: null };

  test("ticked Lens apps are added to the Dock, after the ones already pinned, and only once", () => {
    const base = sampleConfig();
    const before = base.dock.pinnedApps ?? [];
    const out = applyChoices(base, { extras: {}, pins: [timer, notes, timer] }, "1");
    expect(out.dock.pinnedApps).toEqual([...before, timer, notes]);
    expect(changedPaths(base, out).filter((p) => !["onboardingCompleted", "settingsMode", "setupSeenVersion"].includes(p))).toEqual(["dock.pinnedApps"]);
  });

  test("an app that is already pinned is not pinned twice", () => {
    const base = { ...sampleConfig(), dock: { ...sampleConfig().dock, pinnedApps: [timer] } };
    expect(applyChoices(base, { extras: {}, pins: [timer] }, "1").dock.pinnedApps).toEqual([timer]);
  });

  test("Lens Apps goes on the Dock once, and widgets follow the switch", () => {
    const base = sampleConfig();
    const out = applyChoices(base, { extras: {}, pinStore: true, widgets: true }, "1");
    expect(out.dock.pinnedApps.filter((p) => p.path === STORE_PIN.path)).toHaveLength(1);
    expect(out.magicWaves?.desktopWidgets).toBe(true);
    expect(applyChoices(out, { extras: {}, pinStore: true }, "1").dock.pinnedApps.filter((p) => p.path === STORE_PIN.path)).toHaveLength(1);
    expect(applyChoices(out, { extras: {}, widgets: false }, "1").magicWaves?.desktopWidgets).toBe(false);
    expect(describeChoices({ extras: {}, pinStore: true, widgets: true }, (id) => id, (id) => id)).toEqual(["Lens Apps on the Dock: on", "Desktop widgets: on"]);
  });

  test("the Done page lists what gets pinned", () => {
    expect(describeChoices({ extras: {}, pins: [timer, notes] }, (id) => id, (id) => id)).toEqual(["Pin to the Dock: Lens Timer, Lens Notes"]);
    expect(describeChoices({ extras: {}, pins: [] }, (id) => id, (id) => id)).toEqual([]);
    expect(describeChoices({ extras: { snipTool: true }, snipKey: "Home" }, (id) => id, (id) => id)).toEqual(["Use Lens Snip for screenshots: on", "Snip with one key: Home"]);
  });
});

describe("pages", () => {
  test("light and dark lists split the featured looks", () => {
    const light = looksFor("light").map((l) => l.id);
    const dark = looksFor("dark").map((l) => l.id);
    expect(light.length + dark.length).toBe(FEATURED_LOOKS.length);
    expect(light).toContain("alabaster-daylight");
    expect(dark).toContain("obsidian");
  });

  test("a first setup shows Hide the Windows taskbar ticked, so the default is a choice", () => {
    const fresh = { ...sampleConfig(), onboardingCompleted: false };
    expect(extrasFor("first", "", fresh).map((e) => e.id)).toContain("hideNativeTaskbar");
    expect(startingExtras("first", fresh)).toEqual({ hideNativeTaskbar: true });
    // Unticked there, Finish keeps the taskbar.
    expect(applyChoices(fresh, { ...NO_CHOICES, extras: { hideNativeTaskbar: false } }, "0.7.3").func.hideNativeTaskbar).toBe(false);
    // Set up before, or on after an update: not offered again, nothing starts ticked.
    const done = { ...sampleConfig(), onboardingCompleted: true };
    expect(extrasFor("first", "", done).map((e) => e.id)).not.toContain("hideNativeTaskbar");
    expect(startingExtras("first", done)).toEqual({});
    expect(startingExtras("update", fresh)).toEqual({});
  });

  test("an update offers only extras added since the last setup, and never ones already on", () => {
    const cfg = { ...sampleConfig(), func: { ...sampleConfig().func, runOnStartup: true } };
    expect(extrasFor("first", "", cfg).map((e) => e.id)).not.toContain("runOnStartup");
    // Lens Snip as the screenshot tool arrived in 0.6.0, so an update from 0.3.0 offers just that.
    expect(extrasFor("update", "0.3.0", cfg).map((e) => e.id)).toEqual(["snipTool"]);
    expect(extrasFor("update", "0.6.0", cfg)).toEqual([]);
    const newer = [...EXTRAS.filter((e) => e.id !== "snipTool"), { ...EXTRAS[0], id: "tester" as const, since: "0.4.0" }];
    expect(extrasFor("update", "0.3.0", sampleConfig(), newer).map((e) => e.since)).toEqual(["0.4.0"]);
  });

  test("What's new lists versions after the last one seen, up to the running one", () => {
    const rel = (version: string) => ({ version, date: "", sections: [{ title: "Added", items: [version] }] });
    const all = [rel("0.4.0"), rel("0.3.0"), rel("0.2.0")];
    expect(whatsNewSince("0.2.0", "0.3.0", all).map((r) => r.version)).toEqual(["0.3.0"]);
    expect(whatsNewSince("0.1.0", "0.4.0", all).map((r) => r.version)).toEqual(["0.4.0", "0.3.0", "0.2.0"]);
    expect(whatsNewSince("", "0.4.0", all).map((r) => r.version)).toEqual(["0.4.0"]);
  });

  test("src/setup/whatsNew.ts matches CHANGELOG.md (run node tools/setup/whats-new.mjs)", () => {
    const root = join(import.meta.dir, "../..");
    const expected = render(parseChangelog(readFileSync(join(root, "CHANGELOG.md"), "utf8")));
    expect(readFileSync(join(root, "src/setup/whatsNew.ts"), "utf8")).toBe(expected);
  });
});

describe("setup starts from the person's desktop colours", () => {
  const looks = FEATURED_LOOKS.map((l) => ({ id: l.id, accent: packById(l.id)?.accent ?? "#888888" }));
  it("follows Windows' light or dark app mode", () => {
    expect(suggestFromDesktop({ windowsAccent: "#0078D4", wallpaperAccent: null, lightApps: false }, looks).scheme).toBe("dark");
    expect(suggestFromDesktop({ windowsAccent: "#0078D4", wallpaperAccent: null, lightApps: true }, looks).scheme).toBe("light");
  });
  it("starts from the wallpaper's colour, else follows Windows", () => {
    expect(suggestFromDesktop({ windowsAccent: "#0078D4", wallpaperAccent: "#E0457B", lightApps: false }, looks).accent).toBe("#E0457B");
    expect(suggestFromDesktop({ windowsAccent: "#0078D4", wallpaperAccent: null, lightApps: false }, looks).accent).toBe("windows");
  });
  it("picks a look of the right scheme, and the neutral default for a grey desktop", () => {
    for (const lightApps of [false, true]) {
      const s = suggestFromDesktop({ windowsAccent: "#3A7BD5", wallpaperAccent: "#3A7BD5", lightApps }, looks);
      expect(isLightLook(s.look)).toBe(lightApps);
    }
    expect(suggestFromDesktop({ windowsAccent: "#808080", wallpaperAccent: null, lightApps: false }, looks).look).toBe(DEFAULT_DARK_LOOK);
    expect(suggestFromDesktop({ windowsAccent: "#808080", wallpaperAccent: null, lightApps: true }, looks).look).toBe(DEFAULT_LIGHT_LOOK);
  });
  it("is only a draft: applying no choices leaves the config untouched", () => {
    const cfg = sampleConfig();
    expect(applyChoices(cfg, NO_CHOICES, "")).toEqual(markSeen(cfg, ""));
  });
});

describe("the first-run tour", () => {
  test("a first setup is one path: every page, Welcome first and Done last", () => {
    const pages = pagesFor("first", { notes: 0, extras: 4 });
    expect(pages).toEqual([...FULL_FIRST_RUN]);
    expect(pages).toEqual(["welcome", "basics", "desktop", "wallpaper", "browser", "music", "apps", "ai", "features", "done"]);
  });

  test("after an update: What's new, new extras or features when there are any, then Done", () => {
    expect(pagesFor("update", { notes: 1, extras: 0 })).toEqual(["whatsnew", "done"]);
    expect(pagesFor("update", { notes: 1, extras: 2 })).toEqual(["whatsnew", "features", "done"]);
    expect(pagesFor("update", { notes: 0, extras: 0, features: 3 })).toEqual(["features", "done"]);
    expect(pagesFor("forced", { notes: 0, extras: 0 })).toEqual(["done"]);
  });

  test("every live wallpaper on offer is a real Backdrop Lab preset", () => {
    for (const w of WALLPAPER_CHOICES) expect(presetById(w.id)?.name).toBe(w.label);
    expect(sceneById("backdrop")?.interactive).toBeFalsy();
  });

  test("picking a wallpaper changes only the scene switches, and only at Finish", () => {
    const s = { enabled: false, scene: "", interactive: true, file: "C:/w.jpg", fps: 30, sceneOptions: { backdrop: { fps: 30 } } };
    expect(withWallpaperScene(s, "nature-moon-sea")).toEqual({
      ...s,
      enabled: true,
      scene: "backdrop",
      interactive: false,
      sceneOptions: { backdrop: { fps: 30, preset: "nature-moon-sea", followTheme: false } },
    });
    // The wallpaper is not part of the Lens config: applyChoices leaves the config alone for it.
    const base = sampleConfig();
    expect(changedPaths(base, applyChoices(base, { extras: {}, wallpaper: "nature-polar-curtain" }, "0.3.0")).sort()).toEqual(["onboardingCompleted", "settingsMode", "setupSeenVersion"]);
    expect(describeChoices({ extras: {}, wallpaper: "nature-polar-curtain" }, (x) => x, (x) => x)).toContain("Live wallpaper: Polar Curtain");
  });

  test("the search demo does sums without eval, and ignores anything else", () => {
    expect(quickSum("12*7")).toBe("84");
    expect(quickSum("(2+3)*4 - 1")).toBe("19");
    expect(quickSum("1/3")).toBe("0.333333");
    expect(quickSum("wallpaper")).toBeNull();
    expect(quickSum("12")).toBeNull();
    expect(quickSum("2+(3")).toBeNull();
  });
});

describe("What's new highlights", () => {
  test("added items become cards with a picture word; the rest is kept by section", () => {
    const v = whatsNewView([
      { version: "0.5.0", date: "", sections: [{ title: "Added", items: ["Lens Music covers Spotify", "Sleep, Restart and Shut down in Search", "A new thing"] }, { title: "Fixed", items: ["Docks that forgot to hide"] }] },
    ]);
    expect(v.highlights.map((h) => h.kind)).toEqual(["music", "power", "spark"]);
    expect(v.rest).toEqual([{ title: "Fixed", items: ["Docks that forgot to hide"] }]);
    expect(v.total).toBe(4);
  });

  test("at most six cards; extra added items fold into the rest", () => {
    const items = Array.from({ length: 8 }, (_, i) => `Thing ${i}`);
    const v = whatsNewView([{ version: "1.0.0", date: "", sections: [{ title: "Added", items }] }]);
    expect(v.highlights).toHaveLength(6);
    expect(v.rest[0].items).toEqual(["Thing 6", "Thing 7"]);
  });

  test("the update path's own words pick the right picture", () => {
    expect(highlightKind("Restart to update for Lens run from the source folder")).toBe("update");
    expect(highlightKind("Lens Browser, rebuilt")).toBe("browser");
    expect(highlightKind("Themes: 3 dark and 3 light")).toBe("theme");
  });
});

describe("the setup window brings its own styles", () => {
  test("SetupWizard loads the shared .wiz / .cc-* styles (the setup window loads on its own)", () => {
    const src = readFileSync(join(import.meta.dir, "..", "components", "SetupWizard.tsx"), "utf8");
    expect(src).toContain('import "../surfaces/ControlCenterSurface.css";');
    const cc = readFileSync(join(import.meta.dir, "..", "surfaces", "ControlCenterSurface.css"), "utf8");
    for (const sel of [".wiz-top {", ".wiz-steps {", ".wiz-foot {", ".wiz-stage {"]) expect(cc).toContain(sel);
  });
});

describe("setup chrome follows the full-screen layout", () => {
  const wiz = readFileSync(join(import.meta.dir, "..", "components", "SetupWizard.tsx"), "utf8");
  test("no doubled brand icon in the header; Skip stays reachable", () => {
    expect(wiz).not.toContain("wiz-brand-orb");
    expect(wiz).toContain("data-setup-skip");
  });
  test("Back and Next sit either end of the step tabs", () => {
    const foot = wiz.slice(wiz.indexOf("<footer"));
    const back = foot.indexOf("tour-back");
    const tabs = foot.indexOf("tour-tabs");
    const next = foot.indexOf("data-wiz-next");
    expect(back).toBeGreaterThan(-1);
    expect(back).toBeLessThan(tabs);
    expect(tabs).toBeLessThan(next);
  });
  test("the orb is the real Lens app icon", () => {
    const tour = readFileSync(join(import.meta.dir, "..", "setup", "Tour.tsx"), "utf8");
    expect(tour).toContain('new URL("./lens-icon.png", import.meta.url)');
    expect(statSync(join(import.meta.dir, "..", "setup", "lens-icon.png")).size).toBeGreaterThan(1000);
  });
});

describe("Make your desktop", () => {
  test("Finish writes the Dock finish, rim, displays and Top Bar choices, and only those", () => {
    const base = sampleConfig();
    const next = applyChoices(
      base,
      { ...NO_CHOICES, dockFinish: "paper", dockRim: "chamfer", monitor: "primary", topBar: { floating: true, autoHide: "never" } },
      "0.6.0",
    );
    expect(next.dock.finish).toBe("paper");
    expect(next.dock.edge).toBe("chamfer");
    expect((next.func as { targetMonitor?: string }).targetMonitor).toBe("primary");
    expect(next.topBar.floating).toBe(true);
    expect(next.topBar.autoHide).toBe("never");
    const changed = changedPaths(markSeen(base, "0.6.0"), next).sort();
    expect(changed).toEqual(["dock.edge", "dock.finish", "func.targetMonitor", "topBar.autoHide", "topBar.floating"].sort());
  });

  test("a Top Bar choice left undefined keeps the setting", () => {
    const base = sampleConfig();
    const next = applyChoices(base, { ...NO_CHOICES, topBar: { enabled: undefined } }, "0.6.0");
    expect(next.topBar).toEqual(base.topBar);
  });

  test("the Done page says what changed in plain words", () => {
    const lines = describeChoices({ ...NO_CHOICES, dockFinish: "matte", dockRim: "pillow", monitor: "cursor", topBar: { enabled: false } }, (id) => id, (id) => id);
    expect(lines).toContain("Dock edge: Pillow");
    expect(lines).toContain("Dock and Top Bar: every display");
    expect(lines).toContain("Top Bar: off");
    expect(lines.some((l) => l.startsWith("Dock finish: "))).toBe(true);
  });
});

describe("Lens Browser's demo is ready when its page comes (0.7.3 clean-PC check: blank for 5 s)", () => {
  const wiz = readFileSync(join(import.meta.dir, "..", "components", "SetupWizard.tsx"), "utf8");
  const css = readFileSync(join(import.meta.dir, "..", "setup", "setup.css"), "utf8");
  test("it starts loading on the page before it, out of sight, and the same frame then shows", () => {
    expect(wiz).toContain("{(page === \"browser\" || browserWarm) && (");
    expect(wiz).toContain('page === "browser" ? "" : "wiz-slide-warming"');
    expect(css).toMatch(/\.wiz-slide\.wiz-slide-warming \{[^}]*visibility: hidden;[^}]*pointer-events: none;/);
    // While it loads, the heading id and focus stay with the page on screen.
    expect(wiz).toContain('heading("Set up your browser", false, page !== "browser")');
  });
  test("the page before Lens Browser's is where it warms up", () => {
    const first = pagesFor("first", { notes: 0, extras: 0, features: 0 });
    const at = first.indexOf("browser");
    expect(at).toBeGreaterThan(0);
    const before = first[at - 1];
    expect(wiz).toContain("return at > 0 ? pages[at - 1] : undefined;");
    expect(before).toBe("wallpaper");
  });
});
