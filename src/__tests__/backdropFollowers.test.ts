// Those in a world who come to the pointer, or run from it (docs/plans/splat-worlds.md, "Touch"): where
// they go, what goes along with them, and that every world with somebody who comes brings them to you.
// Everything else about worlds is in backdropWorlds.test.ts.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WORLDS, WorldTouch, defaultWorld, onPicture, readWorld, viewWorld, worldUrl, writeWorld, type World, type WorldAct, type WorldPart } from "../studio/backdrop/engine";
import { TAU } from "../studio/backdrop/engine/clock";
import { add, cross, dot, long, unit } from "../studio/backdrop/engine/vec";
import type { WorldFollower, WorldHeader } from "../studio/backdrop/engine/world-file";
import { Followers, rise, SETS_OFF, type Row } from "../studio/backdrop/engine/world-follow";
import { onLine, Rails } from "../studio/backdrop/engine/world-rails";
import { carried } from "../studio/backdrop/engine/world-touch";

type Place = [number, number, number];
type Leader = Extract<WorldFollower, { speed: number }>;

const world = (id: string): World => readWorld(Uint8Array.from(readFileSync(join(import.meta.dir, "../../public", worldUrl(id)))).buffer);
const far = (a: Place, b: Place) => long(add(a, b, -1));

/** Somebody on a lawn, 6 wide and 4 deep. */
const lawn = { from: [-3, 0, -2] as Place, to: [3, 0, 2] as Place };
const dog: Leader = { home: [-2, 0, 1], front: [0, 0, 1], ...lawn, speed: 2.4 };
const EYE: Place = [0, 9, 14];

/** Lets them go about by themselves: `run` gives where everybody is after so many seconds with the pointer on a place, or without one. */
function outside(list: WorldFollower[], loop = 20) {
  const all = new Followers(list);
  const speed = list.map((f) => ("after" in f ? (list[f.after.who] as Leader) : f).speed);
  const now = () => list.map((f, who) => all.carrier(who).place(f.home));
  let time = 0;
  /** The most that somebody was faster than they can be. Above 0 they jumped. */
  let jump = 0;
  const run = (seconds: number, to: Place | null, each?: (places: Place[]) => void): Place[] => {
    let before = now();
    for (let i = 0; i < seconds * 30; i++) {
      time += 1 / 30;
      all.step({ dt: 1 / 30, phase: ((time % loop) / loop) * TAU, loop, pointer: to && { eye: EYE, way: add(to, EYE, -1) } });
      const places = now();
      if (i || time > 0.1) places.forEach((p, who) => (jump = Math.max(jump, far(p, before[who]) - (speed[who] / 30) * 1.2)));
      before = places;
      each?.(places);
    }
    return before;
  };
  return { all, run, jumped: () => jump > 0.001 };
}

