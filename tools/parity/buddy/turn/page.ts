// The turn strip's page: one Buddy held at one moment, drawn at every turn through a full circle,
// each picture measured. tools/parity/buddy/turn/strip.mjs builds and drives it.
import { BuddyEngine } from "../../../../src/buddy/engine";
import { paintFor } from "../../../../src/buddy/looks";
import { MOVES, type MoveId } from "../../../../src/buddy/moves";
import { soleY } from "../../../../src/buddy/render/body";
import { HEADS } from "../../../../src/buddy/render/head";
import { SHOTS, fitFigure, withHeadroom } from "../../../../src/buddy/render/layout";
import { BuddyRenderer } from "../../../../src/buddy/render/renderer";
import { SHAPE_PRESETS, buildFor, headScale } from "../../../../src/buddy/render/shape";
import { riseOver } from "../../../../src/buddy/render/wearMeshes";
import { styleFor } from "../../../../src/buddy/style";
import { BUDDY_MATERIALS, BUDDY_PALETTES, type BuddyShot, type BuddyWho } from "../../../../src/buddy/types";
import { LOOKS } from "../../../../src/buddy/looks";

export interface StripAsk {
  who: BuddyWho;
  shape: string;
  move: MoveId | "idle";
  at: number;
  shot: BuddyShot;
  material: string;
  palette: string;
  /** Turns, in degrees. */
  turns: number[];
  w: number;
  h: number;
  /** A light theme (frosted glass) instead of a dark one. */
  light?: boolean;
}
export interface StripFrame {
  turn: number;
  png: string;
  /** Pixels covered, the widest row, the bounding box, the left and right edge at five heights. */
  area: number;
  width: number;
  box: [number, number, number, number];
  rows: [number, number][];
  /** Separate pieces bigger than 40 pixels. */
  pieces: number;
  /** Uncovered pixels shut in by the body: holes in the silhouette, in pieces bigger than 12 pixels. */
  holes: number;
  /** How many such holes. Between an arm and the body there may be one or two; a body broken into blocks has many. */
  holeCount: number;
  /** How much of this outline and the one before it overlap (intersection over union). */
  iou: number;
}

let kept: { canvas: HTMLCanvasElement; r: BuddyRenderer } | null = null;

