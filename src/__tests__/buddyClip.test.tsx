// Lens Buddy: a short clip of a move, to post (src/buddy/clip.ts, mp4.ts, the panel ClipMaker.tsx).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CLIP_ACTS, CLIP_FIRST, CLIP_FPS, CLIP_SIZE, MELT, Take, WORDS_MAX, clipFrame, clipFrames, clipLight, coloursOf, cover, inLines, isWhole,
  type ClipAct, type ClipAsk, type ClipShape, type ClipWish,
} from "../buddy/clip";
import { deepest } from "../buddy/inks";
import { paintFor, toHsl } from "../buddy/looks";
import { MOVES } from "../buddy/moves";
import { mp4, type Sample } from "../buddy/mp4";
import { layoutFor } from "../buddy/render/layout";
import { defaultSettings } from "../buddy/store";
import { ClipMaker, viewSize } from "../buddy/studio/ClipMaker";
import { ShareTab } from "../buddy/studio/ShareTab";
import { CLIP_COPY, actLabel, clipFileName, clipLine } from "../buddy/studio/model";
import { styleFor } from "../buddy/style";
import { bubbleOf } from "../buddy/talk/machine";
import type { TalkPorts } from "../buddy/talk/ports";
import { clipAsked, clipLineFor } from "../buddy/talk/quick";
import { TalkRunner, type TalkOptions } from "../buddy/talk/runner";
import { BUDDY_TEMPERS, type BuddyPose, type BuddyStyle } from "../buddy/types";

const ACCENT = [0.49, 0.55, 1] as const;
const ask = (over: Partial<ClipAsk> = {}): ClipAsk => ({ style: styleFor("ray"), temper: "calm", act: "hello", behind: "dark", accent: ACCENT, ...over });
const wearing = (wear: Partial<BuddyStyle["wear"]>): BuddyStyle => ({ ...styleFor("ray"), wear: { ...styleFor("ray").wear, ...wear } });

// ── The file ───────────────────────────────────────────────────────────────────────────────────

interface Box { kind: string; at: number; size: number; body: DataView; inside: Box[] }
const HOLDS = new Set(["moov", "trak", "mdia", "minf", "dinf", "stbl"]);
function boxes(bytes: Uint8Array, from = 0, to = bytes.length): Box[] {
  const all: Box[] = [];
  for (let at = from; at < to; ) {
    const v = new DataView(bytes.buffer, bytes.byteOffset + at);
    const size = v.getUint32(0), kind = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    expect(size).toBeGreaterThanOrEqual(8);
    expect(at + size).toBeLessThanOrEqual(to);
    all.push({ kind, at, size, body: new DataView(bytes.buffer, bytes.byteOffset + at + 8, size - 8), inside: HOLDS.has(kind) ? boxes(bytes, at + 8, at + size) : [] });
    at += size;
  }
  return all;
}
const find = (all: Box[], path: string): Box | undefined => {
  const [head, ...rest] = path.split(".");
  const b = all.find((x) => x.kind === head);
  return b && rest.length ? find(b.inside, rest.join(".")) : b;
};
const words = (b: Box | undefined, from: number, n: number): number[] => Array.from({ length: n }, (_, i) => b!.body.getInt32(from + i * 4));