describe("somebody who comes to the pointer", () => {
  test("comes to where it is, no further than their box, and goes home when it has gone", () => {
    const { all, run, jumped } = outside([dog]);
    expect(run(1, null)[0]).toEqual(dog.home);
    expect(all.busy).toBe(false);
    expect(far(run(3, [1, 0, 0.5])[0], [1, 0, 0.5])).toBeLessThan(0.05);
    // A little to the side isn't worth getting up for.
    const [there] = run(1, [1, 0, 0.5]);
    expect(run(1, [1.15, 0, 0.5])[0]).toEqual(there);
    const [edge] = run(4, [9, 0, 0]);
    expect(edge[0]).toBeCloseTo(3, 1);
    expect(edge[2]).toBeWithin(-2, 2.001);
    expect(far(run(6, null)[0], dog.home)).toBeLessThan(0.05);
    expect([all.busy, jumped()]).toEqual([false, false]);
  });

  test("looks the way they go, and at the pointer once they are there", () => {
    const { all, run } = outside([{ ...dog, beside: [-0.6, 0, 0] }]);
    const looks = () => all.carrier(0).turn([0, 0, 1]);
    run(0.8, [2.5, 0, 1]);
    expect(looks()[0]).toBeGreaterThan(0.95);
    // Beside the pointer, on its left, it looks to the right.
    expect(far(run(4, [2.5, 0, 1])[0], [1.9, 0, 1])).toBeLessThan(0.05);
    expect(looks()[0]).toBeGreaterThan(0.95);
    run(6, null);
    expect(looks()[2]).toBeGreaterThan(0.95);
  });

  test("levels out after a climb or a dive, and never turns its back on a pointer above it", () => {
    // Before a wall, and as high as it likes.
    const bird: Leader = { home: [0, 0, 0], front: [0, 0, 1], from: [-3, 0, 0], to: [3, 4, 0.1], speed: 3 };
    const { all, run } = outside([bird]);
    const looks = () => all.carrier(0).turn([0, 0, 1]);
    run(0.8, [0.3, 4, 0]);
    expect(looks()[1]).toBeGreaterThan(0.5);
    run(4, [0.3, 4, 0]);
    expect(Math.abs(looks()[1])).toBeLessThan(0.03);
    run(0.8, [0.3, 0, 0]);
    expect(looks()[1]).toBeLessThan(-0.5);
    run(4, [0.3, 0, 0]);
    expect(Math.abs(looks()[1])).toBeLessThan(0.03);
    // Over the top of its box, and a little behind it.
    run(5, [0.3, 7, -0.6]);
    expect(looks()[2]).toBeGreaterThan(0.5);
  });

  test("goes up and down a hill, and stands along it", () => {
    const goat: Leader = { ...dog, slope: [0.4, -0.2] };
    const { all, run, jumped } = outside([goat], 20);
    const onHill = (x: number, z: number): Place => [x, 0.4 * (x + 3) - 0.2 * (z + 2), z];
    for (const [x, z] of [[2, 1], [-1.5, -1], [2.5, -1.8]]) {
      const [at] = run(5, onHill(x, z));
      expect(far(at, onHill(x, z))).toBeLessThan(0.05);
      const looks = all.carrier(0).turn([0, 0, 1]);
      expect(looks[1]).toBeCloseTo(0.4 * looks[0] - 0.2 * looks[2], 1);
    }
    // Beside the hill it stops at the edge, which is as high as the hill is there.
    const [edge] = run(5, [9, 2, 0]);
    expect(far(edge, onHill(3, edge[2]))).toBeLessThan(0.05);
    expect(jumped()).toBe(false);
  });

  test("a train stays on its rails, goes the shorter way round them, and its wagons keep their distance", () => {
    const [across, deep] = [3, 1.6];
    const oval = Array.from({ length: 12 }, (_, k): Place => [across * Math.sin((k * TAU) / 12), 0, deep * Math.cos((k * TAU) / 12)]);
    const line = new Rails(oval, true);
    const wagon = (gap: number): WorldFollower => { const { at, way } = line.at(-gap); return { home: at, front: way, after: { who: 0, gap } }; };
    const train: Leader = { home: oval[0], front: line.at(0).way, from: [-3, 0, -1.6], to: [3, 0, 1.6], speed: 3, rails: { through: oval, ring: true } };
    const { all, run, jumped } = outside([train, wagon(0.5), wagon(1)]);
    const beside = (p: Place) => Math.min(...Array.from({ length: 600 }, (_, k) => far(line.at((k / 600) * line.long).at, p)));
    run(1, null);
    expect(all.busy).toBe(false);
    let off = 0;
    let gone = 0;
    // A little behind it: it backs up instead of going all the way round.
    const behind = line.at(-1.5).at;
    let before = run(0, null)[0];
    const [engine, first, second] = run(4, behind, (places) => {
      off = Math.max(off, ...places.map(beside));
      gone += far(places[0], before);
      before = places[0];
    });
    expect(far(engine, behind)).toBeLessThan(0.1);
    expect(gone).toBeLessThan(1.7);
    for (const [a, b] of [[engine, first], [first, second]]) expect(far(a, b)).toBeWithin(0.42, 0.51);
    run(6, line.at(line.long * 0.45).at, (places) => (off = Math.max(off, ...places.map(beside))));
    expect(off).toBeLessThan(0.02);
    expect(far(run(6, null)[0], train.home)).toBeLessThan(0.001);
    expect(all.busy).toBe(false);
    expect(jumped()).toBe(false);
  });

  test("dogs in harness back up a step, and for more than that they run on round", () => {
    const ring = Array.from({ length: 12 }, (_, k): Place => [2 * Math.sin((k * TAU) / 12), 0, 2 * Math.cos((k * TAU) / 12)]);
    const line = new Rails(ring, true);
    const team: Leader = { home: ring[0], front: line.at(0).way, from: [-2, 0, -2], to: [2, 0, 2], speed: 4, rails: { through: ring, ring: true, onward: true } };
    const { all, run, jumped } = outside([team]);
    const gone = (to: Place) => {
      let [far1, before] = [0, run(0, null)[0]];
      const [there] = run(5, to, ([at]) => ([far1, before] = [far1 + far(at, before), at]));
      expect(far(there, to)).toBeLessThan(0.1);
      return far1;
    };
    expect(gone(line.at(-0.27).at)).toBeLessThan(0.35);
    expect(gone(line.at(-1.5).at)).toBeWithin(line.long - 1.6, line.long);
    // Behind a castle in the middle nobody would see them: they stop where it ends.
    const behind = outside([{ ...team, rails: { ...team.rails!, hidden: [4, 9] } }]);
    expect(far(behind.run(5, line.at(5.5).at)[0], line.at(4).at)).toBeLessThan(0.3);
    expect(far(run(6, null)[0], team.home)).toBeLessThan(0.05);
    expect(all.busy).toBe(false);
    expect(jumped()).toBe(false);
  });

  test("a train that goes round by itself takes that up again, and a cart stops at the end of its rails", () => {
    const oval = Array.from({ length: 10 }, (_, k): Place => [2 * Math.sin((k * TAU) / 10), 0, 2 * Math.cos((k * TAU) / 10)]);
    const train = (laps: number): Leader => ({ home: oval[0], front: [1, 0, 0], from: [-2, 0, -2], to: [2, 0, 2], speed: 4, rails: { through: oval, ring: true, ...(laps && { laps }) } });
    const [one, other] = [outside([train(2)]), outside([train(2)])];
    one.run(3, null);
    expect(far(one.run(5, [2, 0, 0])[0], [2, 0, 0])).toBeLessThan(0.1);
    one.run(7, null);
    other.run(15, null);
    expect(far(one.run(0.1, null)[0], other.run(0.1, null)[0])).toBeLessThan(0.001);
    expect(one.jumped()).toBe(false);
    // Up a hill and round a corner. At home it stands where there is room for the wagon behind it.
    const mine: Place[] = [[-2, 0, 1], [0, 0.4, 1], [1, 1, 0], [1, 1.4, -2]];
    const line = new Rails(mine, false);
    const home = line.at(0.6);
    const { all, run } = outside([
      { home: home.at, front: [1, 0, 0], from: [-2, 0, -2], to: [1, 1.4, 1], speed: 3, rails: { through: mine, starts: 0.6 } },
      { home: line.at(0.2).at, front: [1, 0, 0], after: { who: 0, gap: 0.4 } },
    ]);
    expect(far(run(6, [1, 2, -4])[0], mine[3])).toBeLessThan(0.05);
    expect(far(run(6, [-5, 0, 1.4])[1], mine[0])).toBeLessThan(0.1);
    all.send(0, mine[2], 4);
    expect(far(run(3.5, null)[0], mine[2])).toBeLessThan(0.05);
    expect(far(run(6, null)[0], home.at)).toBeLessThan(0.05);
  });

  test("those behind go the same way, each at their own distance", () => {
    const row = [0.5, 0.9].map((gap): WorldFollower => ({ home: add(dog.home, [0, 0, 1], -gap), front: [0, 0, 1], after: { who: 0, gap } }));
    const { run, jumped } = outside([dog, ...row]);
    const way: Place[] = [];
    const past = (p: Place) => Math.min(...way.map((w) => far(w, p)));
    let off = 0;
    const [first, second, third] = run(3, [2.5, 0, -1], (places) => {
      way.push(places[0]);
      if (way.length > 30) off = Math.max(off, past(places[1]), past(places[2]));
    });
    // Nobody cuts a corner.
    expect(off).toBeLessThan(0.06);
    expect(far(first, second)).toBeCloseTo(0.5, 1);
    expect(far(first, third)).toBeCloseTo(0.9, 1);
    expect(jumped()).toBe(false);
  });

  test("a round has no beginning, so a film's last picture meets its first", () => {
    const circle = Array.from({ length: 8 }, (_, k): Place => [Math.cos((k / 8) * TAU), 0, Math.sin((k / 8) * TAU)]);
    expect(new Rails(circle, true).long).toBeCloseTo(TAU, 1);
    expect(far(onLine(circle, 0).at, onLine(circle, 1).at)).toBeLessThan(1e-9);
    const fish: Leader = { home: [1, 0, 0], front: [0, 0, 1], ...lawn, speed: 1.5, round: { through: circle, laps: 2 }, circles: 0.6 };
    const place = (phase: number) => {
      const all = new Followers([fish, { home: [1, 0, -0.4], front: [0, 0, 1], after: { who: 0, gap: 0.4 } }]);
      all.step({ dt: 0, phase, loop: 20, pointer: null });
      return [0, 1].map((who) => all.carrier(who).place(all.carrier(who).goes ? [1, 0, who * -0.4] : [0, 0, 0]));
    };
    place(0).forEach((p, who) => expect(far(p, place(TAU - 1e-7)[who])).toBeLessThan(1e-3));

    // It swims around the pointer, never far from it, and is back on its round afterwards.
    const { all, run, jumped } = outside([fish]);
    run(2, null);
    run(4, [-1.5, 0, -1]);
    let [near, most] = [9, 0];
    run(6, [-1.5, 0, -1], ([p]) => ([near, most] = [Math.min(near, far(p, [-1.5, 0, -1])), Math.max(most, far(p, [-1.5, 0, -1]))]));
    expect(near).toBeGreaterThan(0.3);
    expect(most).toBeLessThan(1);
    run(8, null);
    expect(all.busy).toBe(false);
    expect(run(0.5, null).every((p) => Math.abs(long(p) - 1) < 0.05)).toBe(true);
    expect(jumped()).toBe(false);
  });

  test("a lift stops at its floors, and only leaves for the next when the pointer is well on the way there", () => {
    const { run } = outside([{ home: [0, 0, -3], from: [0, 0, -3], to: [0, 4.2, -3], speed: 2, stops: 7 }]);
    const floors = [1.6, 1.72, 1.85, 9, -3].map((y) => run(3, [0, y, -3])[0][1]);
    floors.forEach((y, i) => expect(y).toBeCloseTo([1.4, 1.4, 2.1, 4.2, 0][i], 1));
  });

  test("a touch sends them to a place, whether somebody points or not", () => {
    const { all, run } = outside([dog]);
    const bowl: Place = [2, 0, 1.5];
    run(3, [-1, 0, -1]);
    all.send(0, bowl, 4);
    expect(far(run(3.5, [-1, 0, -1])[0], bowl)).toBeLessThan(0.05);
    expect(far(run(4, [-1, 0, -1])[0], [-1, 0, -1])).toBeLessThan(0.05);
    run(6, null);
    all.send(0, bowl, 4);
    expect(far(run(3.5, null)[0], bowl)).toBeLessThan(0.05);
    expect(far(run(5, null)[0], dog.home)).toBeLessThan(0.05);
  });
});

