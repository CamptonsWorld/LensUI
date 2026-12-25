// Lens Buddy without a graphics card: the picture the processor makes (render/paper.ts), how much of the
// processor it may take (render/drawn.ts), and who draws where (render/drawer.ts). The pictures are made
// here for real: there is nothing in them that needs a canvas.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { BuddyEngine } from "../buddy/engine";
import { LOOKS, contrastPaint, paintFor } from "../buddy/looks";
import type { MoveId } from "../buddy/moves";
import { BUILDS, J, bodyRig, handShape, type BodyRig } from "../buddy/render/body";
import { DRAWN_FPS, DrawnBuddy, FINENESS, PICTURE_MS, PROCESSOR_SHARE, fpsFor, nextFineness } from "../buddy/render/drawn";
import { Figure } from "../buddy/render/figure";
import { SHOTS, layoutFor } from "../buddy/render/layout";
import { MeshBuilder } from "../buddy/render/mesh";
import { Paper } from "../buddy/render/paper";
import { BuddyRenderError } from "../buddy/render/renderer";
import { buildFor } from "../buddy/render/shape";
import { styleFor, withLook } from "../buddy/style";
import { BUDDY_HAIR, type BuddyShot, type BuddyStyle } from "../buddy/types";
import { WEAR, inHand } from "../buddy/wear";

const ACCENT = [0.49, 0.55, 1] as const;

interface Ask {
  style?: Partial<BuddyStyle>;
  wear?: Partial<BuddyStyle["wear"]>;
  turn?: number;
  light?: boolean;
  shot?: BuddyShot;
  move?: MoveId;
  after?: number;
}

function sceneOf({ style = {}, wear = {}, turn = 0, light = false, shot = "full", move, after = 0.4 }: Ask) {
  const base = styleFor("ray");
  const s: BuddyStyle = { ...base, ...style, wear: { ...base.wear, ...wear } };
  const engine = new BuddyEngine({ seed: 7 });
  engine.hold = inHand(s)?.hold ?? null;
  engine.settle();
  engine.turn = { x: turn, y: 0 };
  for (let i = 0; i < 90; i++) engine.step(1 / 60);
  if (move) engine.perform(move);
  for (let i = 0; i < after * 60; i++) engine.step(1 / 60);
  return { pose: { ...engine.pose }, rig: { ...engine.rig }, style: s, paint: paintFor(s, light, [...ACCENT]), light, frame: SHOTS[shot], held: inHand(s) };
}

const paper = new Paper();
/** What is at a place on the last picture. */
const at = (x: number, y: number) => {
  const k = (Math.round(y) * paper.w + Math.round(x)) * 4;
  return [...paper.pixels.subarray(k, k + 4)];
};
/** How much of the picture has something on it, and whether every number in it is one that can be shown. */
const look = () => {
  const ink = (paper as unknown as { ink: Float32Array }).ink;
  let there = 0, bad = 0;
  for (let i = 0; i < paper.pixels.length; i += 4) if (paper.pixels[i + 3] > 127) there++;
  for (const v of ink) if (!(v >= 0 && v < 3)) bad++;
  return { there, bad };
};

test("an arm that is up is whole: nothing shows through the middle of it", () => {
  for (const [move, after] of [["cheer", 1], ["stretch", 1.15], ["balance", 1.6], ["disco", 1.6]] as const) {
    for (const [w, h] of [[200, 250], [420, 520]]) {
      const scene = sceneOf({ style: withLook(styleFor("ray"), LOOKS.find((l) => l.id === "fern")!), move, after });
      paper.draw(scene, w, h);
      const l = layoutFor(w, h, scene.frame, 1, 1), rig = bodyRig(scene.pose, BUILDS.ray);
      let least = 255;
      for (const [from, to] of [[J.elbowL, J.wristL], [J.wristL, J.handL], [J.elbowR, J.wristR], [J.wristR, J.handR]]) {
        // Over the head only: that is where the figure fades in behind the jaw, unless an arm is in front.
        if (rig.joints[from * 2 + 1] > 0.1) continue;
        for (let k = 0; k <= 1; k += 0.05) least = Math.min(least, at(l.x + (rig.joints[from * 2] + (rig.joints[to * 2] - rig.joints[from * 2]) * k) * l.unit, l.y + (rig.joints[from * 2 + 1] + (rig.joints[to * 2 + 1] - rig.joints[from * 2 + 1]) * k) * l.unit)[3]);
      }
      expect({ move, w, least: least > 200 || least }).toEqual({ move, w, least: true });
    }
  }
});