describe("the MP4", () => {
  const picture = (n: number, i: number, over: Partial<Sample> = {}): Sample => ({ data: new Uint8Array(n).fill(i + 1), key: i === 0, shown: i, ...over });
  const samples = [picture(50, 0), picture(7, 1), picture(9, 2), picture(30, 3, { key: true })];
  const video = { width: 1080, height: 1920, fps: 30, description: new Uint8Array([1, 100, 0, 40]), colours: { primaries: 1, transfer: 13, matrix: 1, full: true }, samples };
  const file = mp4(video);
  const all = boxes(file);
  const table = "moov.trak.mdia.minf.stbl";

  test("says what is in it before the pictures, so it starts playing before it has all arrived", () => {
    expect(all.map((b) => b.kind)).toEqual(["ftyp", "moov", "mdat"]);
    expect(all.reduce((n, b) => n + b.size, 0)).toBe(file.length);
  });

  test("points at the first picture, and knows how long each is and which can start a view", () => {
    const [, count, start] = words(find(all, `${table}.stco`), 0, 3);
    expect(count).toBe(1);
    expect(start).toBe(all[2].at + 8);
    expect([...file.subarray(start, start + 50)]).toEqual([...samples[0].data]);
    expect(words(find(all, `${table}.stsz`), 4, 6)).toEqual([0, 4, 50, 7, 9, 30]);
    expect(words(find(all, `${table}.stss`), 4, 3)).toEqual([2, 1, 4]);
    expect(words(find(all, `${table}.stsc`), 4, 4)).toEqual([1, 1, 4, 1]);
  });

  test("runs at one steady rate for as long as its pictures last", () => {
    // Four pictures, each a thirtieth of a second in 30 000 ticks.
    expect(words(find(all, `${table}.stts`), 4, 3)).toEqual([1, 4, 1000]);
    expect(words(find(all, "moov.mvhd"), 12, 2)).toEqual([30_000, 4000]);
    expect(words(find(all, "moov.trak.mdia.mdhd"), 12, 2)).toEqual([30_000, 4000]);
  });

  test("has the encoder's own description, its size and what its colours mean", () => {
    const sd = find(all, `${table}.stsd`)!;
    const text = String.fromCharCode(...new Uint8Array(sd.body.buffer, sd.body.byteOffset, sd.body.byteLength));
    expect(text).toContain("avc1");
    expect(text).toContain("avcC\u0001\u0064\u0000\u0028");
    expect(text).toContain("colrnclx\u0000\u0001\u0000\u000d\u0000\u0001\u0080");
    expect(sd.body.getUint16(8 + 8 + 24)).toBe(1080);
    expect(sd.body.getUint16(8 + 8 + 26)).toBe(1920);
    expect(new TextDecoder("latin1").decode(mp4({ ...video, colours: null }))).not.toContain("colr");
  });

  test("an encoder that hands them over out of order still has each shown in its place", () => {
    expect(find(all, `${table}.ctts`)).toBeUndefined();
    const mixed = boxes(mp4({ ...video, samples: [picture(5, 0), picture(5, 1, { shown: 2 }), picture(5, 2, { shown: 1 }), picture(5, 3)] }));
    expect(words(find(mixed, `${table}.ctts`), 0, 10)).toEqual([0x1000000, 4, 1, 0, 1, 1000, 1, -1000, 1, 0]);
  });

  test("what an encoder calls its colours, in the file's numbers", () => {
    expect(coloursOf({ primaries: "bt709", transfer: "iec61966-2-1", matrix: "bt709", fullRange: true })).toEqual({ primaries: 1, transfer: 13, matrix: 1, full: true });
    expect(coloursOf({ primaries: "bt709", transfer: "bt709", matrix: "bt709" })?.full).toBe(false);
    // Better nothing than a guess.
    for (const c of [null, undefined, {}, { primaries: "bt709" as const, transfer: null, matrix: "bt709" as const }]) expect(coloursOf(c)).toBeNull();
  });
});

// ── The take ───────────────────────────────────────────────────────────────────────────────────

const near = (a: BuddyPose, b: BuddyPose, by: number) => {
  for (const k of Object.keys(a) as (keyof BuddyPose)[]) {
    const x = a[k], y = b[k];
    if (typeof x === "number" && typeof y === "number") expect({ k, off: Math.abs(x - y) <= by }).toEqual({ k, off: true });
  }
};

