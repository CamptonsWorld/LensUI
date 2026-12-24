// Lens Buddy: what hangs loose on it. Hair, capes and balloons come after the body when it moves, and
// hang still when it does.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const { BuddyEngine, TRAIL_MOST } = await import("../buddy/engine");
const { HAIR_LOOSE, WEAR_LOOSE, bendOf, trailOf } = await import("../buddy/render/loose");
const { identity, rotationX, rotationY, rotationZ, chain } = await import("../buddy/render/mat4");
const { HEADS } = await import("../buddy/render/head");
const { buildHair } = await import("../buddy/render/hair");
const { buildBodyWear, buildWear } = await import("../buddy/render/wearMeshes");
const { WEAR, wearById } = await import("../buddy/wear");
const { carried } = await import("../buddy/deskLife");
const { BUDDY_HAIR, noDelta } = await import("../buddy/types");

type V3 = readonly [number, number, number];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** How far a mesh goes along `way`: its nearest and its furthest place. */
const along = (positions: Float32Array, way: V3): [number, number] => {
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const d = dot([positions[i], positions[i + 1], positions[i + 2]], way);
    low = Math.min(low, d);
    high = Math.max(high, d);
  }
  return [low, high];
};
const awake = (seed = 7) => {
  const e = new BuddyEngine({ seed });
  e.settle();
  return e;
};
const run = (e: InstanceType<typeof BuddyEngine>, seconds: number, each: (e: InstanceType<typeof BuddyEngine>, t: number) => void = () => undefined): void => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    e.step(1 / 60);
    each(e, t);
  }
};
const trails = (p: InstanceType<typeof BuddyEngine>["pose"]) => [p.trailX, p.trailY, p.trailYaw, p.trailTurn, p.trailHandX, p.trailHandY];

describe("what hangs, and from where", () => {
  const all = [
    ...Object.entries(WEAR_LOOSE).map(([id, l]) => {
      const slot = wearById(id)?.slot;
      const mesh = slot === "head" || slot === "face" ? buildWear(id, HEADS.iris, "none") : buildBodyWear(id);
      return { id, l, positions: mesh ? [mesh.positions] : [] };
    }),
    ...Object.entries(HAIR_LOOSE).flatMap(([id, h]) => {
      const hair = buildHair(id as keyof typeof HAIR_LOOSE, HEADS.iris);
      // Where the front and the back hang alike, the longer of the two says how long the style is.
      const l = h!.back ?? h!.front!;
      const parts = (["front", "back"] as const).filter((part) => h![part]);
      return [{ id: `${id} hair`, l, positions: parts.flatMap((part) => hair[part].map((m) => m.positions)) }];
    }),
  ];

  test("only things and hair there are", () => {
    for (const id of Object.keys(WEAR_LOOSE)) expect(WEAR.some((w) => w.id === id)).toBe(true);
    for (const id of Object.keys(HAIR_LOOSE)) expect(BUDDY_HAIR as readonly string[]).toContain(id);
  });

  test.each(all)("$id is held where it is held, and reaches its loose end", ({ l, positions }) => {
    expect(Math.hypot(...l.way)).toBeCloseTo(1, 6);
    expect(l.over).toBeGreaterThan(0);
    expect(l.give).toBeGreaterThan(0);
    expect(positions.length).toBeGreaterThan(0);
    const far = Math.max(...positions.map((p) => along(p, l.way)[1]));
    // The loose end is where the numbers say, give or take a bit, so what moves is what should.
    expect((far - l.from) / l.over).toBeGreaterThan(0.75);
    expect((far - l.from) / l.over).toBeLessThan(1.4);
  });

  test("what is worn at the neck or on the shoulders stays put where it touches", () => {
    for (const id of ["scarf", "tie", "cape", "pendant", "medal", "lanyard", "camera", "satchel", "garland", "bandana"]) {
      const [near] = along(buildBodyWear(id)!.positions, WEAR_LOOSE[id].way);
      expect(near).toBeLessThan(WEAR_LOOSE[id].from);
    }
  });

  test("the two halves of a style hang alike where they meet", () => {
    for (const style of ["waves", "long"] as const) expect(HAIR_LOOSE[style]!.front).toEqual(HAIR_LOOSE[style]!.back);
  });
});

