// Lens Buddy drawn by hand: Cartoon, Pencil and Pixel (looks.ts, render/byHand.ts). What each is made
// with, that its line and its eyes can be seen whatever its colours are, how a picture becomes squares,
// and how to ask for one in words.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { BuddyEngine } from "../buddy/engine";
import { LOOKS, brightness, drawnByHand, paintFor, type LookPaint, type RGB } from "../buddy/looks";
import { ownParts, rgbOf, sixOf } from "../buddy/own";
import { INK_COPIES, LINE, SOFT_STEPS, STROKE, inSquares, lineOut, lineWide, squareOf } from "../buddy/render/byHand";
import { SHOTS } from "../buddy/render/layout";
import { Paper } from "../buddy/render/paper";
import { BODY_FRAGMENT, HEAD_FRAGMENT, SQUARES_FRAGMENT, WEAR_FRAGMENT } from "../buddy/render/shaders";
import { styleFor } from "../buddy/style";
import { dressAsked } from "../buddy/talk/dress";
import { BUDDY_MATERIALS, BUDDY_PALETTES, type BuddyMaterial, type BuddyStyle } from "../buddy/types";

const read = (p: string) => readFileSync(p, "utf8");
const DRAWN = BUDDY_MATERIALS.filter(drawnByHand);
const ACCENTS: readonly RGB[] = [[0.49, 0.55, 1], [1, 1, 1], [0, 0, 0], [1, 0.9, 0.1]];
const OWN = ["#ffffff", "#000000", "#808080", "#ffd6e8", "#ffff00", "#0000ff"];
/** How bright its face is to the eye: between a pencil's strokes the paper shows, and between chalk's the board. */
const faceOf = (p: LookPaint, light: boolean) => (p.pencil ? brightness(p.tint[1]) * 0.75 + (light ? 0.25 : 0) : brightness(p.tint[1]));
/** How far apart two colours are, out of 1. */
const apart = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / Math.sqrt(3);