describe("somebody shy", () => {
  const homes: Place[] = [[-1, 0, -0.5], [-0.4, 0, 0.6], [0.3, 0, -0.2], [0.9, 0, 0.7], [1.5, 0, -0.4]];

  test("a flock runs from its dog, stays on the lawn, and comes back once the dog has gone home", () => {
    const flock = homes.map((home): WorldFollower => ({ home, front: [1, 0, 0], ...lawn, speed: 1.8, shy: { near: 1.1, of: 0 } }));
    const { all, run, jumped } = outside([dog, ...flock]);
    // The pointer alone scares nobody.
    expect(run(0.1, [1.5, 0, -0.4]).slice(1)).toEqual(homes);
    let outsideIt = false;
    const [at, ...sheep] = run(5, [0.3, 0, 0], (places) => (outsideIt ||= places.some((p) => Math.abs(p[0]) > 3.001 || Math.abs(p[2]) > 2.001)));
    expect(outsideIt).toBe(false);
    for (const s of sheep) expect(far(s, at)).toBeGreaterThan(1.05);
    sheep.forEach((s, i) => sheep.slice(i + 1).forEach((other) => expect(far(s, other)).toBeGreaterThan(0.25)));
    // It keeps them there for as long as it stays.
    const [, ...later] = run(4, [0.3, 0, 0]);
    later.forEach((s, i) => expect(far(s, sheep[i])).toBeLessThan(0.3));
    run(12, null)
      .slice(1)
      .forEach((s, i) => expect(far(s, homes[i])).toBeLessThan(0.05));
    expect([all.busy, jumped()]).toEqual([false, false]);
  });

  test("a mouse runs from the pointer itself", () => {
    const { run } = outside([{ home: homes[2], front: [1, 0, 0], ...lawn, speed: 2.5, shy: { near: 0.8 } }]);
    expect(run(1, [2.5, 0, 1.5])[0]).toEqual(homes[2]);
    const [away] = run(2, homes[2]);
    expect(far(away, homes[2])).toBeGreaterThan(0.8);
    // Chased into a corner, it still gets out.
    for (const p of [[2.9, 0, 1.9], [2.9, 0, -1.9], [-2.9, 0, 0]] as Place[]) expect(far(run(3, p)[0], p)).toBeGreaterThan(0.75);
    expect(far(run(6, null)[0], homes[2])).toBeLessThan(0.05);
  });
});

