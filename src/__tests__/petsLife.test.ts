// Lens Pets behaviour model (src/pets/life): visibility ladder, world geometry, state machine, Magic link.
import { describe, expect, test } from "bun:test";
import type { PetEnv, PetPersonality, PetWorld, PetLevel, MagicPresence, Rect } from "../pets/types";
import { AWAY_MS, calmLine, effectiveLevel, LEVEL_BUDGET } from "../pets/life/visibility";
import { clampToDisplay, floorAt, floorBelow, landing, nearestHome, wallAt, worldFrom, DEFAULT_BOX } from "../pets/life/world";
import { newPetState, petRng, step, PASSIVE_RADIUS, type PetState, type StepInputs } from "../pets/life/behaviour";
import { bubbleText, magicPose, presenceFromEvent, scrubLine, MAGIC_STALE_MS } from "../pets/life/magicLink";

const ENV: PetEnv = {
  fullscreen: false, game: false, locked: false, presenting: false, dnd: false, meeting: false, focus: false,
  onBattery: false, batterySaver: false, reducedMotion: false, idleMs: 0,
};
const OPTS = { pauseOnBattery: true, magicWaiting: false };
const MID: PetPersonality = { energy: 0.5, curiosity: 0.5, shyness: 0.5, playfulness: 0.5, sleepiness: 0.5 };
const WALK_ON = { dock: true, topbar: true, windows: true };

function randomWorld(rand: () => number): PetWorld {
  const width = 800 + Math.floor(rand() * 1200), height = 500 + Math.floor(rand() * 700);
  const windows: Rect[] = [];
  const n = Math.floor(rand() * 6);
  for (let i = 0; i < n; i++) {
    // Some windows hang off screen on purpose: the pet must still stay on it.
    windows.push({ x: rand() * width * 1.2 - width * 0.1, y: rand() * height * 1.1 - 40, w: 60 + rand() * 700, h: 40 + rand() * 500 });
  }
  const dock = rand() < 0.7 ? { x: width * 0.25, y: height - 70, w: width * 0.5, h: 60 } : undefined;
  const topbar = rand() < 0.7 ? { x: 0, y: 0, w: width, h: 32 } : undefined;
  return worldFrom({ width, height, dock, topbar, windows, walkOn: WALK_ON });
}

function inputs(world: PetWorld, level: StepInputs["level"], extra: Partial<StepInputs> = {}): StepInputs {
  return { dt: 16, level, world, pointer: null, pointerNearMs: 0, magic: null, personality: MID, idleMs: 0, petted: false, ...extra };
}

