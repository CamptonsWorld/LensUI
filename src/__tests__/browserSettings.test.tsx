// Lens Browser settings (docs/plans/browser-settings.md): the panes, search, the helpers behind
// each control, the TS fields matching browser/prefs.rs and the full-screen layout.
import { describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PREF_DEFAULTS, pref, type BrowserSettings, type BrowserView } from "../browser/api";
import { CLEAR_RANGES, PANES, cleanExt, clearedLine, customEngine, matches, paneFor, rangeStart, startupUrl, type PaneId } from "../browser/settings/panes";
import { PasswordsImport, SPACE_COLOURS, SettingsPage } from "../browser/settings/SettingsPage";
import { SettingsNav } from "../browser/settings/SettingsNav";

const root = join(import.meta.dir, "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

const settings = {
  sleepAfterMin: 15, maxLiveTabs: 6, searchUrl: "https://duckduckgo.com/?q={q}", blockTrackers: true, lensContextMenu: true, defaultZoom: 1,
  siteZoom: { "news.example": 1.25 }, blockingAllow: ["shop.example"], linkRules: [], downloadRules: [{ ext: "pdf", folder: "C:\\Docs" }],
} as BrowserSettings;
const view = {
  state: { version: 1, spaces: [{ id: "s1", name: "Personal", profile: "p1" }, { id: "s2", name: "Work", profile: "p2", locked: true }], folders: [], tabs: [], activeSpace: "s1", bookmarks: [], settings, nextId: 1 },
  bookmarked: false, live: [], downloads: [],
} as unknown as BrowserView;

const render = (pane: PaneId, query?: string, s: Partial<BrowserSettings> = {}) =>
  renderToStaticMarkup(
    <SettingsPage
      view={{ ...view, state: { ...view.state, settings: { ...settings, ...s } } }}
      live={false}
      pane={pane}
      onPane={() => {}}
      save={() => {}}
      onView={() => {}}
      onClose={() => {}}
      flash={() => {}}
      perms={{}}
      onForget={() => {}}
      onRunSetup={() => {}}
      look={<div>LOOK</div>}
      importer={<div>IMPORT</div>}
      ai={<div>AI</div>}
      about={{ version: "0.6.0", engine: "131.0" }}
      query={query}
    />
  );

describe("panes", () => {
  test("every pane renders with its title, and the list shows all of them", () => {
    const list = renderToStaticMarkup(<SettingsNav pane="you" onPane={() => {}} onBack={() => {}} />);
    for (const q of PANES) expect(list).toContain(`>${q.label.replace(/&/g, "&amp;")}</span>`);
    expect(list).toContain(">Tabs</span>");
    for (const p of PANES) expect(render(p.id)).toContain(`id="lbs-h-${p.id}"`);
    expect(new Set(PANES.map((p) => p.id)).size).toBe(PANES.length);
  });

  test("full screen: the page leaves the list to the left pane unless there is none", () => {
    expect(render("privacy")).not.toContain("lbs-nav");
    const own = renderToStaticMarkup(
      <SettingsPage view={view} live={false} pane="privacy" withNav onPane={() => {}} save={() => {}} onView={() => {}} onClose={() => {}} flash={() => {}} perms={{}} onForget={() => {}} onRunSetup={() => {}} look={null} importer={null} ai={null} />,
    );
    expect(own).toContain('class="lbs has-nav"');
    expect(own).toMatch(/aria-current="page"[^>]*>.*?Privacy/);
  });

  test("the panes a browser needs are all there", () => {
    const labels = PANES.map((p) => p.label);
    for (const need of ["Privacy", "Site settings", "Passwords and forms", "Search", "Downloads", "Start-up", "Accessibility", "Reset", "About"]) expect(labels).toContain(need);
  });

  test("Make it yours is Appearance, and the profile page comes first", () => {
    expect(PANES[0]).toMatchObject({ id: "you", label: "Profile" });
    expect(PANES.find((p) => p.id === "look")!.label).toBe("Appearance");
  });

  test("old settings tabs open on their pane", () => {
    expect(paneFor("import")).toBe("import");
    expect(paneFor("ai")).toBe("ai");
    expect(paneFor("customise")).toBe("look");
    expect(paneFor("privacy")).toBe("privacy");
  });

  test("the open section is marked, the rest are plain rows", () => {
    const html = renderToStaticMarkup(<SettingsNav pane="privacy" onPane={() => {}} />);
    expect(html).toMatch(/class="lbs-nav-item is-on" aria-current="page"[^>]*>.*?Privacy/);
    expect(html).toContain('class="lbs-nav-item"');
    expect(html).not.toContain(">Tabs</span>");
  });

  test("embedded panels draw inside their panes", () => {
    expect(render("look")).toContain("LOOK");
    expect(render("import")).toContain("IMPORT");
    expect(render("ai")).toContain("AI</div>");
  });
});

describe("search", () => {
  test("matches every word, across label and description", () => {
    expect(matches("", "anything")).toBe(true);
    expect(matches("do not track", "Ask sites not to track you", "", "dnt gpc do not track")).toBe(true);
    expect(matches("third-party cookies", "Tracking prevention", "Blocks most trackers and third-party cookies")).toBe(true);
    expect(matches("camera zoom", "Camera")).toBe(false);
  });

  test("a search shows matching rows from every pane and hides the rest", () => {
    const html = render("you", "cookies");
    expect(html).toContain("Tracking prevention");
    expect(html).toContain("Clear browsing data");
    expect(html).not.toContain("Pinch to zoom");
    expect(html).toContain("lbs-col is-search");
  });
});

describe("controls", () => {
  test("your own search engine takes %s or {q}", () => {
    expect(customEngine("https://kagi.com/search?q=%s")).toBe("https://kagi.com/search?q={q}");
    expect(customEngine("https://x.example/?q={q}")).toBe("https://x.example/?q={q}");
    expect(customEngine("https://x.example/?q=")).toBeNull();
    expect(customEngine("javascript:alert(%s)")).toBeNull();
  });

  test("start-up pages and download types are cleaned", () => {
    expect(startupUrl("news.example")).toBe("https://news.example/");
    expect(startupUrl("not a url")).toBeNull();
    expect(startupUrl("http://localhost:3000")).toBe("http://localhost:3000/");
    expect(cleanExt("*.PDF")).toBe("pdf");
    expect(cleanExt(".tar.gz")).toBeNull();
  });

  test("clear ranges start where they say", () => {
    const now = 1_000_000_000_000;
    expect(rangeStart("hour", now)).toBe(now - 3600_000);
    expect(rangeStart("all", now)).toBe(0);
    expect(CLEAR_RANGES.at(-1)!.label).toBe("All time");
  });

  test("clearing names every space that still has its data", () => {
    const cookies = { cookies: true };
    expect(clearedLine({ spaces: 3, locked: [], missed: [] }, cookies)).toBe("Cleared.");
    // Only Lens's own lists were picked: no space is involved.
    expect(clearedLine({ spaces: 0, locked: [], missed: [] }, { downloads: true })).toBe("Cleared.");
    expect(clearedLine({ spaces: 2, locked: ["Work"], missed: [] }, cookies)).toBe("Cleared, except in Work. Unlock Work, then clear again.");
    expect(clearedLine({ spaces: 1, locked: [], missed: ["Home", "Kids"] }, cookies)).toBe("Cleared, except in Home and Kids. Open a tab in Home and Kids, then clear again.");
    expect(clearedLine({ spaces: 1, locked: ["Work"], missed: ["Home"] }, cookies)).toBe("Cleared, except in Work and Home. Unlock Work, open a tab in Home, then clear again.");
    // Nothing went: never "Cleared". History is Lens's own list too, so with it something did.
    expect(clearedLine({ spaces: 0, locked: ["Work"], missed: [] }, cookies)).toBe("Nothing was cleared in Work. Unlock Work, then clear again.");
    expect(clearedLine({ spaces: 0, locked: ["Work"], missed: [] }, { ...cookies, history: true })).toStartWith("Cleared, except in Work.");
  });

  test("Lens's own chat gets nothing about the tabs of a locked space", () => {
    const surface = readFileSync(join(root, "src/browser/BrowserSurface.tsx"), "utf8");
    // Everything in the window is drawn from the view without them (shownView, browserSidebar.test.ts).
    expect(surface).toContain("const view = useMemo(() => wholeView && shownView(wholeView), [wholeView]);");
    // The fifth is the reload timers, which only count tabs.
    expect(surface.match(/\bwholeView\b/g)?.length).toBe(5);
    const panel = surface.slice(surface.indexOf("<AgentPanel"), surface.indexOf("onApplyTabPlan="));
    expect(panel).toContain("acting={tab && !locked ?");
    expect(panel).toContain("tabs={s && !locked ?");
  });

  test("settings saved before a field existed read its default", () => {
    expect(pref(settings, "trackingLevel")).toBe("balanced");
    expect(pref({ ...settings, javascript: false }, "javascript")).toBe(false);
    expect(pref(settings, "pageAccess").underlineLinks).toBe(false);
  });

  test("site settings list per-site zoom and the blocking allow list", () => {
    const html = render("sites");
    expect(html).toContain("news.example");
    expect(html).toContain("125 %");
    expect(html).toContain("shop.example");
    expect(html).toContain(">Block</button>");
  });

  test("start-up pages show only when that choice is picked", () => {
    expect(render("startup")).not.toContain("Pages to open");
    expect(render("startup", undefined, { startup: "pages", startupPages: ["https://a.example/"] })).toContain("https://a.example/");
  });

  test("reset asks once before it resets", () => {
    const html = render("reset");
    expect(html).toContain("Reset…");
    expect(html).not.toContain(">Reset settings<");
  });
});

describe("matches the Rust side", () => {
  test("every prefs.rs field is a BrowserSettings field with a default", () => {
    const rs = read("src-tauri/src/browser/prefs.rs");
    const body = rs.slice(rs.indexOf("pub struct BrowserPrefs {"), rs.indexOf("impl Default for BrowserPrefs"));
    const fields = [...body.matchAll(/pub (\w+):/g)].map((m) => m[1].replace(/_([a-z])/g, (_, c) => c.toUpperCase()));
    expect(fields.length).toBeGreaterThan(15);
    const api = read("src/browser/api.ts");
    for (const f of fields) {
      expect(api).toContain(`  ${f}?:`);
      if (f !== "permissionDefaults") expect(Object.keys(PREF_DEFAULTS)).toContain(f);
    }
  });

  test("defaults agree on the switches that matter", () => {
    const rs = read("src-tauri/src/browser/prefs.rs");
    const def = rs.slice(rs.indexOf("impl Default for BrowserPrefs"), rs.indexOf("impl BrowserPrefs {"));
    for (const [k, v] of Object.entries(PREF_DEFAULTS)) {
      if (typeof v !== "boolean") continue;
      const snake = k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
      expect(def).toContain(`${snake}: ${v},`);
    }
    expect(def).toContain('tracking_level: "balanced".into()');
  });

  test("new commands are registered", () => {
    const lib = read("src-tauri/src/lib.rs");
    for (const c of ["browser_settings_reset", "browser_clear_data", "browser_pick_folder", "browser_about"]) expect(lib).toContain(`commands::browser::${c},`);
  });
});

describe("profile", () => {
  test("shows who you are, this space's name and colour, sync, and the other spaces", () => {
    const html = renderToStaticMarkup(
      <SettingsPage view={view} live={false} pane="you" account={{ name: "Sam Rivera", initials: "SR", picture: null }} onSwitchSpace={() => {}} onNewSpace={() => {}} onRenameSpace={() => {}} onPane={() => {}} save={() => {}} onView={() => {}} onClose={() => {}} flash={() => {}} perms={{}} onForget={() => {}} onRunSetup={() => {}} look={null} importer={null} ai={null} />,
    );
    expect(html).toContain("Sam Rivera");
    expect(html).toContain("In your Personal space");
    expect(html).toContain('aria-label="Space name"');
    expect(html).toContain('aria-label="Space colour"');
    expect(html).toContain("Sync");
    expect(html).toContain('aria-label="Switch to Work"');
    expect(html).toContain("New space");
  });

  test("space colours are eight distinct #rrggbb values", () => {
    expect(SPACE_COLOURS).toHaveLength(8);
    expect(new Set(SPACE_COLOURS).size).toBe(8);
    for (const c of SPACE_COLOURS) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });

  test("the foot's profile key opens the profile page, not the space menu", () => {
    const side = read("src/browser/Sidebar.tsx");
    expect(side).toContain("onClick={props.onProfile ?? (() => setSpaceMenu((o) => !o))}");
    const surface = read("src/browser/BrowserSurface.tsx");
    expect(surface).toContain('onProfile={() => openSettings(settingsAt === "you" ? null : "you")}');
    expect(read("src-tauri/src/lib.rs")).toContain("commands::browser::browser_space_set,");
  });
});

describe("passwords from a file", () => {
  test("Settings shows counts and where they are kept, never a value", () => {
    const html = renderToStaticMarkup(<PasswordsImport live={false} seed={{ saved: { total: 4, sites: 3, file: "C:\\x\\passwords.bin" }, imported: { source: "Bitwarden", added: 4, updated: 0, skipped: 1, total: 4, sites: 3 } }} />);
    expect(html).toContain("4 passwords added");
    expect(html).toContain("3 sites");
    expect(html).toContain("Bitwarden");
    expect(html).toContain("Delete the file");
  });

  test("the file is read and sealed by the backend: no password reaches the frame", () => {
    const api = read("src/browser/api.ts");
    expect(api).toContain('invoke<string | null>("browser_passwords_pick")');
    expect(api).not.toMatch(/invoke<[^>]*password: string/i);
    const ui = read("src/browser/settings/SettingsPage.tsx") + read("src/browser/BrowserSetup.tsx") + read("src/browser/BrowserSurface.tsx");
    expect(ui).not.toMatch(/\.text\(\)\s*\.then\(.*[Cc]sv/);
    expect(ui).not.toMatch(/console\.(log|info|debug|warn|error)\([^)]*pass/i);
    const lib = read("src-tauri/src/lib.rs");
    for (const c of ["pick", "import", "preview", "summary", "for", "fill", "remove", "clear"]) expect(lib).toContain(`commands::browser::browser_passwords_${c},`);
  });

  test("filling is not a page-agent op, so Lens's AI still can't type a password", () => {
    const agent = read("src-tauri/src/browser/page_agent.js");
    expect(agent).toContain("Lens never types passwords");
    expect(agent).not.toMatch(/fillLogin|fill_login|passwordsFill/);
    expect(read("src-tauri/src/browser/passwords.rs")).toContain("pub fn fill_script");
  });
});
