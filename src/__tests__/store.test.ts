// The store's plugin logic (src/store/model.ts) and the first-party bundle it ships with. The bundle
// checks hold every plugin the store lists to the limits docs/PLUGINS.md documents, so a plugin
// that would be refused on install, reach outside its permissions or use faded text fails here.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import catalogJson from "../../catalog/plugins/catalog.json";
import { render } from "../../tools/plugins/build-catalog.mjs";
import { FIRST_PARTY } from "../store/firstParty.generated";
import {
  accessLines,
  accessSummary,
  catalogProblems,
  featuredPlugins,
  filterPlugins,
  installFiles,
  librarySummary,
  needsConfirm,
  PILL_LABEL,
  pluginLibrary,
  pluginPill,
  pluginStatus,
  scorePlugin,
  sideloaded,
  slotLabel,
  storePlugins,
  type BundledPlugin,
} from "../store/model";
import type { PluginCatalog, StorePlugin } from "../store/types";
import type { PluginInfo, PluginManifest, PluginPermission } from "../plugins/types";

const root = join(import.meta.dir, "..", "..");
const catalog = catalogJson as PluginCatalog;
const plugins = storePlugins(catalog, FIRST_PARTY);

function manifest(over: Partial<PluginManifest> = {}): PluginManifest {
  return {
    id: "demo",
    name: "Demo",
    version: "1.0.0",
    author: "You",
    description: "A demo plugin.",
    slot: "widgets",
    entry: "index.html",
    permissions: [],
    refreshIntervalMs: 0,
    ...over,
  };
}

function info(id: string, over: Partial<PluginInfo> = {}): PluginInfo {
  return { id, manifest: manifest({ id }), enabled: false, error: null, grants: [], path: `C:\\plugins\\${id}`, ...over };
}

function plugin(over: Partial<StorePlugin> & { manifest?: Partial<PluginManifest> } = {}): StorePlugin {
  const { manifest: m, ...rest } = over;
  const id = rest.id ?? m?.id ?? "demo";
  return {
    id,
    dir: `plugins/first-party/${id}`,
    category: "time",
    tagline: "A demo",
    icon: "clock",
    trust: "campton",
    maker: "Campton",
    size: "small",
    html: "<p>hi</p>",
    ...rest,
    manifest: manifest({ id, ...m }),
  };
}

describe("status and pill", () => {
  test("a plugin not on this PC is available", () => {
    expect(pluginStatus("clock", [])).toBe("available");
    expect(pluginStatus("clock", [info("other")])).toBe("available");
  });
  test("on, off and broken follow the installed record", () => {
    expect(pluginStatus("clock", [info("clock", { enabled: true })])).toBe("on");
    expect(pluginStatus("clock", [info("clock")])).toBe("off");
    expect(pluginStatus("clock", [info("clock", { enabled: true, error: "bad manifest" })])).toBe("broken");
    expect(pluginStatus("clock", [info("clock", { manifest: null })])).toBe("broken");
  });
  test("each status has one pill and a label", () => {
    expect(pluginPill("available")).toBe("add");
    expect(pluginPill("off")).toBe("turnOn");
    expect(pluginPill("on")).toBe("on");
    expect(pluginPill("broken")).toBe("fix");
    expect(Object.values(PILL_LABEL)).toEqual(["Add", "Turn on", "On", "Fix"]);
  });
});

describe("what a plugin can reach", () => {
  test("accessSummary names one, two, or the first and a count", () => {
    expect(accessSummary(manifest())).toBe("No access needed");
    expect(accessSummary(manifest({ permissions: ["telemetry"] }))).toBe("System stats");
    expect(accessSummary(manifest({ permissions: ["storage", "notifications"] }))).toBe("Remember settings and notifications");
    expect(accessSummary(manifest({ permissions: ["media", "storage", "open-urls"] }))).toBe("Now playing and 2 more");
  });
  test("accessLines keeps manifest order and marks the ones that need a second yes", () => {
    const lines = accessLines(manifest({ permissions: ["open-urls", "storage", "launch-apps"] }));
    expect(lines.map((l) => l.permission)).toEqual(["open-urls", "storage", "launch-apps"]);
    expect(lines.map((l) => l.sensitive)).toEqual([true, false, true]);
    expect(lines.every((l) => l.label && l.detail)).toBe(true);
  });
  test("Add asks first only when there is something to agree to", () => {
    expect(needsConfirm(manifest())).toBe(false);
    expect(needsConfirm(manifest({ permissions: ["storage"] }))).toBe(true);
  });
  test("slotLabel uses the words people use", () => {
    expect(slotLabel(manifest({ slot: "topbar-right" }))).toBe("Top Bar, right");
    expect(slotLabel(manifest({ slot: "widgets" }))).toBe("Widget Drawer");
  });
});

