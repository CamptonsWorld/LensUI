// Site studio (docs/plans/site-studio.md): TribeCode's website designer, vendored into
// public/site-studio/ and hosted as a Lens tab in a sandboxed frame with no origin of its own, so it
// can't reach Lens, the PC or the network. This is Lens Browser's side of the talk with that frame
// (public/site-studio/lens-shim.js is the other side): the shapes of the messages, which of the
// studio's own files it may ask for, where its drafts are kept (IndexedDB, this PC only) and what a
// download turns into. Saving is the only way anything leaves the studio, and only into Downloads,
// only when the person pressed its download button. Pure parts are tested in
// src/__tests__/siteStudio.test.ts.

/** The studio page. It is a static file, loaded only when a Site studio tab opens. */
export const STUDIO_URL = "/site-studio/index.html";
/** The tab's name, the Create flyout's row and the palette's action. */
export const STUDIO_NAME = "Site studio";
/** The sandbox: scripts only. No same-origin (so no Lens, no storage of its own), no popups, no downloads, no forms. */
export const STUDIO_SANDBOX = "allow-scripts";
export const STUDIO_ALLOW = "camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; display-capture 'none'; usb 'none'; serial 'none'; hid 'none'; bluetooth 'none'; payment 'none'";

// ---------------------------------------------------------------- messages

/** The studio's colours, from Lens Browser's own (lens-shim.js applies only values that look like colours). */
export interface StudioTheme {
  dark: boolean;
  vars: Partial<Record<StudioColor, string>>;
}
export const STUDIO_COLORS = ["bg", "surface", "surface-2", "surface-3", "border", "border-strong", "fg", "fg-2", "fg-3", "accent-ui", "accent-fill", "on-accent-fill"] as const;
export type StudioColor = (typeof STUDIO_COLORS)[number];

export type FromStudio =
  | { t: "hello" }
  /** The person pressed one of the studio's download buttons (lens-shim.js, on the click itself). */
  | { t: "press" }
  /** A Lens Browser shortcut pressed while the studio has the keys (only those in STUDIO_KEYS). */
  | { t: "key"; key: string }
  | { t: "store"; changes: Record<string, string | null> }
  | { t: "fetch"; id: number; path: string }
  | { t: "save"; kind: "html"; name: string; data: string }
  | { t: "save"; kind: "zip"; name: string; data: ArrayBuffer };

export type ToStudio =
  | { t: "init"; store: Record<string, string>; theme: StudioTheme }
  | { t: "theme"; theme: StudioTheme }
  | { t: "fetched"; id: number; ok: boolean; status: number; body?: ArrayBuffer; type?: string }
  | { t: "saved"; text: string };

/** The largest single message Lens takes from the studio (a site saved as HTML has its pictures inside). */
export const MAX_STUDIO_BYTES = 64 * 1024 * 1024;
/** How much the studio may keep on this PC in all (its drafts and one saved version). */
export const MAX_STUDIO_STORE = 48 * 1024 * 1024;
const MAX_KEY = 200;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Reads a message from the studio frame, or null when it isn't one of the shapes above. */
export function parseStudioMessage(data: unknown): FromStudio | null {
  if (!isObj(data) || data.lensStudio !== 1 || typeof data.t !== "string") return null;
  switch (data.t) {
    case "hello":
      return { t: "hello" };
    case "press":
      return { t: "press" };
    case "key":
      return typeof data.key === "string" && STUDIO_KEYS.has(data.key) ? { t: "key", key: data.key } : null;
    case "store": {
      if (!isObj(data.changes)) return null;
      const changes: Record<string, string | null> = {};
      for (const [k, v] of Object.entries(data.changes)) {
        if (k.length > MAX_KEY) continue;
        if (typeof v === "string" || v === null) changes[k] = v;
      }
      return { t: "store", changes };
    }
    case "fetch":
      return typeof data.id === "number" && Number.isInteger(data.id) && typeof data.path === "string" ? { t: "fetch", id: data.id, path: data.path } : null;
    case "save": {
      const name = typeof data.name === "string" ? data.name.slice(0, 120) : "";
      if (data.kind === "html" && typeof data.data === "string" && data.data.length <= MAX_STUDIO_BYTES) return { t: "save", kind: "html", name, data: data.data };
      if (data.kind === "zip" && data.data instanceof ArrayBuffer && data.data.byteLength <= MAX_STUDIO_BYTES) return { t: "save", kind: "zip", name, data: data.data };
      return null;
    }
  }
  return null;
}

// ---------------------------------------------------------------- keys

