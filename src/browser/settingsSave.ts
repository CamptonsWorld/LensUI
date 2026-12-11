// Lens Browser settings saved as changes (docs/plans/settings-overhaul.md).
//
// Every window that shows the browser's settings keeps its own copy: the browser itself, the Lens
// Browser card in Lens Settings, Saved themes. Each used to send its whole copy on every change, so:
//
//  * a window with an older copy quietly put back what had changed since (a tabs layout picked in
//    the browser, a site's zoom, a word saved from a page);
//  * dragging a slider sent a save per tick, the saves ran side by side, and whichever finished
//    last won, not the last one made;
//  * while a save was on its way, any news from the browser (a tab's title changed) still carried
//    the old settings, so a layout you had just picked flicked back and forth.
//
// Now a window sends only the fields it changed (`browser_settings_patch` merges them into the
// current settings), one save at a time, a burst folded into one, and news from the browser is
// shown with this window's unconfirmed changes kept on top. The same idea as Lens's own settings
// (src/hooks/configPatch.ts); this one also knows which maps are replaced whole.
//
// Pure apart from `frameSettings` at the end; tested in src/__tests__/browserSettingsSave.test.ts.
import { settingsPatch, type BrowserSettings, type BrowserView } from "./api";

/** A partial settings object: nested objects are partial too; arrays, values and WHOLE maps replace. */
export type SettingsPatch = { [key: string]: unknown };

/**
 * Maps whose keys come and go (a site's zoom, a permission's default, a colour of your own). A
 * change sends the whole map, so a key that was taken out stays out. Mirrors `WHOLE` in
 * src-tauri/src/browser/settings_patch.rs (a test keeps the two equal).
 */
export const WHOLE: readonly (readonly string[])[] = [["siteZoom"], ["permissionDefaults"], ["appearance", "look", "colors"]];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isWhole = (path: readonly string[]) => WHOLE.some((w) => w.length === path.length && w.every((k, i) => k === path[i]));

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((v, i) => same(v, bb[i]));
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  for (const k of new Set([...Object.keys(ao), ...Object.keys(bo)])) if (!same(ao[k], bo[k])) return false;
  return true;
}

/**
 * What changed from `prev` to `next`, or null when nothing did. Objects are compared field by
 * field; an array, a value or a WHOLE map that differs is sent whole. A field missing from `next`
 * is left alone (never sent as a deletion).
 */
export function diffSettings(prev: unknown, next: unknown, path: readonly string[] = []): SettingsPatch | null {
  if (!isObject(next)) return null;
  if (!isObject(prev)) return { ...next };
  const out: SettingsPatch = {};
  for (const [k, v] of Object.entries(next)) {
    if (v === undefined) continue;
    const p = prev[k];
    const at = [...path, k];
    if (isObject(v) && isObject(p) && !isWhole(at)) {
      const sub = diffSettings(p, v, at);
      if (sub) out[k] = sub;
    } else if (!same(p, v)) {
      out[k] = v;
    }
  }
  return Object.keys(out).length ? out : null;
}

/**
 * `patch` laid over `base` (a new object; `base` is not changed): objects merge field by field,
 * everything else replaces. Works for settings and for folding one patch into another. With no
 * patch, `base` itself comes back, so nothing re-renders.
 */
export function layPatch<T>(base: T, patch: SettingsPatch | null | undefined, path: readonly string[] = []): T {
  if (!patch) return base;
  if (!isObject(base)) return patch as T;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    const cur = out[k];
    const at = [...path, k];
    out[k] = isObject(cur) && isObject(v) && !isWhole(at) ? layPatch(cur, v, at) : v;
  }
  return out as T;
}

export interface SaverOptions {
  /** A burst of changes (a slider being dragged) waits this long for the next one, then goes as one save. */
  quietMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

export interface Saver<V> {
  /** Adds a change. It shows at once through `overlay`; the save follows after the quiet moment. */
  queue(patch: SettingsPatch | null): void;
  /** Sends what is waiting now (the window is hiding, or something needs the save done first). */
  flush(): Promise<void>;
  /** Settings from the backend with this window's unconfirmed changes on top. */
  overlay<T>(settings: T): T;
  /** True while a change made here has not been confirmed. */
  unsaved(): boolean;
  /** Forgets changes not sent yet (Reset: they were made to settings that are gone). */
  drop(): void;
  /** Hears each save's result. Returns the way to stop listening. */
  listen(h: { saved?(view: V): void; failed?(error: unknown): void }): () => void;
}

/** One window's settings saves: in order, one at a time, a burst as one. */
export function createSaver<V>(send: (patch: SettingsPatch) => Promise<V>, opts: SaverOptions = {}): Saver<V> {
  const quiet = opts.quietMs ?? 80;
  const setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = opts.clearTimer ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
  let pending: SettingsPatch | null = null;
  let inFlight: SettingsPatch | null = null;
  let running: Promise<void> | null = null;
  let timer: unknown = null;
  const hearers = new Set<{ saved?(view: V): void; failed?(error: unknown): void }>();

  const run = (): Promise<void> => {
    if (timer !== null) { clearTimer(timer); timer = null; }
    // One at a time: what is waiting goes when the save on its way comes back.
    if (running) return running.then(() => (pending ? run() : undefined));
    const patch = pending;
    if (!patch) return Promise.resolve();
    pending = null;
    inFlight = patch;
    running = send(patch)
      .then(
        (view) => { inFlight = null; running = null; hearers.forEach((h) => h.saved?.(view)); },
        (error) => { inFlight = null; running = null; hearers.forEach((h) => h.failed?.(error)); },
      )
      .then(() => (pending && timer === null ? run() : undefined));
    return running;
  };

  return {
    queue(patch) {
      if (!patch) return;
      pending = layPatch(pending ?? {}, patch);
      if (timer !== null) clearTimer(timer);
      timer = setTimer(() => { timer = null; void run(); }, quiet);
    },
    flush: () => run(),
    overlay: (settings) => layPatch(layPatch(settings, inFlight), pending),
    unsaved: () => pending !== null || inFlight !== null,
    drop() {
      pending = null;
      if (timer !== null) { clearTimer(timer); timer = null; }
    },
    listen(h) {
      hearers.add(h);
      return () => void hearers.delete(h);
    },
  };
}

/** A view from the backend with this window's unconfirmed settings changes kept on top. */
export function overlayView<V extends { state: { settings: BrowserSettings } } | null | undefined>(saver: Pick<Saver<unknown>, "overlay" | "unsaved">, view: V): V {
  if (!view || !saver.unsaved()) return view;
  return { ...view, state: { ...view.state, settings: saver.overlay(view.state.settings) } };
}

/** The settings saves of the window this code runs in (the browser's frame). */
export const frameSettings: Saver<BrowserView> = createSaver<BrowserView>(settingsPatch);

// A window that hides or closes right after a change sends it at once.
if (typeof document !== "undefined" && typeof window !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void frameSettings.flush();
  });
  window.addEventListener("pagehide", () => void frameSettings.flush());
}