describe("search", () => {
  const cat: PluginCatalog = { version: 1, updated: "2026-12-04", categories: [{ id: "time", title: "Time" }, { id: "media", title: "Media" }], plugins: [] };
  const a = plugin({ id: "timer", tagline: "Counts down", keywords: ["stopwatch"], manifest: { name: "Timer" } });
  const b = plugin({ id: "time-left", tagline: "Shows the timer", manifest: { name: "Time Left" } });
  const c = plugin({ id: "song", category: "media", tagline: "What plays", maker: "Ava", manifest: { name: "Song", slot: "topbar-right" } });
  const d = plugin({ id: "cafe", tagline: "Opening hours", manifest: { name: "Café São Paulo" } });

  test("an empty query matches everything with the same score", () => {
    expect(scorePlugin(a, "")).toBe(1);
    expect(scorePlugin(a, "  ")).toBe(1);
  });
  test("name beats tagline beats keywords, slot, category and maker", () => {
    expect(scorePlugin(a, "timer")).toBe(12);
    expect(scorePlugin(a, "tim")).toBe(9);
    expect(scorePlugin(b, "left")).toBe(6);
    expect(scorePlugin(b, "timer")).toBe(3);
    expect(scorePlugin(a, "stopwatch")).toBe(2);
    expect(scorePlugin(c, "top bar")).toBe(4);
    expect(scorePlugin(c, "media", "Media")).toBe(2);
    expect(scorePlugin(c, "ava")).toBe(2);
  });
  test("every word must match", () => {
    expect(scorePlugin(a, "timer banana")).toBe(0);
  });
  test("case, punctuation and accents don't matter", () => {
    expect(scorePlugin(a, "TIMER!")).toBe(12);
    expect(scorePlugin(d, "cafe sao")).toBeGreaterThan(0);
    expect(scorePlugin(d, "são paulo")).toBeGreaterThan(0);
  });
  test("filterPlugins sorts by score, keeps catalogue order on ties, and filters by category", () => {
    const all = [b, a, c, d];
    expect(filterPlugins(all, cat, { query: "timer", category: null }).map((p) => p.id)).toEqual(["timer", "time-left"]);
    expect(filterPlugins(all, cat, { query: "", category: null }).map((p) => p.id)).toEqual(["time-left", "timer", "song", "cafe"]);
    expect(filterPlugins(all, cat, { query: "", category: "media" }).map((p) => p.id)).toEqual(["song"]);
    expect(filterPlugins(all, cat, { query: "media", category: null }).map((p) => p.id)).toEqual(["song"]);
    expect(filterPlugins(all, cat, { query: "nothing like this", category: null })).toEqual([]);
  });
  test("the real catalogue finds its own plugins", () => {
    expect(filterPlugins(plugins, catalog, { query: "notes", category: null })[0]?.id).toBe("quick-note");
    expect(filterPlugins(plugins, catalog, { query: "time zone", category: null })[0]?.id).toBe("world-clock");
  });
});

describe("shelf and Library", () => {
  test("featuredPlugins keeps only featured ones, in featured order", () => {
    const list = [plugin({ id: "x", featured: 3 }), plugin({ id: "y" }), plugin({ id: "z", featured: 1 }), plugin({ id: "w", featured: 2 })];
    expect(featuredPlugins(list).map((p) => p.id)).toEqual(["z", "w", "x"]);
  });
  test("the real shelf has at most 5, with distinct order numbers", () => {
    const shelf = featuredPlugins(plugins);
    expect(shelf.length).toBeGreaterThan(0);
    expect(shelf.length).toBeLessThanOrEqual(5);
    expect(new Set(shelf.map((p) => p.featured)).size).toBe(shelf.length);
  });
  test("pluginLibrary splits what's on this PC and skips what isn't", () => {
    const list = [plugin({ id: "a" }), plugin({ id: "b" }), plugin({ id: "c" }), plugin({ id: "d" })];
    const lib = pluginLibrary(list, [info("a", { enabled: true }), info("b"), info("c", { error: "missing entry" })]);
    expect(lib.on.map((p) => p.id)).toEqual(["a"]);
    expect(lib.off.map((p) => p.id)).toEqual(["b"]);
    expect(lib.broken.map((p) => p.id)).toEqual(["c"]);
    expect(lib.count).toBe(3);
    expect(librarySummary(lib)).toBe("1 on · 1 off · 1 to fix");
  });
  test("librarySummary leaves out empty groups", () => {
    expect(librarySummary({ on: [], off: [], broken: [], count: 0 })).toBe("");
    const two = [plugin({ id: "a" }), plugin({ id: "b" })];
    expect(librarySummary({ on: two, off: [], broken: [], count: 2 })).toBe("2 on");
  });
});

