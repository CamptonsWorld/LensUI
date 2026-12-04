// Lens Browser settings (docs/plans/browser-settings.md): the panes, search, the helpers behind
// each control, the TS fields matching browser/prefs.rs, and the foot keys with Lens tooltips.
import { describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PREF_DEFAULTS, pref, type BrowserSettings, type BrowserView } from "../browser/api";
import { CLEAR_RANGES, PANES, cleanExt, customEngine, matches, paneFor, rangeStart, startupUrl, type PaneId } from "../browser/settings/panes";
import { SettingsPage } from "../browser/settings/SettingsPage";
import { footTipLeft } from "../browser/Sidebar";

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
  test("every pane renders with its title and the list shows all of them", () => {
    for (const p of PANES) {
      const html = render(p.id);
      for (const q of PANES) expect(html).toContain(`>${q.label.replace(/&/g, "&amp;")}</span>`);
      if (!["look", "import", "ai"].includes(p.id)) expect(html).toContain(`id="lbs-h-${p.id}"`);
    }
    expect(new Set(PANES.map((p) => p.id)).size).toBe(PANES.length);
  });

  test("the panes a browser needs are all there", () => {
    const labels = PANES.map((p) => p.label);
    for (const need of ["Privacy", "Site settings", "Passwords and forms", "Search", "Downloads", "Start-up", "Accessibility", "Reset", "About"]) expect(labels).toContain(need);
  });

  test("old settings tabs open on their pane", () => {
    expect(paneFor("import")).toBe("import");
    expect(paneFor("ai")).toBe("ai");
    expect(paneFor("customise")).toBe("look");
    expect(paneFor("privacy")).toBe("privacy");
  });

  test("the open pane is pressed in, the rest are quiet keys", () => {
    const html = render("privacy");
    expect(html).toMatch(/class="lens-raised is-small lbs-nav-item is-on" aria-current="page"[^>]*>.*?Privacy/);
    expect(html).toContain("lbs-nav-item is-quiet");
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

describe("foot keys", () => {
  const side = read("src/browser/Sidebar.tsx");
  test("raised keys with a Lens tooltip each, never title=", () => {
    const foot = side.slice(side.indexOf("function FootBtn"), side.indexOf("/** A site's real icon"));
    expect(foot).toContain("lens-raised is-icon is-small");
    expect(foot).toContain('role="tooltip"');
    expect(foot).not.toMatch(/\stitle=/);
    for (const name of ["Downloads", "Library", "Start page", "Find and tidy tabs", "New folder", "Settings"]) expect(side).toContain(`<FootBtn label="${name}" tip="`);
  });

  test("tips centre on their key but stay inside the pane", () => {
    const pane = { left: 0, right: 248 };
    // The second key: centred would start at -46, so it slides right to 8px in.
    expect(footTipLeft({ left: 44, width: 30 }, pane, 180)).toBe(8 - 44);
    // The last key: slides left to end 8px inside the pane.
    expect(footTipLeft({ left: 208, width: 30 }, pane, 180) + 208 + 180).toBe(240);
    // A key in the middle with a short tip stays centred.
    expect(footTipLeft({ left: 110, width: 30 }, pane, 60)).toBe(-15);
    const css = read("src/browser/footKeys.css");
    expect(css).toContain("--lb-tip-x");
    expect(css).toContain("prefers-reduced-motion");
  });
});

describe("left pane foot (Campton, 2026-12-04)", () => {
  const side = read("src/browser/Sidebar.tsx");
  const css = read("src/browser/footKeys.css");
  test("Ask Lens sits above the tools, and a profile row with the gear ends the pane", () => {
    const foot = side.slice(side.indexOf('<div className="lb-dock-foot">'), side.indexOf("function FootBtn"));
    expect(foot.indexOf("lb-ask-row")).toBeLessThan(foot.indexOf('aria-label="Browser tools"'));
    expect(foot.indexOf('aria-label="Browser tools"')).toBeLessThan(foot.indexOf("lb-profile"));
    expect(foot).toContain("props.account?.picture");
    expect(foot.slice(foot.indexOf("lb-profile"))).toContain('<FootBtn label="Settings"');
  });
  test("the pane's icons and text are full strength, not faded", () => {
    expect(css).toMatch(/\.lb-side\.is-home \{\s*--lens-fg-secondary: var\(--lens-fg\);/);
    expect(read("src-tauri/src/lib.rs")).toContain("commands::browser::browser_account,");
  });
});
