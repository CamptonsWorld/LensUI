// Performance Wave A, less IPC (docs/plans/performance.md): window icons go by key and are
// fetched once per page, the Top Bar's media pill is pushed instead of polled, and polls that
// remain skip a render when nothing changed.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createIconCache, ICON_MISS_RETRY_MS, windowsSig } from "../hooks/windowIcons";
import { sameTopMedia, MEDIA_SAFETY_ASK_MS } from "../topbar/media";
import { samePolled } from "../components/SystemModuleShared";
import type { MediaNowPlaying, RunningWindow } from "../types/lens";

const src = (p: string) => readFileSync(join(import.meta.dir, "..", p), "utf8");
const rust = (p: string) => readFileSync(join(import.meta.dir, "..", "..", "src-tauri", "src", p), "utf8");

const win = (hwnd: number, iconKey: string | null, more: Partial<RunningWindow> = {}): RunningWindow => ({
  hwnd,
  title: `w${hwnd}`,
  processName: "app.exe",
  exePath: "C:\\app.exe",
  isFocused: false,
  isMinimized: false,
  isMaximized: false,
  iconDataUrl: null,
  iconKey,
  ...more,
});

describe("window icons by key", () => {
  test("each key is fetched once, then every list is filled in from the page cache", async () => {
    const asked: string[][] = [];
    const cache = createIconCache(async (keys) => {
      asked.push(keys);
      return Object.fromEntries(keys.map((k) => [k, `data:image/png;base64,${k}`]));
    });
    const list = [win(1, "a"), win(2, "a"), win(3, "b"), win(4, null)];
    const full = await cache.resolve(list);
    expect(asked).toEqual([["a", "b"]]);
    expect(full.map((w) => w.iconDataUrl)).toEqual(["data:image/png;base64,a", "data:image/png;base64,a", "data:image/png;base64,b", null]);
    // A focus change: same keys, no fetch, filled in at once (no frame without the icon).
    const next = [win(1, "a", { isFocused: true }), win(3, "b")];
    expect(cache.need(next)).toEqual([]);
    expect(cache.hydrate(next).map((w) => w.iconDataUrl)).toEqual(["data:image/png;base64,a", "data:image/png;base64,b"]);
    expect(asked.length).toBe(1);
  });

  test("two lists asking for the same new key share one fetch", async () => {
    let calls = 0;
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const cache = createIconCache(async (keys) => {
      calls++;
      await gate;
      return Object.fromEntries(keys.map((k) => [k, "data:x"]));
    });
    const p1 = cache.resolve([win(1, "k")]);
    const p2 = cache.resolve([win(2, "k")]);
    release();
    const [a, b] = await Promise.all([p1, p2]);
    expect(calls).toBe(1);
    expect(a[0].iconDataUrl).toBe("data:x");
    expect(b[0].iconDataUrl).toBe("data:x");
  });

  test("a key the backend can't answer is not asked again until the retry time", async () => {
    let t = 1000;
    let calls = 0;
    const cache = createIconCache(async () => {
      calls++;
      return {};
    }, () => t);
    const out = await cache.resolve([win(1, "gone")]);
    expect(out[0].iconDataUrl).toBeNull();
    expect(cache.need([win(1, "gone")])).toEqual([]);
    t += ICON_MISS_RETRY_MS;
    expect(cache.need([win(1, "gone")])).toEqual(["gone"]);
    expect(calls).toBe(1);
  });

  test("a failed fetch still shows the list, and asks again next time", async () => {
    const cache = createIconCache(async () => {
      throw new Error("ipc");
    });
    const out = await cache.resolve([win(1, "k")]);
    expect(out[0].iconDataUrl).toBeNull();
    expect(cache.need([win(1, "k")])).toEqual(["k"]);
  });

  test("inline icons (the full list, the site demo) are kept and learned", () => {
    const cache = createIconCache(async () => ({}));
    const out = cache.hydrate([win(1, "k", { iconDataUrl: "data:inline" })]);
    expect(out[0].iconDataUrl).toBe("data:inline");
    expect(cache.hydrate([win(2, "k")])[0].iconDataUrl).toBe("data:inline");
  });

  test("the render signature changes with focus and icon, not with identity", () => {
    expect(windowsSig([win(1, "a")])).toBe(windowsSig([win(1, "a")]));
    expect(windowsSig([win(1, "a")])).not.toBe(windowsSig([win(1, "a", { isFocused: true })]));
    expect(windowsSig([win(1, "a")])).not.toBe(windowsSig([win(1, "b")]));
  });

  test("the push carries keys, the hook listens only while shown, and the backend caches failures", () => {
    const setup = rust("app/setup.rs");
    expect(setup).toContain("list_running_windows_keyed()");
    expect(setup).toContain('emit("lens://windows-changed"');
    const hook = src("hooks/useLensState.ts");
    expect(hook).toContain('invoke<RunningWindow[]>("get_window_list_cmd")');
    expect(hook).toContain("stopListening()");
    const ww = rust("win_windows.rs");
    expect(ww).toContain("ICON_RETRY_LATER");
    expect(ww).not.toContain("Only cache successful icon extractions");
  });
});

describe("Top Bar media is pushed", () => {
  const m = (more: Partial<MediaNowPlaying> = {}): MediaNowPlaying =>
    ({ hasSession: true, isPlaying: true, title: "Song", artist: "Band", album: "", sourceApp: "Spotify.exe", thumbnailDataUrl: "data:art", positionMs: 0, durationMs: 0, updatedMs: 0, canSeek: false, ...more }) as MediaNowPlaying;

  test("a new snapshot of the same pill keeps the old one (no render)", () => {
    expect(sameTopMedia(m(), m({ positionMs: 9000, updatedMs: 5 }))).toBe(true);
    expect(sameTopMedia(m(), m({ isPlaying: false }))).toBe(false);
    expect(sameTopMedia(m(), m({ thumbnailDataUrl: null }))).toBe(false);
    expect(sameTopMedia(null, m())).toBe(false);
  });

  test("the 2-second poll is gone; a push and a slow safety ask replace it", () => {
    expect(MEDIA_SAFETY_ASK_MS).toBeGreaterThanOrEqual(10_000);
    const bar = src("surfaces/TopBarSurface.tsx");
    expect(bar).toContain('"lens://media-now"');
    expect(bar).not.toMatch(/setInterval\(pollMedia, 2000\)/);
    expect(rust("win_media.rs")).toContain('emit("lens://media-now"');
  });
});

describe("polls", () => {
  test("an unchanged poll answer is the same state", () => {
    expect(samePolled({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] })).toBe(true);
    expect(samePolled({ a: 1 }, { a: 2 })).toBe(false);
    expect(samePolled(null, { a: 1 })).toBe(false);
  });

  test("the polled getters on always-on pages no longer wait on the main thread", () => {
    expect(rust("commands/system.rs")).toMatch(/async fn get_keyboard_layouts_cmd/);
    const surfaces = rust("commands/surfaces.rs");
    expect(surfaces).toMatch(/async fn is_surface_visible_cmd/);
    expect(surfaces).toMatch(/async fn get_desktop_icons_hidden_cmd/);
  });
});
