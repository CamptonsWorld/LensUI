// Lens Pets on the desktop (src/pets/desk/controller.ts): frame rates per level, when the loop may sleep,
// hidden draws nothing, the hit rect follows zoom and the pet's box, Settle down, and the menu's hit rect.
import { describe, expect, test } from "bun:test";
import { DEFAULT_PET_SETTINGS, type MagicPresence, type PetEnv, type PetLevel, type PetSettings } from "../pets/types";
import { STARTER_PETS } from "../pets/art/starters";
import { LEVEL_BUDGET } from "../pets/life/visibility";
import {
  chosenLevel, createDesk, deskBox, hitRect, HIT_MAX, lowerLevel, menuActions, menuSize, placeMenu, SETTLE_MS,
  settleDown, tickDesk, type DeskFacts, type DeskWorldFacts,
} from "../pets/desk/controller";

const ENV: PetEnv = {
  fullscreen: false, game: false, locked: false, presenting: false, dnd: false, meeting: false, focus: false,
  onBattery: false, batterySaver: false, reducedMotion: false, idleMs: 0,
};
const WORLD: DeskWorldFacts = {
  width: 1600, height: 900, scale: 1,
  work: { x: 0, y: 0, w: 1600, h: 860 },
  dock: { x: 500, y: 790, w: 600, h: 56 },
  topBar: { x: 0, y: 0, w: 1600, h: 32 },
  windows: [{ x: 100, y: 200, w: 600, h: 400 }, { x: 900, y: 150, w: 500, h: 450 }],
};
const PET = STARTER_PETS[0];
const T0 = 1_000_000;

function settings(level: PetLevel, extra: Partial<PetSettings> = {}): PetSettings {
  return { ...DEFAULT_PET_SETTINGS, enabled: true, level, ...extra };
}
function facts(level: PetLevel, extra: Partial<DeskFacts> = {}, s: Partial<PetSettings> = {}): DeskFacts {
  return { settings: settings(level, s), env: ENV, world: WORLD, magic: null, now: T0, ...extra };
}

describe("frame rate per level", () => {
  for (const level of ["resting", "passive", "lively", "showtime"] as const) {
    test(`${level} stays within LEVEL_BUDGET`, () => {
      const desk = createDesk(PET, 7);
      const seen = new Set<number>();
      for (let i = 0; i < 400; i++) {
        const f = tickDesk(desk, facts(level, { now: T0 + i * 100 }));
        expect(f.level).toBe(level);
        expect(f.draw).not.toBeNull();
        seen.add(f.fps);
        expect(f.fps).toBeLessThanOrEqual(LEVEL_BUDGET[level].fpsMoving);
        expect([LEVEL_BUDGET[level].fpsMoving, LEVEL_BUDGET[level].fpsStill]).toContain(f.fps);
      }
      expect(seen.size).toBeGreaterThan(0);
    });
  }

  test("a held pet runs at the moving rate", () => {
    const desk = createDesk(PET, 3);
    tickDesk(desk, facts("lively"));
    const f = tickDesk(desk, facts("lively", { now: T0 + 50 }), { dragTo: { x: 400, y: 300 } });
    expect(f.draw!.pose).toBe("drag");
    expect(f.fps).toBe(LEVEL_BUDGET.lively.fpsMoving);
  });
});

describe("the loop sleeps when nothing changes", () => {
  test("Resting with a held pose and nothing playing sleeps until the next pick", () => {
    const desk = createDesk(PET, 11);
    let slept = 0;
    for (let i = 0; i < 300; i++) {
      const f = tickDesk(desk, facts("resting", { now: T0 + i * 500 }));
      expect(f.fps).toBeLessThanOrEqual(2);
      if (f.sleepMs !== null) {
        slept++;
        expect(f.sleepMs).toBeGreaterThan(0);
        expect(["idle", "look", "lookUp", "sit", "sleep"]).toContain(f.draw!.pose);
        expect(f.draw!.frame).toBe(0);
      }
    }
    expect(slept).toBeGreaterThan(100);
  });

  test("Resting never changes x", () => {
    const desk = createDesk(PET, 5);
    const x0 = tickDesk(desk, facts("resting")).draw!.x;
    for (let i = 1; i < 200; i++) expect(tickDesk(desk, facts("resting", { now: T0 + i * 500 })).draw!.x).toBe(x0);
  });

  test("a long sleep is wound forward, not replayed", () => {
    const desk = createDesk(PET, 2);
    tickDesk(desk, facts("resting"));
    const t = performance.now();
    const f = tickDesk(desk, facts("resting", { now: T0 + 10 * 60_000 }));
    expect(performance.now() - t).toBeLessThan(200);
    expect(f.draw).not.toBeNull();
  });

  test("reduced motion holds poses too", () => {
    const desk = createDesk(PET, 9);
    const f = tickDesk(desk, facts("lively", { env: { ...ENV, reducedMotion: true } }));
    expect(f.level).toBe("resting");
    expect(f.draw!.frame).toBe(0);
  });

  test("Passive and up keep running while the pet breathes", () => {
    const desk = createDesk(PET, 4);
    const f = tickDesk(desk, facts("passive"));
    expect(f.sleepMs).toBeNull();
    expect(f.fps).toBeGreaterThan(0);
  });
});

