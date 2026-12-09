import { describe, expect, test } from "bun:test";
import { DEFAULT_GOOGLE_APPS, GOOGLE_APPS, googleFileOf, googlePrefs, googleRecents, googleTiles, toggleApp, turnOn } from "../browser/googleApps";
import { launcherItems } from "../browser/NewLauncher";
import { applyDraft, initialDraft, summary } from "../browser/setupFlow";
import type { BrowserSettings, HistoryEntry } from "../browser/api";

const h = (url: string, title: string, lastVisitMs: number): HistoryEntry => ({ url, title, lastVisitMs, visits: 1 });

describe("Google apps in the + list", () => {
  test("off until turned on, and nothing shows while off", () => {
    expect(googlePrefs(undefined).on).toBe(false);
    expect(googleTiles(googlePrefs(undefined))).toEqual([]);
    expect(launcherItems({ ai: false, hasTab: false, store: true }).some((i) => i.id.startsWith("g"))).toBe(false);
  });

  test("turning on keeps earlier picks, or starts with the six defaults", () => {
    expect(turnOn(undefined).apps).toEqual(DEFAULT_GOOGLE_APPS);
    expect(turnOn({ on: false, apps: ["keep", "docs"] }).apps).toEqual(["keep", "docs"]);
    expect(turnOn({ apps: [] }).apps).toEqual(DEFAULT_GOOGLE_APPS);
  });

  test("saved prefs are cleaned", () => {
    const p = googlePrefs({ on: true, apps: ["docs", "docs", "nope" as never], opens: "x" as never, account: 99 });
    expect(p.apps).toEqual(["docs"]);
    expect(p.opens).toBe("home");
    expect(p.account).toBe(4);
  });

  test("toggling an app keeps the catalogue order", () => {
    const p = toggleApp({ ...turnOn(undefined), apps: ["gmail"] }, "docs");
    expect(p.apps).toEqual(["docs", "gmail"]);
    expect(toggleApp(p, "docs").apps).toEqual(["gmail"]);
  });

  test("tiles open the app's home or a new file, for the picked account", () => {
    const on = turnOn(undefined);
    expect(googleTiles(on)[0]).toMatchObject({ id: "docs", url: "https://docs.google.com/document/u/0/" });
    const make = googleTiles({ ...on, opens: "new", account: 1 });
    expect(make.find((t) => t.id === "docs")!.url).toBe("https://docs.google.com/document/u/1/create");
    expect(make.find((t) => t.id === "docs")!.line).toBe("A new document");
    // Drive has no "new": it opens as usual.
    expect(make.find((t) => t.id === "drive")!.url).toBe("https://drive.google.com/drive/u/1/my-drive");
    // Every app's addresses are https Google addresses.
    for (const a of GOOGLE_APPS) for (const u of [a.home(2), a.make?.(2)].filter(Boolean) as string[]) expect(new URL(u).hostname.endsWith(".google.com")).toBe(true);
  });

  test("files are told apart by app and id", () => {
    expect(googleFileOf("https://docs.google.com/document/d/1AbCdEfGhIjKlMn/edit")).toEqual({ app: "docs", id: "1AbCdEfGhIjKlMn" });
    expect(googleFileOf("https://docs.google.com/spreadsheets/u/1/d/1AbCdEfGhIjKlMn/edit#gid=0")).toEqual({ app: "sheets", id: "1AbCdEfGhIjKlMn" });
    expect(googleFileOf("https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view")).toEqual({ app: "drive", id: "1AbCdEfGhIjKlMn" });
    expect(googleFileOf("https://docs.google.com/document/u/0/")).toBeNull();
    expect(googleFileOf("http://docs.google.com/document/d/1AbCdEfGhIjKlMn/edit")).toBeNull();
    expect(googleFileOf("https://evil.example/document/d/1AbCdEfGhIjKlMn/edit")).toBeNull();
  });

  test("recent files: newest first, once each, only kept apps, titles cleaned", () => {
    const entries = [
      h("https://docs.google.com/document/d/1DocAAAAAAAA/edit", "Plan - Google Docs", 10),
      h("https://docs.google.com/document/d/1DocAAAAAAAA/edit?tab=t.0", "Plan - Google Docs", 30),
      h("https://docs.google.com/presentation/d/1SlideBBBBBB/edit", "Pitch - Google Slides", 20),
      h("https://docs.google.com/forms/d/1FormCCCCCCC/edit", "Survey - Google Forms", 40),
      h("https://docs.google.com/spreadsheets/d/1SheetDDDDDD/edit", "", 5),
      h("https://example.com/", "Not Google", 50),
    ];
    const on = turnOn(undefined); // forms isn't a default app
    expect(googleRecents(entries, on).map((f) => [f.app, f.title])).toEqual([["docs", "Plan"], ["slides", "Pitch"], ["sheets", "A file in Google Sheets"]]);
    expect(googleRecents(entries, { ...on, recent: false })).toEqual([]);
    expect(googleRecents(entries, { ...on, on: false })).toEqual([]);
  });

  test("the + list shows the tiles, the files and the way to change them", () => {
    const on = turnOn(undefined);
    const files = googleRecents([h("https://docs.google.com/document/d/1DocAAAAAAAA/edit", "Plan - Google Docs", 1)], on);
    const items = launcherItems({ ai: false, hasTab: false, store: true, google: googleTiles(on), googleFiles: files });
    expect(items.filter((i) => i.id === "google").map((i) => i.label)).toEqual(["Docs", "Sheets", "Slides", "Drive", "Gmail", "Calendar"]);
    expect(items.find((i) => i.id === "gfile")).toMatchObject({ label: "Plan", url: "https://docs.google.com/document/d/1DocAAAAAAAA/edit" });
    expect(items.some((i) => i.id === "gedit")).toBe(true);
    // Files never show without the tiles.
    expect(launcherItems({ ai: false, hasTab: false, store: true, googleFiles: files }).some((i) => i.id === "gfile")).toBe(false);
  });

  test("setup offers it on the import step and only Done writes it", () => {
    const s = { searchUrl: "https://duckduckgo.com/?q={q}", blockTrackers: true } as BrowserSettings;
    const d = initialDraft(s);
    expect(d.googleApps).toBe(false);
    expect(applyDraft(s, d).googleApps).toBeUndefined();
    const on = applyDraft(s, { ...d, googleApps: true });
    expect(on.googleApps).toMatchObject({ on: true, apps: DEFAULT_GOOGLE_APPS });
    expect(summary({ ...d, googleApps: true }, s).some((l) => l.startsWith("Google apps in the + list: Docs, Sheets"))).toBe(true);
    // Turning it off in setup keeps the apps you had picked.
    const off = applyDraft({ ...s, googleApps: { ...turnOn(undefined), apps: ["keep"] } }, { ...d, googleApps: false });
    expect(off.googleApps).toMatchObject({ on: false, apps: ["keep"] });
  });
});

test("each Google tile's tint in layout.css matches googleApps.ts", async () => {
  const css = await Bun.file(new URL("../browser/layout.css", import.meta.url)).text();
  for (const a of GOOGLE_APPS) expect(css).toContain(`[data-g="${a.id}"] { --lb-g: ${a.tint}; }`);
});