describe("visibility ladder", () => {
  test("hiding conditions hide, with their reasons", () => {
    for (const k of ["locked", "fullscreen", "game", "presenting"] as const) {
      const v = effectiveLevel("showtime", { ...ENV, [k]: true }, OPTS);
      expect(v.level).toBe("hidden");
      expect(v.reasons).toEqual([k]);
    }
  });
  test("off stays off with no reasons", () => {
    expect(effectiveLevel("off", { ...ENV, dnd: true }, OPTS)).toEqual({ level: "off", reasons: [], asleep: false, ask: false });
  });
  test("DND, meeting, focus and reduced motion cap at Resting", () => {
    for (const k of ["dnd", "meeting", "focus", "reducedMotion"] as const) {
      const v = effectiveLevel("lively", { ...ENV, [k]: true }, OPTS);
      expect(v.level).toBe("resting");
      expect(v.reasons).toEqual([k]);
    }
  });
  test("a reason that changes nothing is not listed", () => {
    expect(effectiveLevel("resting", { ...ENV, dnd: true }, OPTS).reasons).toEqual([]);
    expect(effectiveLevel("passive", { ...ENV, batterySaver: true }, OPTS).reasons).toEqual([]);
  });
  test("battery caps at Passive, on battery only when pause-on-battery is set", () => {
    expect(effectiveLevel("showtime", { ...ENV, batterySaver: true }, OPTS)).toMatchObject({ level: "passive", reasons: ["battery"] });
    expect(effectiveLevel("showtime", { ...ENV, onBattery: true }, OPTS).level).toBe("passive");
    expect(effectiveLevel("showtime", { ...ENV, onBattery: true }, { ...OPTS, pauseOnBattery: false }).level).toBe("showtime");
  });
  test("the quietest cap wins and every reason is kept", () => {
    const v = effectiveLevel("showtime", { ...ENV, batterySaver: true, meeting: true }, OPTS);
    expect(v.level).toBe("resting");
    expect(v.reasons).toEqual(["meeting", "battery"]);
  });
  test("away falls asleep at any level", () => {
    const v = effectiveLevel("lively", { ...ENV, idleMs: AWAY_MS + 1 }, OPTS);
    expect(v).toMatchObject({ level: "lively", asleep: true, reasons: ["away"] });
    expect(effectiveLevel("lively", { ...ENV, idleMs: AWAY_MS - 1 }, OPTS).asleep).toBe(false);
  });
  test("Magic waiting asks even in DND and wakes it, never while hidden", () => {
    const w = { ...OPTS, magicWaiting: true };
    expect(effectiveLevel("lively", { ...ENV, dnd: true }, w)).toMatchObject({ level: "resting", ask: true });
    expect(effectiveLevel("resting", { ...ENV, idleMs: AWAY_MS * 2 }, w)).toMatchObject({ asleep: false, ask: true });
    expect(effectiveLevel("lively", { ...ENV, fullscreen: true, dnd: true }, w)).toMatchObject({ level: "hidden", ask: false });
  });
  test("budgets grow up the ladder", () => {
    expect(LEVEL_BUDGET.hidden.fpsMoving).toBe(0);
    expect(LEVEL_BUDGET.resting).toMatchObject({ fpsMoving: 2, walk: false });
    expect(LEVEL_BUDGET.passive.fpsMoving).toBe(8);
    expect(LEVEL_BUDGET.lively.fpsMoving).toBe(15);
    expect(LEVEL_BUDGET.showtime).toMatchObject({ fpsMoving: 30, climb: true, roam: true });
    expect(LEVEL_BUDGET.lively.climb).toBe(false);
  });
  test("calmLine says why in plain words", () => {
    expect(calmLine(["dnd"])).toBe("Resting because Do Not Disturb is on.");
    expect(calmLine(["fullscreen"])).toBe("Hidden because an app is full screen.");
    expect(calmLine(["battery"])).toBe("Passive because the PC is saving battery.");
    expect(calmLine(["away"])).toBe("Asleep because you have been away.");
    expect(calmLine(["meeting", "battery"])).toBe("Resting because you are in a meeting and the PC is saving battery.");
    for (const r of ["dnd", "game", "focus", "reducedMotion", "locked", "presenting"] as const) expect(calmLine([r])).not.toContain("!");
  });
});