describe("the looks that are drawn by hand", () => {
  test("three of them: flat colour in a bold line, a pencil's strokes, and big squares", () => {
    expect(DRAWN).toEqual(["cartoon", "pencil", "pixel"]);
    for (const light of [false, true]) {
      const of = (material: BuddyMaterial) => paintFor({ material, palette: "tide" }, light);
      for (const m of DRAWN) {
        const p = of(m);
        // One colour from head to toe, with no cloud, no stars and no glow.
        expect(new Set(p.tint.map(String)).size).toBe(1);
        expect([p.nebula, p.stars, p.chrome, p.holo, p.haloStrength, p.rimStrength]).toEqual([0, 0, 0, 0, 0, 0]);
        expect(p.hairCover).toBe(1);
        expect(ownParts(m)).toEqual(["Body", "Hair", "Clothes"]);
      }
      expect([of("cartoon").line > 1, of("pencil").line > 1, of("pixel").line]).toEqual([true, true, 0]);
      expect(of("cartoon").line).toBeGreaterThan(of("pencil").line);
      expect(DRAWN.map((m) => of(m).pencil)).toEqual([0, 1, 0]);
      expect(DRAWN.map((m) => of(m).squares > 0)).toEqual([false, false, true]);
      // Its hair and what it wears are inside the line too. In squares the line is round everything at once.
      expect(DRAWN.map((m) => of(m).inked)).toEqual([true, true, false]);
      // A sketch and an old game move in steps; a cartoon is as smooth as the others.
      expect(of("cartoon").fps).toBe(0);
      for (const m of ["pencil", "pixel"] as const) expect(of(m).fps).toBeGreaterThanOrEqual(12);
    }
    for (const m of BUDDY_MATERIALS.filter((x) => !drawnByHand(x))) {
      const p = paintFor({ material: m, palette: "tide" }, false);
      expect([p.cel, p.pencil, p.squares, p.fps, p.glint, p.inked]).toEqual([0, 0, 0, 0, 0, false]);
    }
  });

  test("in every set of colours the line and the eyes stand off the body, and its clothes are another colour", () => {
    for (const material of DRAWN) {
      for (const light of [false, true]) {
        for (const palette of BUDDY_PALETTES) {
          for (const accent of palette === "accent" ? ACCENTS : [ACCENTS[0]]) {
            const p = paintFor({ material, palette }, light, accent), name = `${material}, ${palette}, ${light ? "light" : "dark"}`;
            expect([name, "line", apart(p.rim, p.tint[1]) > 0.12]).toEqual([name, "line", true]);
            expect([name, "eyes", Math.abs(brightness(p.eye) - faceOf(p, light)) > 0.2]).toEqual([name, "eyes", true]);
            expect([name, "clothes", apart(p.wear[0], p.tint[1]) > 0.11]).toEqual([name, "clothes", true]);
          }
        }
        // Whatever a person picks for its body, its eyes are seen on it.
        for (const one of OWN) {
          const p = paintFor({ material, palette: "own", own: Array<string>(6).fill(one) }, light);
          expect([material, one, Math.abs(brightness(p.eye) - faceOf(p, light)) > 0.2]).toEqual([material, one, true]);
        }
      }
    }
  });

  test("its three colours are the ones on the dots, and changing one leaves the other two", () => {
    for (const material of DRAWN) {
      for (const palette of BUDDY_PALETTES) {
        const six = sixOf(palette, ACCENTS[0], null, material);
        expect(six.length).toBe(6);
        const set = paintFor({ material, palette }, true, ACCENTS[0]);
        const own = paintFor({ material, palette: "own", own: six }, true, ACCENTS[0]);
        for (const [a, b] of [[set.hair, own.hair], [set.wear[0], own.wear[0]]] as const) expect(apart(a, b)).toBeLessThan(0.03);
        expect(apart(set.tint[1], own.tint[1])).toBeLessThan(0.03);
        const other = paintFor({ material, palette: "own", own: [six[0], "#00c040", ...six.slice(2)] }, true, ACCENTS[0]);
        expect(apart(other.hair, rgbOf("#00c040"))).toBeLessThan(0.02);
        expect(other.tint[1]).toEqual(own.tint[1]);
        expect(other.wear[0]).toEqual(own.wear[0]);
      }
    }
    // The others keep the six a set has.
    expect(sixOf("tide", ACCENTS[0], null, "clay")).toEqual(sixOf("tide", ACCENTS[0]));
  });

  test("a line is a couple of pixels at any size, and half of it is outside a solid figure", () => {
    const cartoon = paintFor({ material: "cartoon", palette: "tide" }, false), line = paintFor({ material: "line", palette: "tide" }, false);
    expect(lineWide(cartoon, 60)).toBeCloseTo(LINE[1] * cartoon.line, 6);
    expect(lineWide(cartoon, 1000)).toBeCloseTo(1000 * LINE[0] * cartoon.line, 6);
    expect(lineWide({ line: 0 }, 400)).toBe(0);
    expect([lineOut(cartoon), lineOut(line), lineOut({ line: 0 })]).toEqual([0.5, 0, 0]);
    // The graphics card's line is the same one.
    expect(BODY_FRAGMENT).toContain(`return max(${LINE[0].toFixed(4)}, ${LINE[1].toFixed(4)} / uBlock.z) * max(uMat.z, 1.0)`);
    expect(BODY_FRAGMENT).toContain("return uMat.z > 1.0 ? 0.5 * lineWide(q) : 0.0;");
    // And so are the pencil's strokes, on the body, on hair and on what it wears.
    const stroke = `max(${STROKE[0].toFixed(4)}, ${STROKE[1].toFixed(4)} / `;
    expect(BODY_FRAGMENT).toContain(`${stroke}uBlock.z)`);
    expect(HEAD_FRAGMENT.split(`${stroke}uBlock.z)`).length).toBe(3);
    expect(WEAR_FRAGMENT).toContain(`${stroke}uUnit.x)`);
    expect(INK_COPIES).toBe(12);
  });
});