describe("installFiles and sideloaded", () => {
  test("installFiles writes the manifest and the entry under the plugin's own folder", () => {
    const p = plugins.find((x) => x.id === "quick-note")!;
    const files = installFiles(p);
    expect(files.map((f) => f.path)).toEqual(["quick-note/lensplugin.json", "quick-note/index.html"]);
    expect(JSON.parse(files[0].text)).toEqual(p.manifest);
    expect(files[1].text).toBe(p.html!);
  });
  test("installFiles has nothing to write for a plugin without bundled files", () => {
    expect(installFiles(plugin({ html: undefined }))).toEqual([]);
  });
  test("sideloaded lists unknown plugins, broken ones too (so they can be removed), marked as from a file", () => {
    const out = sideloaded(
      [info("clock"), info("mine", { manifest: manifest({ id: "mine", author: "", slot: "topbar-left", description: "Mine." }) }), info("gone", { manifest: null })],
      catalog,
    );
    expect(out.map((p) => p.id)).toEqual(["mine", "gone"]);
    expect(out[1]).toMatchObject({ trust: "file", category: "yours", manifest: { id: "gone", name: "gone", permissions: [] } });
    expect(pluginStatus("gone", [info("gone", { manifest: null })])).toBe("broken");
    expect(out[0]).toMatchObject({ trust: "file", maker: "Unknown", category: "yours", size: "small", tagline: "Mine.", icon: "plugin", dir: "C:\\plugins\\mine" });
    expect(out[0].html).toBeUndefined();
    const wide = sideloaded([info("w")], catalog);
    expect(wide[0].size).toBe("wide");
  });
  test("storePlugins joins rows with their bundles in catalogue order and drops rows without one", () => {
    expect(plugins.map((p) => p.id)).toEqual(catalog.plugins.map((p) => p.id));
    const partial = storePlugins(catalog, FIRST_PARTY.filter((b) => b.id !== "clock"));
    expect(partial.some((p) => p.id === "clock")).toBe(false);
  });
});

describe("catalogProblems", () => {
  test("the real catalogue is sound", () => {
    expect(catalogProblems(catalog, FIRST_PARTY)).toEqual([]);
  });
  test("reports each kind of problem", () => {
    const bundled: BundledPlugin[] = [
      { id: "a", manifest: manifest({ id: "a" }), html: "" },
      { id: "b", manifest: manifest({ id: "not-b" }), html: "" },
      { id: "c", manifest: manifest({ id: "c" }), html: "" },
    ];
    const row = (id: string, over: Record<string, unknown> = {}) => ({
      id, dir: `x/${id}`, category: "time", tagline: "Fine", icon: "clock", trust: "campton", maker: "Campton", size: "small", ...over,
    });
    const bad = {
      version: 1,
      updated: "2026-12-04",
      categories: [{ id: "time", title: "Time" }],
      plugins: [
        row("a"),
        row("a"),
        row("b"),
        row("c", { category: "nope", tagline: "x".repeat(61), maker: "Someone" }),
        row("d", { tagline: "Ends with a stop." }),
        row("e", { tagline: "  " }),
      ],
    } as PluginCatalog;
    const problems = catalogProblems(bad, bundled);
    expect(problems).toContain("a: listed twice");
    expect(problems).toContain("b: manifest id is 'not-b'");
    expect(problems).toContain("c: unknown category 'nope'");
    expect(problems).toContain("c: tagline must be 1 to 60 characters");
    expect(problems).toContain("c: first-party plugins are made by Campton");
    expect(problems).toContain("d: tagline is a label, no full stop");
    expect(problems).toContain("d: no bundled files");
    expect(problems).toContain("e: tagline must be 1 to 60 characters");
  });
});

// ------------------------------------------------------------------------------------------
// The bundle itself
// ------------------------------------------------------------------------------------------