describe("a stroll", () => {
  const strolls = 30;
  /** Lets `list` go about by themselves from one time of day to another, ten pictures a second. */
  function between(list: WorldFollower[], from: number, to: number, each: (places: Place[], all: Followers) => void = () => {}): Place[] {
    const all = new Followers(list);
    const places = () => list.map((f, who) => all.carrier(who).place(f.home));
    for (let time = from; time < to; time += 0.1) {
      all.step({ dt: 0.1, phase: 0, loop: 20, pointer: null, time });
      each(places(), all);
    }
    return places();
  }

  test("takes them somewhere else in their box now and then, at a walk, without asking for more pictures", () => {
    const seen: Place[] = [];
    let last: Place | null = null;
    let fastest = 0;
    between([{ ...dog, strolls }], 1000, 1000 + strolls * 20, ([at], all) => {
      last ??= at;
      fastest = Math.max(fastest, far(at, last) / 0.1);
      if (far(at, last) < 1e-6 && !seen.some((p) => far(p, at) < 0.3)) seen.push(at);
      last = at;
      expect(all.busy).toBe(false);
    });
    expect(seen.length).toBeGreaterThan(8);
    expect(seen.some((p) => far(p, dog.home) < 0.3)).toBe(true);
    for (const p of seen) [Math.abs(p[0]) <= 3, p[1] === 0, Math.abs(p[2]) <= 2].forEach((within) => expect(within).toBe(true));
    expect(fastest).toBeWithin(dog.speed * 0.2, dog.speed * 0.4);
  });

  test("ends in the same place on every screen, whenever that one was switched on", () => {
    const three = [-2, 0, 2].map((x, i) => ({ ...dog, home: [x, 0, 1] as Place, strolls: strolls + i * 7 }));
    for (let until = 5000; until < 5900; until += 71) {
      const [early, late] = [600, 45].map((ago) => between(three, until - ago, until));
      early.forEach((p, who) => expect(far(p, late[who])).toBeLessThan(0.05));
    }
    // And they leave each other some room.
    let nearest = 9;
    for (let k = 0; k < 12; k++) {
      const [a, b, c] = between(three, 9000 + k * strolls, 9000 + (k + 4) * strolls);
      nearest = Math.min(nearest, far(a, b), far(b, c), far(a, c));
    }
    expect(nearest).toBeGreaterThan(0.45);
  });

  test("goes on while a screen draws slowly, or not at all behind a full-screen window", () => {
    const from = 7000;
    const until = from + strolls * 6;
    /** Where it is on a screen that draws a picture so many seconds apart, but none between two times. */
    const seen = (apart: number, [closed, open] = [0, 0], to: Place | null = null) => {
      const all = new Followers([{ ...dog, strolls }]);
      let last = from;
      for (let time = from; time <= until + 1e-6; time += apart) {
        if (time > closed && time < open) continue;
        all.step({ dt: time - last, phase: 0, loop: 20, time, pointer: to && time > until - 1.9 ? { eye: EYE, way: add(to, EYE, -1) } : null });
        last = time;
      }
      return all.carrier(0).place(dog.home);
    };
    const smooth = seen(0.05);
    expect(far(smooth, dog.home)).toBeGreaterThan(0.5);
    for (const where of [seen(1), seen(3), seen(0.05, [from + 10, until - 0.06])]) expect(far(where, smooth)).toBeLessThan(0.1);
    // It comes to the pointer at the same speed too.
    const near = seen(0.05, [0, 0], [-3, 0, 2]);
    expect(far(near, smooth)).toBeGreaterThan(0.5);
    expect(far(seen(0.5, [0, 0], [-3, 0, 2]), near)).toBeLessThan(0.4);
  });

  test("is under way on the first picture of a world, which is home again without one", () => {
    const { header, discs } = world("dog-park");
    const { eye } = viewWorld(header, defaultWorld(header.id), 1600, 900);
    const places = (times: (number | null)[]) => {
      const touch = new WorldTouch({ header, discs });
      times.forEach((time, i) => {
        touch.time = time;
        touch.pose({ eye, now: 400 + i / 10, phase: 0, loop: 20, lamps: [1, 1] });
      });
      return header.followers!.map((f, who) => touch["carriers"][who].place(f.home));
    };
    const homes = header.followers!.map((f) => f.home);
    const out = places([9000]);
    expect(out.some((p, who) => far(p, homes[who]) > 0.3)).toBe(true);
    const minute = places(Array.from({ length: 600 }, (_, i) => 9000 - 59.9 + i / 10));
    out.forEach((p, who) => expect(far(p, minute[who])).toBeLessThan(0.1));
    places([null]).forEach((p, who) => expect(far(p, homes[who])).toBeLessThan(1e-9));
  });

  test("ends when somebody points, or when nothing may happen by itself", () => {
    const all = new Followers([{ ...dog, strolls }]);
    const at = () => all.carrier(0).place(dog.home);
    const go = (seconds: number, to: Place | null, time: number | null) => {
      for (let t = 0; t < seconds; t += 0.05) all.step({ dt: 0.05, phase: 0, loop: 20, pointer: to && { eye: EYE, way: add(to, EYE, -1) }, time: time === null ? null : time + t });
      return at();
    };
    const away = [0, 1, 2, 3].map((k) => go(strolls, null, 1000 + k * strolls)).find((p) => far(p, dog.home) > 0.5);
    expect(away).toBeDefined();
    expect(far(go(3, [1, 0, 0.5], 1120), [1, 0, 0.5])).toBeLessThan(0.05);
    expect(far(go(20, null, null), dog.home)).toBeLessThan(0.05);
  });
});

