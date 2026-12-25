// Lens Buddy studio: six colours from a picture (src/buddy/own.ts). The picture is opened here, made
// small, and read. Only the six colours are kept: the picture itself goes nowhere.
import { sixFrom } from "../own";
import type { OwnColours } from "../types";

/** A picture is read at about this many pixels across: plenty for its colours, and quick. */
const READ_PX = 72;

/** Six colours from the picture at an address, or null when it can't be opened or read. */
export function sixFromAddress(src: string): Promise<OwnColours | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      const scale = READ_PX / Math.max(img.naturalWidth, img.naturalHeight, 1);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx || !img.naturalWidth) {
        resolve(null);
        return;
      }
      try {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(sixFrom(ctx.getImageData(0, 0, canvas.width, canvas.height).data));
      } catch {
        // A picture this page isn't allowed to read has no colours for it.
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Six colours from a picture the person picked. */
export async function sixFromFile(file: File): Promise<OwnColours | null> {
  const src = URL.createObjectURL(file);
  try {
    return await sixFromAddress(src);
  } finally {
    URL.revokeObjectURL(src);
  }
}
