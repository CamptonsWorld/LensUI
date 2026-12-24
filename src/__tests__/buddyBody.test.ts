// Lens Buddy: the body pass (docs/plans/buddy-body-pass.md). ORION: "too thick of a white outline", "some
// of his arms and legs movement look wonky". What makes the outline thin at every size, what keeps the arms
// and legs those of a body, and which of its two bodies is drawn when, held here.
import { describe, expect, test } from "bun:test";
import { BuddyEngine } from "../buddy/engine";
import { BEAT, grooving } from "../buddy/groove";
import { LOOKS, brightness, paintFor } from "../buddy/looks";
import { MOVES, moveById, sampleMove } from "../buddy/moves";
import { lineWide } from "../buddy/render/byHand";
import { BUILDS, HAND, J, armWays, bodyRig, newBodyRig, newSeen, seenFrom } from "../buddy/render/body";
import { GOES_MS, HandOver, STAYS_MS, litAcross } from "../buddy/render/handOver";
import { SHOTS, layoutFor } from "../buddy/render/layout";
import { Paper } from "../buddy/render/paper";
import { RIM, RIM_KEPT, RIM_LIGHTER, RIM_OWN, rimAt } from "../buddy/render/rim";
import { BODY_FRAGMENT, roundFragment } from "../buddy/render/shaders";
import { styleFor } from "../buddy/style";
import { BUDDY_WHO } from "../buddy/types";

/** Block units in pixels: a 160 px sticker, the desktop's sizes on its smallest and its sharpest screen, and Lens Studio's stage. */
const SIZES = [40, 97, 129, 226, 323, 560];

describe("the light on its edge", () => {
  /** How many pixels in from the outline it is still half as bright as at the edge. */
  const half = (unit: number): number => {
    for (let px = 0; px < 40; px += 0.05) if (rimAt(px / unit, unit) < 0.5) return px;
    return 40;
  };

  test("is a hair's breadth at every size: it no longer grows with the Buddy", () => {
    for (const unit of SIZES) {
      expect({ unit, half: half(unit) < 0.9 }).toEqual({ unit, half: true });
      // Nothing of it is left further in than this.
      expect(rimAt(RIM.most / unit, unit)).toBe(0);
      expect(rimAt(0, unit)).toBe(1);
    }
    // Small, it is a share of the body, and thinner still.
    expect(half(40)).toBeLessThan(half(560));
  });

  test("and more than half of it is the body's own colour, not silver", () => {
    expect(RIM_OWN).toBeGreaterThan(0.5);
    expect(RIM_LIGHTER).toBeLessThan(0.3);
    expect(RIM_KEPT).toBeLessThanOrEqual(0.75);
    // Both programs draw it by these numbers.
    for (const s of [BODY_FRAGMENT, roundFragment()]) {
      expect(s).toContain(`float edge = pow(1.0 - clamp(inside * max(${(1 / RIM.wide).toFixed(4)}, uBlock.z / ${RIM.most.toFixed(4)}), 0.0, 1.0), 3.0);`);
      for (const v of [RIM_OWN, RIM_LIGHTER, RIM_KEPT]) expect(s).toContain(v.toFixed(4));
    }
  });

  test("a line drawn by hand is a pixel or two on the desktop, at every size, and chalk is not white", () => {
    for (const { material, palette } of LOOKS) {
      for (const light of [false, true]) {
        const p = paintFor({ material, palette }, light, [0.98, 0.98, 0.98]);
        if (!p.cel || !p.line) continue;
        for (const unit of SIZES.slice(0, 5)) expect({ material, unit, wide: lineWide(p, unit) <= 3.2 }).toEqual({ material, unit, wide: true });
        if (material === "pencil" && !light) expect(brightness(p.rim)).toBeLessThan(0.92);
      }
    }
  });
});

