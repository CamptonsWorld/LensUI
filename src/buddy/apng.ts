// Lens Buddy: a moving picture as an APNG: a PNG with more pictures after its first one, each edge as
// soft as it was drawn. Discord takes a moving sticker as nothing else. The browser squeezes the pixels;
// the rest is written here (https://www.w3.org/TR/png-3/).
import { partOf, type Moving, type Part } from "./gif";

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (bytes: Uint8Array): number => {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const u16 = (v: number): number[] => [(v >>> 8) & 255, v & 255];
const u32 = (v: number): number[] => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];

function chunk(kind: string, ...parts: ArrayLike<number>[]): Uint8Array<ArrayBuffer> {
  const long = parts.reduce((n, p) => n + p.length, 0);
  const all = new Uint8Array(long + 12);
  all.set(u32(long));
  let at = 4;
  for (const p of [[...kind].map((c) => c.charCodeAt(0)), ...parts]) {
    all.set(p, at);
    at += p.length;
  }
  all.set(u32(crc(all.subarray(4, at))), at);
  return all;
}

/** The rows of a part, each with a 0 before it (they are as they are), squeezed. */
async function squeezed(pixels: Uint8Array, width: number, { x, y, w, h }: Part): Promise<Uint8Array> {
  const rows = new Uint8Array((w + 1) * h);
  for (let r = 0; r < h; r++) rows.set(pixels.subarray((y + r) * width + x, (y + r) * width + x + w), r * (w + 1) + 1);
  return new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
}

/** The file. It goes round for ever. Every picture after the first has only the part that changed. */
export async function apng({ width, height, colours, pictures, wait }: Moving): Promise<Uint8Array<ArrayBuffer>> {
  const n = colours.length / 4;
  const of = (from: number[]) => Uint8Array.from({ length: n * from.length }, (_, i) => colours[((i / from.length) | 0) * 4 + from[i % from.length]]);
  const all: Uint8Array<ArrayBuffer>[] = [
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    chunk("IHDR", u32(width), u32(height), [8, 3, 0, 0, 0]),
    chunk("acTL", u32(pictures.length), u32(0)),
    chunk("PLTE", of([0, 1, 2])),
    chunk("tRNS", of([3])),
  ];
  let order = 0;
  for (const [i, pixels] of pictures.entries()) {
    const before = pictures[i - 1];
    const part = i ? (partOf(width, height, (p) => pixels[p] !== before[p]) ?? { x: 0, y: 0, w: 1, h: 1 }) : { x: 0, y: 0, w: width, h: height };
    // It stays when its time is over, and the next one takes the place of what is under it, what is clear too.
    all.push(chunk("fcTL", u32(order++), u32(part.w), u32(part.h), u32(part.x), u32(part.y), u16(wait), u16(100), [0, 0]));
    const data = await squeezed(pixels, width, part);
    all.push(i ? chunk("fdAT", u32(order++), data) : chunk("IDAT", data));
  }
  all.push(chunk("IEND"));
  return new Uint8Array(await new Blob(all).arrayBuffer());
}