describe("world", () => {
  const world = worldFrom({
    width: 1000, height: 600, topbar: { x: 0, y: 0, w: 1000, h: 32 }, dock: { x: 300, y: 540, w: 400, h: 60 },
    windows: [
      { x: 100, y: 200, w: 300, h: 200 },
      { x: 600, y: 10, w: 300, h: 300 }, // under the Top Bar: walls, no floor
      { x: 500, y: 300, w: 100, h: 50 }, // too small: ignored
    ],
    walkOn: WALK_ON,
  });
  test("floors from ground, dock, top bar and big windows only", () => {
    expect(world.floors.map((f) => f.kind).sort()).toEqual(["dock", "ground", "topbar", "window"]);
    expect(world.floors.find((f) => f.kind === "window")).toMatchObject({ x: 100, y: 200, w: 300 });
    expect(world.walls.filter((w) => w.x === 100 && w.side === "right")).toHaveLength(1);
    expect(world.walls.some((w) => w.x === 500)).toBe(false);
  });
  test("walkOn switches surfaces off", () => {
    const w = worldFrom({ width: 1000, height: 600, dock: { x: 0, y: 540, w: 500, h: 60 }, windows: [{ x: 100, y: 200, w: 300, h: 200 }], walkOn: { dock: false, topbar: true, windows: false } });
    expect(w.floors.map((f) => f.kind)).toEqual(["ground"]);
  });
  test("floorBelow, floorAt, landing", () => {
    expect(floorBelow(world, 200, 100).y).toBe(200);
    expect(floorBelow(world, 200, 250).kind).toBe("ground"); // past the window top, and the Dock is further right
    expect(floorBelow(world, 400, 250).kind).toBe("dock");
    expect(floorBelow(world, 400, 560).kind).toBe("ground");
    expect(floorAt(world, 200, 200)?.kind).toBe("window");
    expect(floorAt(world, 50, 200)).toBeNull();
    expect(landing(world, 200, 150, 260)?.y).toBe(200);
    expect(landing(world, 200, 150, 190)).toBeNull();
    expect(floorBelow(world, 200, 0, 64).y).toBe(200); // the Top Bar lip at 32 is too high for a 64px pet
  });
  test("clamp keeps the whole pet on screen; home sits on a floor", () => {
    expect(clampToDisplay(world, -50, 900)).toEqual({ x: 32, y: 600 });
    expect(clampToDisplay(world, 5000, 0)).toEqual({ x: 968, y: 64 });
    const h = nearestHome(world);
    expect(floorAt(world, h.x, h.y)).not.toBeNull();
  });
  test("wallAt finds a window side within reach", () => {
    expect(wallAt(world, 100 - 32, 380, 1)?.x).toBe(100);
    expect(wallAt(world, 50, 380, 1)).toBeNull();
    expect(wallAt(world, 32, 300, -1)?.x).toBe(0);
  });
});