async function strip(ask: StripAsk): Promise<StripFrame[]> {
  const style = { ...styleFor(ask.who), material: ask.material, palette: ask.palette } as ReturnType<typeof styleFor>;
  style.shape = SHAPE_PRESETS.find((p) => p.id === ask.shape)?.shape ?? style.shape;
  // One canvas and one renderer for every ask of the same size: compiling is the slow part.
  if (!kept || kept.canvas.width !== ask.w || kept.canvas.height !== ask.h) {
    kept?.canvas.remove();
    const c = document.createElement("canvas");
    c.width = ask.w;
    c.height = ask.h;
    document.body.append(c);
    kept = { canvas: c, r: new BuddyRenderer(c, undefined, { keep: true, round: true }) };
  }
  const { canvas, r } = kept;
  const t0 = performance.now();
  while (!r.ready) await new Promise((k) => setTimeout(k, 20));
  // The round body compiles once it is first needed.
  const engine = new BuddyEngine({ seed: 7 });
  engine.level = "passive";
  engine.settle();
  const run = (s: number) => {
    for (let t = 0; t < s; t += 1 / 60) engine.step(1 / 60);
  };
  run(0.6);
  if (ask.move !== "idle") {
    engine.perform(ask.move);
    run(ask.at);
  }
  const pose = { ...engine.pose };
  const rise = riseOver(HEADS[style.who], style.hair, style.wear.head);
  const frame = withHeadroom(fitFigure(ask.shot, SHOTS[ask.shot], soleY(buildFor(style.who, style.shape))), rise, ask.w, ask.h, engine.rig.size * headScale(style.shape));
  const paint = paintFor(style, ask.light ?? false, [0.4, 0.5, 1]);
  const draw = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    r.draw({ pose: { ...pose, bodyTurn: a, yaw: pose.yaw - pose.bodyTurn + a }, rig: engine.rig, style, paint, light: ask.light ?? false, frame, held: null });
  };
  draw(30);
  while (!r.turnsRound) {
    await new Promise((k) => setTimeout(k, 20));
    draw(30);
  }
  const w_ = window as unknown as { compileMs?: number };
  w_.compileMs ??= performance.now() - t0;
  // The round body fades in once over the flat one (renderer.ts ROUND_FADE_MS): let it finish.
  const fadeEnd = performance.now() + 400;
  while (performance.now() < fadeEnd) {
    draw(30);
    await new Promise((k) => setTimeout(k, 16));
  }
  const out: StripFrame[] = [];
  let before: Uint8Array | null = null;
  const c2 = new OffscreenCanvas(ask.w, ask.h).getContext("2d")!;
  for (const deg of ask.turns) {
    draw(deg);
    c2.clearRect(0, 0, ask.w, ask.h);
    c2.drawImage(canvas, 0, 0);
    const px = c2.getImageData(0, 0, ask.w, ask.h).data;
    const on = new Uint8Array(ask.w * ask.h);
    let area = 0, width = 0, x0 = ask.w, y0 = ask.h, x1 = 0, y1 = 0;
    for (let y = 0; y < ask.h; y++) {
      let row = 0;
      for (let x = 0; x < ask.w; x++) {
        if (px[(y * ask.w + x) * 4 + 3] > 96) {
          on[y * ask.w + x] = 1;
          area++;
          row++;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
      width = Math.max(width, row);
    }
    const rows: [number, number][] = [];
    for (const f of [0.3, 0.4, 0.5, 0.6, 0.75]) {
      const y = Math.round(y0 + (y1 - y0) * f);
      let l = -1, rr = -1;
      for (let x = 0; x < ask.w; x++) if (on[y * ask.w + x]) { if (l < 0) l = x; rr = x; }
      rows.push([l, rr]);
    }
    // Pieces: a flood fill over what is covered.
    const seen = new Uint8Array(ask.w * ask.h);
    let pieces = 0;
    const stack: number[] = [];
    for (let i = 0; i < on.length; i++) {
      if (!on[i] || seen[i]) continue;
      let n = 0;
      stack.push(i);
      seen[i] = 1;
      while (stack.length) {
        const j = stack.pop()!;
        n++;
        const x = j % ask.w;
        for (const k of [j - 1, j + 1, j - ask.w, j + ask.w]) {
          if (k < 0 || k >= on.length || seen[k] || !on[k]) continue;
          if ((k === j - 1 && x === 0) || (k === j + 1 && x === ask.w - 1)) continue;
          seen[k] = 1;
          stack.push(k);
        }
      }
      if (n > 40) pieces++;
    }
    // Holes: whatever is uncovered and can't be reached from the edge of the picture.
    const out_ = new Uint8Array(ask.w * ask.h);
    for (let i = 0; i < on.length; i++) {
      const x = i % ask.w, y = (i / ask.w) | 0;
      if ((x === 0 || y === 0 || x === ask.w - 1 || y === ask.h - 1) && !on[i] && !out_[i]) { out_[i] = 1; stack.push(i); }
    }
    while (stack.length) {
      const j = stack.pop()!;
      const x = j % ask.w;
      for (const k of [j - 1, j + 1, j - ask.w, j + ask.w]) {
        if (k < 0 || k >= on.length || out_[k] || on[k]) continue;
        if ((k === j - 1 && x === 0) || (k === j + 1 && x === ask.w - 1)) continue;
        out_[k] = 1;
        stack.push(k);
      }
    }
    let holes = 0, holeCount = 0;
    for (let i = 0; i < on.length; i++) {
      if (on[i] || out_[i]) continue;
      let n = 0;
      stack.push(i);
      out_[i] = 1;
      while (stack.length) {
        const j = stack.pop()!;
        n++;
        const x = j % ask.w;
        for (const k of [j - 1, j + 1, j - ask.w, j + ask.w]) {
          if (k < 0 || k >= on.length || out_[k] || on[k]) continue;
          if ((k === j - 1 && x === 0) || (k === j + 1 && x === ask.w - 1)) continue;
          out_[k] = 1;
          stack.push(k);
        }
      }
      if (n > 12) {
        holes += n;
        holeCount++;
      }
    }
    let both = 0, either = 0;
    if (before) for (let i = 0; i < on.length; i++) { both += on[i] & before[i]; either += on[i] | before[i]; }
    before = on;
    out.push({ turn: deg, png: canvas.toDataURL("image/png"), area, width, box: [x0, y0, x1, y1], rows, pieces, holes, holeCount, iou: either ? both / either : 1 });
  }
  return out;
}

(window as unknown as { strip: typeof strip; MOVE_IDS: string[] }).strip = strip;
(window as unknown as { MOVE_IDS: string[] }).MOVE_IDS = MOVES.map((m) => m.id);
(window as unknown as { KINDS: unknown }).KINDS = { looks: LOOKS.map((l) => ({ id: l.id, material: l.material, palette: l.palette })), materials: BUDDY_MATERIALS, palettes: BUDDY_PALETTES };
