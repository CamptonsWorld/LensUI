// Lens Buddy: one video, as an MP4 file. The browser's encoder (WebCodecs) gives back H.264 pictures,
// one by one; this puts them in the box every phone, chat and site opens: what is in the file first,
// then the pictures, all at one steady rate. No sound track, because a clip has no sound.
//
// Pure: bytes in, bytes out. The boxes are the ISO base media file format's (ISO/IEC 14496-12 and -15).

/** One encoded picture. */
export interface Sample {
  data: Uint8Array;
  /** It can be shown without the ones before it. */
  key: boolean;
  /** Which picture it is, in the order they are shown. An encoder may hand them over in another order. */
  shown: number;
}

/** What the numbers in the pictures stand for, as the encoder says (ITU-T H.273 code points). */
export interface Colours {
  primaries: number;
  transfer: number;
  matrix: number;
  full: boolean;
}

export interface VideoTrack {
  width: number;
  height: number;
  /** Pictures a second. */
  fps: number;
  /** The encoder's own description of its stream (an AVCDecoderConfigurationRecord). */
  description: Uint8Array;
  colours: Colours | null;
  samples: readonly Sample[];
}

/** Ticks in one second, for the times in the file: one picture is a whole number of them at any usual rate. */
const TICKS = 30_000;

type Part = readonly number[] | Uint8Array;
const u16 = (v: number): number[] => [(v >>> 8) & 255, v & 255];
const u32 = (v: number): number[] => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const word = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));
const zeros = (n: number): number[] => new Array<number>(n).fill(0);
/** No turning and no scaling, as the file writes it. */
const UPRIGHT = [...u32(0x10000), ...zeros(12), ...u32(0x10000), ...zeros(12), ...u32(0x40000000)];

function join(parts: readonly Part[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}

const box = (kind: string, ...parts: Part[]): Uint8Array => {
  const inside = join(parts);
  return join([u32(inside.length + 8), word(kind), inside]);
};
/** A box that starts with a version and three bytes of flags. */
const full = (kind: string, flags: number, ...parts: Part[]): Uint8Array => box(kind, u32(flags), ...parts);

/** What is in the file, with the pictures starting `start` bytes in. */
function contents(v: VideoTrack, start: number): Uint8Array {
  const count = v.samples.length;
  const each = Math.round(TICKS / v.fps);
  const long = u32(count * each);
  const picture = box(
    "avc1",
    zeros(6), u16(1), zeros(16), u16(v.width), u16(v.height), u32(0x480000), u32(0x480000), zeros(4), u16(1), zeros(32), u16(24), u16(0xffff),
    box("avcC", v.description),
    ...(v.colours ? [box("colr", word("nclx"), u16(v.colours.primaries), u16(v.colours.transfer), u16(v.colours.matrix), [v.colours.full ? 128 : 0])] : []),
  );
  const keys = v.samples.flatMap((s, i) => (s.key ? [i + 1] : []));
  const table = box(
    "stbl",
    full("stsd", 0, u32(1), picture),
    full("stts", 0, u32(1), u32(count), u32(each)),
    full("stss", 0, u32(keys.length), keys.flatMap(u32)),
    // Only where they are not in the order they are shown: how far each is from its place. Some are early, so version 1.
    ...(v.samples.some((s, i) => s.shown !== i) ? [full("ctts", 0x1000000, u32(count), v.samples.flatMap((s, i) => [...u32(1), ...u32((s.shown - i) * each)]))] : []),
    // All the pictures in one run.
    full("stsc", 0, u32(1), u32(1), u32(count), u32(1)),
    full("stsz", 0, u32(0), u32(count), v.samples.flatMap((s) => u32(s.data.length))),
    full("stco", 0, u32(1), u32(start)),
  );
  const media = box(
    "mdia",
    full("mdhd", 0, zeros(8), u32(TICKS), long, u16(0x55c4), zeros(2)),
    full("hdlr", 0, zeros(4), word("vide"), zeros(12), word("Video"), [0]),
    box("minf", full("vmhd", 1, zeros(8)), box("dinf", full("dref", 0, u32(1), full("url ", 1))), table),
  );
  const track = box("trak", full("tkhd", 3, zeros(8), u32(1), zeros(4), long, zeros(16), UPRIGHT, u32(v.width * 0x10000), u32(v.height * 0x10000)), media);
  return box("moov", full("mvhd", 0, zeros(8), u32(TICKS), long, u32(0x10000), zeros(12), UPRIGHT, zeros(24), u32(2)), track);
}

/** The file. */
export function mp4(v: VideoTrack): Uint8Array<ArrayBuffer> {
  const head = box("ftyp", word("isom"), u32(512), word("isomiso2avc1mp41"));
  // Where the pictures start depends on how long the part before them is, and that doesn't change with the number in it.
  const start = head.length + contents(v, 0).length + 8;
  const size = v.samples.reduce((n, s) => n + s.data.length, 8);
  return join([head, contents(v, start), u32(size), word("mdat"), ...v.samples.map((s) => s.data)]) as Uint8Array<ArrayBuffer>;
}
