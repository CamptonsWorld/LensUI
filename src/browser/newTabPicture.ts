// Your own picture behind the new tab (2026-12-10, Campton: "allow adding a custom picture to
// background of newtabs in browser"). It's the "picture" backdrop: the file you pick is shrunk to
// fit a screen, kept on this PC (like the new tab's Note), and never leaves it.
import { useEffect, useState } from "react";

export const PICTURE_KEY = "lens.browser.newtabPicture";
const CHANGED = "lens:newtab-picture";
/** Longest side, px: sharp on a 1440p screen, small enough to keep. */
const SIDES = [2560, 1920, 1280];

export function loadPicture(): string | null {
  try {
    return window.localStorage.getItem(PICTURE_KEY);
  } catch {
    return null;
  }
}

function announce() {
  window.dispatchEvent(new Event(CHANGED));
}

/** Keeps a picture (a data: URL). False when it can't be kept (storage full or off). */
export function savePicture(url: string): boolean {
  try {
    window.localStorage.setItem(PICTURE_KEY, url);
    announce();
    return true;
  } catch {
    return false;
  }
}

export function clearPicture() {
  try {
    window.localStorage.removeItem(PICTURE_KEY);
  } catch {
    /* nothing kept */
  }
  announce();
}

/** The picture you chose, kept in step everywhere it shows. */
export function usePicture(): string | null {
  const [url, setUrl] = useState(loadPicture);
  useEffect(() => {
    const on = () => setUrl(loadPicture());
    window.addEventListener(CHANGED, on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener(CHANGED, on);
      window.removeEventListener("storage", on);
    };
  }, []);
  return url;
}

/** Size to draw an image at so its longest side is at most `max`. Pure. */
export function fitSize(w: number, h: number, max: number): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h, 1));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** The new tab's background for a picture: the photo filling the page under a light veil of the
 *  page colour, so the search and tiles stay easy to read on any photo. Pure. */
export function pictureCss(url: string): string {
  return `linear-gradient(color-mix(in srgb, var(--lens-bg-base) 28%, transparent), color-mix(in srgb, var(--lens-bg-base) 28%, transparent)), url("${url.replace(/"/g, "%22")}") center / cover no-repeat`;
}

/** Reads an image file, shrinks it, and keeps it. Resolves false when the file isn't a picture or
 *  can't be kept even at the smallest size. */
export async function pickPicture(file: File): Promise<boolean> {
  if (!file.type.startsWith("image/")) return false;
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    return false;
  }
  for (const side of SIDES) {
    const { w, h } = fitSize(bmp.width, bmp.height, side);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d")?.drawImage(bmp, 0, 0, w, h);
    if (savePicture(c.toDataURL("image/jpeg", 0.85))) return true;
  }
  return false;
}