/** Lens Browser's own shortcuts that still work while the studio has the keys: the palette, the address,
 *  tabs and panels. Nothing that acts on the page behind it, nothing that closes the window or clears
 *  data, and none of the studio's own (Ctrl+Z, Ctrl+Y, Ctrl+S, Ctrl+F, Ctrl+V, zoom, Esc stay inside it).
 *  "ctrl-up" is letting go of Ctrl, which ends a Ctrl+Tab run. lens-shim.js forwards the same list. */
export const STUDIO_KEYS: ReadonlySet<string> = new Set([
  "ctrl+k", "ctrl+e", "ctrl+l", "alt+d", "f6", "ctrl+t", "ctrl+n", "ctrl+w", "ctrl+shift+t",
  "ctrl+tab", "ctrl+shift+tab", "ctrl-up", "ctrl+/", "ctrl+j", "ctrl+h", "ctrl+shift+o",
  "ctrl+1", "ctrl+2", "ctrl+3", "ctrl+4", "ctrl+5", "ctrl+6", "ctrl+7", "ctrl+8", "ctrl+9",
]);

// ---------------------------------------------------------------- saving only from a press

/** How long a press of a download button keeps the way open for its save (making a big zip takes a while). */
export const PRESS_MS = 60_000;
/** The least time between two saves. */
export const SAVE_GAP_MS = 1000;

export interface SaveGate {
  /** Until when the last real press lets one save through (0: none waiting). */
  armedUntil: number;
  /** A save is being written. */
  busy: boolean;
  /** When the last save started. */
  lastAt: number;
}
export const NO_PRESS: SaveGate = { armedUntil: 0, busy: false, lastAt: 0 };

/** A press message from the studio counts only while Lens Browser itself has a fresh user activation (a
 *  click inside the frame activates its parent too). Where the browser can't say, the press counts. */
export function pressed(g: SaveGate, now: number, activation?: { isActive: boolean } | null): SaveGate {
  if (activation && !activation.isActive) return g;
  return { ...g, armedUntil: now + PRESS_MS };
}

/** Whether a save may go ahead now: one per press, one at a time, not in a burst. Returns the gate to keep. */
export function takeSave(g: SaveGate, now: number): { ok: boolean; gate: SaveGate } {
  if (g.busy || now > g.armedUntil || now - g.lastAt < SAVE_GAP_MS) return { ok: false, gate: g };
  return { ok: true, gate: { armedUntil: 0, busy: true, lastAt: now } };
}

// ---------------------------------------------------------------- the studio's own files

/** The files the studio may ask Lens Browser for: its templates, its fonts and its moving backgrounds. Nothing else. */
const FILES: RegExp[] = [
  /^sitetpl\/[a-z0-9-]+\.json$/,
  /^sitetpl\/thumbs\/[a-z0-9-]+\.(webp|png|jpg)$/,
  /^assets\/site-fonts\/[A-Za-z0-9-]+\.(woff2|txt)$/,
  /^sitefx\/[a-z0-9-]+(\.min)?\.(js|txt)$/,
  /^sitefx\/thumbs\/[a-z0-9-]+\.jpg$/,
];

/** The address to load for a path the studio asked for, or null when it may not have it. */
export function studioFile(path: string, base = STUDIO_URL): string | null {
  if (typeof path !== "string" || path.length > 120 || path.includes("..") || path.includes("\\") || path.includes("//")) return null;
  if (!FILES.some((r) => r.test(path))) return null;
  return base.replace(/[^/]*$/, "") + path;
}

// ---------------------------------------------------------------- drafts

/** Applies the studio's storage changes. Over the cap, nothing changes and `full` says so. */
export function applyStore(store: Record<string, string>, changes: Record<string, string | null>): { store: Record<string, string>; full: boolean } {
  const next = { ...store };
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) delete next[k];
    else next[k] = v;
  }
  return storeSize(next) > MAX_STUDIO_STORE ? { store, full: true } : { store: next, full: false };
}

export const storeSize = (s: Record<string, string>) => Object.entries(s).reduce((n, [k, v]) => n + k.length + v.length, 0);

// ---------------------------------------------------------------- saving

/** The file name stem for a saved site: the site's name, or "My site". */
export function siteStem(name: string): string {
  // Dots at the ends go too: Windows drops them, and a name of only dots would come out as no name.
  const s = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").slice(0, 60).replace(/^[\s.]+|[\s.]+$/g, "");
  return s || "My site";
}

/** The base64 of a zip, for the save command. */
export function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

