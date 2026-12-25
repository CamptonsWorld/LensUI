// Lens Buddy on its way across the desktop. Lens Core moves its window and its page draws the figure, so
// both have to work out the same places (one list of examples, made by src-tauri/src/buddy/way.rs). And
// every foot stands still on the screen for as long as it stands, whichever way it goes and however fast.
import { describe, expect, test } from "bun:test";
import { BuddyEngine } from "../buddy/engine";
import { LAND_S, REST_S, goingFor, stepsFor } from "../buddy/gait";
import { BUILDS, J, bodyRig, newBodyRig, newSeen, seenFrom } from "../buddy/render/body";
import { gone, goes, legAt, longOf, moved, type Leg } from "../buddy/way";
import WAYS from "./fixtures/buddyWays.json";

/** Px of the screen for a block unit, with the figure at its first size. */
const UNIT = 65.2, FPS = 60;
const ways = WAYS as { name: string; legs: Leg[]; at: [number, number, number][] }[];

function along(legs: readonly Leg[], t: number): { x: number; y: number } {
  const { i, t: into } = legAt(legs, t), here = moved(legs[i], into);
  for (const leg of legs.slice(0, i)) {
    here.x += leg.dx;
    here.y += leg.dy;
  }
  return here;
}

/** Every joint as it is seen, from 0.65 seconds before it sets off to well after it is there. */
function filmed(legs: readonly Leg[], who: "ray" | "iris"): { t: number; x: number; joints: Float32Array; drop: number }[] {
  const engine = new BuddyEngine({ seed: 7 }), going = goingFor(legs, UNIT * legs[0].px), out = [];
  engine.level = "passive";
  engine.settle();
  const rig = newBodyRig();
  for (let i = -39; i <= (longOf(legs) + 1.2) * FPS; i++) {
    const t = i / FPS;
    engine.desk(going(t));
    const pose = engine.step(1 / FPS), seen = newSeen();
    seenFrom(BUILDS[who], bodyRig(pose, BUILDS[who], rig), pose.bodyTurn, seen);
    out.push({ t, x: along(legs, t).x / (UNIT * legs[legAt(legs, Math.max(t, 0)).i].px), joints: seen.joints, drop: rig.drop });
  }
  return out;
}

test("its page knows how far it has got as well as Lens Core does", () => {
  expect(ways.length).toBeGreaterThan(15);
  for (const { name, legs, at } of ways)
    for (const [t, x, y] of at) {
      const here = along(legs, t);
      expect(Math.hypot(here.x - x, here.y - y), `${name} at ${t}`).toBeLessThan(0.05);
    }
  expect(new Set(ways.flatMap((w) => w.legs.map((l) => l.kind)))).toEqual(new Set(["feet", "leap", "wait", "seat"]));
});

test("how fast it goes is how quickly it gets there", () => {
  for (const { legs } of ways)
    for (const leg of legs.filter((l) => l.kind === "feet"))
      for (let t = 0.01; t < leg.secs; t += 0.03) expect(Math.abs((gone(leg, t + 1e-4) - gone(leg, t - 1e-4)) / 2e-4 - goes(leg, t))).toBeLessThan(1e-3);
});

describe("on its way", () => {
  for (const who of ["ray", "iris"] as const)
    test(`${who}: no foot slides while it stands, and nothing jumps`, () => {
      for (const { name, legs } of ways) {
        const film = filmed(legs, who), long = longOf(legs), runsOn = legs.at(-1)!.kind === "feet" && !legs.at(-1)!.down;
        let begins = 0;
        for (const leg of legs) {
          if (leg.kind === "feet") {
            const steps = stepsFor(leg, UNIT * leg.px);
            for (const side of ["L", "R"] as const)
              for (const stand of steps[side].filter((s) => s.walks)) {
                // Its toes are down a moment after its heel, and it has turned round by then.
                const from = Math.max(begins + stand.from + 0.045, begins + 0.35), till = begins + Math.min(stand.till, leg.secs);
                const xs = film.filter((f) => f.t >= from && f.t <= till).map((f) => f.joints[J[`foot${side}`] * 2] + f.x);
                if (xs.length > 1) expect((Math.max(...xs) - Math.min(...xs)) * UNIT, `${name}: ${side} from ${from.toFixed(2)}`).toBeLessThan(3);
              }
          }
          begins += leg.secs;
        }
        for (const [i, f] of film.entries()) {
          const was = film[i - 1];
          // It is out of sight where it runs off a screen, and in at the next.
          if (!was || (runsOn && f.t > long) || (!legs[0].up && f.t < 0.12)) continue;
          expect(Math.max(...f.joints.map((v, k) => Math.abs(v - was.joints[k]))), `${name} at ${f.t.toFixed(2)}`).toBeLessThan(0.26);
          expect(Math.abs(f.drop - was.drop), `${name} at ${f.t.toFixed(2)}: up or down`).toBeLessThan(0.075);
        }
        // There, it stands as it stood.
        const [first, last] = [film[38], film.at(-1)!];
        expect(Math.max(...last.joints.map((v, k) => Math.abs(v - first.joints[k]))), name).toBeLessThan(0.03);
      }
    }, 20_000);

  test("one foot stands on a stroll whenever the other is up, and in a run there are moments when neither does", () => {
    const both = (leg: Leg, t: number) => {
      const steps = stepsFor(leg, UNIT);
      return (["L", "R"] as const).filter((side) => steps[side].some((s) => s.from <= t && s.till >= t)).length;
    };
    const named = (name: string) => ways.find((w) => w.name.startsWith(name))!.legs[0];
    const stroll = named("-300 across"), run = named("3400 across"), some = (leg: Leg) => Array.from({ length: 200 }, (_, i) => both(leg, ((i + 0.5) / 200) * leg.secs));
    expect(Math.min(...some(stroll))).toBe(1);
    expect(Math.max(...some(stroll))).toBe(2);
    expect(some(run).filter((n) => n === 0).length).toBeGreaterThan(80);
  });

  test("it faces the way it goes, and you again when it is there", () => {
    for (const { name, legs } of ways) {
      const going = goingFor(legs, UNIT * legs[0].px), long = longOf(legs), first = legs[0];
      expect(going(-0.01), name).toBeNull();
      expect(going(long + Math.max(REST_S, LAND_S) + 0.01), name).toBeNull();
      if (first.kind === "feet") expect(Math.sign(going(first.secs * 0.6)!.turn), name).toBe(Math.sign(first.dx));
      if (legs.at(-1)!.kind !== "feet" || legs.at(-1)!.down) expect(Math.abs(going(long + 0.3)!.turn), name).toBeLessThan(0.02);
      // In from the side of the next screen it is turned from the start.
      if (first.kind === "feet" && !first.up) expect(Math.abs(going(0)!.turn), name).toBeGreaterThan(1.1);
    }
  });
});
