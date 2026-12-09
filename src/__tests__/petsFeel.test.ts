// Lens Pets, wave 8 "feel" (docs/plans/pets.md §13.1): throw, bounce, landings, riding a window, touch, night, switches.
import { describe, expect, test } from "bun:test";
import type { PetPersonality, PetWorld } from "../pets/types";
import { command, newPetState, petRng, step, PAT_ENOUGH, PHYS, SIT_HERE_MS, type PetState, type StepInputs } from "../pets/life/behaviour";
import { worldFrom, DEFAULT_BOX } from "../pets/life/world";
import { touchZone } from "../pets/desk/controller";

const MID: PetPersonality = { energy: 0.5, curiosity: 0.5, shyness: 0.5, playfulness: 0.5, sleepiness: 0.5 };
const WALK_ON = { dock: true, topbar: true, windows: true };
const open = (windows = [] as { x: number; y: number; w: number; h: number }[]): PetWorld =>
  worldFrom({ width: 1600, height: 900, windows, walkOn: WALK_ON });
const inp = (world: PetWorld, extra: Partial<StepInputs> = {}): StepInputs =>
  ({ dt: 16, level: "lively", world, pointer: null, pointerNearMs: 0, magic: null, personality: MID, idleMs: 0, petted: false, ...extra });

/** Carry the pet from (x0, y) at `speed` px/ms for `ms`, then let go. */
function carry(world: PetWorld, x0: number, y: number, speed: number, ms: number, extra: Partial<StepInputs> = {}): PetState {
  const rng = petRng(3);
  let s = newPetState(world);
  for (let t = 0; t <= ms; t += 16) s = step(s, inp(world, { dragTo: { x: x0 + speed * t, y }, ...extra }), rng);
  return step(s, inp(world, { released: true, ...extra }), rng);
}

describe("throw", () => {
  test("let go while moving, it leaves with the hand's speed; let go still, it drops straight down", () => {
    const w = open();
    const thrown = carry(w, 300, 400, 0.8, 200);
    expect(thrown.thrown).toBe(true);
    expect(thrown.vx).toBeGreaterThan(0.5);
    expect(thrown.vx).toBeLessThanOrEqual(PHYS.maxThrow);
    const dropped = carry(w, 300, 400, 0, 200);
    expect(dropped.thrown).toBe(false);
    expect(dropped.vx).toBe(0);
  });

  test("throw strength 0 always drops straight down, and a throw is never faster than the cap", () => {
    const w = open();
    expect(carry(w, 300, 400, 0.8, 200, { throwStrength: 0 }).vx).toBe(0);
    expect(Math.abs(carry(w, 100, 400, 5, 200, { throwStrength: 2 }).vx)).toBeLessThanOrEqual(PHYS.maxThrow);
  });

  test("thrown at the side of the screen it bounces back at half speed, stays on screen and lands", () => {
    const w = open();
    const rng = petRng(5);
    let s = carry(w, 1200, 300, 1.2, 200);
    let bounced = false;
    for (let i = 0; i < 400 && !s.onFloor; i++) {
      const before = s.vx;
      s = step(s, inp(w), rng);
      if (before > 0 && s.vx < 0) { bounced = true; expect(Math.abs(s.vx)).toBeLessThanOrEqual(Math.abs(before) * PHYS.bounce + 1e-9); }
      expect(s.x).toBeGreaterThanOrEqual(DEFAULT_BOX.w / 2);
      expect(s.x).toBeLessThanOrEqual(w.width - DEFAULT_BOX.w / 2);
    }
    expect(bounced).toBe(true);
    expect(s.onFloor).toBe(true);
    expect(s.thrown).toBe(false);
    expect(s.y).toBe(w.height);
  });

  test("a long fall is a hard landing: the squash lasts longer than after a short one", () => {
    const w = open();
    const land = (fromY: number) => {
      const rng = petRng(2);
      let s: PetState = { ...newPetState(w), y: fromY, onFloor: false };
      while (!s.onFloor) s = step(s, inp(w), rng);
      return s.oneShot?.left ?? 0;
    };
    expect(land(120)).toBeGreaterThan(land(820));
    expect(land(820)).toBeGreaterThan(0);
  });

  test("carried, its feet trail the hand, and settle when the hand stops", () => {
    const w = open();
    const rng = petRng(1);
    let s = newPetState(w);
    for (let t = 0; t < 200; t += 16) s = step(s, inp(w, { dragTo: { x: 300 + t, y: 400 } }), rng);
    expect(s.sway ?? 0).toBeGreaterThan(1);
    for (let t = 0; t < 1500; t += 16) s = step(s, inp(w, { dragTo: { x: 500, y: 400 } }), rng);
    expect(Math.abs(s.sway ?? 0)).toBeLessThan(0.5);
  });
});