describe("the picture the processor makes", () => {
  test("the Buddy stands where the layout says, with its eyes lit and nothing round it", () => {
    const scene = sceneOf({});
    paper.draw(scene, 220, 260);
    const l = layoutFor(220, 260, scene.frame, scene.pose.presence, scene.pose.grow);
    // Its forehead is solid; the corners of the picture are empty.
    expect(at(l.headX, l.headY - 0.1 * l.unit)[3]).toBe(255);
    for (const [x, y] of [[1, 1], [218, 1], [1, 140], [218, 140]]) expect(at(x, y)[3]).toBe(0);
    // The eyes are the brightest thing on the face.
    const { there, bad } = look();
    expect(bad).toBe(0);
    expect(there).toBeGreaterThan(2500);
    let lit = 0;
    for (let y = l.headY - 0.06 * l.unit; y < l.headY + 0.08 * l.unit; y++) {
      for (let x = l.headX - 0.12 * l.unit; x < l.headX + 0.12 * l.unit; x++) if (Math.min(...at(x, y).slice(0, 3)) > 240) lit++;
    }
    expect(lit).toBeGreaterThan(12);
    // And nowhere else on it is as bright.
    let elsewhere = 0;
    for (let y = l.y + 0.2 * l.unit; y < 260; y++) for (let x = 0; x < 220; x++) if (at(x, y)[3] > 200 && Math.min(...at(x, y).slice(0, 3)) > 240) elsewhere++;
    expect(elsewhere).toBeLessThan(lit);
  });

  test("every look draws, dark and light, and no two of them the same", () => {
    const seen = new Set<string>();
    for (const l of LOOKS) {
      for (const light of [false, true]) {
        paper.draw(sceneOf({ style: withLook(styleFor("ray"), l), light, shot: "bust" }), 90, 100);
        const { there, bad } = look();
        expect(bad).toBe(0);
        expect(there + paper.pixels.reduce((n, v, i) => n + (i % 4 === 3 && v > 8 ? 1 : 0), 0)).toBeGreaterThan(900);
        seen.add([...paper.pixels].join());
      }
    }
    expect(seen.size).toBe(LOOKS.length * 2);
  });

  test("every thing it can wear and every hairstyle shows, from the front and from behind", () => {
    const plain: string[] = [];
    for (const turn of [0, Math.PI]) {
      paper.draw(sceneOf({ turn }), 100, 130);
      plain.push([...paper.pixels].join());
    }
    const hidden: string[] = [];
    for (const [side, turn] of [0, Math.PI].entries()) {
      for (const item of WEAR) {
        paper.draw(sceneOf({ turn, wear: { [item.slot]: item.id } }), 100, 130);
        expect([item.id, look().bad]).toEqual([item.id, 0]);
        if ([...paper.pixels].join() === plain[side]) hidden.push(`${item.id} ${side ? "behind" : "in front"}`);
      }
      for (const hair of BUDDY_HAIR) {
        paper.draw(sceneOf({ turn, style: { hair } }), 100, 130);
        expect([hair, look().bad]).toEqual([hair, 0]);
        if (hair !== "none") expect([...paper.pixels].join()).not.toBe(plain[side]);
      }
    }
    // From behind, the small things on its face and its chest are out of sight, and nothing else is.
    expect(hidden).toEqual(["flower", "nose", "moustache", "plaster", "badge"].map((id) => `${id} behind`));
  });

  test("a hand held up over its head is not cut off, and a turned Buddy shows no hole", () => {
    const scene = sceneOf({ move: "cheer", after: 0.45 }), hand = bodyRig(scene.pose, buildFor("ray", scene.style.shape)).joints[J.handR * 2 + 1];
    paper.draw(scene, 240, 280);
    const l = layoutFor(240, 280, scene.frame, scene.pose.presence, scene.pose.grow);
    // The hand is well above the shoulders, and there is something at its fingers.
    expect(hand).toBeLessThan(-0.2);
    const top = Math.round(l.y + (hand - 0.03) * l.unit);
    expect([...Array(240).keys()].some((x) => at(x, top)[3] > 200)).toBe(true);
    for (const turn of [0.6, 1.2, 1.57, 2.4, 3.14, 4.2, 5.4]) {
      paper.draw(sceneOf({ turn }), 150, 180);
      expect(look().bad).toBe(0);
      // Down the middle of the chest every place is solid.
      const m = layoutFor(150, 180, scene.frame, 1, 1);
      for (let y = 0.35; y < 0.75; y += 0.05) expect(at(m.x, m.y + y * m.unit)[3]).toBeGreaterThan(250);
    }
  });

  test("a picture leaves nothing of the one before it", () => {
    const small = sceneOf({}), wide = sceneOf({ wear: { back: "wings", hand: "balloon", head: "wizard" }, move: "dance" });
    const own = new Paper();
    own.draw(small, 120, 150);
    const first = [...own.pixels].join();
    own.draw(wide, 120, 150);
    expect([...own.pixels].join()).not.toBe(first);
    own.draw(small, 120, 150);
    expect([...own.pixels].join()).toBe(first);
    // At another size and back again too.
    own.draw(wide, 200, 200);
    own.draw(small, 120, 150);
    expect([...own.pixels].join()).toBe(first);
  });

  test("in a contrast theme it is an outline in that theme's colours, on its background", () => {
    const back = [0, 0, 0] as const, text = [1, 1, 1] as const, mark = [0.84, 0.71, 0.99] as const;
    const scene = { ...sceneOf({}), paint: contrastPaint({ back: [...back], text: [...text], mark: [...mark] }) };
    paper.draw(scene, 220, 260);
    const l = layoutFor(220, 260, scene.frame, 1, 1);
    // Inside it is the background, solid, and going out from there the line comes before the edge.
    const y = l.y + 0.6 * l.unit;
    expect(at(l.x, y)).toEqual([0, 0, 0, 255]);
    let line = 0;
    for (let x = l.x; x < 219; x++) {
      const [r, , , a] = at(x, y);
      if (a > 200 && r > 200) line++;
    }
    expect(line).toBeGreaterThanOrEqual(1);
    expect(line).toBeLessThan(12);
  });

  test("a string thinner than a pixel is one unbroken line", () => {
    const scene = sceneOf({ wear: { hand: "balloon" } });
    paper.draw(scene, 160, 190);
    const bare = new Paper();
    bare.draw({ ...scene, style: { ...scene.style, wear: { ...scene.style.wear, hand: "none" } }, held: null }, 160, 190);
    // Every row between the balloon and the hand has a bit of it.
    const rows: boolean[] = [];
    for (let y = 0; y < 190; y++) {
      let more = false;
      for (let x = 0; x < 160; x++) {
        const k = (y * 160 + x) * 4 + 3;
        if (paper.pixels[k] > bare.pixels[k] + 20) more = true;
      }
      rows.push(more);
    }
    const build = buildFor("ray", scene.style.shape), l = layoutFor(160, 190, scene.frame, scene.pose.presence, scene.pose.grow);
    const first = rows.indexOf(true), hand = Math.floor(l.y + (bodyRig(scene.pose, build).joints[J.handL * 2 + 1] - 0.4 * build.hand) * l.unit);
    expect(hand - first).toBeGreaterThan(50);
    expect(rows.slice(first, hand).filter((r) => !r).length).toBe(0);
  });

  test("a tube knows how thick it is, and nothing else claims to be one", () => {
    const m = new MeshBuilder().ball([0, 0, 0], [1, 1, 1], 0, { rings: 4, segments: 6 }).tube([[0, 0, 0], [0, 1, 0]], 0.002, 0, { segments: 5 }).build();
    expect(m.thin?.length).toBe(m.positions.length / 3);
    expect(Math.max(...(m.thin ?? []))).toBeCloseTo(0.002);
    expect((m.thin ?? []).filter((v) => v === 0).length).toBe(5 * 7 + 2);
  });
});