describe("hidden and off", () => {
  for (const env of [{ fullscreen: true }, { game: true }, { locked: true }, { presenting: true }]) {
    test(`hidden (${Object.keys(env)[0]}) draws nothing, reports no hit rect and stops`, () => {
      const desk = createDesk(PET);
      const f = tickDesk(desk, facts("showtime", { env: { ...ENV, ...env } }));
      expect(f.level).toBe("hidden");
      expect(f.draw).toBeNull();
      expect(f.box).toBeNull();
      expect(hitRect(f.box)).toBeNull();
      expect(f.fps).toBe(0);
      expect(f.sleepMs).toBe(Infinity);
      expect(f.bubble).toBeNull();
    });
  }

  test("hidden beats a waiting Magic", () => {
    const desk = createDesk(PET);
    const magic: MagicPresence = { state: "waiting", at: T0 };
    const f = tickDesk(desk, facts("passive", { env: { ...ENV, fullscreen: true }, magic }));
    expect(f.draw).toBeNull();
    expect(f.ask).toBe(false);
  });

  test("off or not enabled draws nothing", () => {
    expect(tickDesk(createDesk(PET), facts("off")).draw).toBeNull();
    expect(tickDesk(createDesk(PET), facts("lively", {}, { enabled: false })).draw).toBeNull();
  });
});

describe("hit rect", () => {
  test("follows the automatic zoom from the display scale", () => {
    for (const [scale, zoom] of [[1, 2], [1.5, 3], [2, 4]] as const) {
      const b = deskBox(PET, scale, 0);
      expect(b.zoom).toBe(zoom);
      expect(b.w).toBeCloseTo((32 * zoom) / scale);
      const desk = createDesk(PET);
      const f = tickDesk(desk, facts("passive", { world: { ...WORLD, scale } }));
      expect(f.draw!.zoom).toBe(zoom);
      expect(f.box!.w).toBeCloseTo(b.w);
      expect(f.box!.h).toBeCloseTo(b.h);
    }
  });

  test("a chosen zoom wins over automatic, on top of display scaling", () => {
    expect(deskBox(PET, 1, 3).zoom).toBe(3);
    expect(deskBox(PET, 1, 3).w).toBe(96);
    expect(deskBox(PET, 1.5, 2).zoom).toBe(3);
    expect(deskBox(PET, 1, 9).zoom).toBe(4);
    const f = tickDesk(createDesk(PET), facts("passive", {}, { zoom: 4 }));
    expect(f.box!.w).toBe(128);
    expect(hitRect(f.box)!.w).toBe(128);
  });

  test("sits on the pet's feet and moves with it", () => {
    const desk = createDesk(PET, 1);
    const f = tickDesk(desk, facts("passive"));
    const r = hitRect(f.box)!;
    // Home is the Dock's rim: the feet stand on it.
    expect(r.y + r.h).toBe(WORLD.dock!.y);
    expect(r.x).toBeGreaterThanOrEqual(WORLD.dock!.x);
    const g = tickDesk(desk, facts("passive", { now: T0 + 16 }), { dragTo: { x: 300, y: 500 } });
    const r2 = hitRect(g.box)!;
    expect(r2.x + r2.w / 2).toBeCloseTo(300, 0);
    expect(r2.y + r2.h).toBeCloseTo(500, 0);
  });

  test("a dropped pet falls back to a floor", () => {
    const desk = createDesk(PET, 1);
    // Everywhere: window tops are floors (pets.md §12.1).
    const all = { reach: "everywhere" as const };
    tickDesk(desk, facts("lively", {}, all));
    tickDesk(desk, facts("lively", { now: T0 + 16 }, all), { dragTo: { x: 1200, y: 100 } });
    let f = tickDesk(desk, facts("lively", { now: T0 + 32 }, all), { released: true });
    for (let i = 1; i < 60; i++) f = tickDesk(desk, facts("lively", { now: T0 + 32 + i * 33 }, all));
    // Lands on the second window's top (y 150).
    expect(f.box!.y + f.box!.h).toBe(150);
  });
});