/** What the studio says once a file is saved: the file's own name, as Downloads has it. */
export const savedNote = (path: string) => `Saved ${path.split(/[\\/]/).pop() || "your site"} to Downloads.`;

// ---------------------------------------------------------------- theme

/** Whether a computed colour ("rgb(9, 9, 11)", "#fafafa", "color(srgb 0.1 0.1 0.1)") is a dark one. */
export function isDarkColor(css: string): boolean | null {
  const s = css.trim().toLowerCase();
  let rgb: number[] | null = null;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})/.exec(s);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split("").map((c) => c + c).join("") : hex[1];
    rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  const fn = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(s);
  if (fn) rgb = [fn[1], fn[2], fn[3]].map(Number);
  const srgb = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(s);
  if (srgb) rgb = [srgb[1], srgb[2], srgb[3]].map((x) => Number(x) * 255);
  if (!rgb || rgb.some((x) => !Number.isFinite(x))) return null;
  const [r, g, b] = rgb.map((x) => {
    const c = x / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.2;
}

/** Lens tokens read for each studio colour (resolved through a probe, so color-mix() turns into a colour). */
export const STUDIO_TOKENS: Record<StudioColor, string> = {
  bg: "var(--lens-surface-solid, var(--lens-bg-base))",
  surface: "var(--lens-bg-elevated)",
  "surface-2": "color-mix(in srgb, var(--lens-fg) 7%, var(--lens-surface-solid, #09090b))",
  "surface-3": "color-mix(in srgb, var(--lens-fg) 12%, var(--lens-surface-solid, #09090b))",
  border: "var(--lens-border)",
  "border-strong": "var(--lens-border-strong)",
  fg: "var(--lens-fg)",
  "fg-2": "var(--lens-fg-secondary)",
  "fg-3": "var(--lens-fg-muted)",
  "accent-ui": "var(--lens-accent-ui)",
  "accent-fill": "var(--lens-accent-fill)",
  "on-accent-fill": "var(--lens-on-accent-fill)",
};

/** Reads Lens Browser's colours where the studio sits. Falls back to the plain Obsidian / Alabaster look. */
export function readStudioTheme(el: HTMLElement): StudioTheme {
  const probe = document.createElement("span");
  probe.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;visibility:hidden";
  el.appendChild(probe);
  const vars: StudioTheme["vars"] = {};
  try {
    for (const k of STUDIO_COLORS) {
      probe.style.color = "";
      probe.style.color = STUDIO_TOKENS[k];
      const v = getComputedStyle(probe).color;
      // An unset token leaves the probe at its inherited colour; only keep a value that came from the token.
      if (v && probe.style.color) vars[k] = v;
    }
  } finally {
    probe.remove();
  }
  const text = getComputedStyle(el).color;
  const fgDark = isDarkColor(vars.fg ?? text);
  return { dark: fgDark === null ? true : !fgDark, vars };
}

// ---------------------------------------------------------------- where drafts are kept

const DB = "lens-site-studio";
const KEY = "store";
const FALLBACK = "lens.browser.siteStudio.v1";

// One connection, opened the first time it's needed (not one more for every save).
let opened: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> | null {
  if (typeof indexedDB === "undefined") return null;
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => {
      // Closed under us (the profile cleared): open again next time.
      r.result.onclose = () => void (opened = null);
      resolve(r.result);
    };
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error("blocked"));
  }).catch((e) => {
    opened = null;
    throw e;
  });
  return opened;
}

/** The studio's drafts, kept on this PC. */
export async function loadStudioStore(): Promise<Record<string, string>> {
  const open = db();
  if (!open) {
    try {
      const raw = JSON.parse(localStorage.getItem(FALLBACK) ?? "{}");
      return isObj(raw) ? Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === "string")) : {};
    } catch {
      return {};
    }
  }
  const d = await open;
  return new Promise((resolve) => {
    let r: IDBRequest;
    try {
      r = d.transaction("kv", "readonly").objectStore("kv").get(KEY);
    } catch {
      return resolve({});
    }
    r.onsuccess = () => resolve(isObj(r.result) ? (r.result as Record<string, string>) : {});
    r.onerror = () => resolve({});
  });
}

export async function saveStudioStore(store: Record<string, string>): Promise<void> {
  const open = db();
  if (!open) {
    localStorage.setItem(FALLBACK, JSON.stringify(store));
    return;
  }
  const d = await open;
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction("kv", "readwrite");
    tx.objectStore("kv").put(store, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    // A full disk (QuotaExceededError) aborts the transaction, often with no error event first.
    tx.onabort = () => reject(tx.error ?? new Error("aborted"));
  });
}