describe("the figure's outline, for the processor", () => {
  const build = buildFor("ray", styleFor("ray").shape);
  const pose = sceneOf({}).pose;
  const rig: BodyRig = bodyRig(pose, build);
  const hands = new Float32Array(24);
  handShape({ curl: 0, finger: 0, thumb: 0 }, 0, hands, 0);
  handShape({ curl: 0, finger: 0, thumb: 0 }, 0, hands, 12);

  test("at every turn its joints are inside it, and what is far away is far outside", () => {
    const f = new Figure();
    for (const turn of [0, 0.5, 1.1, 1.57, 2.2, 3.14, -0.9]) {
      f.set(build, rig, turn, rig.shoulderX, 0.22, hands, 1);
      // The two at the feet only say where the ground is.
      for (const k of Object.values(J).filter((k) => k < J.footL)) {
        f.at(f.x[k], f.y[k]);
        expect([turn, k, f.edge < 0]).toEqual([turn, k, true]);
      }
      const [x0, y0, x1, y1] = f.reach();
      for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
        f.at(x, y);
        expect(f.edge).toBeGreaterThan(0.02);
      }
    }
  });

  test("an arm seen from the side is in front of the body further down, and grows out of it at the shoulder", () => {
    const f = new Figure();
    f.set(build, rig, 1.4, rig.shoulderX, 0.22, hands, 1);
    f.inFront(f.x[J.shoulderL], f.y[J.shoulderL], 0, "arm");
    expect(f.edge).toBeLessThan(0);
    expect(f.before).toBe(0);
    f.inFront(f.x[J.elbowL], f.y[J.elbowL] + 0.02, 0, "arm");
    expect(f.edge).toBeLessThan(0);
    expect(f.before).toBeGreaterThan(0.3);
  });
});

