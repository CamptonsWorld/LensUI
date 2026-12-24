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
import { Followers, lengthOf, onRound } from "../studio/backdrop/engine/world-follow";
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
    expect(lengthOf(circle)).toBeCloseTo(TAU, 1);
    expect(far(onRound(circle, 0).at, onRound(circle, 1).at)).toBeLessThan(1e-9);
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

  test("some parts are only there while it runs, while it stays, or while somebody points", () => {
    const { pose, over } = withDog({ parts: (["goes", "stays", "called"] as const).map((when) => ({ ...still, with: { who: 0, when } })) });
    const seen = (seconds: number) => {
      const { parts } = pose(seconds);
      return [0, 1, 2].map((i) => carried(parts, i, dog.home)[1] > -100);
    };
    expect(seen(0.5)).toEqual([false, true, false]);
    over(there);
    expect(seen(0.5)).toEqual([true, false, true]);
    expect(seen(3)).toEqual([false, true, true]);
    over(null);
    expect(seen(0.5)).toEqual([true, false, false]);
    expect(seen(6)).toEqual([false, true, false]);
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
      Array.from({ length: 25 }, () => dog),
    ])
      expect(file(wrong)).toThrow("who comes to the pointer");
    const part = (by: object) => file([dog], { parts: [{ ...still, with: by as WorldPart["with"] }] });
    expect(part({ who: 0, when: "stays" })).not.toThrow();
    for (const wrong of [{ who: 1 }, { who: 0, when: "sleeps" }, { who: 0, pace: -1 }]) expect(part(wrong)).toThrow("moving part");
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
          const to = f.from.map((v, k) => v + (f.to[k] - v) * share) as Place;
          go(far(f.from, f.to) / f.speed + 2.5, to);
          // As near to the line of sight as it stops or circles, or half a floor away.
          const off = long(cross(add(at(who), view.eye.at, -1), unit(add(to, view.eye.at, -1))));
          expect(off).toBeLessThan(0.1 + long(f.beside ?? [0, 0, 0]) + (f.circles ?? 0) * 1.6 + (f.stops ? (far(f.from, f.to) / (f.stops - 1)) * 0.62 : 0));
        });
      }
      go(20);
      expect(touch.busy).toBe(false);
      list.forEach((f, who) => !("after" in f) && !f.round && expect(far(at(who), f.home)).toBeLessThan(0.05));
    });
});
