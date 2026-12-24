// Lens search finds each setting Lens has (src/search/lensPlaces.ts), and Enter goes to the control
// itself. It must not push anything out of its place: apps, pages and files keep theirs.
import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const sent: { name: string; payload: unknown }[] = [];
mock.module("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string) => (cmd === "is_surface_visible_cmd" ? true : null),
  transformCallback: () => 0,
  convertFileSrc: (p: string) => p,
  isTauri: () => false,
}));
mock.module("@tauri-apps/api/event", () => ({
  listen: async () => () => undefined,
  emit: async (name: string, payload: unknown) => void sent.push({ name, payload }),
  emitTo: async () => undefined,
}));

import { ARCADE_ON, PETS_ON } from "../features";
import { GUIDE_EVENTS } from "../guide/coach";
import { GUIDE_INDEX } from "../guide/indexData";
import { rankItems, type SearchItem } from "../search/engine";
import { lensFeatureItems } from "../search/lensFeatures";
import { placeItems, readyPlaces } from "../search/lensPlaces";
import { LENS_PLACES } from "../search/lensPlacesData";
import { SETTINGS_PAGES } from "../search/settingsIndex";
import { resolveTarget } from "../settings/registry";
import { placesOf } from "../../tools/guide/places.mjs";

const g = globalThis as Record<string, unknown>;
const windowBefore = Object.getOwnPropertyDescriptor(globalThis, "window");
beforeAll(() => {
  g.window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
});
afterAll(() => {
  if (windowBefore) Object.defineProperty(globalThis, "window", windowBefore);
  else delete g.window;
});
afterEach(() => {
  sent.length = 0;
});

const places = readyPlaces(LENS_PLACES);
const other = (kind: SearchItem["kind"], title: string): SearchItem => ({ key: `${kind}:${title}`, kind, title, run: () => {} });
const corpus: SearchItem[] = [
  ...["Spotify", "Google Chrome", "Microsoft Edge", "Clock", "Sound Recorder", "Apple Music", "Notepad"].map((t) => other("app", t)),
  ...SETTINGS_PAGES.map((s) => ({ ...other("setting", s.title), key: `setting:${s.uri}`, keywords: s.keywords })),
  ...lensFeatureItems(),
  ...["report.docx", "Weekly report.docx", "setup.exe", "timing.xlsx", "spotlight.png"].map((t) => other("file", t)),
];
const usage = { items: {}, queries: {} };
const find = (q: string) => rankItems(q, [...corpus, ...placeItems(q, places)], { usage, nowSec: 1_800_000_000 });
const isPlace = (i: SearchItem) => i.key.startsWith("lens-place:");
/** What a row reads as: its name and where it is. */
const row = (i: SearchItem) => `${i.title}, ${i.subtitle}`;
const placesFor = (q: string) => find(q).filter(isPlace).map(row);

describe("the list", () => {
  test("is the Guide's, as it is now", () => {
    const index = JSON.parse(readFileSync(join(import.meta.dir, "../guide/index.json"), "utf8"));
    expect(JSON.stringify(LENS_PLACES)).toBe(JSON.stringify(placesOf(index)));
    expect(LENS_PLACES.length).toBeGreaterThan(400);
  });

  test("every one is an entry of the Guide with a page to open, and is there once", () => {
    const known = new Map(GUIDE_INDEX.entries.map((e) => [e.id, e]));
    const rows = new Set<string>();
    for (const p of places) {
      const entry = known.get(p.id);
      expect(entry?.target, p.id).toMatchObject(p.target);
      expect(p.target.label ?? p.title, p.id).toBe(entry!.target!.label!);
      expect(resolveTarget(p.target.tab), p.id).toBeTruthy();
      rows.add(`${p.title} ${p.where.join(" ")}`.toLowerCase());
    }
    expect(rows.size).toBe(places.length);
  });

  test("what this build doesn't show is not found, and neither is what only opens Windows Settings", () => {
    if (!PETS_ON) expect(places.filter((p) => p.target.tab === "pets")).toEqual([]);
    if (!ARCADE_ON) expect(places.filter((p) => p.target.section === "arcade")).toEqual([]);
    const links = new Set(GUIDE_INDEX.entries.filter((e) => e.link).map((e) => e.id));
    expect(links.size).toBeGreaterThan(20);
    expect(places.filter((p) => links.has(p.id))).toEqual([]);
  });
});