describe("how much of the processor it takes", () => {
  test("it draws as finely as there is time for, and never goes back and forth", () => {
    for (const cost of [0.4, 1, 2, 3, 5, 8, 11, 14, 17, 20, 28, 40, 90]) {
      let i = FINENESS.indexOf(1);
      const seen: number[] = [];
      for (let n = 0; n < 30; n++) {
        i = nextFineness(i, cost * FINENESS[i] ** 2);
        seen.push(i);
      }
      // It settles within a few steps and stays there.
      expect(new Set(seen.slice(-20)).size).toBe(1);
      const ms = cost * FINENESS[i] ** 2;
      if (i > 0) expect(ms).toBeLessThanOrEqual(PICTURE_MS * 1.35);
    }
  });

  test("the time between pictures leaves the processor to everything else", () => {
    expect(fpsFor(0.1)).toBe(DRAWN_FPS[1]);
    expect(fpsFor(500)).toBe(DRAWN_FPS[0]);
    for (const ms of [10, 14, 20, 30]) {
      expect((fpsFor(ms) * ms) / 1000).toBeLessThanOrEqual(PROCESSOR_SHARE + 0.001);
      expect(fpsFor(ms)).toBeGreaterThan(DRAWN_FPS[0]);
    }
  });
});

describe("who draws it", () => {
  const had = globalThis.document, hadImage = globalThis.ImageData;
  /** A canvas like a page's: whichever way of drawing asks first has it, and WebGL 2 is only there if `card` says so. */
  const canvasWith = (card: "none" | "breaks") => {
    let taken = "";
    const drawn: string[] = [];
    const page = {
      canvas: null as unknown, clearRect: () => drawn.push("clear"), drawImage: () => drawn.push("picture"), putImageData: () => drawn.push("pixels"),
      imageSmoothingEnabled: false, imageSmoothingQuality: "low",
    };
    const c = {
      width: 60, height: 80, drawn, addEventListener() {}, removeEventListener() {},
      getContext(kind: string) {
        if (taken && taken !== kind) return null;
        if (kind === "2d") {
          taken = kind;
          page.canvas = c;
          return page;
        }
        if (card === "none") return null;
        taken = kind;
        // A driver that hands over a context and then makes nothing with it.
        return { getExtension: () => null, getParameter: () => "", createShader: () => null, createProgram: () => null, createVertexArray: () => null, deleteShader() {}, deleteProgram() {}, VERTEX_SHADER: 1, FRAGMENT_SHADER: 2 };
      },
    };
    return c;
  };
  let made = 0, card: "none" | "breaks" = "none";
  beforeEach(() => {
    made = 0;
    Object.assign(globalThis, {
      document: { createElement: () => (made++, canvasWith(card)) },
      ImageData: class {
        constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {}
      },
    });
  });
  afterEach(() => Object.assign(globalThis, { document: had, ImageData: hadImage }));

  /** The module as a window has it when it opens: nothing is known of the graphics card yet. */
  const fresh = async (n: number) => (await import(`../buddy/render/drawer.ts?${n}`)) as typeof import("../buddy/render/drawer");

  test("without WebGL 2 the processor draws, on the same canvas", async () => {
    card = "none";
    const { drawerFor } = await fresh(1);
    const canvas = canvasWith(card), r = drawerFor(canvas as unknown as HTMLCanvasElement, () => {});
    expect(r).toBeInstanceOf(DrawnBuddy);
    expect(r.byProcessor && r.ready && r.turnsRound).toBe(true);
    expect(r.mostFps).toBeLessThanOrEqual(DRAWN_FPS[1]);
    r.draw(sceneOf({}));
    expect(canvas.drawn).toEqual(["clear", "picture"]);
    r.dispose();
  });

  test("a graphics card that lets go of its canvas is not asked again, and a fresh canvas gets the processor", async () => {
    card = "breaks";
    const { benchFor, drawerFor } = await fresh(2);
    expect(() => drawerFor(canvasWith(card) as unknown as HTMLCanvasElement, () => {})).toThrow(BuddyRenderError);
    // It is known now: the next one has the processor straight away.
    expect(drawerFor(canvasWith(card) as unknown as HTMLCanvasElement, () => {}).byProcessor).toBe(true);
    // A bench finds its own way there.
    const other = await fresh(3);
    expect(other.benchFor(40, 50, () => {}).drawer.byProcessor).toBe(true);
    expect(benchFor(40, 50, () => {}).canvas.width).toBe(40);
  });

  test("every place that shows a Buddy in Lens asks for whichever can draw it", () => {
    for (const file of ["BuddyView.tsx", "clip.ts", "studio/thumbs.ts"]) {
      const src = readFileSync(new URL(`../buddy/${file}`, import.meta.url), "utf8");
      expect(src).toMatch(/\b(drawerFor|benchFor)\(/);
      expect(src).not.toContain("new BuddyRenderer(");
    }
  });
});