describe("arms and legs that are one body's", () => {
  const DT = 1 / 60;
  /** Everything a move does to it, a sixtieth of a second at a time, from standing there to standing there. */
  const through = (id: (typeof MOVES)[number]["id"], look: (rig: ReturnType<typeof newBodyRig>, e: BuddyEngine, t: number) => void): void => {
    const e = new BuddyEngine({ seed: 7 }), rig = newBodyRig(), seconds = Math.min(moveById(id).seconds, 9);
    e.level = "resting";
    e.settle();
    for (let i = 0; i < 30; i++) e.step(DT);
    e.perform(id);
    for (let t = 0; t < seconds + 0.6; t += DT) {
      e.step(DT);
      look(bodyRig(e.pose, BUILDS.ray, rig), e, t);
    }
  };

  test("in every move both bones of an arm keep their length, and an elbow only bends the way elbows do", () => {
    const b = BUILDS.ray;
    for (const { id } of MOVES) {
      let off = 0, fold = 0;
      through(id, (rig, e) => {
        const p = e.pose, at = (k: number): number[] => [rig.joints[k * 2], rig.joints[k * 2 + 1], rig.depths[k]];
        const far = (i: number, k: number): number => Math.hypot(...at(i).map((v, n) => v - at(k)[n]));
        for (const [s, el, wr] of [[J.shoulderL, J.elbowL, J.wristL], [J.shoulderR, J.elbowR, J.wristR]]) off = Math.max(off, Math.abs(far(s, el) / b.upperArm - 1), Math.abs(far(el, wr) / b.foreArm - 1));
        for (const side of ["L", "R"] as const) fold = Math.max(fold, Math.hypot(p[`fore${side}`], p[`foreOn${side}`]));
      });
      // Bent as far as an elbow goes and no further: the forearm never passes through the upper arm.
      expect({ id, long: off < 0.02, folds: fold < 2.75 }).toEqual({ id, long: true, folds: true });
    }
  }, 20_000);

  test("no hand, elbow, knee or foot jumps: each gathers speed and loses it again, in every move", () => {
    for (const { id } of MOVES) {
      const parts = [J.handL, J.handR, J.elbowL, J.elbowR, J.kneeL, J.kneeR, J.ankleL, J.ankleR];
      const was = parts.map(() => [0, 0, 0]), went = parts.map(() => [0, 0, 0]);
      let n = 0, fast = 0, jolt = 0;
      through(id, (rig) => {
        parts.forEach((k, i) => {
          const now = [rig.joints[k * 2], rig.joints[k * 2 + 1], rig.depths[k]], goes = now.map((v, a) => (v - was[i][a]) / DT);
          if (n > 0) fast = Math.max(fast, Math.hypot(...goes));
          if (n > 1) jolt = Math.max(jolt, Math.hypot(...goes.map((v, a) => v - went[i][a])));
          was[i] = now;
          went[i] = goes;
        });
        n++;
      });
      // Block units a second, and how much of that changes from one picture to the next. An arm is 0.7 long:
      // the fastest are the arms thrown up for a backflip and the last big strum of an air guitar.
      expect({ id, fast: fast < 15 || fast, jolt: jolt < 5.5 || jolt }).toEqual({ id, fast: true, jolt: true });
    }
  }, 20_000);

  test("a run swings each arm with the other leg, forwards and back", () => {
    let arms = 0, legs = 0, both = 0, back = 0, on = 0;
    for (let t = 0.5; t < moveById("run").seconds - 0.5; t += DT) {
      const d = sampleMove("run", t), a = d.armOnR - d.armOnL, l = d.stepOnR - d.stepOnL;
      arms += a * a;
      legs += l * l;
      both += a * l;
      back = Math.min(back, d.armOnR);
      on = Math.max(on, d.armOnR);
    }
    expect(both / Math.sqrt(arms * legs)).toBeLessThan(-0.7);
    expect([back < -0.4, on > 0.4]).toEqual([true, true]);
  });

  test("as it moves to music its weight changes feet on the beat, and its arms dance, rest and dance another way", () => {
    // Turned down it only sways; livelier the hands come up off its sides, and not all the time.
    const high = (k: number, from: number, to: number): number => {
      let most = 0;
      for (let t = from; t < to; t += DT) {
        const d = grooving(t, k), w = armWays({ arm: 0.17 + d.armR, armOn: d.armOnR, fore: -0.05 + d.foreR, foreOn: d.foreOnR });
        most = Math.max(most, -w[4]);
      }
      return most;
    };
    expect(high(0.45, 0, 60)).toBe(0);
    const bars = Array.from({ length: 12 }, (_, i) => high(0.8, i * (8 / BEAT) + 1, (i + 1) * (8 / BEAT) - 1) > 0.05);
    expect([bars.includes(true), bars.includes(false)]).toEqual([true, true]);
    // Its feet: one and then the other, two beats for both.
    const d0 = grooving(10, 0.8), d1 = grooving(10 + 1 / BEAT, 0.8), d2 = grooving(10 + 2 / BEAT, 0.8);
    expect(d1.sway).toBeCloseTo(-d0.sway, 5);
    expect(d2.sway).toBeCloseTo(d0.sway, 5);
    expect(grooving(3, 0).sway).toBe(0);
  });
});