describe("finding one", () => {
  test("by its name, in the words and the spelling people use", () => {
    const first: [string, string][] = [
      ["icon size", "Icon size, Lens Settings › Dock & Bar › Layout"],
      ["dock icon size", "Icon size, Lens Settings › Dock & Bar › Layout"],
      ["how do i change the icon size", "Icon size, Lens Settings › Dock & Bar › Layout"],
      ["click ripples", "Click ripples, Lens Settings › Appearance › Mouse pointer"],
      ["accent color", "Accent colour, Lens Settings › Appearance"],
      ["doubleclick speed", "Double-click speed, Lens Settings › Appearance › Mouse pointer"],
      ["top bar clock", "Clock, Lens Settings › Dock & Bar › Top Bar"],
      ["screenshot shortcut", "Shortcut, Lens Settings › Lens Magic › Lens Snip"],
      ["transparency", "Glass opacity, Lens Settings › Appearance"],
      ["dock position", "Screen edge, Lens Settings › Dock & Bar › Layout"],
    ];
    for (const [q, want] of first) expect(row(find(q)[0]), q).toBe(want);
    expect(placesFor("mouse speed")[0]).toBe("Pointer speed, Lens Settings › Appearance › Mouse pointer");
    expect(placesFor("hide taskbar")[0]).toBe("Hide the Windows taskbar, Lens Settings › Dock & Bar › Behaviour");
  });

  test("the same name in several places says where each one is", () => {
    expect(placesFor("auto-hide").sort()).toEqual([
      "Auto-hide, Lens Settings › Dock & Bar › Behaviour",
      "Auto-hide, Lens Settings › Dock & Bar › Top Bar",
      "Auto-hide, Lens Settings › Lens Magic › Selection bar",
    ]);
    expect(placesFor("autohide").sort()).toEqual(placesFor("auto-hide").sort());
    // Written the way Lens writes it, that is the setting and not a word like any other.
    expect(isPlace(find("auto-hide")[0])).toBe(true);
    expect(placesFor("auto-hide top bar")).toEqual(["Auto-hide, Lens Settings › Dock & Bar › Top Bar"]);
  });

  test("only for words that are in it", () => {
    for (const q of ["ic", "the", "settings", "weekly report", "mute spotify", "search youtube for cats"]) expect(placesFor(q), q).toEqual([]);
    // "wi" and "fi" are not "window" and "fills".
    expect(placesFor("wi-fi")).toEqual(["Wi-Fi, Lens Settings › Network & Bluetooth", "Wi-Fi networks, Lens Settings › Network & Bluetooth"]);
  });
});

describe("what was there keeps its place", () => {
  test("apps, windows, pages and files that match come before a setting found by one word", () => {
    for (const [q, first] of [
      ["spotify", "Spotify"],
      ["music", "Lens Music"],
      ["edge", "Microsoft Edge"],
      ["clock", "Clock"],
      ["sound", "Sound"],
      ["taskbar", "Taskbar"],
      ["setup", "setup.exe"],
      ["timing", "timing.xlsx"],
      ["spotlight", "spotlight.png"],
    ]) {
      expect(find(q)[0].title, q).toBe(first);
    }
    const report = find("report").map((i) => i.title);
    expect(report.indexOf("Weekly report.docx")).toBeLessThan(report.indexOf("Report a problem or share an idea"));
    expect(find("now playing")[0].title).toBe("Lens Music");
    expect(find("play music")[0].title).toBe("Lens Music");
  });

  test("a few at a time, and more once settings are what was asked for", () => {
    expect(placeItems("size", places)).toHaveLength(4);
    expect(placeItems("size", places, 20).length).toBeGreaterThan(8);
  });
});

test("Enter opens its page and puts the ring round the control, with what it does", async () => {
  await find("click ripples").find(isPlace)!.run();
  expect(sent.map((e) => e.name)).toEqual(["lens://settings-tab", GUIDE_EVENTS.highlight]);
  expect(sent[0].payload).toBe("theme#pointer");
  expect(sent[1].payload).toMatchObject({ title: "Click ripples", target: { surface: "settings", tab: "theme", section: "pointer", inner: "effects", label: "Click ripples" } });
});

test("every search box has them, and loads the list only when somebody types", () => {
  const src = readFileSync(join(import.meta.dir, "../search/useUnifiedSearch.ts"), "utf8");
  expect(src).toContain("useLensPlaces(q.length > 2)");
  expect(src).toContain("items.push(...placeItems(q, places, category ? 20 : 4));");
  const list = readFileSync(join(import.meta.dir, "../search/lensPlaces.ts"), "utf8");
  expect(list).toContain('import("./lensPlacesData")');
  expect(list).not.toMatch(/from "\.\/lensPlacesData"/);
});
