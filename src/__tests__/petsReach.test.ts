// Lens Pets wave 7 (docs/plans/pets.md §12): where it roams (reach), hiding with the Dock, and notice bubbles.
import { describe, expect, test } from "bun:test";
import type { PetPersonality, PetWorld } from "../pets/types";
import { DEFAULT_PET_SETTINGS } from "../pets/types";
import { worldFrom } from "../pets/life/world";
import { newPetState, petRng, step, type PetState, type StepInputs } from "../pets/life/behaviour";
import { deskWorld, createDesk, tickDesk, type DeskFacts } from "../pets/desk/controller";
import { GAP_MS, NoticeQueue, newAttention, noticeText, wants } from "../pets/life/notices";
import { STARTER_PETS } from "../pets/art/starters";

const MID: PetPersonality = { energy: 0.7, curiosity: 0.6, shyness: 0.3, playfulness: 0.8, sleepiness: 0.3 };
const DOCK = { x: 400, y: 1010, w: 600, h: 60 };
const ONLY = { dock: true, topbar: false, windows: false };
const world: PetWorld = worldFrom({ width: 1400, height: 1080, dock: DOCK, windows: [], walkOn: ONLY });
const inputs = (level: StepInputs["level"], extra: Partial<StepInputs>): StepInputs => ({
  dt: 30, level, world, pointer: null, pointerNearMs: 0, magic: null, personality: MID, idleMs: 0, petted: false, ...extra,
});
const run = (s: PetState, ms: number, level: StepInputs["level"], extra: Partial<StepInputs>) => {
  const rng = petRng(11);
  const seen: PetState[] = [];
  for (let t = 0; t < ms; t += 30) { s = step(s, inputs(level, extra), rng); seen.push(s); }
  return { s, seen };
};
const onRim = (s: PetState) => s.onFloor && s.y === DOCK.y;

describe("On the Dock", () => {
  test("stays on the Dock's rim on its own, for minutes at Lively", () => {
    const { seen } = run(newPetState(world), 300_000, "lively", { reach: "dock", tuck: false });
    const grounded = seen.filter((s) => s.onFloor && !onRim(s));
    expect(grounded.length).toBe(0);
    expect(new Set(seen.map((s) => Math.round(s.x / 50))).size).toBeGreaterThan(3); // it does walk the rim
  });

  test("put down on the ground, it goes back up onto the Dock", () => {
    const start = { ...newPetState(world), x: 300, y: 1080 };
    const { seen, s } = run(start, 30_000, "passive", { reach: "dock", tuck: true });
    expect(seen.some(onRim)).toBe(true);
    expect(onRim(s) || s.behind).toBe(true);
  });
});

describe("Along the bottom", () => {
  test("uses the ground and the Dock, and nothing climbs", () => {
    const { seen } = run({ ...newPetState(world), x: 200, y: 1080 }, 600_000, "showtime", { reach: "bottom", tuck: true });
    expect(seen.some((s) => s.onFloor && s.y === 1080 && !s.behind)).toBe(true);
    expect(seen.some((s) => s.climbing)).toBe(false);
  });
});

describe("the world for each reach", () => {
  const facts = { width: 1400, height: 1080, scale: 1, dock: DOCK, topBar: { x: 0, y: 0, w: 1400, h: 32 }, windows: [{ x: 100, y: 500, w: 300, h: 300 }] };
  test("On the Dock and Along the bottom leave out windows and the Top Bar; Everywhere keeps them", () => {
    for (const reach of ["dock", "bottom"] as const) {
      const w = deskWorld(facts as never, { ...DEFAULT_PET_SETTINGS, reach });
      expect(w.floors.map((f) => f.kind).sort()).toEqual(["dock", "ground"]);
    }
    const all = deskWorld(facts as never, { ...DEFAULT_PET_SETTINGS, reach: "everywhere" });
    expect(all.floors.some((f) => f.kind === "window")).toBe(true);
  });
});

describe("hides with the Dock", () => {
  test("on the rim it sinks out of sight when the Dock hides, and comes back with it", () => {
    const desk = createDesk(STARTER_PETS[0]);
    const base: DeskFacts = {
      settings: { ...DEFAULT_PET_SETTINGS, enabled: true, active: STARTER_PETS[0].id, level: "resting" },
      env: { fullscreen: false, game: false, locked: false, presenting: false, dnd: false, meeting: false, focus: false, onBattery: false, batterySaver: false, reducedMotion: false, idleMs: 0 },
      world: { width: 1400, height: 1080, scale: 1, dock: DOCK, topBar: null, windows: [] } as never,
      magic: null,
      now: 1000,
    };
    const shown = tickDesk(desk, base);
    expect(shown.box).not.toBeNull();
    let f = shown;
    for (let t = 1; t <= 30; t++) f = tickDesk(desk, { ...base, now: 1000 + t * 33, dockHidden: true });
    expect(f.box!.y).toBeGreaterThan(1080);
    for (let t = 31; t <= 60; t++) f = tickDesk(desk, { ...base, now: 1000 + t * 33 });
    expect(f.box!.y).toBeCloseTo(shown.box!.y, 0);
  });
});

describe("notice bubbles", () => {
  test("one short line: the app and the title, never the body", () => {
    expect(noticeText({ app: "Discord.exe", title: "New  message" })).toBe("Discord · New message");
    expect(noticeText({ app: "Lens", title: "x".repeat(100) }).length).toBeLessThanOrEqual(64);
  });

  test("the setting decides what gets through; a sample always does", () => {
    expect(wants("off", "lens")).toBe(false);
    expect(wants("lens", "lens")).toBe(true);
    expect(wants("lens", "app")).toBe(false);
    expect(wants("all", "app")).toBe(true);
    expect(wants("off", "sample")).toBe(true);
  });

  test("one bubble every 20 s; three or more waiting become a count", () => {
    const q = new NoticeQueue();
    q.push({ app: "Lens", title: "Timer done", source: "lens" });
    expect(q.next(0)).toBe("Lens · Timer done");
    q.push({ app: "Lens", title: "Second", source: "lens" });
    expect(q.next(1000)).toBeNull();
    expect(q.dueIn(1000)).toBe(GAP_MS - 1000);
    q.push({ app: "A", title: "b", source: "app" });
    q.push({ app: "C", title: "d", source: "app" });
    expect(q.next(GAP_MS)).toBe("3 new notifications");
    q.push({ app: "Lens", title: "Sample", source: "sample" });
    expect(q.next(GAP_MS + 10)).toBe("Lens · Sample");
  });

  test("only apps that just started asking for attention", () => {
    const a = newAttention(new Set(), [{ exePath: "C:\\\\A.exe", processName: "A.exe" }]);
    expect(a.names).toEqual(["A.exe"]);
    const b = newAttention(a.now, [{ exePath: "c:\\\\a.exe", processName: "A.exe" }, { exePath: "C:\\\\B.exe", processName: "B.exe" }]);
    expect(b.names).toEqual(["B.exe"]);
  });
});