describe("which of its two bodies is drawn", () => {
  test("facing you the flat one, turned the round one, and clay and metal are round throughout", () => {
    const h = new HandOver();
    expect(h.at(0, false, 0)).toBe(0);
    expect(h.at(0.05, false, 10)).toBe(0);
    expect(h.at(0.5, false, 20)).toBe(1);
    expect(new HandOver().at(Math.PI, false, 0)).toBe(1);
    expect(new HandOver().at(0, true, 0)).toBe(1);
    const lit = LOOKS.filter((l) => litAcross(paintFor({ material: l.material, palette: l.palette }, false), 0)).map((l) => l.id);
    expect(lit).toEqual(expect.arrayContaining(["petal", "fern", "honey", "chrome", "gilded", "rosegold"]));
    for (const id of ["comic", "sketch", "candy", "neon", "blueprint"]) expect(lit).not.toContain(id);
  });

  test("a twirl that passes the front shows one body: it goes back to the flat one slowly, and only when it stays there", () => {
    const h = new HandOver();
    let now = 0, last = h.at(1, false, now), changes = 0, way = 0;
    // Three times round in 1.2 seconds each, then it stops, facing you.
    for (; now < 3600; now += 16) {
      const k = h.at((now / 1200) * Math.PI * 2 + 1, false, now), step = Math.sign(k - last);
      if (step && step !== way) {
        way = step;
        changes++;
      }
      last = k;
    }
    expect([changes, last]).toEqual([0, 1]);
    let gone = 0;
    for (const from = now; now < from + 2000; now += 16) {
      const k = h.at(0, false, now);
      // Down in small steps, never up again.
      expect(k).toBeLessThanOrEqual(last);
      expect(last - k).toBeLessThan(0.06);
      last = k;
      if (k === 0 && !gone) gone = now - from;
    }
    expect(gone).toBeGreaterThan(STAYS_MS);
    expect(gone).toBeLessThan(STAYS_MS + GOES_MS + 60);
  });

  test("the two put every joint in the same place, from every side", () => {
    // How the round body's program turns a place for the viewer, against what the flat figure is handed.
    for (const who of BUDDY_WHO) {
      const b = BUILDS[who], e = new BuddyEngine({ seed: 3 }), seen = newSeen();
      e.settle();
      e.perform("run");
      for (let i = 0; i < 50; i++) e.step(1 / 60);
      const rig = bodyRig(e.pose, b);
      for (let turn = -3; turn < 3.2; turn += 0.4) {
        const c = Math.cos(turn), s = Math.sin(turn);
        seenFrom(b, rig, turn, seen);
        for (let k = 0; k < 16; k++) {
          const x = rig.joints[k * 2] - rig.shoulderX, z = rig.depths[k];
          expect(seen.joints[k * 2]).toBeCloseTo(rig.shoulderX + c * x + s * z, 5);
          expect(seen.joints[k * 2 + 1]).toBeCloseTo(rig.joints[k * 2 + 1], 6);
          expect(seen.near[k]).toBeCloseTo(c * z - s * x, 5);
        }
      }
    }
  });
});

test("in every look its face can be seen, also in the middle of a dance", () => {
  // Grey mist in dark glass went white all over as it danced, and its eyes are white.
  const paper = new Paper(), W = 200, H = 240, e = new BuddyEngine({ seed: 7 });
  e.settle();
  e.perform("floss");
  for (let i = 0; i < 84; i++) e.step(1 / 60);
  const pose = { ...e.pose, blinkL: 0, blinkR: 0 }, rig = bodyRig(pose, BUILDS.ray), l = layoutFor(W, H, SHOTS.full, 1, 1);
  for (const { id, material, palette } of LOOKS) {
    for (const light of [false, true]) {
      const style = { ...styleFor("ray"), material, palette };
      paper.draw({ pose, rig: e.rig, style, paint: paintFor(style, light, [0.98, 0.98, 0.98]), light, frame: SHOTS.full, held: null }, W, H);
      // The middle of the face, eyes and all: how far apart the brightest and the darkest places in it are.
      let least = 1, most = 0;
      for (let y = -0.26; y < -0.1; y += 0.008) {
        for (let x = -0.085; x < 0.085; x += 0.008) {
          const k = (Math.round(l.y + (rig.headY + y) * l.unit) * W + Math.round(l.x + (rig.headX + x) * l.unit)) * 4, [r, g, b, a] = paper.pixels.subarray(k, k + 4);
          const shown = brightness([r / 255, g / 255, b / 255]) + (1 - a / 255) * (light ? 0.9 : 0.08);
          least = Math.min(least, shown);
          most = Math.max(most, shown);
        }
      }
      expect({ id, light, seen: most - least > 0.2 || most - least }).toEqual({ id, light, seen: true });
    }
  }
}, 20_000);

test("a hand is flat, and both bodies know it", () => {
  expect(HAND.flat).toBeGreaterThan(1.4);
  expect(roundFragment()).toContain(`* ${HAND.flat.toFixed(4)}) / uArm.w`);
});
