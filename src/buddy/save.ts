// Lens Buddy: handing the person something of theirs. A file to save, or text to paste. Only ever from
// their own press, or because they asked for it in words. Nothing is read back: not a file, and not
// what is on the clipboard.
import { logFail } from "../failsafe/calls";

/** Hands the browser something to save under a name. */
export function saveAs(name: string, href: string): void {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** The same for something made here, which is let go once it has been saved. */
export function saveFile(name: string, what: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([what], { type }));
  saveAs(name, url);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Puts a picture on the clipboard, a PNG. False when it can't be reached. */
export async function copyPicture(picture: Blob): Promise<boolean> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": picture })]);
    return true;
  } catch (e) {
    logFail("Lens Buddy", "reach the clipboard")(e);
    return false;
  }
}

/** Puts text on the clipboard. False when it can't be reached: a window that isn't in front may not. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    logFail("Lens Buddy", "reach the clipboard")(e);
    return false;
  }
}