describe("Settle down", () => {
  test("lowers one level, never below Resting", () => {
    expect(lowerLevel("showtime")).toBe("lively");
    expect(lowerLevel("lively")).toBe("passive");
    expect(lowerLevel("passive")).toBe("resting");
    expect(lowerLevel("resting")).toBe("resting");
    expect(lowerLevel("off")).toBe("off");
  });

  test("lasts 30 minutes, then expires", () => {
    const desk = createDesk(PET);
    settleDown(desk, T0);
    const s = settings("lively");
    expect(chosenLevel(s, desk, T0 + 1)).toBe("passive");
    expect(tickDesk(desk, facts("lively", { now: T0 + 1000 })).level).toBe("passive");
    expect(chosenLevel(s, desk, T0 + SETTLE_MS - 1)).toBe("passive");
    expect(chosenLevel(s, desk, T0 + SETTLE_MS)).toBe("lively");
    expect(tickDesk(desk, facts("lively", { now: T0 + SETTLE_MS + 1 })).level).toBe("lively");
  });
});

describe("Lens Magic", () => {
  test("waiting is the one nudge: look up and the mark, even at Resting in DND", () => {
    const desk = createDesk(PET);
    const magic: MagicPresence = { state: "waiting", step: "Snapping Edge to the left", at: T0 };
    const f = tickDesk(desk, facts("resting", { magic, env: { ...ENV, dnd: true } }, { speech: true }));
    expect(f.draw!.pose).toBe("ask");
    expect(f.ask).toBe(true);
    expect(f.bubble).toBe("Snapping Edge to the left");
  });

  test("no bubble without Speech, and none when the pet is not Magic's body", () => {
    const magic: MagicPresence = { state: "thinking", at: T0 };
    expect(tickDesk(createDesk(PET), facts("passive", { magic })).bubble).toBeNull();
    const off = tickDesk(createDesk(PET), facts("passive", { magic: { state: "waiting", at: T0 } }, { speech: true, magicBody: false }));
    expect(off.bubble).toBeNull();
    expect(off.ask).toBe(false);
    expect(tickDesk(createDesk(PET), facts("passive", { magic }, { speech: true })).bubble).toBe("Thinking");
  });

  test("a stale thinking shows no bubble", () => {
    const magic: MagicPresence = { state: "thinking", at: T0 - 120_000 };
    expect(tickDesk(createDesk(PET), facts("passive", { magic }, { speech: true })).bubble).toBeNull();
  });
});

describe("pet menu", () => {
  test("offers Ask Lens Magic only when the pet is Magic's body", () => {
    expect(menuActions(settings("passive"))).toEqual(["chat", "pet", "sitHere", "settle", "putAway", "studio", "magic"]);
    expect(menuActions(settings("passive", { magicBody: false }))).toEqual(["chat", "pet", "sitHere", "settle", "putAway", "studio"]);
  });

  test("opens beside the pet and stays on screen", () => {
    const view = { width: 1600, height: 900 };
    const size = menuSize(5);
    const right = placeMenu({ x: 400, y: 700, w: 64, h: 64 }, size, view);
    expect(right.side).toBe("right");
    expect(right.x).toBe(472);
    expect(right.y + right.h).toBe(764);
    const left = placeMenu({ x: 1500, y: 700, w: 64, h: 64 }, size, view);
    expect(left.side).toBe("left");
    expect(left.x + left.w).toBeLessThanOrEqual(1500);
    const top = placeMenu({ x: 400, y: 10, w: 64, h: 64 }, size, view);
    expect(top.y).toBeGreaterThanOrEqual(8);
    const underBar = placeMenu({ x: 400, y: 60, w: 64, h: 64 }, size, { ...view, top: 32 });
    expect(underBar.y).toBe(40);
  });

  test("while open, the hit rect covers pet and menu, within 512 px", () => {
    for (const zoom of [0, 1, 2, 3, 4]) {
      for (const scale of [1, 1.25, 1.5, 2]) {
        const desk = createDesk(STARTER_PETS[3]);
        const f = tickDesk(desk, facts("passive", { world: { ...WORLD, scale } }, { zoom }));
        const menu = placeMenu(f.box!, menuSize(5), WORLD);
        const r = hitRect(f.box, menu)!;
        expect(r.w).toBeLessThanOrEqual(HIT_MAX);
        expect(r.h).toBeLessThanOrEqual(HIT_MAX);
        for (const b of [f.box!, menu]) {
          expect(r.x).toBeLessThanOrEqual(b.x);
          expect(r.y).toBeLessThanOrEqual(b.y);
          expect(r.x + r.w).toBeGreaterThanOrEqual(b.x + b.w - 0.001);
          expect(r.y + r.h).toBeGreaterThanOrEqual(b.y + b.h - 0.001);
        }
      }
    }
  });

  test("an oversized union is cut to 512, keeping the menu whole", () => {
    const pet = { x: 0, y: 0, w: 400, h: 400 };
    const menu = { x: 420, y: 300, w: 184, h: 160 };
    const r = hitRect(pet, menu)!;
    expect(r.w).toBe(HIT_MAX);
    expect(r.x + r.w).toBeGreaterThanOrEqual(menu.x + menu.w);
    expect(r.x).toBeLessThanOrEqual(menu.x);
  });
});