describe("behaviour", () => {
  const LEVELS: PetLevel[] = ["resting", "passive", "lively", "showtime"];

  test("pets never leave the screen: 10k random steps at every level, random worlds", () => {
    for (const level of LEVELS) {
      const rand = petRng(level.length * 101);
      let world = randomWorld(rand);
      let s = newPetState(world);
      for (let i = 0; i < 10_000; i++) {
        if (i % 2000 === 1999) world = randomWorld(rand); // windows move and close under it
        const ptr = rand() < 0.5 ? { x: rand() * world.width, y: rand() * world.height, down: rand() < 0.1 } : null;
        const drag = rand() < 0.01 ? { x: rand() * 4000 - 1500, y: rand() * 3000 - 1000 } : null;
        s = step(s, inputs(world, level, {
          dt: rand() * 60, pointer: ptr, pointerNearMs: rand() * 1000, dragTo: drag, released: !drag && s.held,
          personality: { energy: rand(), curiosity: rand(), shyness: rand(), playfulness: rand(), sleepiness: rand() },
        }), rand);
        expect(s.x).toBeGreaterThanOrEqual(DEFAULT_BOX.w / 2);
        expect(s.x).toBeLessThanOrEqual(world.width - DEFAULT_BOX.w / 2);
        expect(s.y).toBeGreaterThanOrEqual(DEFAULT_BOX.h);
        expect(s.y).toBeLessThanOrEqual(world.height);
        expect(Number.isFinite(s.x + s.y + s.vx + s.vy)).toBe(true);
      }
    }
  });

  test("Resting never changes x; Passive stays within 60px of home", () => {
    for (let seed = 1; seed <= 5; seed++) {
      const rand = petRng(seed);
      const world = randomWorld(rand);
      for (const level of ["resting", "passive"] as const) {
        let s = newPetState(world);
        const x0 = s.x, home = nearestHome(world);
        const poses = new Set<string>();
        for (let i = 0; i < 5000; i++) {
          const ptr = { x: s.x + (rand() - 0.5) * 120, y: s.y - 30, down: false };
          s = step(s, inputs(world, level, { dt: 50, pointer: ptr, pointerNearMs: 400, personality: { ...MID, energy: 1 } }), rand);
          poses.add(s.pose);
          if (level === "resting") expect(s.x).toBe(x0);
          else expect(Math.abs(s.x - home.x)).toBeLessThanOrEqual(PASSIVE_RADIUS + 1e-9);
        }
        if (level === "resting") for (const p of poses) expect(["idle", "blink", "sit", "sleep"]).toContain(p);
        expect(poses.size).toBeGreaterThan(1); // still alive
      }
    }
  });

  test("Passive steps aside when the pointer lingers near", () => {
    const world = worldFrom({ width: 1000, height: 600, windows: [], walkOn: WALK_ON });
    const rand = petRng(3);
    let s = newPetState(world);
    const x0 = s.x;
    for (let i = 0; i < 100; i++) s = step(s, inputs(world, "passive", { pointer: { x: x0 + 10, y: 570, down: false }, pointerNearMs: 300 }), rand);
    expect(Math.abs(s.x - x0)).toBeGreaterThan(20);
  });

  test("reduced motion never walks (through the ladder)", () => {
    const rand = petRng(9);
    const world = randomWorld(rand);
    const v = effectiveLevel("showtime", { ...ENV, reducedMotion: true }, OPTS);
    let s = newPetState(world);
    for (let i = 0; i < 5000; i++) {
      s = step(s, inputs(world, v.level, { pointer: { x: rand() * world.width, y: rand() * world.height, down: rand() < 0.3 }, pointerNearMs: 500 }), rand);
      expect(["walk", "run", "climb", "jump"]).not.toContain(s.pose);
      expect(s.vx).toBe(0);
    }
  });

  test("Lively walks; Showtime climbs or hops at some point", () => {
    const world = worldFrom({ width: 1200, height: 700, windows: [{ x: 300, y: 450, w: 400, h: 200 }], walkOn: WALK_ON });
    for (const [level, want] of [["lively", ["walk"]], ["showtime", ["climb", "jump"]]] as const) {
      const rand = petRng(42);
      let s = newPetState(world);
      const seen = new Set<string>();
      for (let i = 0; i < 20000; i++) { s = step(s, inputs(world, level, { dt: 30, personality: { ...MID, energy: 0.9, playfulness: 0.9 } }), rand); seen.add(s.pose); }
      expect(want.some((p) => seen.has(p))).toBe(true);
    }
  });

  test("waiting always wins the pose and keeps the pet still", () => {
    const rand = petRng(5);
    const world = randomWorld(rand);
    let s = newPetState(world);
    const magic: MagicPresence = { state: "waiting", step: "Close 3 windows", at: 1000 };
    for (let i = 0; i < 3000; i++) {
      s = step(s, inputs(world, i % 2 ? "showtime" : "resting", {
        magic, now: 1000 + i * 16, petted: rand() < 0.05, idleMs: rand() < 0.3 ? AWAY_MS * 2 : 0,
        pointer: { x: s.x, y: s.y - 20, down: false }, pointerNearMs: 500,
      }), rand);
      if (s.onFloor) expect(s.pose).toBe("ask");
    }
  });

  test("done and error each play once", () => {
    const world = worldFrom({ width: 1000, height: 600, windows: [], walkOn: WALK_ON });
    for (const [state, pose] of [["done", "happy"], ["error", "oops"]] as const) {
      const rand = petRng(2);
      let s = newPetState(world);
      const magic: MagicPresence = { state, at: 5000 };
      let frames = 0;
      for (let i = 0; i < 400; i++) {
        s = step(s, inputs(world, "passive", { magic, now: 5000 + i * 5 }), rand); // presence stays put for 2 s
        if (s.pose === pose) frames++;
        else if (frames) { for (let j = 0; j < 100; j++) { s = step(s, inputs(world, "passive", { magic, now: 5000 + i * 5 }), rand); expect(s.pose).not.toBe(pose); } break; }
      }
      expect(frames).toBeGreaterThan(10);
      // a new presence plays again
      s = step(s, inputs(world, "passive", { magic: { state, at: 9000 }, now: 9000 }), rand);
      expect(s.pose).toBe(pose);
    }
  });

  test("thinking and acting show; stale thinking decays", () => {
    const world = worldFrom({ width: 1000, height: 600, windows: [], walkOn: WALK_ON });
    const rand = petRng(1);
    let s = step(newPetState(world), inputs(world, "lively", { magic: { state: "thinking", at: 0 }, now: 100 }), rand);
    expect(s.pose).toBe("think");
    s = step(s, inputs(world, "lively", { magic: { state: "acting", at: 0 }, now: 100 }), rand);
    expect(s.pose).toBe("work");
    s = step(s, inputs(world, "lively", { magic: { state: "thinking", at: 0 }, now: MAGIC_STALE_MS + 1 }), rand);
    expect(s.pose).not.toBe("think");
  });

  test("drag follows the pointer, release falls and lands on a floor", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rand = petRng(seed);
      const world = randomWorld(rand);
      let s = newPetState(world);
      s = step(s, inputs(world, "lively", { dragTo: { x: rand() * world.width, y: rand() * world.height } }), rand);
      expect(s.pose).toBe("drag");
      expect(s.held).toBe(true);
      s = step(s, inputs(world, "lively", { released: true }), rand);
      for (let i = 0; i < 400 && !s.onFloor; i++) s = step(s, inputs(world, "lively", { idleMs: AWAY_MS * 2 }), rand);
      expect(s.onFloor).toBe(true);
      expect(floorAt(world, s.x, s.y)).not.toBeNull();
    }
  });

  test("a hard landing squashes briefly", () => {
    const world = worldFrom({ width: 1000, height: 600, windows: [], walkOn: WALK_ON });
    const rand = petRng(1);
    let s = step(newPetState(world), inputs(world, "lively", { dragTo: { x: 500, y: 100 } }), rand);
    s = step(s, inputs(world, "lively", { released: true }), rand);
    const poses: string[] = [];
    for (let i = 0; i < 100; i++) { s = step(s, inputs(world, "lively", { idleMs: AWAY_MS * 2 }), rand); poses.push(s.pose); }
    expect(poses).toContain("fall");
    expect(poses).toContain("land");
    expect(poses[poses.length - 1]).toBe("sleep");
  });

  test("waves when the person comes back (Lively and up)", () => {
    const world = worldFrom({ width: 1000, height: 600, windows: [], walkOn: WALK_ON });
    const rand = petRng(1);
    let s = step(newPetState(world), inputs(world, "lively", { idleMs: AWAY_MS + 10 }), rand);
    expect(s.pose).toBe("sleep");
    s = step(s, inputs(world, "lively", { idleMs: 0 }), rand);
    expect(s.pose).toBe("wave");
  });

  test("pose changes reset poseT; frames follow the art engine's holds", () => {
    const world = worldFrom({ width: 1000, height: 600, windows: [], walkOn: WALK_ON });
    const rand = petRng(1);
    let s = step(newPetState(world), inputs(world, "lively", { magic: { state: "thinking", at: 0 }, now: 0 }), rand);
    expect(s.pose).toBe("think");
    expect(s.poseT).toBe(0);
    const frames: number[] = [];
    for (let i = 0; i < 10; i++) {
      s = step(s, inputs(world, "lively", { dt: 50, magic: { state: "thinking", at: 0 }, now: 0, frameMs: { think: [100, 50] } }), rand);
      frames.push(s.frame);
    }
    expect(s.poseT).toBe(500);
    expect(frames).toEqual([0, 1, 0, 0, 1, 0, 0, 1, 0, 0]);
  });

  test("off and hidden freeze the pet", () => {
    const world = worldFrom({ width: 1000, height: 600, windows: [], walkOn: WALK_ON });
    const s = newPetState(world);
    expect(step(s, inputs(world, "hidden"), petRng(1))).toBe(s);
    expect(step(s, inputs(world, "off"), petRng(1))).toBe(s);
  });

  test("deterministic with the same seed", () => {
    const run = () => {
      const rand = petRng(77);
      const world = randomWorld(rand);
      let s: PetState = newPetState(world);
      for (let i = 0; i < 3000; i++) s = step(s, inputs(world, "showtime", { pointer: { x: rand() * 900, y: rand() * 500, down: rand() < 0.1 }, pointerNearMs: 200 }), rand);
      return s;
    };
    expect(run()).toEqual(run());
  });
});