describe("how it bends", () => {
  const cape = WEAR_LOOSE.cape;
  const still = { x: 0, y: 0, turn: 0 };

  test("a stiff thing not at all, and a loose one not while it stands still", () => {
    expect([...bendOf(undefined, identity(), { x: 1, y: 1, turn: 1 })]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect([...bendOf(cape, identity(), still)].slice(4)).toEqual([0, 0, 0, 0]);
  });

  test("nothing where it is held, all of it at the loose end", () => {
    const b = bendOf(cape, identity(), still);
    const loose = (p: V3): number => b[0] * p[0] + b[1] * p[1] + b[2] * p[2] + b[3];
    expect(loose([0.3, -cape.from, 0])).toBeCloseTo(0, 6);
    expect(loose([0, -cape.from - cape.over, 0.1])).toBeCloseTo(1, 6);
  });

  test("to the side on the screen is to the side on the screen, however it is turned", () => {
    const out = new Float32Array(8);
    for (const turn of [identity(), rotationY(1.4), rotationY(Math.PI), chain(rotationY(-2), rotationX(0.3), rotationZ(0.2))]) {
      bendOf(cape, turn, { x: 0.1, y: -0.05, turn: 0 }, out);
      const own: V3 = [out[4], out[5], out[6]];
      const seen = [0, 1, 2].map((r) => turn[r] * own[0] + turn[4 + r] * own[1] + turn[8 + r] * own[2]);
      expect(seen[0]).toBeCloseTo(0.1 * cape.give, 5);
      expect(seen[1]).toBeCloseTo(-0.05 * cape.give, 5);
      expect(seen[2]).toBeCloseTo(0, 5);
    }
  });

  test("hair hangs down when the head tips over, and what is stiff on the head goes with it", () => {
    const long = HAIR_LOOSE.long!.back!;
    const tipped = rotationZ(-0.5);
    const b = bendOf(long, tipped, still);
    // Where the end is with the head, and where it hangs: the second is nearer to right under its root.
    const end = (shift: V3): number => {
      const own: V3 = [shift[0], -long.from - long.over + shift[1], shift[2]];
      const root: V3 = [0, -long.from, 0];
      const x = (p: V3) => tipped[0] * p[0] + tipped[4] * p[1] + tipped[8] * p[2];
      return Math.abs(x(own) - x(root));
    };
    expect(end([b[4], b[5], b[6]])).toBeLessThan(0.55 * end([0, 0, 0]));
    expect(HAIR_LOOSE.crop).toBeUndefined();
    expect(HAIR_LOOSE.bun).toBeUndefined();
    expect(WEAR_LOOSE.crown).toBeUndefined();
    // A crop or a hat that sits still has nothing to hang.
    expect([...bendOf(HAIR_LOOSE.crop, tipped, still)]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  test("the head's things go by the head, the hand's by the hand", () => {
    const p = { ...awake().pose, trailX: 0.1, trailY: 0.02, trailYaw: 0.3, trailTurn: 0.2, trailHandX: -0.1, trailHandY: 0.05 };
    expect(trailOf.head(p, 2)).toEqual({ x: 0.2, y: 0.04, turn: 0.3 });
    expect(trailOf.body(p)).toEqual({ x: 0.1, y: 0.02, turn: 0.2 });
    expect(trailOf.hand(p)).toEqual({ x: -0.1, y: 0.05, turn: 0 });
  });
});

describe("how far behind it is", () => {
  test("it hangs still on a Buddy that stands still, from the very first frame", () => {
    const e = awake();
    e.turn = { x: 2.4, y: 0 };
    e.step(1 / 60);
    for (const v of trails(e.pose)) expect(Math.abs(v)).toBeLessThan(0.05);
    run(e, 2);
    for (const v of [e.pose.trailX, e.pose.trailY, e.pose.trailTurn, e.pose.trailHandX]) expect(Math.abs(v)).toBeLessThan(0.012);
  });

  test("turned by hand, it comes after the turn and then hangs again", () => {
    const e = awake();
    run(e, 1);
    e.turn = { x: 1.8, y: 0 };
    let most = 0;
    run(e, 0.5, () => {
      most = Math.min(most, e.pose.trailTurn);
    });
    expect(most).toBeLessThan(-0.25);
    run(e, 2.5);
    expect(Math.abs(e.pose.trailTurn)).toBeLessThan(0.01);
  });

  test("a jump pulls it down on the way up and lifts it on the way back", () => {
    const e = awake();
    run(e, 1);
    e.perform("jump");
    let low = 0, high = 0;
    run(e, 1.6, () => {
      low = Math.min(low, e.pose.trailY);
      high = Math.max(high, e.pose.trailY);
    });
    expect(low).toBeLessThan(-0.03);
    expect(high).toBeGreaterThan(0.03);
  });

  test("carried across the desktop, it streams the other way", () => {
    for (const way of [1, -1]) {
      const e = awake();
      run(e, 0.8, (_, t) => e.desk(carried(t, { x: way, y: -way }, 1)));
      expect(e.pose.trailX * way).toBeLessThan(-0.06);
      expect(e.pose.trailHandX * way).toBeLessThan(-0.06);
      expect(e.pose.trailY * way).toBeLessThan(-0.03);
      e.desk(null);
      run(e, 1.5);
      expect(Math.abs(e.pose.trailX)).toBeLessThan(0.02);
    }
    expect(noDelta().gustX).toBe(0);
  });

  test("never further than a thing is long, whatever is asked of it", () => {
    const e = awake();
    let t = 0;
    run(e, 6, () => {
      t += 1;
      e.turn = { x: Math.sin(t / 3) * 6, y: 0 };
      if (t % 40 === 0) e.perform(t % 80 ? "jump" : "dance");
      const [x, y, yaw, turn, hx, hy] = trails(e.pose).map(Math.abs);
      expect(Math.max(x, hx)).toBeLessThanOrEqual(TRAIL_MOST.x);
      expect(Math.max(y, hy)).toBeLessThanOrEqual(TRAIL_MOST.y);
      expect(Math.max(yaw, turn)).toBeLessThanOrEqual(TRAIL_MOST.turn);
      for (const v of trails(e.pose)) expect(Number.isFinite(v)).toBe(true);
    });
  });

  test("with less motion asked for, nothing swings", () => {
    const e = awake();
    e.calm = true;
    e.perform("dance");
    run(e, 2, () => {
      e.turn = { x: e.turn.x + 0.05, y: 0 };
      expect(trails(e.pose).every((v) => v === 0)).toBe(true);
    });
  });
});

test("both the hair and what is worn are bent, and the head is not", () => {
  const src = readFileSync("src/buddy/render/renderer.ts", "utf8");
  expect(src).toContain('drawHead(hair.back, true, "outside", hangs?.back)');
  expect(src).toContain('drawHead(hair.front, true, "outside", hangs?.front)');
  expect(src).toContain("drawHead([headShape], false);");
  const shaders = readFileSync("src/buddy/render/shaders.ts", "utf8");
  for (const name of ["HEAD_VERTEX", "WEAR_VERTEX"]) {
    const body = shaders.slice(shaders.indexOf(`export const ${name}`)).split("`;")[0];
    expect(body).toContain("${LOOSE}");
    expect(body).toContain("roundBy(aNormal, uTrail.w * loose)");
  }
});