describe("big squares", () => {
  const paint = { rim: [0, 0, 0] as RGB };
  /** A picture of w by h, clear but for these pixels. */
  const picture = (w: number, h: number, there: Record<string, readonly number[]>) => {
    const p = new Uint8ClampedArray(w * h * 4);
    for (const [at, c] of Object.entries(there)) {
      const [x, y] = at.split(",").map(Number);
      p.set(c, (y * w + x) * 4);
    }
    return p;
  };
  const px = (p: Uint8ClampedArray, w: number, x: number, y: number) => [...p.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)];

  test("they are never too small to be seen as squares, and only that look has them", () => {
    const pixel = paintFor({ material: "pixel", palette: "moss" }, false);
    expect(squareOf(pixel, 600)).toBe(10);
    expect(squareOf(pixel, 20)).toBe(2);
    for (const m of BUDDY_MATERIALS.filter((x) => x !== "pixel")) expect(squareOf(paintFor({ material: m, palette: "moss" }, false), 600)).toBe(1);
  });

  test("a square is all there or not at all, and those beside the figure are its line", () => {
    const red = [200, 40, 40, 255], faint = [200, 40, 40, 90];
    const out = inSquares(picture(6, 5, { "2,2": red, "3,2": [200, 40, 40, 160], "4,2": faint }), 6, 5, paint, 1);
    // Solid stays, more than half there becomes solid, less than half beside it becomes the line.
    expect(px(out, 6, 2, 2)).toEqual(red);
    expect(px(out, 6, 3, 2)).toEqual(red);
    expect(px(out, 6, 4, 2)).toEqual([0, 0, 0, 255]);
    for (const [x, y] of [[1, 2], [2, 1], [2, 3], [3, 1], [3, 3]]) expect(px(out, 6, x, y)).toEqual([0, 0, 0, 255]);
    // Not at the corners, where a square would only touch by a point, and not a square further off.
    for (const [x, y] of [[1, 1], [1, 3], [5, 2], [0, 2]]) expect(px(out, 6, x, y)[3]).toBe(0);
  });

  test("what is soft, like the pool under its feet, comes in steps", () => {
    const w = 40, soft = new Uint8ClampedArray(w * 4);
    for (let x = 0; x < w; x++) soft.set([10, 10, 10, Math.round((x / (w - 1)) * 127)], x * 4);
    const out = inSquares(soft, w, 1, paint, 1), steps = new Set<number>();
    for (let x = 0; x < w; x++) steps.add(out[x * 4 + 3]);
    expect(steps.size).toBeLessThanOrEqual(SOFT_STEPS / 2 + 1);
    expect(steps.size).toBeGreaterThan(3);
    expect(SQUARES_FRAGMENT).toContain(SOFT_STEPS.toFixed(1));
  });

  test("while it arrives it fills in square by square, evenly", () => {
    const w = 32, h = 32, full = new Uint8ClampedArray(w * h * 4);
    // Half way in, the figure is half see-through.
    for (let i = 0; i < w * h; i++) full.set([90, 90, 90, 128], i * 4);
    const out = inSquares(full, w, h, { rim: [1, 1, 1] }, 0.5);
    const own = [0, 1, 2, 3].map((q) => {
      let n = 0;
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (px(out, w, x + (q % 2) * 16, y + (q >> 1) * 16)[0] === 90) n++;
      return n;
    });
    // About half of them, and as many in each quarter.
    for (const n of own) expect(Math.abs(n - 128)).toBeLessThan(24);
  });
});