describe("somebody who goes along a whole line", () => {
  const PITCH = 7;
  const boat: Leader = { ...dog, home: [0.5, 0, 1], line: true };
  const duck: WorldFollower = { home: [0.5, 0, 0.5], front: [0, 0, 1], after: { who: 0, gap: 0.5 } };
  /** The same boat on `of` screens, each with its own idea of where the pointer is. Gives where each screen has it, measured along the line. */
  function screens(of: number) {
    const all = Array.from({ length: of }, () => new Followers([boat, duck]));
    const now = () => all.map((one, at) => [boat, duck].map((f, who) => add(one.carrier(who).place(f.home), [at * PITCH, 0, 0])));
    const run = (seconds: number, to: Place | null) => {
      for (let i = 0; i < seconds * 30; i++)
        all.forEach((one, at) => {
          const row: Row = { at, of, pitch: PITCH };
          // The eye of the screen the pointer is on stands in front of that screen's own place.
          const place = to && Math.floor((to[0] + PITCH / 2) / PITCH);
          const eye = add(EYE, [((place ?? 0) - at) * PITCH, 0, 0]);
          const along = to && { eye, way: add(add(to, [-at * PITCH, 0, 0]), eye, -1) };
          one.step({ dt: 1 / 30, phase: 0, loop: 20, row, pointer: along && { eye: EYE, way: [0, -1, -9], along } });
        });
      return now();
    };
    return { all, run };
  }

  test("is at home on the middle screen, and every screen knows where that is", () => {
    for (const [of, middle] of [[1, 0], [2, 0], [3, 1], [4, 1]])
      for (const [first, second] of screens(of).run(1, null)) {
        expect(far(first, add(boat.home, [middle * PITCH, 0, 0]))).toBeLessThan(1e-9);
        expect(far(second, add(duck.home, [middle * PITCH, 0, 0]))).toBeLessThan(1e-9);
      }
  });

  test("comes to the pointer on any screen, on the same way for all of them, with whoever goes after it", () => {
    const { run } = screens(3);
    for (const to of [[-2, 0, 0], [15.5, 0, 1], [6, 0, -1]] as Place[]) {
      const [left, middle, right] = run(9, to);
      expect(far(left[0], to)).toBeLessThan(0.05);
      for (const one of [middle, right]) one.forEach((p, who) => expect(far(p, left[who])).toBeLessThan(1e-6));
      expect(far(left[0], left[1])).toBeCloseTo(0.5, 1);
    }
    // The line ends where its last place does.
    expect(run(9, [30, 0, 0])[1][0][0]).toBeCloseTo(2 * PITCH + 3, 1);
    expect(far(run(9, null)[2][0], add(boat.home, [PITCH, 0, 0]))).toBeLessThan(0.05);
  });

  test("stays in its own place when each screen shows another world", () => {
    const all = new Followers([boat]);
    for (let i = 0; i < 150; i++) all.step({ dt: 1 / 30, phase: 0, loop: 20, pointer: { eye: EYE, way: add([40, 0, 0], EYE, -1) } });
    expect(all.carrier(0).place(boat.home)[0]).toBeCloseTo(3, 1);
  });
});

