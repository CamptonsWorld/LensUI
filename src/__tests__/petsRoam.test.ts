// Lens Pets wave 6 (docs/plans/pets.md §11): tucking behind the Dock, popping up onto it, and moves on demand.
import { describe, expect, test } from "bun:test";
import type { PetPersonality, PetWorld } from "../pets/types";
import { DEFAULT_BOX, floorAt, worldFrom } from "../pets/life/world";
import { command, newPetState, petRng, step, PET_COMMANDS, FORCE_MS, type PetState, type StepInputs } from "../pets/life/behaviour";

const MID: PetPersonality = { energy: 0.5, curiosity: 0.5, shyness: 0.5, playfulness: 0.5, sleepiness: 0.5 };
const WALK_ON = { dock: true, topbar: true, windows: true };
const DOCK = { x: 400, y: 1010, w: 600, h: 60 };
const world: PetWorld = worldFrom({ width: 1400, height: 1080, dock: DOCK, topbar: { x: 0, y: 0, w: 1400, h: 32 }, windows: [{ x: 100, y: 500, w: 300, h: 300 }], walkOn: WALK_ON });
const inputs = (level: StepInputs["level"], extra: Partial<StepInputs> = {}): StepInputs => ({
  dt: 30, level, world, pointer: null, pointerNearMs: 0, magic: null, personality: MID, idleMs: 0, petted: false, ...extra,
});
const run = (s: PetState, ms: number, level: StepInputs["level"] = "lively", extra: Partial<StepInputs> = {}) => {
  const rng = petRng(7);
  const seen: PetState[] = [];
  for (let t = 0; t < ms; t += 30) { s = step(s, inputs(level, extra), rng); seen.push(s); }
  return { s, seen };
};

describe("tuck behind the Dock", () => {
  test("from the Dock's rim: drops behind it, waits, then pops back up in front", () => {
    const start = newPetState(world);
    expect(floorAt(world, start.x, start.y)?.kind).toBe("dock");
    const { state, ok } = command(start, "tuck", world, DEFAULT_BOX, petRng(1));
    expect(ok).toBe(true);
    expect(state.behind).toBe(true);
    const { s, seen } = run(state, 9000);
    // It reached the ground behind the Dock (not caught by the Dock's rim while dropping)...
    expect(seen.some((x) => x.behind && x.onFloor && x.y === 1080)).toBe(true);
    // ...peeked while it was there...
    expect(seen.some((x) => x.behind && x.pose === "lookUp")).toBe(true);
    // The head comes up over the rim before it pops up (drawn raised, feet still on the ground).
    expect(seen.some((x) => x.behind && x.onFloor && (x.peek ?? 0) > 20 && x.y === 1080)).toBe(true);
    // ...and ended up on the Dock again, in front.
    expect(seen.some((x, i) => i > 0 && !x.behind && x.onFloor && x.y === DOCK.y)).toBe(true);
    expect(s.behind).toBe(false);
  });

  test("from the ground: walks under the Dock first", () => {
    let s: PetState = { ...newPetState(world), x: 1300, y: 1080 };
    const r = command(s, "tuck", world, DEFAULT_BOX, petRng(2));
    expect(r.ok).toBe(true);
    expect(r.state.intent).toBe("tuck");
    s = run(r.state, 15000).seen.find((x) => x.behind)!;
    expect(s).toBeDefined();
    expect(s.x).toBeGreaterThanOrEqual(DOCK.x);
    expect(s.x).toBeLessThanOrEqual(DOCK.x + DOCK.w);
  });

  test("tucks on its own at Lively when the layer allows it, never when it doesn't", () => {
    const pet: PersonalityPet = { ...MID, curiosity: 1, playfulness: 1 };
    const a = run(newPetState(world), 900_000, "lively", { tuck: true, personality: pet });
    expect(a.seen.some((x) => x.behind)).toBe(true);
    const b = run(newPetState(world), 240_000, "lively", { tuck: false, personality: pet });
    expect(b.seen.some((x) => x.behind)).toBe(false);
  });

  test("no Dock, no tuck", () => {
    const bare = worldFrom({ width: 1000, height: 800, windows: [], walkOn: WALK_ON });
    expect(command(newPetState(bare), "tuck", bare).ok).toBe(false);
    expect(command(newPetState(bare), "dock", bare).ok).toBe(false);
  });

  test("being picked up brings it out from behind", () => {
    const { state } = command(newPetState(world), "tuck", world, DEFAULT_BOX, petRng(1));
    const s = step(state, inputs("lively", { dragTo: { x: 700, y: 600 } }), petRng(1));
    expect(s.behind).toBe(false);
  });
});
type PersonalityPet = PetPersonality;

describe("moves on demand", () => {
  test("hop onto the Dock from a window", () => {
    const s0: PetState = { ...newPetState(world), x: 250, y: 500 };
    const r = command(s0, "dock", world);
    expect(r.ok).toBe(true);
    const { seen } = run(r.state, 4000, "passive");
    expect(seen.some((x) => x.onFloor && x.y === DOCK.y)).toBe(true);
  });

  test("climb plays out at Passive, which never climbs by itself", () => {
    const s0: PetState = { ...newPetState(world), x: 60, y: 1080 };
    const r = command(s0, "climb", world);
    expect(r.ok).toBe(true);
    const { seen } = run(r.state, 6000, "passive");
    expect(seen.some((x) => x.climbing)).toBe(true);
  });

  test("fall drops from the top and lands", () => {
    const r = command(newPetState(world), "fall", world);
    expect(r.state.y).toBe(DEFAULT_BOX.h);
    const { s } = run(r.state, 3000, "resting");
    expect(s.onFloor).toBe(true);
  });

  test("every move is known, the force wears off, and nothing leaves the screen", () => {
    for (const c of PET_COMMANDS) {
      let s = newPetState(world);
      const r = command(s, c, world, DEFAULT_BOX, petRng(3));
      s = r.state;
      const { s: end, seen } = run(s, FORCE_MS + 3000, "passive");
      for (const x of seen) {
        expect(x.x).toBeGreaterThanOrEqual(DEFAULT_BOX.w / 2 - 0.01);
        expect(x.x).toBeLessThanOrEqual(world.width - DEFAULT_BOX.w / 2 + 0.01);
        expect(x.y).toBeLessThanOrEqual(world.height + 0.01);
      }
      expect(end.force).toBe(0);
    }
    expect(command(newPetState(world), "nope" as never, world).ok).toBe(false);
  });
});