describe("a take", () => {
  test("is as long as its move, with a moment before it and after it, and a playful one is quicker", () => {
    for (const act of CLIP_ACTS) {
      const s = clipFrames(act, "calm") / CLIP_FPS;
      expect(s).toBeGreaterThan(2);
      // What people watch to the end, and what a chat takes without asking. The moonwalk is the longest.
      expect(s).toBeLessThan(6.2);
      expect(clipFrames(act, "playful")).toBeLessThanOrEqual(clipFrames(act, "sleepy"));
      expect(act === "round" || MOVES.some((m) => m.id === act)).toBe(true);
    }
  });

  test("comes out the same every time, also after going back", () => {
    for (const act of CLIP_ACTS) {
      const a = new Take(ask({ act })), b = new Take(ask({ act }));
      a.seek(40);
      b.seek(70);
      b.seek(40);
      expect(b.cast[0].pose).toEqual(a.cast[0].pose);
    }
  });

  test("ends where it begins: the last pictures melt into the ones before the first", () => {
    for (const act of CLIP_ACTS) {
      for (const temper of BUDDY_TEMPERS) {
        const take = new Take(ask({ act, temper }));
        take.seek(0);
        expect(take.cast.length).toBe(1);
        const first = { ...take.cast[0].pose };
        take.seek(take.frames - MELT - 1);
        expect(take.cast.length).toBe(1);
        // It is back to standing before they melt together, so nobody sees two of it.
        const settled = { ...take.cast[0].pose };
        expect(Math.abs(settled.armL - first.armL)).toBeLessThan(0.12);
        expect(Math.abs(settled.armR - first.armR)).toBeLessThan(0.12);
        expect(Math.abs(settled.hop)).toBeLessThan(0.02);
        take.seek(take.frames - 1);
        const [ends, begins] = take.cast;
        expect(ends.share + begins.share).toBeCloseTo(1, 6);
        expect(begins.share).toBeGreaterThan(0.9);
        // One picture before the first.
        near(begins.pose, first, 0.06);
      }
    }
  });

  test("everything it reaches is in the picture, whatever it does, wears and holds, in every shape", () => {
    const styles = [styleFor("ray"), styleFor("iris"), wearing({ head: "wizard" }), wearing({ hand: "balloon" }), wearing({ hand: "umbrella", head: "tophat" })];
    for (const style of styles) {
      for (const act of CLIP_ACTS) {
        for (const text of [undefined, "Happy birthday, Sam"]) {
          const take = new Take(ask({ style, act, words: text }));
          for (const shape of Object.keys(CLIP_SIZE) as ClipShape[]) {
            const [w, h] = CLIP_SIZE[shape];
            const l = layoutFor(w, h, clipFrame(take, w, h));
            const top = l.y + take.reach.y0 * l.unit, bottom = l.y + take.reach.y1 * l.unit;
            const where = { act, shape, text };
            // Under the words where there are any, and with some air where there are none.
            expect({ ...where, top: top >= h * (text ? 0.2 : 0.07) - 1 }).toEqual({ ...where, top: true });
            // It stands on its feet, or is seen from the waist up: never cut at the ankles.
            const knees = l.y + 1.4 * l.unit;
            expect({ ...where, cut: bottom <= h * 0.94 ? "none" : knees >= h ? "waist" : "ankles" }).toEqual({ ...where, cut: !isWhole(act) && bottom > h ? "waist" : "none" });
            expect({ ...where, left: l.x + take.reach.x0 * l.unit >= 0, right: l.x + take.reach.x1 * l.unit <= w }).toEqual({ ...where, left: true, right: true });
          }
        }
      }
    }
  }, 20_000);
});

// ── What is behind it ──────────────────────────────────────────────────────────────────────────

describe("what is behind it", () => {
  test("a laugh is seen closer, unless the picture is narrow", () => {
    const zoom = (act: ClipAct, shape: ClipShape) => clipFrame(new Take(ask({ act })), ...CLIP_SIZE[shape]).zoom;
    for (const shape of ["square", "wide"] as const) expect(zoom("laugh", shape)).toBeGreaterThan(zoom("bow", shape) * 1.4);
    expect(zoom("laugh", "tall")).toBeLessThan(zoom("bow", "tall") * 1.4);
  });

  test("a wallpaper fills the picture and nothing is squashed", () => {
    expect(cover(1920, 1080, 1080, 1080)).toEqual({ x: -420, y: 0, w: 1920, h: 1080 });
    expect(cover(1080, 1920, 1920, 1080)).toEqual({ x: 0, y: (1080 - 1920 * (1920 / 1080)) / 2, w: 1920, h: 1920 * (1920 / 1080) });
    expect(clipLight({ behind: "light" })).toBe(true);
    expect(clipLight({ behind: "wallpaper", picture: { image: null as never, width: 1, height: 1, light: true } })).toBe(true);
    for (const behind of ["dark", "colour", "wallpaper"] as const) expect(clipLight({ behind, picture: null })).toBe(false);
  });

  test("its own colours, the ones that stay rich in the dark first", () => {
    const hues = deepest(paintFor(styleFor("ray"), false, ACCENT).hues).map(([h]) => h);
    // Blue before red before green before yellow.
    expect(hues[0]).toBeGreaterThan(215);
    expect(hues[0]).toBeLessThan(290);
    expect(hues[hues.length - 1]).toBeGreaterThan(40);
    expect(hues[hues.length - 1]).toBeLessThan(190);
    expect(toHsl([1, 1, 0])[0]).toBe(60);
  });

  test("words go in lines of whole words", () => {
    const wide = (s: string) => s.length;
    expect(inLines("  Happy   birthday, Sam ", 15, wide)).toEqual(["Happy birthday,", "Sam"]);
    expect(inLines("Congratulations", 4, wide)).toEqual(["Congratulations"]);
    expect(inLines("   ", 10, wide)).toEqual([]);
  });
});

