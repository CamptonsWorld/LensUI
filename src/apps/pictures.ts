// Your own picture for an app (Campton 2026-12-05: every app shows authentic screenshots or a
// thumbnail the person chose). Picked from a file, shrunk to at most 1600 px on its long side,
// kept on this PC only (localStorage, shared by every Lens window), and shown before the official
// screenshots in the store's cards, its hero and the app's page. Nothing is uploaded.
import { useEffect, useState } from "react";

const KEY = (id: string) => `lens.apps.picture.${id}`;
export const PICTURE_EVENT = "lens:apps-picture";
export const PICTURE_MAX = 1600;
/** localStorage holds a few MB per origin; one picture stays well under 1 MB. */
export const PICTURE_BYTES = 900_000;

export function readPicture(id: string): string | null {
  try {
    const v = localStorage.getItem(KEY(id));
    return v && v.startsWith("data:image/") ? v : null;
  } catch {
    return null;
  }
}

function announce(id: string) {
  try {
    window.dispatchEvent(new CustomEvent(PICTURE_EVENT, { detail: id }));
  } catch {
    /* no window (tests) */
  }
}

export function savePicture(id: string, dataUrl: string): void {
  if (!dataUrl.startsWith("data:image/")) throw new Error("That file isn't a picture.");
  if (dataUrl.length > PICTURE_BYTES * 1.4) throw new Error("That picture is too big to keep. Try a smaller one.");
  try {
    localStorage.setItem(KEY(id), dataUrl);
  } catch {
    // WebView storage is full (a few pictures fill it). Say so in plain words, not a DOMException.
    throw new Error("There's no room left for another picture. Remove one you chose before, or pick a smaller one.");
  }
  announce(id);
}

export function clearPicture(id: string): void {
  try {
    localStorage.removeItem(KEY(id));
  } catch {
    /* nothing kept */
  }
  announce(id);
}

/** The size a picture is shrunk to so its long side is at most `max`. */
export function fitSize(w: number, h: number, max = PICTURE_MAX): { w: number; h: number } {
  if (w <= 0 || h <= 0) return { w: 0, h: 0 };
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

/** Reads an image file and shrinks it to a JPEG data URL. */
export async function pictureFromFile(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("That file isn't a picture.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("Lens couldn't read that picture."));
      i.src = url;
    });
    const { w, h } = fitSize(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")?.drawImage(img, 0, 0, w, h);
    for (const q of [0.86, 0.72, 0.6]) {
      const out = canvas.toDataURL("image/jpeg", q);
      if (out.length <= PICTURE_BYTES * 1.4) return out;
    }
    throw new Error("That picture is too big to keep. Try a smaller one.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The person's picture for this app, kept current across windows. */
export function usePicture(id: string): string | null {
  const [pic, setPic] = useState<string | null>(() => readPicture(id));
  useEffect(() => {
    setPic(readPicture(id));
    const mine = (e: Event) => (e as CustomEvent).detail === id && setPic(readPicture(id));
    const other = (e: StorageEvent) => e.key === KEY(id) && setPic(readPicture(id));
    window.addEventListener(PICTURE_EVENT, mine);
    window.addEventListener("storage", other);
    return () => {
      window.removeEventListener(PICTURE_EVENT, mine);
      window.removeEventListener("storage", other);
    };
  }, [id]);
  return pic;
}