describe("what goes along with them", () => {
  const all = world("lighthouse");
  /** Only what never moves, so its other parts and bursts can go. */
  const { still: count } = all.header;
  const lighthouse: World = { header: { ...all.header, count, parts: [], lamps: [], bursts: [], spots: [] }, discs: all.discs.slice(0, count * 16) };
  const still: WorldPart = { pivot: dog.home, axis: [0, 1, 0], turns: 0, swing: 0, move: [0, 0, 0], beats: 0, start: 0, hand: null };
  const moves = { turn: 0, move: [0, 0, 0] as Place, seconds: 1, after: 0 };
  /** The lighthouse with a dog, whatever else the test puts there, and a pointer to call it with. */
  const withDog = (change: Partial<WorldHeader>, who: WorldFollower = dog) => {
    const w: World = { ...lighthouse, header: { ...lighthouse.header, followers: [who], parts: [{ ...still, with: { who: 0 } }], ...change } };
    readWorld(writeWorld(w));
    const touch = new WorldTouch(w);
    const view = viewWorld(w.header, defaultWorld(w.header.id), 1600, 900);
    let now = 0;
    const pose = (seconds = 0) => {
      for (const until = now + seconds; now < until - 1e-6; ) touch.pose({ eye: view.eye, now: (now += 1 / 30), phase: 0, loop: 20, lamps: [0, 1] });
      return touch.pose({ eye: view.eye, now, phase: 0, loop: 20, lamps: [0, 1] });
    };
    const over = (p: Place | null) => {
      const at = p && onPicture(view, p);
      touch.point(at && [(at.x + 1) / 2, (1 - at.y) / 2]);
    };
    pose();
    return { touch, pose, over, now: () => now, view, spots: w.header.spots };
  };
  const there: Place = [1.5, 0, 0.5];

  test("its parts are where it is and turn with it, and the shaders know that somebody carries them", () => {
    const { pose, over } = withDog({ parts: [{ ...still, with: { who: 0 } }, still] });
    over(there);
    const { parts } = pose(3);
    expect(far(carried(parts, 0, dog.home), there)).toBeLessThan(0.1);
    expect(carried(parts, 1, dog.home)).toEqual(dog.home);
    // No snow settles on somebody who goes about.
    expect([parts[3], parts[16 + 3]]).toEqual([1, 0]);
    // Its nose is still half a unit ahead of it, whichever way that is now.
    const nose = add(carried(parts, 0, add(dog.home, dog.front!, 0.5)), carried(parts, 0, dog.home), -1);
    expect(long(nose)).toBeCloseTo(0.5, 5);
    expect(Math.abs(nose[1])).toBeLessThan(1e-5);
  });

  test("some parts are only there while it runs or stays, at home or away from there, or while somebody points", () => {
    const whens = ["goes", "stays", "home", "away", "called"] as const;
    const { pose, over } = withDog({ parts: whens.map((when) => ({ ...still, with: { who: 0, when } })) });
    const seen = (seconds: number) => {
      const { parts } = pose(seconds);
      return whens.filter((_, i) => carried(parts, i, dog.home)[1] > -100);
    };
    expect(seen(0.5)).toEqual(["stays", "home"]);
    over(there);
    expect(seen(0.5)).toEqual(["goes", "away", "called"]);
    expect(seen(3)).toEqual(["stays", "away", "called"]);
    over(null);
    expect(seen(0.5)).toEqual(["goes", "away"]);
    expect(seen(6)).toEqual(["stays", "home"]);
  });

  test("its legs swing with the way and not with the time, and a ball rolls as far as it goes", () => {
    const { pose, over } = withDog({ parts: [{ ...still, axis: [1, 0, 0], swing: 0.5, with: { who: 0, pace: 12 } }, { ...still, axis: [1, 0, 0], with: { who: 0, rolls: 5 } }] });
    const lean = (i: number) => {
      const { parts } = pose(1 / 30);
      const up = add(carried(parts, i, add(dog.home, [0, 1, 0])), carried(parts, i, dog.home), -1);
      return Math.acos(Math.min(1, up[1]));
    };
    expect(lean(0)).toBeLessThan(1e-3);
    over(there);
    const strides = Array.from({ length: 40 }, () => lean(0));
    expect(Math.max(...strides)).toBeWithin(0.4, 0.51);
    const gone = far(carried(pose(3).parts, 1, dog.home), dog.home);
    expect(lean(0)).toBeLessThan(1e-3);
    expect(lean(1)).toBeCloseTo(Math.acos(Math.cos(5 * gone)), 2);
  });

  test("who leaps only goes up, and comes down to the ground between two leaps", () => {
    const { pose, over } = withDog({ parts: [{ ...still, move: [0, 0.4, 0], with: { who: 0, pace: Math.PI / 0.5, leaps: true } }] });
    over(there);
    const heights = Array.from({ length: 90 }, () => carried(pose(1 / 60).parts, 0, dog.home)[1] - dog.home[1]);
    expect(Math.min(...heights)).toBeGreaterThan(-1e-6);
    expect(Math.max(...heights)).toBeWithin(0.36, 0.401);
    const landings = heights.filter((y, i) => i > 20 && y < heights[i - 1] && y < (heights[i + 1] ?? 0));
    expect(landings.length).toBeGreaterThan(1);
    expect(Math.max(...landings)).toBeLessThan(0.12);
    expect(carried(pose(5).parts, 0, dog.home)[1]).toBeCloseTo(dog.home[1], 5);
  });

  test("the place to touch it goes along, and a touch can move all of it", () => {
    const hop: WorldAct = { do: "hop", who: 0, ...moves, move: [0, 0.6, 0] };
    const { touch, pose, over, now } = withDog({ spots: [{ name: "Let the dog jump", at: dog.home, reach: 0.4, with: 0, acts: [hop] }] });
    over(there);
    pose(0.1);
    expect(touch.over).toBeNull();
    const before = carried(pose(3).parts, 0, dog.home);
    expect(touch.over?.name).toBe("Let the dog jump");
    expect(touch.press(now())?.name).toBe("Let the dog jump");
    expect(carried(pose(0.5).parts, 0, dog.home)[1] - before[1]).toBeCloseTo(0.6, 1);
    expect(far(carried(pose(1).parts, 0, dog.home), before)).toBeLessThan(0.05);
  });

  test("what it throws starts where it is now; hearts stay upright", () => {
    const thrown = { speed: 1, gravity: 0, seconds: 2, with: { who: 0, at: dog.home } };
    const acts = [0, 1].map((burst): WorldAct => ({ do: "burst", burst, after: 0 }));
    const { touch, pose, over, now, spots } = withDog({ bursts: [thrown, { ...thrown, whole: true }], spots: [{ name: "Pat the dog", at: dog.home, reach: 0.4, with: 0, acts }] });
    over(there);
    pose(0.8);
    touch.play(spots[0], now());
    const at = carried(pose(1 / 30).parts, 0, dog.home);
    const { thrown: from, bursts } = pose();
    for (const i of [0, 1]) expect(far(carried(from, i, dog.home), at)).toBeLessThan(0.1);
    const ahead = (i: number) => add(carried(from, i, add(dog.home, dog.front!)), carried(from, i, dog.home), -1);
    // On its way to the right it throws to the right.
    expect(ahead(0)[0]).toBeGreaterThan(0.9);
    expect(far(ahead(1), dog.front!)).toBeLessThan(1e-5);
    expect([bursts[0], bursts[4]].every((s) => s >= 0)).toBe(true);
    // What is in the air doesn't run after it.
    const later = pose(0.5).thrown;
    expect(carried(later, 0, dog.home)).toEqual(carried(from, 0, dog.home));
  });

  test("a touch sends it to a place, and lamps that are out go on with the first touch", () => {
    const { touch, pose, now, spots } = withDog({ spots: [{ name: "Fill the bowl", at: there, reach: 0.4, acts: [{ do: "send", who: 0, to: there, seconds: 3, after: 0.5 }, { do: "lamps", group: 0, after: 0 }] }] });
    expect(pose(0.2).lamps).toEqual([0, 1]);
    touch.play(spots[0], now());
    expect(carried(pose(0.4).parts, 0, dog.home)).toEqual(dog.home);
    const { parts, lamps } = pose(2.8);
    expect(far(carried(parts, 0, dog.home), there)).toBeLessThan(0.05);
    expect(lamps[0]).toBeCloseTo(0.9, 1);
    expect(far(carried(pose(6).parts, 0, dog.home), dog.home)).toBeLessThan(0.05);
    expect(touch.busy).toBe(false);
  });

  test("a pointer that lies still is no company: after a while it goes home, until the pointer moves again", () => {
    const { touch, pose, over } = withDog({});
    over(there);
    expect(far(carried(pose(10).parts, 0, dog.home), there)).toBeLessThan(0.1);
    expect(far(carried(pose(12).parts, 0, dog.home), dog.home)).toBeLessThan(0.05);
    expect(touch.busy).toBe(false);
    over([1.5, 0, 0]);
    expect(far(carried(pose(3).parts, 0, dog.home), [1.5, 0, 0])).toBeLessThan(0.1);
  });

  test("it goes to the side of the screen where the pointer went", () => {
    const { touch, pose, view } = withDog({});
    const aside = (beyond: Place | [number, number]) => {
      touch.point(null, [beyond[0], beyond[1]]);
      return dot(add(carried(pose(4).parts, 0, dog.home), dog.home, -1), view.right);
    };
    const [right, left] = [aside([2.5, 0.5]), aside([-1.5, 0.5])];
    expect(right).toBeGreaterThan(3);
    expect(left).toBeLessThan(right - 4);
  });

  test("a file with somebody who can't go anywhere is refused", () => {
    const file = (followers: unknown, change: Partial<WorldHeader> = {}) => () => readWorld(writeWorld({ ...lighthouse, header: { ...lighthouse.header, followers: followers as WorldFollower[], ...change } }));
    const after = (who: number, gap = 0.5) => ({ home: [0, 0, 0], after: { who, gap } });
    expect(file([dog, after(0), { ...dog, shy: { near: 1, of: 0 } }])).not.toThrow();
    for (const wrong of [
      [after(0)],
      [dog, after(0), after(1)],
      [dog, after(0, -1)],
      [{ ...dog, home: undefined }],
      [{ ...dog, speed: 0 }],
      [{ ...dog, from: [0, 0, Number.NaN] }],
      [{ ...dog, circles: 0.5 }],
      [{ ...dog, round: { through: [dog.home, there], laps: 1 } }],
      [{ ...dog, stops: 1 }],
      [{ ...dog, shy: { near: 0 } }],
      [{ ...dog, shy: { near: 1, of: 0 } }],
      [{ ...dog, strolls: 1 }],
      [{ ...dog, line: true, stops: 3 }],
      [{ ...dog, line: true, from: lawn.to, to: lawn.from }],
      [{ ...dog, rails: { through: [dog.home] } }],
      [{ ...dog, rails: { through: [dog.home, there], ring: true } }],
      [{ ...dog, rails: { through: [dog.home, there], laps: 1 } }],
      [{ ...dog, rails: { through: [dog.home, there], onward: true } }],
      [{ ...dog, rails: { through: [dog.home, there], hidden: [2, 1] } }],
      [{ ...dog, rails: { through: [dog.home, there] }, strolls: 20 }],
      [{ ...dog, slope: [0.3] }],
      [{ ...dog, slope: [9, 0] }],
      [{ ...dog, slope: [0.3, 0], line: true }],
      Array.from({ length: 25 }, () => dog),
    ])
      expect(file(wrong)).toThrow("who comes to the pointer");
    const part = (by: object) => file([dog], { parts: [{ ...still, with: by as WorldPart["with"] }] });
    expect(part({ who: 0, when: "stays" })).not.toThrow();
    for (const wrong of [{ who: 1 }, { who: 0, when: "sleeps" }, { who: 0, pace: -1 }, { who: 0, leaps: true }]) expect(part(wrong)).toThrow("moving part");
    const act = (a: object) => file([dog, after(0) as WorldFollower], { spots: [{ name: "Try it", at: there, reach: 1, acts: [a as WorldAct] }] });
    expect(act({ do: "send", who: 0, to: there, seconds: 2, after: 0 })).not.toThrow();
    for (const wrong of [{ do: "send", who: 1, to: there, seconds: 2, after: 0 }, { do: "send", who: 0, seconds: 2, after: 0 }, { do: "hop", who: 2, ...moves }, { do: "pass", who: 0, ...moves }, { do: "hop", ...moves }]) expect(act(wrong)).toThrow("what a touch does");
    expect(file([dog], { bursts: [{ speed: 1, gravity: 0, seconds: 1, with: { who: 3, at: there } }] })).toThrow("a burst");
    expect(file([dog], { torch: 9 })).toThrow("lamps");
    expect(file([dog], { out: [2 as 0] })).toThrow("lamps");
  });
});