describe("the processor's picture of them", () => {
  const paper = new Paper();
  const draw = (style: Partial<BuddyStyle>, light: boolean, w = 200, h = 240) => {
    const s: BuddyStyle = { ...styleFor("iris"), ...style };
    const engine = new BuddyEngine({ seed: 3 });
    engine.settle();
    for (let i = 0; i < 60; i++) engine.step(1 / 60);
    const paint = paintFor(s, light, ACCENTS[0]);
    paper.draw({ pose: { ...engine.pose }, rig: { ...engine.rig }, style: s, paint, light, frame: SHOTS.bust, held: null }, w, h);
    return paint;
  };
  const count = (is: (r: number, g: number, b: number) => boolean) => {
    let n = 0;
    for (let i = 0; i < paper.pixels.length; i += 4) if (paper.pixels[i + 3] > 200 && is(paper.pixels[i], paper.pixels[i + 1], paper.pixels[i + 2])) n++;
    return n;
  };

  test("a cartoon is a few flat colours with a line in ink", () => {
    const paint = draw({ material: "cartoon", palette: "tide", hair: "bob" }, true);
    const near = (c: RGB, by = 14) => count((r, g, b) => Math.hypot(r - c[0] * 255, g - c[1] * 255, b - c[2] * 255) < by);
    const all = count(() => true);
    // Lit and in the shade, body and hair, and the line: most of the picture.
    const line = near(paint.rim), body = near(paint.tint[1]), hair = near(paint.hair);
    expect(line).toBeGreaterThan(all * 0.05);
    expect(body).toBeGreaterThan(all * 0.25);
    expect(hair).toBeGreaterThan(all * 0.03);
  });

  test("a hand held up beside the head is as solid as the rest of it, however wide the line is there", () => {
    const solid = (material: BuddyStyle["material"]): boolean[] => {
      const style: BuddyStyle = { ...styleFor("ray"), material };
      const engine = new BuddyEngine({ seed: 3 });
      engine.settle();
      for (let i = 0; i < 60; i++) engine.step(1 / 60);
      engine.perform("cheer");
      for (let i = 0; i < 50; i++) engine.step(1 / 60);
      // Small, so that the line is wide against the figure.
      paper.draw({ pose: { ...engine.pose }, rig: { ...engine.rig }, style, paint: paintFor(style, true, ACCENTS[0]), light: true, frame: SHOTS.full, held: null }, 150, 150);
      return Array.from({ length: 150 * 150 }, (_, i) => paper.pixels[i * 4 + 3] > 250);
    };
    const usual = solid("matte");
    for (const material of ["cartoon", "pencil"] as const) {
      const drawn = solid(material);
      expect(usual.filter((there, i) => there && !drawn[i]).length).toBeLessThan(usual.filter(Boolean).length * 0.01);
    }
  });

  test("a pencil leaves paper showing between its strokes, and chalk leaves the board", () => {
    const paint = draw({ material: "pencil", palette: "tide", hair: "none" }, true);
    // Between a stroke and the paper: many shades of one colour, none of them the colour at full strength.
    const shades = new Set<number>();
    count((r) => (shades.add(r), true));
    expect(shades.size).toBeGreaterThan(60);
    expect(count((r, g, b) => r > 170 && g > 170 && b > 200)).toBeGreaterThan(400);
    expect(paint.pencil).toBe(1);
    draw({ material: "pencil", palette: "tide", hair: "none" }, false);
    expect(count((r, g, b) => r + g + b < 330)).toBeGreaterThan(400);
  });
});

describe("asking for one", () => {
  const now = { ...styleFor("ray"), material: "glass", palette: "tide" } as BuddyStyle;
  const said = (words: string) => dressAsked(words, now)?.to.style?.material ?? null;

  test("in the words people use for each", () => {
    for (const words of ["be a cartoon", "turn into a cartoon", "look like a comic book", "be a cartoon character", "become a toon"]) expect([words, said(words)]).toEqual([words, "cartoon"]);
    for (const words of ["draw yourself in pencil", "be a pencil drawing", "turn into a sketch", "be drawn in chalk", "be made of crayon", "look like a pencil sketch"]) expect([words, said(words)]).toEqual([words, "pencil"]);
    for (const words of ["be pixel art", "turn into pixel art", "go pixelated", "be 8 bit", "look like an old video game", "be a video game character", "be made of pixels"]) expect([words, said(words)]).toEqual([words, "pixel"]);
    // Its colours stay, unless the words are the name of a ready look.
    expect(dressAsked("be a cartoon", now)?.to.style?.palette).toBe("tide");
    expect(dressAsked("be retro", now)?.to.style).toMatchObject({ material: "pixel", palette: "moss" });
  });

  test("nothing else is taken for it", () => {
    for (const words of ["draw a cat", "draw me a cartoon", "find me a cartoon", "what is pixel art", "be a pirate", "go to sleep"]) expect([words, drawnByHand((said(words) ?? "glass") as BuddyMaterial)]).toEqual([words, false]);
  });

  test("Settings finds them, and every ready look says what it is", () => {
    const page = read("src/settings/registry.ts");
    for (const word of ['"cartoon"', '"pencil"', '"pixel"']) expect(page).toContain(word);
    const drawn = LOOKS.filter((l) => drawnByHand(l.material));
    expect(drawn.map((l) => l.label)).toEqual(["Comic", "Candy", "Sketch", "Crayon", "Retro"]);
    // A name that fits under a small picture.
    for (const l of LOOKS) expect(l.label.length).toBeLessThanOrEqual(9);
  });
});