// ── The panel ──────────────────────────────────────────────────────────────────────────────────

describe("the panel", () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  beforeAll(() => void Object.defineProperty(globalThis, "document", { value: { documentElement: { dataset: { scheme: "dark" } } }, configurable: true }));
  afterAll(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else Reflect.deleteProperty(globalThis, "document");
  });
  const page = (wallpaper?: () => Promise<string | null>) =>
    renderToStaticMarkup(<ClipMaker name="Pip" style={styleFor("ray")} temper="calm" wallpaper={wallpaper} onBack={() => undefined} />);
  /** The moves there are keys for. */
  const acts = (html: string) => [...(/class="bst-choices bst-acts".*?<\/div>/.exec(html)?.[0] ?? "").matchAll(/data-choice="(\w+)"/g)].map((m) => m[1]);

  test("what it does, what is behind it, the shape and the words, and one key that saves it", () => {
    const html = page();
    // A few of its moves, and a key for all of them.
    expect(acts(html)).toEqual(CLIP_ACTS.slice(0, CLIP_FIRST));
    expect(html).toMatch(new RegExp(`aria-expanded="false"[^>]*>(<[^>]*>)*${CLIP_COPY.more}<`));
    for (const s of Object.values(CLIP_COPY.shapes)) expect(html).toContain(`>${s}</button>`);
    expect(html).toContain(`maxLength="${WORDS_MAX}"`);
    expect(html).toContain(CLIP_COPY.save);
    expect(html).toContain('aria-label="Pip: Wave hello"');
    expect(html).not.toContain(" title=");
  });

  test("a move that was asked for in words is there and chosen, also when it isn't one of the first", () => {
    for (const act of ["facepalm", "stretch", "dance"] as const) {
      const asked: ClipWish = { kind: "clip", act, everyone: false };
      const html = renderToStaticMarkup(<ClipMaker name="Pip" style={styleFor("ray")} temper="calm" asked={asked} onBack={() => undefined} />);
      expect(acts(html)).toHaveLength(CLIP_FIRST);
      expect(html).toMatch(new RegExp(`aria-checked="true"[^>]*data-choice="${act}"`));
      // The keys are pictures, so the chosen one's name is beside the heading too.
      expect(html).toContain(`<span class="bst-sec-now">${actLabel(act)}</span>`);
      expect(html).toContain(`data-tip="${actLabel(act)}"`);
    }
  });

  test("a wallpaper only where there is a desktop", () => {
    expect(page()).not.toContain('data-choice="wallpaper"');
    expect(page(() => Promise.resolve(null))).toContain('data-choice="wallpaper"');
    // The studio hands it on, and the app's own port finds it.
    expect(readFileSync("src/buddy/studio/BuddyStudio.tsx", "utf8")).toContain("wallpaper={ports.wallpaperPicture}");
    expect(readFileSync("src/buddy/talk/lensPorts.ts", "utf8")).toContain("wallpaperPicture: lensWallpaperPicture,");
  });

  test("it takes the Share panel's place, from its key or because it was asked for in words", () => {
    const share = (clip: ClipWish | null) => renderToStaticMarkup(<ShareTab settings={defaultSettings()} onSettings={() => undefined} clip={clip} />);
    expect(share(null)).toContain(CLIP_COPY.make.clip);
    expect(share(null)).not.toContain(CLIP_COPY.back);
    const dancing: ClipWish = { kind: "clip", act: "dance", everyone: false };
    expect(share(dancing)).toContain(CLIP_COPY.back);
    expect(share(dancing)).toMatch(/aria-checked="true"[^>]*data-choice="dance"/);
  });

  test("it plays in the shape it is saved in", () => {
    for (const shape of Object.keys(CLIP_SIZE) as ClipShape[]) {
      const [w, h] = viewSize(shape), [fw, fh] = CLIP_SIZE[shape];
      expect(Math.max(w, h)).toBe(300);
      expect(Math.abs(w / h - fw / fh)).toBeLessThan(0.01);
    }
  });

  test("its words", () => {
    expect(clipLine(3.62, [1080, 1920])).toBe("3.6 seconds, 1080 × 1920, no sound. It goes round without a jump.");
    expect(clipFileName("Pip", "hello")).toBe("pip-wave-hello.mp4");
    expect(clipFileName("Zoë 星", "round")).toBe("zo-turn-round.mp4");
    expect(CLIP_COPY.saved("pip-dance.mp4")).toBe("Saved as pip-dance.mp4.");
    const labels = CLIP_ACTS.map((a: ClipAct) => actLabel(a));
    expect(new Set(labels).size).toBe(labels.length);
    const said = JSON.stringify(CLIP_COPY) + labels.join(" ");
    expect(said).not.toMatch(/[!—]|\b(please|simply|just|oops|seamless|companion|assistant|helper|powerful|magical|smart)\b/i);
  });
});

