// Real site icons: the core fetches them (src-tauri/src/browser/icons.rs) and hands the frame
// data URLs. The frame never loads a remote image; anything that isn't a data:image URL is ignored.
import { useSyncExternalStore } from "react";
import { listen } from "@tauri-apps/api/event";
import { EVT_BROWSER_ICONS, favicons, faviconsFetch } from "./api";
import { quiet } from "./oops";

let icons: Record<string, string> = {};
const subs = new Set<() => void>();
let started = false;

const safe = (v: unknown): v is string => typeof v === "string" && /^data:image\/(png|x-icon|gif|jpeg|webp|svg\+xml);base64,[a-z0-9+/=]+$/i.test(v) && v.length < 100_000;

/** Merges icons from the core (only data:image URLs survive). */
export function addIcons(map: Record<string, unknown>) {
  let changed = false;
  const next = { ...icons };
  for (const [host, data] of Object.entries(map ?? {})) {
    if (safe(data) && next[host.toLowerCase()] !== data) {
      next[host.toLowerCase()] = data;
      changed = true;
    }
  }
  if (changed) {
    icons = next;
    subs.forEach((f) => f());
  }
}

export function clearIcons() {
  icons = {};
  subs.forEach((f) => f());
}

/** The full host of an http(s) URL (or a Lens page, lens://apps), lower-cased ("www." kept). */
export function rawHost(url: string): string {
  const m = /^(?:https?|lens):\/\/(?:[^@/?#]*@)?([^/:?#]+)/i.exec(url.trim());
  return m ? m[1].toLowerCase() : "";
}

/** The icon for a page, trying the host with and without "www.". */
export function iconFor(url: string, map: Record<string, string> = icons): string | null {
  const h = rawHost(url);
  if (!h) return null;
  return map[h] ?? map[h.startsWith("www.") ? h.slice(4) : `www.${h}`] ?? null;
}

function start() {
  if (started) return;
  started = true;
  favicons().then(addIcons).catch(quiet);
  void listen<Record<string, string>>(EVT_BROWSER_ICONS, (e) => addIcons(e.payload)).catch(quiet);
}

// Pages not opened yet (bookmarks, pinned tiles) ask the core for their icon once a session, in one batch.
const asked = new Set<string>();
let want: string[] = [];
let wantTimer: ReturnType<typeof setTimeout> | 0 = 0;
function wantIcon(url: string) {
  const h = rawHost(url);
  if (!h || asked.has(h) || !/^https:\/\//i.test(url)) return;
  asked.add(h);
  want.push(url);
  if (!wantTimer) {
    wantTimer = setTimeout(() => {
      const batch = want;
      want = [];
      wantTimer = 0;
      faviconsFetch(batch).catch(quiet);
    }, 400);
  }
}

/** The average colour of an icon's coloured pixels, for the tile plate behind it ("" when grey or unknown). */
const tints = new Map<string, string>();
const tintSubs = new Set<() => void>();
export function tintOf(data: string): string {
  const got = tints.get(data);
  if (got !== undefined) return got;
  tints.set(data, "");
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 16;
      const g = c.getContext("2d", { willReadFrequently: true });
      if (!g) return;
      g.drawImage(img, 0, 0, 16, 16);
      const px = g.getImageData(0, 0, 16, 16).data;
      let r = 0, gr = 0, b = 0, n = 0;
      for (let i = 0; i < px.length; i += 4) {
        const [R, G, B, A] = [px[i], px[i + 1], px[i + 2], px[i + 3]];
        if (A < 160 || Math.max(R, G, B) - Math.min(R, G, B) < 40) continue;
        r += R; gr += G; b += B; n++;
      }
      if (n < 6) return;
      tints.set(data, `rgb(${Math.round(r / n)} ${Math.round(gr / n)} ${Math.round(b / n)})`);
      tintSubs.forEach((f) => f());
    } catch {
      // Leave the plate neutral.
    }
  };
  img.src = data;
  return "";
}

export function useTint(url: string): string {
  const icon = useIcon(url);
  useSyncExternalStore(
    (f) => {
      tintSubs.add(f);
      return () => tintSubs.delete(f);
    },
    () => (icon ? tints.get(icon) ?? "" : ""),
    () => "",
  );
  return icon ? tintOf(icon) : "";
}

export function useIcon(url: string): string | null {
  const snap = useSyncExternalStore(
    (f) => {
      start();
      subs.add(f);
      return () => subs.delete(f);
    },
    () => icons,
    () => icons,
  );
  const icon = iconFor(url, snap);
  if (!icon) wantIcon(url);
  return icon;
}