describe("riding a window", () => {
  const win = { x: 400, y: 500, w: 600, h: 300 };
  const stand = (): PetState => ({ ...newPetState(open([win])), x: 700, y: 500, onFloor: true, intent: "sit", intentT: 60_000 });

  test("the window moves a little: the pet goes with it instead of falling", () => {
    const rng = petRng(4);
    let s = step(stand(), inp(open([win])), rng);
    for (let i = 1; i <= 20; i++) {
      const moved = open([{ ...win, x: win.x + i * 12, y: win.y - i * 4 }]);
      s = step(s, inp(moved), rng);
      expect(s.onFloor).toBe(true);
      expect(s.y).toBe(win.y - i * 4);
      expect(s.x).toBeCloseTo(700 + i * 12, 5);
    }
  });

  test("the window closes, jumps far away or the setting is off: it falls to the next floor", () => {
    for (const next of [open([]), open([{ ...win, x: win.x + 700 }])]) {
      const rng = petRng(4);
      let s = step(stand(), inp(open([win])), rng);
      s = step(s, inp(next), rng);
      expect(s.onFloor).toBe(false);
    }
    const rng = petRng(4);
    let s = step(stand(), inp(open([win]), { rideWindows: false }), rng);
    s = step(s, inp(open([{ ...win, y: win.y - 30 }]), { rideWindows: false }), rng);
    expect(s.onFloor).toBe(false);
  });
});

describe("touch", () => {
  test("a pat on the head pleases it, a poke startles it, the upper part of the box is the head", () => {
    const w = open();
    const rng = petRng(6);
    const pat = step(newPetState(w), inp(w, { touch: "head" }), rng);
    expect(pat.pose).toBe("petted");
    expect(pat.mood).toBeGreaterThan(0.5);
    const poke = step(newPetState(w), inp(w, { touch: "body" }), rng);
    expect(poke.pose).toBe("oops");
    expect(poke.mood).toBe(0.5);
    const box = { x: 100, y: 100, w: 64, h: 64 };
    expect(touchZone(box, 110)).toBe("head");
    expect(touchZone(box, 150)).toBe("body");
  });

  test("too many pats in a row and it has had enough: it steps away, then pats work again", () => {
    const w = open();
    const rng = petRng(6);
    let s = newPetState(w);
    const x0 = s.x;
    for (let i = 0; i <= PAT_ENOUGH; i++) s = step(s, inp(w, { touch: "head", pointer: { x: x0, y: s.y - 30, down: false } }), rng);
    expect(s.intent).toBe("stepAside");
    for (let i = 0; i < 200; i++) s = step(s, inp(w), rng);
    expect(Math.abs(s.x - x0)).toBeGreaterThan(40);
    s = step(s, inp(w, { touch: "head" }), rng);
    expect(s.pose).toBe("petted");
  });
});

describe("habits", () => {
  const count = (extra: Partial<StepInputs>) => {
    const w = open();
    const rng = petRng(9);
    let s = newPetState(w);
    const seen: Record<string, number> = {};
    for (let i = 0; i < 60_000; i++) {
      s = step(s, inp(w, { dt: 50, ...extra }), rng);
      seen[s.intent] = (seen[s.intent] ?? 0) + 1;
    }
    return seen;
  };

  test("at night it naps more and walks less", () => {
    const day = count({ hour: 14 }), night = count({ hour: 2 });
    expect(night.sleep).toBeGreaterThan(day.sleep);
    expect(night.walk ?? 0).toBeLessThan(day.walk);
  });

  test("a behaviour switched off is never picked", () => {
    const seen = count({ allow: { walk: false, sleep: false, shuffle: false } });
    expect(seen.walk).toBeUndefined();
    expect(seen.sleep).toBeUndefined();
    expect(seen.shuffle).toBeUndefined();
    expect(seen.idle).toBeGreaterThan(0);
  });

  test("Sit here: it sits and stays", () => {
    const w = open();
    const r = command(newPetState(w), "sit", w);
    expect(r.ok).toBe(true);
    expect(r.state.intent).toBe("sit");
    expect(r.state.intentT).toBe(SIT_HERE_MS);
  });
});