describe("Magic link", () => {
  test("poses, one-shot windows and staleness", () => {
    expect(magicPose(null, 0)).toBeNull();
    expect(magicPose({ state: "waiting", at: 0 }, 10 * 60_000)).toBe("ask");
    expect(magicPose({ state: "thinking", at: 0 }, MAGIC_STALE_MS + 1)).toBeNull();
    expect(magicPose({ state: "acting", at: 0 }, 1000)).toBe("work");
    expect(magicPose({ state: "done", at: 0 }, 500)).toBe("happy");
    expect(magicPose({ state: "done", at: 0 }, 1500)).toBeNull();
    expect(magicPose({ state: "error", at: 0 }, 100)).toBe("oops");
    expect(magicPose({ state: "idle", at: 0 }, 0)).toBeNull();
  });
  test("today's AI events map to presence", () => {
    expect(presenceFromEvent("lens://ai/delta", { id: "1", text: "hi" }, 5)).toEqual({ state: "thinking", at: 5 });
    expect(presenceFromEvent("lens://ai/tool-proposal", { summary: "Close Notepad" }, 5)).toEqual({ state: "waiting", step: "Close Notepad", at: 5 });
    // A step that runs at once is work, not a question for the person.
    expect(presenceFromEvent("lens://ai/tool-proposal", { summary: "Open Notepad", risk: "low" }, 5)?.state).toBe("acting");
    // Showing them what to press is their turn, not work.
    expect(presenceFromEvent("lens://ai/tool-proposal", { tool: "lens_pc_show", summary: "Show you something in Word", risk: "low" }, 5)).toEqual({ state: "idle", at: 5 });
    expect(presenceFromEvent("lens://ai/done", { id: "1" }, 5)?.state).toBe("done");
    expect(presenceFromEvent("lens://ai/done", { error: "Network down" }, 5)?.state).toBe("error");
    expect(presenceFromEvent("lens://ai/done", { error: "Cancelled." }, 5)?.state).toBe("idle");
    expect(presenceFromEvent("lens://ai/tool-result", { ok: true }, 5)?.state).toBe("acting");
    expect(presenceFromEvent("lens://ai/tool-result", { ok: false }, 5)?.state).toBe("error");
    expect(presenceFromEvent("lens://other", {}, 5)).toBeNull();
  });
  test("bubbles never show paths, addresses, emails, code, secrets or long text", () => {
    const at = 0;
    const bad = [
      "Reading C:\\Users\\cam\\notes.txt", "Opening /home/cam/.ssh", "Visit https://example.com", "see www.example.org",
      "Open example.com", "Mail cam@example.com", "Run `rm -rf`", "if (x) { y }", "a; b", "const x = 1",
      "Key sk-abc123def456", "token AbCdEfGhIjKlMnOpQrStUvWxYz12", "Card 4111111111111111",
      "This is a very long step label that keeps going on and on", "line one\nline two",
    ];
    for (const step of bad) {
      expect(scrubLine(step)).toBeNull();
      expect(bubbleText({ state: "acting", step, at })).toBe("Working on it");
    }
    expect(bubbleText({ state: "waiting", step: "Close 3 windows", at })).toBe("Close 3 windows");
    expect(bubbleText({ state: "waiting", at })).toBe("Needs your OK");
    expect(bubbleText({ state: "done", at })).toBe("Done");
    expect(bubbleText({ state: "acting", step: "your desktop", at }, "Tidying")).toBe("Tidying: your desktop");
    expect(bubbleText({ state: "acting", step: "C:\\x", at }, "Tidying")).toBe("Tidying");
    expect(bubbleText({ state: "idle", step: "anything", at })).toBeNull();
    expect(bubbleText(null)).toBeNull();
  });
});
