// Lens Browser settings saved as changes (docs/plans/settings-overhaul.md): a window sends only
// what it changed, one save at a time, and news from the browser never undoes a change on its way.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_SIDEBAR, SIDEBAR_WIDTH } from "../browser/api";
import { WHOLE, createSaver, diffSettings, layPatch, overlayView, type SettingsPatch } from "../browser/settingsSave";

const root = join(import.meta.dir, "../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

const settings = () => ({
  searchEngine: "duckduckgo",
  blockTrackers: true,
  siteZoom: { "a.example": 1.25, "b.example": 0.9 } as Record<string, number>,
  permissionDefaults: { camera: "ask" } as Record<string, string>,
  linkRules: [{ host: "a.example", open: "lens" }],
  appearance: {
    accent: "#ff5500" as string | null,
    tabsLayout: "vertical",
    dither: 40,
    sidebar: { width: 272, mode: "full" },
    look: { colors: { ink: "#111111", paper: "#fafafa" } as Record<string, string>, radius: 12 },
  },
});

/** Timers the test fires by hand. */
function clock() {
  let next = 1;
  const waiting = new Map<number, () => void>();
  return {
    setTimer: (fn: () => void) => { waiting.set(next, fn); return next++; },
    clearTimer: (id: unknown) => void waiting.delete(id as number),
    tick() { const all = [...waiting.values()]; waiting.clear(); all.forEach((fn) => fn()); },
    get waiting() { return waiting.size; },
  };
}

/** A backend: holds the settings, answers each save when the test says so. */
function backend() {
  let held = settings() as Record<string, unknown>;
  const got: SettingsPatch[] = [];
  const answers: (() => void)[] = [];
  return {
    got,
    get held() { return held; },
    send(patch: SettingsPatch) {
      got.push(patch);
      return new Promise<{ state: { settings: Record<string, unknown> } }>((resolve) => {
        answers.push(() => { held = layPatch(held, patch); resolve({ state: { settings: held } }); });
      });
    },
    answer() { answers.shift()?.(); },
  };
}

const settle = () => new Promise<void>((r) => setTimeout(r, 0));

describe("a settings change is only what changed", () => {
  test("one switch sends one field", () => {
    const s = settings();
    expect(diffSettings(s, { ...s, blockTrackers: false })).toEqual({ blockTrackers: false });
  });

  test("nothing changed sends nothing", () => {
    expect(diffSettings(settings(), settings())).toBeNull();
  });

  test("a nested change sends only its own branch", () => {
    const s = settings();
    const next = { ...s, appearance: { ...s.appearance, sidebar: { ...s.appearance.sidebar, width: 320 } } };
    expect(diffSettings(s, next)).toEqual({ appearance: { sidebar: { width: 320 } } });
  });

  test("a list goes whole", () => {
    const s = settings();
    expect(diffSettings(s, { ...s, linkRules: [] })).toEqual({ linkRules: [] });
  });

  test("a map of sites goes whole, so a site taken out stays out", () => {
    const s = settings();
    const patch = diffSettings(s, { ...s, siteZoom: { "a.example": 1.25 } });
    expect(patch).toEqual({ siteZoom: { "a.example": 1.25 } });
    expect(layPatch(s, patch).siteZoom).toEqual({ "a.example": 1.25 });
  });

  test("your own colours go whole too", () => {
    const s = settings();
    const next = { ...s, appearance: { ...s.appearance, look: { ...s.appearance.look, colors: { ink: "#000000" } } } };
    const patch = diffSettings(s, next);
    expect(patch).toEqual({ appearance: { look: { colors: { ink: "#000000" } } } });
    expect(layPatch(s, patch).appearance.look).toEqual({ colors: { ink: "#000000" }, radius: 12 });
  });

  test("no accent is a value that gets sent", () => {
    const s = settings();
    expect(diffSettings(s, { ...s, appearance: { ...s.appearance, accent: null } })).toEqual({ appearance: { accent: null } });
  });

  test("a field left out is left alone", () => {
    const s = settings();
    expect(diffSettings(s, { blockTrackers: true })).toBeNull();
    expect(diffSettings(s, { blockTrackers: undefined })).toBeNull();
  });

  test("an older copy can't put back what another window changed", () => {
    // The Lens Settings card read the settings, then the browser picked horizontal tabs.
    const cardCopy = settings();
    const now = layPatch(settings(), { appearance: { tabsLayout: "horizontal" } });
    const cardPatch = diffSettings(cardCopy, { ...cardCopy, searchEngine: "brave" });
    const after = layPatch(now, cardPatch);
    expect(after.searchEngine).toBe("brave");
    expect(after.appearance.tabsLayout).toBe("horizontal");
  });

  test("laying no change returns the same object, so nothing redraws", () => {
    const s = settings();
    expect(layPatch(s, null)).toBe(s);
  });

  test("laying a change leaves the original alone", () => {
    const s = settings();
    layPatch(s, { appearance: { dither: 0 } });
    expect(s.appearance.dither).toBe(40);
  });
});

describe("saves go in order, one at a time", () => {
  test("a dragged slider is one save, with the last value", async () => {
    const c = clock();
    const b = backend();
    const saver = createSaver(b.send, c);
    for (const dither of [41, 47, 55, 60]) saver.queue({ appearance: { dither } });
    expect(b.got).toEqual([]);
    expect(c.waiting).toBe(1);
    c.tick();
    expect(b.got).toEqual([{ appearance: { dither: 60 } }]);
    b.answer();
    await settle();
    expect(saver.unsaved()).toBe(false);
  });

  test("two different changes in one burst travel together", () => {
    const c = clock();
    const b = backend();
    const saver = createSaver(b.send, c);
    saver.queue({ appearance: { dither: 10 } });
    saver.queue({ blockTrackers: false });
    c.tick();
    expect(b.got).toEqual([{ appearance: { dither: 10 }, blockTrackers: false }]);
  });

  test("a change made while a save is on its way waits for it", async () => {
    const c = clock();
    const b = backend();
    const saver = createSaver(b.send, c);
    saver.queue({ appearance: { tabsLayout: "horizontal" } });
    c.tick();
    saver.queue({ appearance: { tabsLayout: "vertical" } });
    c.tick();
    expect(b.got.length).toBe(1);
    b.answer();
    await settle();
    expect(b.got.length).toBe(2);
    b.answer();
    await settle();
    expect((b.held.appearance as { tabsLayout: string }).tabsLayout).toBe("vertical");
    expect(saver.unsaved()).toBe(false);
  });

  test("flush sends now and waits for everything", async () => {
    const c = clock();
    const b = backend();
    const saver = createSaver(b.send, c);
    saver.queue({ blockTrackers: false });
    let done = false;
    void saver.flush().then(() => { done = true; });
    expect(b.got.length).toBe(1);
    expect(c.waiting).toBe(0);
    saver.queue({ searchEngine: "brave" });
    let second = false;
    void saver.flush().then(() => { second = true; });
    b.answer();
    await settle();
    expect(done).toBe(false);
    expect(b.got.length).toBe(2);
    b.answer();
    await settle();
    expect(done).toBe(true);
    expect(second).toBe(true);
    expect(b.held.searchEngine).toBe("brave");
  });

  test("flush with nothing waiting does nothing", async () => {
    const b = backend();
    const saver = createSaver(b.send, clock());
    await saver.flush();
    expect(b.got).toEqual([]);
  });

  test("an empty change is not a save", () => {
    const c = clock();
    const b = backend();
    const saver = createSaver(b.send, c);
    saver.queue(null);
    expect(c.waiting).toBe(0);
    expect(saver.unsaved()).toBe(false);
  });
});

describe("news from the browser doesn't undo a change on its way", () => {
  test("old settings arriving mid-save still show the new choice", async () => {
    const c = clock();
    const b = backend();
    const saver = createSaver(b.send, c);
    saver.queue({ appearance: { tabsLayout: "horizontal" } });
    // Before the save leaves, and while it is away, a tab's title changes: the news carries the old settings.
    const stale = { state: { settings: settings() }, tabs: 3 };
    expect(overlayView(saver, stale).state.settings.appearance.tabsLayout).toBe("horizontal");
    c.tick();
    expect(overlayView(saver, stale).state.settings.appearance.tabsLayout).toBe("horizontal");
    expect(overlayView(saver, stale).tabs).toBe(3);
    b.answer();
    await settle();
    // Confirmed: the backend's word is shown as it is.
    const fresh = { state: { settings: b.held } };
    expect(overlayView(saver, fresh)).toBe(fresh);
  });

  test("a later change sits on top of the one being saved", () => {
    const c = clock();
    const b = backend();
    const saver = createSaver(b.send, c);
    saver.queue({ appearance: { dither: 10 } });
    c.tick();
    saver.queue({ appearance: { dither: 20 } });
    expect(saver.overlay(settings()).appearance.dither).toBe(20);
  });

  test("with nothing unsaved the view passes through untouched", () => {
    const saver = createSaver(backend().send, clock());
    const view = { state: { settings: settings() } };
    expect(overlayView(saver, view)).toBe(view);
    expect(overlayView(saver, null)).toBeNull();
  });
});

describe("a save that fails or is dropped", () => {
  test("a failed save tells the window and lets the next one through", async () => {
    const c = clock();
    const errors: unknown[] = [];
    const sent: SettingsPatch[] = [];
    let fail = true;
    const saver = createSaver<string>((patch) => {
      sent.push(patch);
      return fail ? Promise.reject(new Error("no")) : Promise.resolve("ok");
    }, c);
    const saved: string[] = [];
    saver.listen({ saved: (v) => saved.push(v), failed: (e) => errors.push(e) });
    saver.queue({ blockTrackers: false });
    c.tick();
    await settle();
    expect(errors.length).toBe(1);
    expect(saver.unsaved()).toBe(false);
    fail = false;
    saver.queue({ blockTrackers: true });
    c.tick();
    await settle();
    expect(saved).toEqual(["ok"]);
    expect(sent.length).toBe(2);
  });

  test("Reset forgets changes that haven't left yet", () => {
    const c = clock();
    const b = backend();
    const saver = createSaver(b.send, c);
    saver.queue({ appearance: { dither: 99 } });
    saver.drop();
    c.tick();
    expect(b.got).toEqual([]);
    expect(saver.unsaved()).toBe(false);
  });

  test("a window that stops listening hears nothing more", async () => {
    const c = clock();
    const b = backend();
    const saver = createSaver(b.send, c);
    let heard = 0;
    const stop = saver.listen({ saved: () => { heard += 1; } });
    stop();
    saver.queue({ blockTrackers: false });
    c.tick();
    b.answer();
    await settle();
    expect(heard).toBe(0);
  });
});

describe("the window and the backend agree", () => {
  const rust = read("src-tauri/src/browser/settings_patch.rs");
  const model = read("src-tauri/src/browser/model.rs");

  test("the maps replaced whole are the same list on both sides", () => {
    const line = rust.match(/pub const WHOLE: \[&\[&str\]; (\d+)\] = \[(.*)\];/);
    expect(line).not.toBeNull();
    const paths = [...line![2].matchAll(/&\[([^\]]*)\]/g)].map((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((k) => k[1]));
    expect(paths).toEqual(WHOLE.map((p) => [...p]));
    expect(Number(line![1])).toBe(WHOLE.length);
  });

  test("the pane's width limits are the same on both sides", () => {
    expect(Number(model.match(/pub const SIDEBAR_WIDTH_MIN: u16 = (\d+);/)![1])).toBe(SIDEBAR_WIDTH.min);
    expect(Number(model.match(/pub const SIDEBAR_WIDTH_MAX: u16 = (\d+);/)![1])).toBe(SIDEBAR_WIDTH.max);
    expect(Number(model.match(/Self \{ width: (\d+), mode: "full"/)![1])).toBe(DEFAULT_SIDEBAR.width);
  });

  test("every window saves changes, never its whole copy", () => {
    for (const file of ["src/browser/BrowserSurface.tsx", "src/components/BrowserCard.tsx", "src/components/SavedThemesCard.tsx", "src/browser/settings/SettingsPage.tsx"]) {
      expect(/\bsettingsSet\(/.test(read(file))).toBe(false);
    }
  });

  test("the backend does a change's own work only", () => {
    const cmd = read("src-tauri/src/commands/browser.rs");
    expect(cmd.includes("settings_patch::effects(")).toBe(true);
    expect(cmd.includes("pub async fn browser_settings_patch(")).toBe(true);
    expect(read("src-tauri/src/lib.rs").includes("commands::browser::browser_settings_patch")).toBe(true);
  });
});

describe("the settings wheel is always somewhere", () => {
  const side = read("src/browser/Sidebar.tsx");
  const surface = read("src/browser/BrowserSurface.tsx");

  test("the pane keeps it at its foot, whatever the foot shows", () => {
    // Full foot, slim row and the stack each draw the one gear.
    expect(side.match(/\{gear\}/g)?.length).toBe(3);
    expect(side.includes("lb-top-gear")).toBe(false);
  });

  test("with no pane showing it moves to the top row", () => {
    // Booleans, so a miss doesn't print the whole file.
    expect(/sideOpen && !horizontal \? null : \(\s*<button[^>]*lb-top-settings/.test(surface)).toBe(true);
  });
});