describe("the worlds with somebody who comes to you", () => {
  const theirs = WORLDS.map((w) => world(w.id)).filter((w) => w.header.followers);

  test("there are some of every kind", () => {
    expect(theirs.length).toBeGreaterThanOrEqual(16);
    expect(new Set(WORLDS.filter((w) => theirs.some((t) => t.header.id === w.id)).map((w) => w.kind)).size).toBeGreaterThanOrEqual(6);
  });

  for (const { header, discs } of theirs)
    test(`${header.name}: they come, wherever in their place you point, and go home again`, () => {
      const touch = new WorldTouch({ header, discs });
      const list = header.followers!;
      const view = viewWorld(header, defaultWorld(header.id), 1600, 900);
      let now = 0;
      const go = (seconds: number, to: Place | null = null) => {
        const p = to && onPicture(view, to);
        for (const until = now + seconds; now < until - 1e-6; ) {
          // The hand on the mouse is never quite still, or they would lose patience.
          touch.point(p && [(p.x + 1) / 2 + Math.sin(now) * 1e-4, (1 - p.y) / 2]);
          touch.pose({ eye: view.eye, now: (now += 1 / 20), phase: ((now % 20) / 20) * TAU, loop: 20, lamps: [1, 1] });
        }
      };
      const at = (who: number) => touch["carriers"][who].place(list[who].home);
      go(0.1);
      for (const share of [0.15, 0.85]) {
        list.forEach((f, who) => {
          if ("after" in f || f.shy) return;
          const level = f.from.map((v, k) => v + (f.to[k] - v) * share) as Place;
          const rails = f.rails && new Rails(f.rails.through, !!f.rails.ring);
          // Nobody comes where the rails go behind something.
          const [out, back] = f.rails?.hidden ?? [0, 0];
          const along = rails ? (rails.long - back + out) * share : 0;
          const to = rails ? rails.at(along > out ? along + back - out : along).at : add(level, [0, 1, 0], rise(f, level));
          go((rails?.long ?? far(f.from, f.to)) / f.speed + 2.5, to);
          // As near to the line of sight as it stops or circles, or half a floor away. Who turns round doesn't get up for the last step.
          const off = long(cross(add(at(who), view.eye.at, -1), unit(add(to, view.eye.at, -1))));
          expect(off).toBeLessThan((f.front ? SETS_OFF : 0.1) + long(f.beside ?? [0, 0, 0]) + (f.circles ?? 0) * 1.6 + (f.stops ? (far(f.from, f.to) / (f.stops - 1)) * 0.62 : 0));
        });
      }
      go(20);
      expect(touch.busy).toBe(false);
      list.forEach((f, who) => {
        if ("after" in f || f.round) return;
        // Who goes round by itself is on its way round again.
        const { rails } = f;
        const line = rails?.laps ? new Rails(rails.through, true) : null;
        expect(far(at(who), line ? line.at((rails!.starts ?? 0) + line.long * rails!.laps! * ((now % 20) / 20)).at : f.home)).toBeLessThan(0.05);
      });
    });
});
