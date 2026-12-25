// Lens Buddy: a moving picture as a GIF, the one kind that moves in every chat it is pasted in. Pure:
// numbers in, bytes out, as GIF89a has them (https://www.w3.org/Graphics/GIF/spec-gif89a.txt).

export interface Moving {
  width: number;
  height: number;
  /** Red, green, blue and how solid, a byte each, for up to 256 colours. The first one is clear. */
  colours: Uint8Array;
  /** The number of its colour for every pixel, a picture at a time. */
  pictures: readonly Uint8Array[];
  /** How long each is shown, in hundredths of a second. */
  wait: number;
}

export interface Part {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The part of a picture where `is` says there is something, or null where there is nothing. */
export function partOf(width: number, height: number, is: (pixel: number) => boolean): Part | null {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!is(y * width + x)) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Bytes, one after the other, in room that grows. */
export class Bytes {
  private all = new Uint8Array(1 << 16);
  private at = 0;
  private roomFor(n: number): void {
    if (this.at + n <= this.all.length) return;
    const more = new Uint8Array(Math.max(this.all.length * 2, this.at + n));
    more.set(this.all);
    this.all = more;
  }
  push(...bytes: number[]): void {
    this.add(bytes);
  }
  add(bytes: ArrayLike<number>): void {
    this.roomFor(bytes.length);
    this.all.set(bytes, this.at);
    this.at += bytes.length;
  }
  done(): Uint8Array<ArrayBuffer> {
    return this.all.slice(0, this.at);
  }
}

const u16 = (v: number): [number, number] => [v & 255, (v >> 8) & 255];
const word = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));

/** What each row of codes seen so far is called. The number of its round is in each, so a new round needs no sweeping. */
const seen = new Int32Array(4096 * 256);
let round = 0;

/** The pixels of a part, squeezed (LZW), in the blocks of up to 255 bytes a GIF has them in. */
function squeezed(out: Bytes, pixels: Uint8Array, width: number, { x, y, w, h }: Part, bits: number): void {
  const clear = 1 << bits, end = clear + 1;
  const block = new Uint8Array(255);
  let filled = 0, held = 0, holds = 0, size = bits + 1, next = end + 1;
  const flush = () => {
    if (!filled) return;
    out.push(filled);
    out.add(block.subarray(0, filled));
    filled = 0;
  };
  const code = (c: number) => {
    held |= c << holds;
    for (holds += size; holds >= 8; holds -= 8) {
      block[filled++] = held & 255;
      held >>>= 8;
      if (filled === 255) flush();
    }
  };
  // Its number has to fit beside a code of twelve bits.
  const again = () => (round = round >= 0x7ffff ? (seen.fill(0), 1) : round + 1);
  out.push(bits);
  again();
  code(clear);
  let row = pixels[y * width + x];
  for (let i = 1; i < w * h; i++) {
    const pixel = pixels[(y + ((i / w) | 0)) * width + x + (i % w)];
    const key = (row << 8) | pixel, was = seen[key];
    if (was >>> 12 === round) {
      row = was & 4095;
      continue;
    }
    code(row);
    row = pixel;
    if (next < 4096) {
      seen[key] = (round << 12) | next;
      if (next === 1 << size) size++;
      next++;
    } else {
      code(clear);
      again();
      [size, next] = [bits + 1, end + 1];
    }
  }
  code(row);
  code(end);
  if (holds) block[filled++] = held & 255;
  flush();
  out.push(0);
}

/** The file. It goes round for ever. */
export function gif({ width, height, colours, pictures, wait }: Moving): Uint8Array<ArrayBuffer> {
  const out = new Bytes();
  const bits = Math.max(1, Math.ceil(Math.log2(colours.length / 4)));
  out.add(word("GIF89a"));
  out.push(...u16(width), ...u16(height), 0xf0 | (bits - 1), 0, 0);
  for (let i = 0; i < 1 << bits; i++) out.push(colours[i * 4] ?? 0, colours[i * 4 + 1] ?? 0, colours[i * 4 + 2] ?? 0);
  out.push(0x21, 0xff, 11, ...word("NETSCAPE2.0"), 3, 1, 0, 0, 0);
  for (const pixels of pictures) {
    // Only the part with something in it. After its time it is wiped away again, so the next one stands alone.
    const part = partOf(width, height, (i) => pixels[i] !== 0) ?? { x: 0, y: 0, w: 1, h: 1 };
    out.push(0x21, 0xf9, 4, (2 << 2) | 1, ...u16(wait), 0, 0);
    out.push(0x2c, ...u16(part.x), ...u16(part.y), ...u16(part.w), ...u16(part.h), 0);
    squeezed(out, pixels, width, part, Math.max(2, bits));
  }
  out.push(0x3b);
  return out.done();
}
