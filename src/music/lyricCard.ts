// Lyric cards (2026-12-09, a Lens Music standout): one or two lines of the song, over its cover,
// with the title and artist, as a square picture copied to the clipboard (or saved when the
// clipboard won't take a picture). Made on this PC; nothing is uploaded. Layout is pure and tested
// in src/__tests__/musicLyricCard.test.ts; drawing needs a canvas.

export interface CardText { lines: string[]; title: string; artist: string }

/** Breaks text into lines that fit `max` characters' width, by words (long words are cut). */
export function wrapWords(text: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const raw of text.trim().split(/\s+/)) {
    const w = raw.length > max ? raw.slice(0, max - 1) + "…" : raw;
    if (!line) line = w;
    else if (line.length + 1 + w.length <= max) line += " " + w;
    else (out.push(line), (line = w));
  }
  if (line) out.push(line);
  return out;
}

/** The lyric lines for a card: the chosen line and, when it's short, the one after it; at most 6 rows. */
export function cardLines(all: string[], at: number): string[] {
  if (!(all[at] ?? "").trim()) return []; // a gap between lines: nothing to put on a card
  const pick = [all[at] ?? ""];
  if ((all[at] ?? "").length < 40 && all[at + 1]) pick.push(all[at + 1]);
  return pick.map((l) => l.trim()).filter(Boolean).flatMap((l) => wrapWords(l, 40)).slice(0, 6);
}

const SIZE = 1080;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => ok(null); // no cover: the card uses a plain dark background
    img.src = src;
  });
}

/** Draws the card and returns it as a PNG. */
export async function drawCard(text: CardText, art: string | null, accent = "#ffffff"): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  const g = c.getContext("2d");
  if (!g) throw new Error("This PC couldn't draw the card.");
  g.fillStyle = "#0d0d11";
  g.fillRect(0, 0, SIZE, SIZE);
  const img = art ? await loadImage(art) : null;
  if (img) {
    g.filter = "blur(48px) saturate(1.4)";
    g.drawImage(img, -120, -120, SIZE + 240, SIZE + 240);
    g.filter = "none";
    g.fillStyle = "rgba(8, 8, 10, 0.55)";
    g.fillRect(0, 0, SIZE, SIZE);
    g.save();
    roundRect(g, 96, 96, 168, 168, 18);
    g.clip();
    g.drawImage(img, 96, 96, 168, 168);
    g.restore();
  }
  const font = '"Arial Rounded MT Bold", "Segoe UI Variable", Arial, sans-serif';
  g.fillStyle = "#ffffff";
  g.textBaseline = "alphabetic";
  // Wrap by measured width, shrinking the type until it fits in six rows.
  const wide = SIZE - 192;
  let size = 96;
  let rows: string[] = [];
  for (; size >= 52; size -= 8) {
    g.font = `800 ${size}px ${font}`;
    rows = text.lines.flatMap((l) => fitRows(g, l, wide));
    if (rows.length <= 6) break;
  }
  rows = rows.slice(0, 6);
  const n = rows.length;
  const lh = size * 1.18;
  let y = SIZE / 2 - ((n - 1) * lh) / 2 + size * 0.35 + 40;
  for (const l of rows) {
    g.fillText(l, 96, y);
    y += lh;
  }
  g.font = `700 38px ${font}`;
  g.fillStyle = accent;
  g.fillText(clip(g, text.title, wide), 96, SIZE - 150);
  g.font = `600 32px ${font}`;
  g.fillStyle = "rgba(255, 255, 255, 0.72)";
  g.fillText(clip(g, text.artist, wide - 240), 96, SIZE - 104);
  g.font = `700 26px ${font}`;
  g.fillStyle = "rgba(255, 255, 255, 0.5)";
  g.textAlign = "right";
  g.fillText("Lens Music", SIZE - 96, SIZE - 104);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("This PC couldn't make the picture."))), "image/png"));
}

/** Words into rows no wider than `max` pixels in the current font. */
function fitRows(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${w}` : w;
    if (line && g.measureText(next).width > max) (out.push(line), (line = w));
    else line = next;
  }
  if (line) out.push(line);
  return out.map((r) => clip(g, r, max));
}
/** The text, cut with an ellipsis to fit `max` pixels. */
function clip(g: CanvasRenderingContext2D, text: string, max: number): string {
  if (g.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && g.measureText(t + "…").width > max) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Copies the card; when the clipboard won't take pictures, saves it as a file instead. */
export async function shareCard(blob: Blob, name: string): Promise<"copied" | "saved"> {
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      return "copied";
    }
  } catch {
    // the clipboard said no: save the file below
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Lyric card"}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return "saved";
}