// ── In words ───────────────────────────────────────────────────────────────────────────────────

describe("asked for in words", () => {
  test("a clip of it, and what it does in it", () => {
    for (const [say, act] of [
      ["make a clip", null], ["Make a short clip of you.", null], ["make a clip of you dancing", "dance"], ["film yourself waving", "hello"], ["record yourself", null],
      ["can you make a video of yourself taking a bow", "bow"], ["create a movie of you jumping for me", "jump"], ["make me a clip of you turning round", "round"],
      ["make a clip to post", null], ["take a video of you reading", null], ["save a quick clip of you cheering", "cheer"],
      // Any of its moves, not only the ones the panel starts with.
      ["make a clip of you doing the robot", "robot"], ["film yourself moonwalking", "moonwalk"], ["make a clip of you doing a backflip", "backflip"], ["record yourself flossing", "floss"],
      ["make a clip of you playing air guitar", "airGuitar"], ["make a clip of you spinning", "twirl"], ["make a clip of you from every side", "round"], ["film yourself sleeping", "doze"],
    ] as const) expect({ say, got: clipAsked(say) }).toEqual({ say, got: { kind: "clip", act, everyone: false } });
  });

  test("a clip of anything else is not for it", () => {
    for (const say of ["make a video", "record a video of my screen", "make a clip of the match", "record a clip of my screen", "cut the clip", "make a gif", "film the garden", "dance", "make a note"]) {
      expect({ say, got: clipAsked(say) }).toEqual({ say, got: null });
    }
  });

  test("in the studio its panel opens on that move; on the desktop it says where that is", async () => {
    const ports: TalkPorts = { brains: ["lens"], ask: () => Promise.reject(new Error("Nothing should be asked.")), speak: null, voices: [], listen: null };
    const opened: ClipWish[] = [];
    const say = async (text: string, over: Partial<TalkOptions>) => {
      const runner = new TalkRunner({ setTalk: () => undefined, word: () => undefined }, ports, { name: "Pip", brain: "lens", speak: false, voice: "", ...over });
      runner.send(text);
      for (let i = 0; i < 30; i++) await Promise.resolve();
      return bubbleOf(runner.now())?.text;
    };
    const dancing: ClipWish = { kind: "clip", act: "dance", everyone: false };
    expect(await say("make a clip of you dancing", { clip: (wish) => void opened.push(wish) })).toBe("Here it is. Pick what's behind me, then save it.");
    expect(opened).toEqual([dancing]);
    expect(await say("film yourself", {})).toContain("Your Buddies and sharing › Make a clip");
    expect(opened).toEqual([dancing]);
    expect(clipLineFor(dancing, false, true)).toBe("Here it is. Pick what's behind me, then save it.");
  });
});