const SLOTS = ["topbar-left", "topbar-right", "dock", "widgets"];
const PERMS: PluginPermission[] = ["telemetry", "media", "storage", "notifications", "launch-apps", "open-urls"];
const METHOD_NEEDS: Record<string, PluginPermission | null> = {
  "time.now": null,
  "theme.get": null,
  "telemetry.get": "telemetry",
  "media.get": "media",
  "storage.get": "storage",
  "storage.set": "storage",
  notify: "notifications",
  "apps.launch": "launch-apps",
  "url.open": "open-urls",
};

describe("the first-party bundle", () => {
  test("is up to date (run: node tools/plugins/build-catalog.mjs)", () => {
    const now = readFileSync(join(root, "src", "store", "firstParty.generated.ts"), "utf8");
    expect(now === render()).toBe(true);
  });

  for (const row of catalog.plugins) {
    const b = FIRST_PARTY.find((x) => x.id === row.id)!;
    describe(row.id, () => {
      test("has a bundle", () => expect(b).toBeDefined());
      const m = b?.manifest;
      const html = b?.html ?? "";

      test("manifest passes the limits in docs/PLUGINS.md", () => {
        expect(m.id).toMatch(/^[a-z0-9-]{1,40}$/);
        expect(row.dir.split("/").pop()).toBe(m.id);
        expect(m.name.length).toBeGreaterThan(0);
        expect(m.name.length).toBeLessThanOrEqual(48);
        expect(m.description.length).toBeGreaterThan(0);
        expect(m.description.length).toBeLessThanOrEqual(200);
        expect(m.version).toMatch(/^\d+\.\d+\.\d+$/);
        expect(SLOTS).toContain(m.slot);
        expect(m.entry).toMatch(/^[\w-]+\.html$/);
        for (const p of m.permissions) expect(PERMS).toContain(p);
        expect(new Set(m.permissions).size).toBe(m.permissions.length);
        expect(m.refreshIntervalMs === 0 || (m.refreshIntervalMs >= 1000 && m.refreshIntervalMs <= 3_600_000)).toBe(true);
        if (m.width != null) expect(m.width >= 16 && m.width <= 320).toBe(true);
        if (m.height != null) expect(m.height >= 16 && m.height <= 480).toBe(true);
      });

      test("bundle matches the files on disk", () => {
        const onDisk = JSON.parse(readFileSync(join(root, row.dir, "lensplugin.json"), "utf8"));
        expect(m).toEqual(onDisk);
      });

      test("html reaches nothing outside itself", () => {
        expect(html).not.toMatch(/https?:\/\//i);
        expect(html).not.toMatch(/<link\b/i);
        expect(html).not.toMatch(/<iframe\b/i);
        expect(html).not.toMatch(/<(frame|object|embed|base|form)\b/i);
        expect(html).not.toMatch(/url\(\s*['"]?(?!data:)[^)'"\s]/i);
        for (const src of html.matchAll(/\b(?:src|href)\s*=\s*["']?([^"'\s>]*)/gi)) expect(src[1]).toMatch(/^data:/);
        expect(html).not.toMatch(/\b(fetch|XMLHttpRequest|WebSocket|EventSource|importScripts)\s*\(/);
      });

      test("only asks for what its manifest allows", () => {
        const methods = [...html.matchAll(/lens\.request\(\s*["']([\w.]+)["']/g)].map((x) => x[1]);
        for (const method of methods) {
          expect(Object.keys(METHOD_NEEDS)).toContain(method);
          const need = METHOD_NEEDS[method];
          if (need) expect(m.permissions).toContain(need);
        }
        // A permission nobody uses is a permission the store shouldn't show.
        for (const p of m.permissions) expect(methods.some((x) => METHOD_NEEDS[x] === p)).toBe(true);
      });

      // Campton's rule for his own plugins: full-strength text, flat matte. The four examples in
      // plugins/examples predate it and are seeded by Rust, so the check covers first-party only.
      if (row.dir.startsWith("plugins/first-party/")) {
        test("uses full-strength text and stays flat", () => {
          expect(html).not.toMatch(/--lens-fg-(muted|secondary)/);
          expect(html).not.toMatch(/(box|text)-shadow|drop-shadow|gradient\(|backdrop-filter|filter:\s*blur/);
          expect(html).not.toMatch(/(^|[;{\s])opacity\s*:\s*0?\.\d/m);
          expect(html.length).toBeLessThan(6 * 1024);
          expect(m.author).toBe("Campton");
        });
      }
    });
  }
});
