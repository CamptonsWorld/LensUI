// Worlds in Backdrop Lab (docs/plans/splat-worlds.md): the files that come with Lens, what a look
// keeps of one, touching it, finding it by what is in it, where it stands, and the switch that hides
// it in builds.
// How they are drawn is checked in tools/parity/backdrop (headless WebGL).
import { describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  WORLDS,
  WORLD_KINDS,
  WORLD_LIMITS,
  artCanvas,
  artPixel,
  behindWorld,
  besideWorld,
  daylightFor,
  decodeState,
  defaultState,
  defaultWorld,
  encodeState,
  isWorldId,
  keepOnly,
  keepWorld,
  loadWorld,
  normaliseState,
  onPicture,
  readWorld,
  rowOf,
  turnNumber,
  viewWorld,
  withWorld,
  withoutWorld,
  worldAt,
  worldBox,
  worldNow,
  worldPicture,
  worldUrl,
  writeWorld,
  WorldTouch,
  type World,
  type WorldAct,
  type WorldPart,
} from "../studio/backdrop/engine";
import { byItself } from "../studio/backdrop/engine/world-life";
import { crosses, repeats } from "../studio/backdrop/engine/world-file";
import { WORLD_VS } from "../studio/backdrop/engine/world-glsl";
import { carried, WorldGrid } from "../studio/backdrop/engine/world-touch";
import { screenWidth } from "../studio/backdrop/engine/world-view";
import { findWorlds, worldFor, type WorldCards } from "../studio/backdrop/ui/world-search";
import { liveSettings } from "../studio/backdrop/apply";
import { givenWorlds, reactsToPointer, worldOfNow } from "../studio/backdrop/scene";
import { hiddenWorlds } from "../../tools/worlds/vite";
import type { WallpaperSettings } from "../surfaces/wallpaperTypes";

const root = join(import.meta.dir, "../..");
const read = (f: string) => readFileSync(join(root, f), "utf8");
const file = (path: string) => join(root, "public", path);
const worlds: World[] = WORLDS.map((w) => readWorld(Uint8Array.from(readFileSync(file(worldUrl(w.id)))).buffer));
const world = (id: string) => worlds.find((w) => w.header.id === id)!;
const lighthouse = world("lighthouse");
const cards: WorldCards = JSON.parse(read("public/worlds/index.json"));
/** The lines that run across several screens, each with its places from left to right. */
const lines = [...new Set(WORLDS.flatMap((w) => w.row ?? []))].map((row) => ({ row, ids: WORLDS.filter((w) => w.row === row).map((w) => w.id) }));

/** A world on a wallpaper, with a pointer to put on it. */
const start = (w = lighthouse) => {
  const touch = new WorldTouch(w);
  const view = viewWorld(w.header, defaultWorld(w.header.id), 1600, 900);
  const pose = (now: number, phase = 0) => touch.pose({ eye: view.eye, now, phase, loop: 20, lamps: [1, 1] });
  /** Puts the pointer on a place in it, or on a spot. */
  const over = (at: number | [number, number, number]) => {
    const p = onPicture(view, typeof at === "number" ? w.header.spots[at].at : at);
    touch.point([(p.x + 1) / 2, (1 - p.y) / 2]);
  };
  return { touch, pose, over };
};
/** A wallpaper's options with a world in them. */
const code = (id: string, touch = true) => encodeState(normaliseState({ ...defaultState("mesh"), world: { ...defaultWorld(id), touch } }));
/** The options that say which of three screens a page is on. */
const deskOf = (at: number, key = `screen-${at}`) => JSON.stringify({ at, main: 1, of: 3, key, sky: [at, 3] });

describe("the worlds that come with Lens", () => {
  test("each has its file and its picture, and nothing else is in the folder", () => {
    const names = WORLDS.flatMap((w) => [`${w.id}.lensworld`, `${w.id}.webp`]);
    expect(readdirSync(file("worlds")).sort()).toEqual(["index.json", ...names].sort());
    for (const w of WORLDS) {
      expect(world(w.id).header.name).toBe(w.name);
      expect(WORLD_KINDS).toContain(w.kind);
      expect(statSync(file(worldPicture(w.id))).size).toBeLessThan(60 * 1024);
    }
  });

  test("each is light enough for a wallpaper that runs all day", () => {
    for (const { header, discs } of worlds) {
      expect(discs.length).toBe(header.count * 16);
      expect(header.count).toBeLessThanOrEqual(110_000);
      expect(statSync(file(worldUrl(header.id))).size).toBeLessThan(2 * 1024 * 1024);
      // The loose ones cost more: each is moved again for every picture.
      expect(header.count - header.still).toBeLessThanOrEqual(60_000);
    }
  });

  test("each has things to touch, named as what they do", () => {
    for (const { header } of worlds) {
      expect(header.spots.length).toBeGreaterThanOrEqual(3);
      const names = header.spots.map((s) => s.name);
      expect(new Set(names).size).toBe(names.length);
      for (const n of names) expect(n).toMatch(/^[A-Z][^.!]*$/);
      for (const n of names) expect([n, n.split(" ").length <= 6, n.length <= 40]).toEqual([n, true, true]);
    }
  });

  test("each has a sky of its own that a look can hold as it is", () => {
    for (const { header } of worlds) {
      const { mode, stops } = normaliseState(header.sky);
      expect(mode).toBe((header.sky as { mode: string }).mode as never);
      expect(stops.length).toBeGreaterThanOrEqual(2);
      // A look's brightness would darken the world in front of it as well.
      expect(normaliseState(header.sky).brightness).toBe(1);
    }
  });

  test("what turns is back where it started by the end of the loop", () => {
    expect([repeats(1, 20), repeats(-2, 40), repeats(0.5, 40), repeats(0.5, 20), repeats(0, 40)]).toEqual([1, -4, 1, 1, 0]);
    for (const { header } of worlds) if (header.parts.some((p) => p.turns % 1)) expect(normaliseState(header.sky).loop).toBe(40);
  });

  test("writing a world and reading it again gives the same world", () => {
    const again = readWorld(writeWorld(lighthouse));
    expect(again.header).toEqual(lighthouse.header);
    expect(Buffer.compare(again.discs, lighthouse.discs)).toBe(0);
  });

  test("a file that isn't a world, or holds something Lens can't draw, is refused with the reason", () => {
    const changed = (change: (h: Record<string, unknown>) => void) => {
      const header = structuredClone(lighthouse.header) as unknown as Record<string, unknown>;
      change(header);
      return () => readWorld(writeWorld({ header: header as never, discs: lighthouse.discs }));
    };
    expect(() => readWorld(new TextEncoder().encode("<!doctype html><html></html>").buffer as ArrayBuffer)).toThrow("isn't a world");
    expect(() => readWorld(new ArrayBuffer(WORLD_LIMITS.bytes + 1))).toThrow("too large");
    expect(() => readWorld(writeWorld(lighthouse).slice(0, 50_000))).toThrow();
    expect(changed((h) => (h.v = 2))).toThrow("another version");
    expect(changed((h) => (h.id = "../x"))).toThrow("name, credit or licence");
    expect(changed((h) => (h.materials = (h.materials as unknown[]).slice(0, 1)))).toThrow("material");
    expect(changed((h) => (h.parts = []))).toThrow();
    expect(changed((h) => ((h.lamps as { part?: number }[])[0].part = 99))).toThrow("lamp");
    expect(changed((h) => ((h.view as { distance: number }).distance = Number.NaN))).toThrow("view");
    expect(changed((h) => ((h.spots as { acts: unknown[] }[])[0].acts = [{ do: "run", after: 0 }]))).toThrow("touch");
    expect(changed((h) => ((h.spots as { acts: unknown[] }[])[0].acts = [{ do: "dim", group: 2, seconds: 1, after: 0 }]))).toThrow("touch");
    for (const parts of [[0], [0, 0], [0, 99], undefined]) expect(changed((h) => ((h.spots as { acts: unknown[] }[])[0].acts = [{ do: "show", parts, after: 0 }]))).toThrow("touch");
    expect(changed((h) => ((h.spots as { acts: unknown[] }[])[0].acts = [{ do: "swing", part: 0, turn: 1, move: [0, 0, 0], seconds: 1, after: 0, steps: 3 }]))).toThrow("touch");
    const go = { do: "go", part: 0, turn: 1, move: [0, 0, 0], seconds: 1, after: 0 };
    for (const acts of [[{ ...go, holds: 0 }], [{ ...go, do: "swing", holds: 3 }], Array(WORLD_LIMITS.acts + 1).fill(go)]) expect(changed((h) => ((h.spots as { acts: unknown[] }[])[0].acts = acts))).toThrow("touch");
    expect(changed((h) => ((h.parts as Partial<WorldPart>[])[0].watch = { front: [0, 0, 5], most: 1 }))).toThrow("moving part");
    expect(changed((h) => ((h.parts as Partial<WorldPart>[])[0].watch = { front: [0, 0, 1], most: 4 }))).toThrow("moving part");
    expect(changed((h) => ((h.parts as Partial<WorldPart>[])[0].near = { reach: 0 }))).toThrow("moving part");
    expect(changed((h) => ((h.parts as Partial<WorldPart>[])[0].near = { reach: 1, of: [99] }))).toThrow("moving part");
    expect(changed((h) => ((h.parts as Partial<WorldPart>[])[0].near = { reach: 1, throws: { bursts: [99], by: [0, 0, 0] } }))).toThrow("moving part");
  });

  test("the shader needs no more room than every graphics card with WebGL 2 has", () => {
    const rows = [...WORLD_VS.matchAll(/^uniform (\w+) \w+(?:\[(\d+)\])?;/gm)].map(([, type, many]) => ({ mat4: 4, mat3x4: 3 }[type] ?? 1) * Number(many ?? 1));
    expect(rows.length).toBeGreaterThan(20);
    expect(rows.reduce((sum, r) => sum + r, 0)).toBeLessThanOrEqual(256);
  });

  test("ids are short and plain, since a share code can bring one from anywhere", () => {
    for (const w of WORLDS) expect(isWorldId(w.id)).toBe(true);
    for (const id of ["", "-a", "a-", "A", "a/b", "..", "a".repeat(41), 3, null]) expect(isWorldId(id)).toBe(false);
  });
});

describe("finding a world by what is in it", () => {
  const names = (typed: string, known: WorldCards | null = cards) => findWorlds(typed, known).map((w) => w.name);

  test("the index says what every world holds, and the same touches as its file", () => {
    expect(Object.keys(cards).sort()).toEqual(WORLDS.map((w) => w.id).sort());
    for (const { header } of worlds) {
      const { about, words, touches } = cards[header.id];
      expect(about).toMatch(/^(?!It\b)[A-Z].{20,116}\.$/);
      expect(about.startsWith(header.name)).toBe(false);
      expect(words.split(" ").length).toBeGreaterThan(4);
      expect(touches).toEqual(header.spots.map((s) => s.name));
    }
  });

  test("a search looks at names, touches and the scene, the best match first", () => {
    expect(names("cat").slice(0, 2)).toEqual(["Cat café", "Chess with the cat"]);
    expect(findWorlds("cat", cards)).toContainEqual({ id: "food-stall", name: "Food stall", kind: "Town", touch: "Pet the cat" });
    expect(names("cat in the rain")[0]).toBe("Bookshop in the rain");
    expect(names("CAFE")[0]).toBe("Corner café");
    expect(names("robot dog")[0]).toBe("Robot garage");
    expect(names("dinosaurs")[0]).toBe("Dinosaur valley");
    expect(names("dinosaurs")).toContain("Clockmaker's shop");
    expect(names("zzz")).toEqual([]);
  });

  test("a slip of the finger still finds it, and only when nothing else does", () => {
    expect(names("ligthouse")[0]).toBe("Lighthouse");
    expect(names("pengiun")[0]).toBe("Penguin bay");
    expect(names("boat")).not.toContain("Clock tower");
  });

  test("until the index has arrived, names are enough", () => {
    expect(names("reef", null)).toEqual(["Coral reef"]);
    expect(names("cat", null)).toEqual(["Cat café", "Chess with the cat", "Cat on the piano"]);
  });

  test("a description brings a world when it asks for things, and a look when a look will do", () => {
    const asked: Record<string, string | undefined> = {
      "Lens, make me a lighthouse at night": "Lighthouse",
      "a castle in the clouds": "Castle in the clouds",
      "a cat in the rain": "Bookshop in the rain",
      "a warm cosy cabin in the snow": "Snowed-in cabin",
      "deep sea": "Deep sea",
      "a wizard": "Wizard's study",
      "a big red dragon": "Dragon keep",
      "a dragon breathing fire": "Dragon keep",
      "a dragon at night": "Dragon dance",
      "Lens, make me a calm blue aurora backdrop": undefined,
      "ocean at night": undefined,
      "northern lights": undefined,
      "a blue ocean with clouds": undefined,
      "purple waves": undefined,
      "something nice": undefined,
    };
    for (const [text, name] of Object.entries(asked)) expect([text, worldFor(text, cards)?.name]).toEqual([text, name]);
  });
});

describe("a look with a world", () => {
  const look = defaultState("mesh");

  test("travels in the share code; a look without one keeps the code it always had", () => {
    const s = normaliseState({ ...look, world: { ...defaultWorld("windmill"), x: 0.31, yaw: -0.2, light: "dusk", lamp: "#ffaa00", touch: false } });
    expect(decodeState(encodeState(s))).toEqual(s);
    expect("world" in normaliseState(look)).toBe(false);
    expect(encodeState(normaliseState({ ...look, world: null }))).toBe(encodeState(look));
  });

  test("takes only what makes sense", () => {
    const w = normaliseState({ ...look, world: { id: "windmill", x: 9, y: "low", size: -1, yaw: 40, light: "noon", steps: 60, pixels: "huge", lamp: "red" } }).world!;
    expect(w).toEqual({ ...defaultWorld("windmill"), x: 1.25, size: 0.2, yaw: 0.6 });
    expect(normaliseState({ ...look, world: { id: "https://example.com" } }).world).toBeUndefined();
  });

  test("a world takes the place of the last one, on its own sky or in front of the look", () => {
    keepWorld(lighthouse);
    const first = withWorld(look, lighthouse, true);
    expect(first.mode).toBe("sea");
    expect(first.name).toBe("Lighthouse");
    expect(first.world).toMatchObject({ id: "lighthouse", light: lighthouse.header.light, x: 0.6 });
    const placed = { ...first, world: { ...first.world!, x: 0.2, size: 1.1, yaw: 0.3, pixels: "large" as const } };
    const next = withWorld(placed, world("windmill"), false);
    expect(next.mode).toBe("sea");
    expect(next.world).toMatchObject({ id: "windmill", x: 0.2, size: 1.1, yaw: 0, pixels: "large", light: "auto" });
  });

  test("a new look keeps the world, and the sky says how light it is", () => {
    const s = withWorld(look, lighthouse, true);
    const next = behindWorld(s, defaultState("rays"));
    expect(next.mode).toBe("rays");
    expect(next.world).toEqual({ ...s.world!, light: "auto" });
    const chosen = { ...s, world: { ...s.world!, light: "night" as const } };
    expect(behindWorld(chosen, defaultState("rays")).world!.light).toBe("night");
    expect(behindWorld(look, defaultState("rays"))).toEqual(defaultState("rays"));
  });

  test("taking it away leaves the look, with a name only if it had one of its own", () => {
    const s = withWorld(look, lighthouse, true);
    expect(withoutWorld(s)).toEqual(normaliseState(lighthouse.header.sky));
    expect(withoutWorld({ ...s, name: "Harbour" }).name).toBe("Harbour");
  });
});

describe("where a world stands", () => {
  test("every pixel of the art covers the same whole number of the screen's, at any Windows scale", () => {
    for (const [w, h, dpr] of [[1920, 1080, 1], [1536, 864, 1.25], [1463, 914, 1.75], [2560, 1440, 1.5], [1097, 617, 3.5]] as const) {
      for (const pixels of ["small", "medium", "large"] as const) {
        const art = artCanvas(w, h, pixels, dpr);
        const [sw, sh] = [Math.round(w * dpr), Math.round(h * dpr)];
        const pixel = artPixel(sw, sh, pixels);
        expect((art.css.w * dpr) / art.w).toBeCloseTo(pixel, 6);
        expect((art.css.h * dpr) / art.h).toBeCloseTo(pixel, 6);
        // It covers the screen, by less than one pixel of the art too much.
        expect(art.w * pixel - sw).toBeWithin(0, pixel);
        expect(art.h * pixel - sh).toBeWithin(0, pixel);
      }
    }
  });

  test("the frame in the Lab lies around what is drawn", () => {
    const place = { ...defaultWorld("lighthouse"), x: 0.4, y: 0.55, size: 0.8 };
    const [W, H] = [1600, 900];
    const box = worldBox(lighthouse.header, place, W, H);
    const view = viewWorld(lighthouse.header, place, W, H);
    const { low, size, view: seen } = lighthouse.header;
    const at = onPicture(view, seen.target);
    expect(Math.abs(((at.x + 1) / 2) * W - box.x)).toBeLessThan(box.w * 0.25);
    expect(Math.abs(((1 - at.y) / 2) * H - box.y)).toBeLessThan(box.h * 0.25);
    // Turning it as far as it goes still shows it from the front half.
    const turned = viewWorld(lighthouse.header, { ...place, yaw: 9 }, W, H);
    expect(onPicture(turned, seen.target).far).toBeGreaterThan(0);
    expect(turned.near).toBeGreaterThan(0);
    expect(turned.far).toBeGreaterThan(turned.near + Math.min(...size));
    expect(low).toHaveLength(3);
  });

  test("a bright sky is day, a dark one night", () => {
    expect([0.05, 0.4, 0.9].map(daylightFor)).toEqual(["night", "dusk", "day"]);
  });
});

describe("touching a world", () => {
  const lamp = lighthouse.header.spots.findIndex((s) => s.acts.some((a) => a.do === "lamps"));

  test("the spot under the pointer is found, and says what a click does", () => {
    const { touch, pose, over } = start();
    pose(0);
    expect(touch.over).toBeNull();
    over(lamp);
    pose(0.1);
    expect(touch.over?.name).toBe(lighthouse.header.spots[lamp].name);
    touch.point(null);
    expect(touch.over).toBeNull();
  });

  test("a click switches a lamp, and clicking fast can't make it flash", () => {
    const { touch, pose, over } = start();
    over(lamp);
    pose(0);
    const group = lighthouse.header.spots[lamp].acts.find((a) => a.do === "lamps")!.group;
    // Ten clicks in one second change it three times at most.
    let changes = 0;
    let was = 1;
    for (let i = 0; i < 60; i++) {
      const now = 0.1 + i / 60;
      if (i % 6 === 0) expect(touch.press(now)?.name).toBe(lighthouse.header.spots[lamp].name);
      const is = pose(now).lamps[group] > 0.5 ? 1 : 0;
      if (is !== was) changes++;
      was = is;
    }
    expect(changes).toBeWithin(1, 4);
  });

  test("once everything has settled it asks for no more pictures", () => {
    for (const w of worlds) {
      const { touch, pose } = start(w);
      pose(0);
      w.header.spots.forEach((s) => touch.play(s, 0));
      expect(touch.busy).toBe(true);
      for (let t = 0; t < 40; t += 0.25) pose(t);
      expect([w.header.id, touch.busy]).toEqual([w.header.id, false]);
    }
  });

  test("a light goes along with what carries it", () => {
    const sea = world("deep-sea");
    const call = sea.header.spots.find((s) => s.name === "Call the lantern fish")!;
    const lamp = sea.header.lamps.find((l) => l.part === call.acts[0].part)!;
    const { touch, pose } = start(sea);
    const from = (now: number) => Math.hypot(...carried(pose(now).parts, lamp.part, lamp.at).map((v, k) => v - lamp.at[k]));
    expect(from(0)).toBeLessThan(0.2);
    touch.play(call, 0);
    expect(from(2.5)).toBeGreaterThan(1);
    expect(from(30)).toBeLessThan(0.2);
    expect(carried(pose(2.5).parts, undefined, lamp.at)).toEqual(lamp.at);
  });

  test("lamps that are out for a while come back on by themselves", () => {
    const town = world("book-town");
    const cat = town.header.spots.find((s) => s.acts.some((a) => a.do === "dim"))!;
    const { group, seconds, after } = cat.acts.find((a) => a.do === "dim")!;
    const { touch, pose } = start(town);
    const lit = (now: number, which = group) => pose(now).lamps[which];
    expect(lit(0)).toBe(1);
    touch.play(cat, 0);
    expect(lit(after - 0.05)).toBe(1);
    expect(lit(after + seconds / 2)).toBe(0);
    expect(lit(after + seconds / 2, group === 1 ? 0 : 1)).toBe(1);
    expect(lit(after + seconds + 0.05)).toBe(1);
  });

  /** The lighthouse with one more part, at `at` in the list, and a touch that does `act` with it. */
  const withPart = (part: Partial<WorldPart>, act: Partial<WorldAct> = {}) => {
    const at = lighthouse.header.parts.length;
    const parts = [...lighthouse.header.parts, { pivot: [0, 1, 0], axis: [0, 1, 0], turns: 0, swing: 0, move: [0, 0, 0], beats: 0, start: 0, hand: null, ...part } as WorldPart];
    const spot = { name: "Try it", at: [0, 1, 0] as [number, number, number], reach: 1, acts: [{ part: at, turn: 0, move: [0, 0, 0], seconds: 1, after: 0, ...act } as WorldAct] };
    return { at, spot, w: { ...lighthouse, header: { ...lighthouse.header, parts, spots: [spot] } } };
  };

  /** Which way somebody with this `watch` looks once the pointer has been there for a while: to the right, up, and
   *  away from its front. */
  const looksOf = (watch: NonNullable<WorldPart["watch"]>, part: Partial<WorldPart> = {}) => {
    const { at, w } = withPart({ watch, ...part });
    const { right } = viewWorld(w.header, defaultWorld(w.header.id), 1600, 900);
    const { touch, pose } = start(w);
    const { front } = watch;
    let now = 0;
    return (here: [number, number] | null, beyond: [number, number] | null = null, phase = 0) => {
      touch.point(here, beyond);
      for (let i = 0; i < 40; i++) pose((now += 0.08), phase);
      const way = carried(pose(now, phase).parts, at, [front[0], 1 + front[1], front[2]]).map((v, k) => v - [0, 1, 0][k]);
      const along = (to: number[]) => way.reduce((sum, v, k) => sum + v * to[k], 0);
      return { right: along(right) - front[0] * right[0] - front[2] * right[2], up: way[1], wide: Math.acos(Math.min(1, along(front))) };
    };
  };

  test("a head turns to the pointer as far as it can, on this screen or another, and back when it has gone", () => {
    const looks = looksOf({ front: [0, 0, 1], most: 0.8 });
    expect(looks(null).wide).toBeLessThan(0.01);
    const [left, there, over, screen] = [looks([0.1, 0.5]), looks([0.95, 0.5]), looks([0.6, 0.02]), looks(null, [2.5, 0.5])];
    expect(left.right).toBeLessThan(-0.2);
    expect(there.right).toBeGreaterThan(0.2);
    expect(over.up).toBeGreaterThan(there.up + 0.1);
    expect(screen.right).toBeGreaterThan(0.2);
    expect(screen.wide).toBeCloseTo(0.8, 2);
    for (const { wide } of [left, there, over]) expect(wide).toBeLessThan(0.81);
    expect(looks(null).wide).toBeLessThan(0.01);
  });

  test("a whole person turns round on their feet, and not to what is right behind them", () => {
    const [facing, away] = [1, -1].map((z) => looksOf({ front: [0, 0, z], most: 0.9, upright: true }));
    const [left, right, over] = [facing([0.05, 0.6]), facing([0.95, 0.6]), facing([0.9, 0.02])];
    expect(left.right).toBeLessThan(-0.2);
    expect(right.right).toBeGreaterThan(0.2);
    for (const { up, wide } of [left, right, over]) {
      expect(up).toBeCloseTo(0, 6);
      expect(wide).toBeLessThan(0.91);
    }
    expect(away([0.5, 0.7]).wide).toBeLessThan(right.wide / 2);
    // A weathercock can, and points all the way round.
    const vane = looksOf({ front: [0, 0, -1], most: Math.PI, upright: true });
    expect(vane([0.5, 0.7]).wide).toBeGreaterThan(2.9);
  });

  test("whoever looks from side to side looks at the pointer only, and still nods", () => {
    const [round, nods] = [[0, 1, 0], [1, 0, 0]].map((axis) => looksOf({ front: [0, 0, 1], most: 0.8 }, { axis: axis as WorldPart["axis"], swing: 0.4, beats: 1 }));
    const apart = (looks: typeof round, here: [number, number] | null) => Math.abs(looks(here, null, Math.PI / 2).wide - looks(here, null, 0).wide);
    expect(apart(round, null)).toBeCloseTo(0.4, 2);
    expect(apart(round, [0.5, 0.5])).toBeLessThan(0.02);
    expect(apart(nods, [0.5, 0.5])).toBeGreaterThan(0.1);
  });

  test("a beam that goes round stops where somebody points, and goes on when they have gone", () => {
    const beam = looksOf({ front: [0, 0, 1], most: Math.PI }, { turns: 2 });
    const [now, later] = [0.5, 1.3];
    const ways = [now, later].map((phase) => beam(null, null, phase).wide);
    expect(Math.abs(ways[0] - ways[1])).toBeGreaterThan(0.3);
    const [there, still] = [now, later].map((phase) => beam([0.9, 0.5], null, phase));
    expect(still.right).toBeCloseTo(there.right, 2);
    expect(there.right).toBeGreaterThan(0.2);
    expect(beam(null, null, later).wide).toBeCloseTo(ways[1], 2);
  });

  test("what a touch sends away comes back in its own time, or stays away for longer", () => {
    for (const holds of [undefined, 5]) {
      const door = withPart({}, { do: "go", move: [0, 1, 0], holds });
      const { touch, pose } = start(door.w);
      touch.play(door.spot, 0);
      const high = (now: number) => carried(pose(now).parts, door.at, [0, 1, 0])[1] - 1;
      const late = holds ?? 0;
      expect(high(0.5)).toBeCloseTo(1, 5);
      expect(high(late + 0.6)).toBeCloseTo(1, 5);
      expect(high(late + 0.81)).toBeCloseTo(0.5, 2);
      expect(high(late + 1.01)).toBeCloseTo(0, 5);
    }
  });

  test("some touches go one step further each time, and then back to the start", () => {
    const lift = withPart({}, { do: "flip", move: [0, 0.5, 0], steps: 3 });
    const { touch, pose } = start(lift.w);
    const high = (now: number) => carried(pose(now).parts, lift.at, [0, 1, 0])[1] - 1;
    const floors = [0, 2, 4, 6, 8].map((now) => {
      touch.play(lift.spot, now);
      return high(now + 1.5);
    });
    floors.forEach((f, i) => expect(f).toBeCloseTo([0.5, 1, 1.5, 0, 0.5][i], 5));
  });

  test("what comes round full circle goes on the same way", () => {
    const table = withPart({}, { do: "flip", turn: Math.PI / 2, steps: 3 });
    const { touch, pose } = start(table.w);
    const angle = (now: number) => {
      const [x, , z] = carried(pose(now).parts, table.at, [0, 1, 1]);
      return (Math.atan2(x, z) + Math.PI * 2 + 1e-6) % (Math.PI * 2);
    };
    for (const now of [0, 2, 4]) touch.play(table.spot, now), pose(now + 1.5);
    expect(angle(5.5)).toBeCloseTo(Math.PI * 1.5, 4);
    touch.play(table.spot, 6);
    pose(6);
    expect(angle(6.5)).toBeCloseTo(Math.PI * 1.75, 4);
    expect(angle(7.5)).toBeCloseTo(0, 4);
  });

  test("a flip book shows one of its pages at a time, and the first again after the last", () => {
    const page = { pivot: [0, 1, 0], axis: [0, 1, 0], turns: 0, swing: 0, move: [0, 0, 0], beats: 0, start: 0, hand: null } as WorldPart;
    const first = lighthouse.header.parts.length;
    const book = [0, 1, 2].map((i) => first + i);
    const acts = (...after: number[]): WorldAct[] => after.map((t) => ({ do: "show", parts: book, after: t }));
    const spots = [acts(0), acts(0.1, 0.4)].map((a, i) => ({ name: `Turn ${i + 1}`, at: [0, 1, 0] as [number, number, number], reach: 1, acts: a }));
    const { touch, pose } = start({ ...lighthouse, header: { ...lighthouse.header, parts: [...lighthouse.header.parts, page, page, page], spots } });
    /** The pages that are where they belong and not put away. */
    const shown = (now: number) => {
      const { parts } = pose(now);
      return book.filter((i) => Math.abs(carried(parts, i, [0, 1, 0])[1] - 1) < 1e-6).map((i) => i - first);
    };
    expect(shown(0)).toEqual([0]);
    const turns = [2, 4, 6, 8].map((now) => {
      touch.play(spots[0], now);
      return shown(now + 0.1);
    });
    expect(turns).toEqual([[1], [2], [0], [1]]);
    // One touch can turn several pages, and both touches turn the same book.
    touch.play(spots[1], 10);
    expect([10.05, 10.2, 10.5].map(shown)).toEqual([[1], [2], [0]]);
  });

  test("a key goes down as soon as the pointer is near, and comes up again when it has gone", () => {
    const key = withPart({ near: { reach: 0.4, move: [0, -0.2, 0] } });
    const lid = withPart({ near: { reach: 0.4, move: [0, -0.2, 0], stays: 3 } });
    for (const [{ w, at }, late] of [[key, 0], [lid, 3]] as const) {
      const { touch, pose, over } = start(w);
      let now = 0;
      /** How far down it is after so many seconds. */
      const after = (seconds: number) => {
        for (const until = now + seconds; now < until; ) pose((now += 0.05));
        return 1 - carried(pose(now).parts, at, [0, 1, 0])[1];
      };
      expect(after(0.5)).toBeCloseTo(0, 4);
      over([0, 1, 0]);
      expect(after(0.6)).toBeCloseTo(0.2, 2);
      over([0, 1.3, 0]);
      if (!late) expect(after(2)).toBeWithin(0.02, 0.18);
      touch.point(null);
      if (late) expect(after(late - 0.2)).toBeCloseTo(0.2, 2);
      expect(after(2)).toBeCloseTo(0, 2);
      expect(touch.busy).toBe(false);
    }
  });

  test("some show themselves only while the pointer is near, or stir only then", () => {
    const { header } = lighthouse;
    const page = { pivot: [0, 1, 0], axis: [0, 1, 0], turns: 0, swing: 0, move: [0, 0, 0], beats: 0, start: 0, hand: null } as WorldPart;
    const near = (o: Partial<WorldPart["near"]>) => ({ ...page, near: { reach: 0.5, ...o } }) as WorldPart;
    const [shut, open, wheel] = [0, 1, 2].map((i) => header.parts.length + i);
    const { touch, pose, over } = start({ ...lighthouse, header: { ...header, parts: [...header.parts, near({ when: "far" }), near({ when: "near" }), { ...near({ wakes: true }), turns: 7 }] } });
    let now = 0;
    const look = () => {
      for (let i = 0; i < 20; i++) pose((now += 0.05));
      const { parts } = pose(now);
      const [x, , z] = carried(parts, wheel, [0, 1, 1]);
      return { there: [shut, open].map((i) => carried(parts, i, [0, 1, 0])[1] > 0), angle: Math.atan2(x, z) };
    };
    const [rests, still] = [look(), look()];
    expect(rests).toEqual({ there: [true, false], angle: 0 });
    expect(still).toEqual(rests);
    over([0, 1, 0]);
    const [goes, on] = [look(), look()];
    expect(goes.there).toEqual([false, true]);
    expect(Math.abs(on.angle - goes.angle)).toBeGreaterThan(0.1);
    touch.point(null);
    look();
    const [quiet, later] = [look(), look()];
    expect(quiet.there).toEqual([true, false]);
    expect(later.angle).toBeCloseTo(quiet.angle, 3);
  });

  test("what answers can throw a burst as it begins to, the one that has been quiet the longest", () => {
    const { w, at } = withPart({ near: { reach: 0.4, throws: { bursts: [0, 1], by: [2, 0, 0] } } });
    const burst = { speed: 1, gravity: 0, seconds: 2 };
    const { touch, pose, over } = start({ ...w, header: { ...w.header, bursts: [burst, burst] } });
    /** Which of the two began, and how far it is moved, once the pointer has been away and is back again. */
    const thrown = (now: number) => {
      touch.point(null);
      pose(now);
      over([0, 1, 0]);
      const { bursts, thrown } = pose(now + 0.5);
      return [0, 1].map((b) => (bursts[b * 4] === 0 ? thrown[b * 16 + 12] : null));
    };
    pose(0);
    expect([1, 3, 5].map(thrown)).toEqual([[2, null], [null, 2], [2, null]]);
    expect(carried(pose(6).parts, at, [0, 1, 0])).toEqual([0, 1, 0]);
  });

  test("a key goes down as well when somebody who goes about walks over it", () => {
    const { w, at } = withPart({ near: { reach: 0.6, move: [0, -0.2, 0], of: [0] } });
    const { pose, over } = start({ ...w, header: { ...w.header, followers: [{ home: [-1.5, 1, 0], from: [-1.5, 1, 0], to: [1.5, 1, 0], speed: 1 }] } });
    pose(0);
    over([1.5, 1, 0]);
    const down = Array.from({ length: 40 }, (_, i) => 1 - carried(pose(0.1 * (i + 1)).parts, at, [0, 1, 0])[1]);
    expect(down[7]).toBeCloseTo(0, 3);
    expect(Math.max(...down)).toBeWithin(0.17, 0.201);
    expect(down[39]).toBeCloseTo(0, 3);
  });

  test("what somebody on a round sets off in passing asks for no more pictures a second", () => {
    const { w, at } = withPart({ near: { reach: 0.6, move: [0, -0.2, 0], of: [0] } });
    const through: [number, number, number][] = [[-1.5, 1, 0], [0, 1, 0], [1.5, 1, 0], [0, 2, 0]];
    const { touch, pose } = start({ ...w, header: { ...w.header, followers: [{ home: through[0], front: [1, 0, 0], from: [-1.5, 1, 0], to: [1.5, 2, 0], speed: 1, round: { through, laps: 1 } }] } });
    const seen = Array.from({ length: 200 }, (_, i) => ({ down: 1 - carried(pose(0.1 * i, (i / 200) * Math.PI * 2).parts, at, [0, 1, 0])[1], busy: touch.busy }));
    expect(Math.max(...seen.map((s) => s.down))).toBeGreaterThan(0.17);
    expect(seen.some((s) => s.busy)).toBe(false);
  });

  test("what a click would move sets off a little when the pointer comes onto it, once, and comes back", () => {
    let set = 0;
    const wrong: string[] = [];
    for (const w of worlds.filter((_, i) => i % 4 === 0)) {
      const { header } = w;
      const { out } = new WorldGrid(w);
      const height = header.view.distance * Math.max(header.frame[3] - header.frame[1], (header.frame[2] - header.frame[0]) / 1.35);
      const { touch, pose, over } = start(w);
      let now = 0;
      pose(now);
      header.spots.forEach((spot, n) => {
        touch.point(null);
        const still = pose((now += 5)).parts;
        over(n);
        pose((now += 0.01));
        if (touch.over !== spot) return;
        const most = () => {
          const { parts } = pose(now);
          const own = spot.acts.flatMap((a) => ("part" in a && !header.parts[a.part].near && !header.parts[a.part].watch && !header.parts[a.part].with ? [a.part] : []));
          const corners = own.flatMap((i) => [0, 1, 2].map((k) => ({ i, at: header.parts[i].pivot.map((v, j) => v + (j === k ? out[i] : 0)) as [number, number, number] })));
          return Math.max(0, ...corners.map(({ i, at }) => Math.hypot(...carried(parts, i, at).map((v, k) => v - carried(still, i, at)[k]))));
        };
        now += 0.35;
        const there = most() / height;
        if (there > 0.003) set++;
        now += 0.6;
        if (there > 0.024 || most() > 1e-4) wrong.push(`${header.id}: ${spot.name}, ${there}`);
      });
    }
    expect(wrong).toEqual([]);
    // The others only switch a lamp, throw sparks, send something past, or move somebody who comes or answers by themselves.
    expect(set).toBeGreaterThan(150);
  });

  test("a lamp flickers a little when the pointer comes onto it", () => {
    const { pose, over } = start();
    pose(0);
    over(lamp);
    pose(0.1);
    const group = lighthouse.header.spots[lamp].acts.find((a) => a.do === "lamps")!.group;
    expect(pose(0.55).lamps[group]).toBeWithin(0.75, 0.9);
    expect(pose(1.1).lamps[group]).toBe(1);
  });

  test("it leans a little to the pointer, and no further for a pointer that is off the picture", () => {
    const leaning = (at: [number, number]) => {
      const { touch, pose } = start();
      pose(0);
      touch.point(at);
      for (let t = 0.05; t < 4; t += 0.05) pose(t);
      return pose(4).lean.map((v) => Math.round(v * 1000));
    };
    expect(leaning([0.5, 0.5])).toEqual([0, 0]);
    expect(leaning([1, 0])).toEqual([100, 50]);
    expect(leaning([40, -30])).toEqual([100, 50]);
  });

  test("a click beside the world does nothing", () => {
    const { touch, pose } = start();
    touch.point([0.01, 0.02]);
    pose(0);
    expect(touch.press(0.1)).toBeNull();
  });
});

describe("a line that runs across several screens", () => {
  const now = new Date(2026, 11, 24, 15, 30);
  const passes = (w: World) => w.header.spots.filter((s) => s.acts.some((a) => crosses(a, w.header)));

  test("a world that is no place on a line stands on every screen, each looking at it from its own side", () => {
    expect(rowOf("lighthouse")).toBeNull();
    expect([0, 1, 2].map((at) => worldOfNow({ preset: "custom", code: code("lighthouse"), followTheme: false, worlds: "off", desk: deskOf(at) }, now, true))).toEqual([null, null, null]);
  });

  test("each line has three places or more, all of them in the kind that says so", () => {
    expect(lines.map((l) => l.row)).toEqual(["railway", "sea-floor", "shelf", "street", "river", "star-lane"]);
    for (const { ids } of lines) expect(ids.length).toBeGreaterThanOrEqual(3);
    for (const w of WORLDS) expect([w.id, w.kind === "Across screens"]).toEqual([w.id, !!w.row]);
  });

  for (const { row, ids } of lines) {
    const places = ids.map(world);
    const passing = passes(places[0]);

    test(`${row}: the screens beside the main one show the places before and after it`, () => {
      expect(rowOf(ids[0])).toEqual(ids);
      expect(ids.map((id) => besideWorld(id, 1))).toEqual([...ids.slice(1), ids[0]]);
      expect(besideWorld(ids[0], -1)).toBe(ids[ids.length - 1]);
      const shows = (more = {}) => [0, 1, 2].map((at) => worldOfNow({ preset: "custom", code: code(ids[1]), followTheme: false, worlds: "off", desk: deskOf(at), ...more }, now, true));
      expect(shows()).toEqual([ids[0], null, ids[2]]);
      expect(shows({ worldsEach: true })[0]).toBe(worldAt(0, ids[1], 1));
    });

    test(`${row}: the same two pass through every place`, () => {
      expect(passing).toHaveLength(2);
      for (const { header } of places) {
        for (const { name, at, to, acts } of passing) {
          const here = header.spots.find((s) => s.name === name)!;
          expect([here.at, here.to]).toEqual([at, to]);
          const pass = (list: typeof acts) => list.filter((a) => a.do === "pass").map((a) => [a.move, a.seconds]);
          expect(pass(here.acts)).toEqual(pass(acts));
        }
      }
    });

    test(`${row}: somebody comes to the pointer from place to place, the same one everywhere`, () => {
      const [first, ...others] = places.map(({ header }) => {
        const who = header.followers!.findIndex((f) => "line" in f && f.line);
        const touches = header.spots.filter((s) => s.with === who);
        return { who: header.followers![who], name: touches.map((s) => s.name), at: touches.map((s) => s.at) };
      });
      expect(first.name).toHaveLength(1);
      for (const other of others) expect(other).toEqual(first);
    });

    test(`${row}: a click on its way sends it, on the left, in the middle and on the right`, () => {
      const sends = (w: World, name: string, at: [number, number, number]) => {
        const { touch, pose, over } = start(w);
        over(at);
        pose(0);
        return touch.press(0.1)?.name === name;
      };
      // Something else to touch may stand in front of the way here and there.
      for (const w of places) {
        for (const { name, at } of passing) {
          for (const side of [-1, 0, 1]) expect([w.header.id, name, side, [-1, -0.5, 0, 0.5, 1].some((x) => sends(w, name, [side * 2.4 + x, at[1], at[2]]))]).toEqual([w.header.id, name, side, true]);
        }
      }
    });

    test(`${row}: where a screen lets go of what passes, the next one has it`, () => {
      const pitch = screenWidth(places[0].header, defaultWorld(ids[0]).size);
      for (const { name } of passing) {
        const screens = places.slice(0, 3).map((w, at) => {
          const { touch, pose } = start(w);
          touch.row = { at, of: 3, pitch };
          const spot = w.header.spots.find((s) => s.name === name)!;
          const part = spot.acts.find((a) => a.do === "pass")!.part;
          touch.play(spot, 0);
          // Where it is on the whole line, or nothing while this screen doesn't have it.
          return (t: number) => {
            const { parts } = pose(t);
            return parts[part * 16 + 13] < -100 ? null : parts[part * 16 + 12] + at * pitch;
          };
        });
        let together = 0;
        const seen = new Set<number>();
        for (let t = 0; t < 70; t += 0.1) {
          const there = screens.map((s) => s(t));
          there.forEach((x, i) => x !== null && seen.add(i));
          const known = there.filter((x) => x !== null);
          if (known.length > 1) together++;
          for (const x of known) expect(x).toBeCloseTo(known[0], 1);
        }
        expect([name, seen.size]).toEqual([name, 3]);
        expect(together).toBeGreaterThan(10);
      }
    });
  }

  test("what only crosses a part of a place, as on a belt, starts at once on every screen", () => {
    const garage = world("robot-garage");
    const spot = garage.header.spots.find((s) => s.name === "Send scrap into the robot maker")!;
    const { part } = spot.acts.find((a) => a.do === "pass")!;
    const { touch, pose } = start(garage);
    touch.row = { at: 2, of: 3, pitch: 11 };
    touch.play(spot, 0);
    expect(pose(0.5).parts[part * 16 + 13]).toBeGreaterThan(-100);
  });
});

describe("things that happen by themselves", () => {
  const long = 6000;
  const happens = (w: World) => Array.from({ length: long }, (_, s) => byItself(w.header, 1e6 + s, 1e6 + s - 1)).filter((h) => h !== null);

  test("on a line something passes every 45 seconds, both in turns, and the same on every screen", () => {
    for (const { ids } of lines) {
      const [first, ...others] = ids.map((id) => happens(world(id)));
      expect(first.length).toBeWithin(Math.floor(long / 45), Math.ceil(long / 45) + 1);
      expect(first.slice(1).every((h, i) => h.name !== first[i].name)).toBe(true);
      for (const list of others) expect(list).toEqual(first);
    }
  });

  test("elsewhere something now and then, and never what stays the way a touch left it", () => {
    for (const w of worlds.filter(({ header }) => !rowOf(header.id))) {
      const list = happens(w);
      expect(list.length).toBeLessThanOrEqual(long / 150 + 1);
      for (const { name } of list) {
        const { acts } = w.header.spots.find((s) => s.name === name)!;
        expect([w.header.id, name, acts.some((a) => a.do === "flip" || a.do === "lamps" || a.do === "show")]).toEqual([w.header.id, name, false]);
      }
    }
  });
});

describe("the wallpaper and the pointer", () => {
  const custom = (c: string) => ({ preset: "custom", code: c, followTheme: false });

  test("Lens follows the pointer over the desktop only for a world that answers", () => {
    expect(reactsToPointer(custom(code("lighthouse")), true)).toBe(true);
    expect(reactsToPointer(custom(code("lighthouse", false)), true)).toBe(false);
    expect(reactsToPointer(custom(encodeState(defaultState("mesh"))), true)).toBe(false);
    // One of the time-of-day looks has it.
    expect(reactsToPointer({ ...custom(encodeState(defaultState("mesh"))), keys: JSON.stringify({ night: code("lighthouse") }) }, true)).toBe(true);
    // Hidden in this build: never.
    expect(reactsToPointer(custom(code("lighthouse")))).toBe(false);
  });

  test("setting a look keeps what another workspace's scene needs", () => {
    const settings = { sceneOptions: {}, workspaceScenes: {}, interactive: true } as unknown as WallpaperSettings;
    expect(liveSettings(settings, defaultState("mesh")).interactive).toBe(false);
    expect(liveSettings({ ...settings, workspaceScenes: { "ws-2": "constellation" } }, defaultState("mesh")).interactive).toBe(true);
  });
});

describe("a new world every day or hour", () => {
  const since = (every: "day" | "hour", when: Date) => ({ preset: "custom", code: code("windmill"), followTheme: false, worlds: every, worldsSince: String(turnNumber(when, every)) });

  test("each comes once before one is back, and the next is nearly always of another kind", () => {
    const ids = WORLDS.map((_, i) => worldAt(i, "windmill"));
    expect(ids[0]).toBe("windmill");
    expect(new Set(ids).size).toBe(WORLDS.length);
    expect(worldAt(WORLDS.length, "windmill")).toBe("windmill");
    expect(WORLDS.map((w) => w.id)).toContain(worldAt(-3, "windmill"));
    const kind = (id: string) => WORLDS.find((w) => w.id === id)!.kind;
    expect(ids.filter((id, i) => i && kind(id) === kind(ids[i - 1])).length).toBeLessThan(WORLDS.length / 5);
  });

  test("the day changes at midnight where the PC is, the hour on the hour", () => {
    const late = new Date(2026, 11, 24, 23, 59, 59);
    const early = new Date(2026, 11, 25, 0, 0, 1);
    expect(turnNumber(early, "day") - turnNumber(late, "day")).toBe(1);
    expect(turnNumber(late, "day")).toBe(turnNumber(new Date(2026, 11, 24, 0, 0, 1), "day"));
    expect(turnNumber(early, "hour") - turnNumber(late, "hour")).toBe(1);
  });

  test("it starts with the world that was chosen", () => {
    const now = new Date(2026, 11, 24, 15, 30);
    const tomorrow = new Date(2026, 11, 25, 9);
    expect(worldOfNow(since("day", now), now, true)).toBe("windmill");
    expect(worldOfNow(since("day", now), tomorrow, true)).toBe(worldAt(1, "windmill"));
    expect(worldOfNow(since("hour", now), new Date(2026, 11, 24, 16), true)).toBe(worldAt(1, "windmill"));
    expect(worldOfNow({ ...since("day", now), worlds: "off" }, tomorrow, true)).toBe(null);
    // Hidden in this build: never.
    expect(worldOfNow(since("day", now), tomorrow)).toBe(null);
  });

  test("every screen shows another world, and three nearly always show three kinds", () => {
    const kind = (id: string) => WORLDS.find((w) => w.id === id)!.kind;
    const shown = WORLDS.map(({ id }) => [0, 1, 2, 3, 4, 5].map((screen) => worldAt(0, id, screen)));
    for (const [i, ids] of shown.entries()) {
      expect(ids[0]).toBe(WORLDS[i].id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    expect(shown.filter((ids) => new Set(ids.slice(0, 3).map(kind)).size === 3).length).toBeGreaterThan(WORLDS.length * 0.9);
  });

  test("the main screen keeps the world that was chosen, the others have their own", () => {
    const now = new Date(2026, 11, 24, 15, 30);
    const each = { ...since("day", now), worlds: "off", worldsEach: true };
    const right = { ...each, desk: deskOf(2) };
    expect(worldOfNow(each, now, true)).toBe(null);
    expect(worldOfNow({ ...each, desk: deskOf(1) }, now, true)).toBe(null);
    expect(worldOfNow({ ...each, desk: deskOf(0) }, now, true)).toBe(worldAt(0, "windmill", 1));
    expect(worldOfNow(right, now, true)).toBe(worldAt(0, "windmill", 2));
    expect(worldOfNow({ ...right, worldsEach: false }, now, true)).toBe(null);
    expect(worldOfNow(right, now)).toBe(null);
    // A look without a world stays the same on every screen.
    expect(worldOfNow({ ...right, code: encodeState(defaultState("mesh")) }, now, true)).toBe(null);
    // In turns, too, no two are the same.
    const tomorrow = new Date(2026, 11, 25, 9);
    const ids = [1, 0, 2].map((at) => worldOfNow({ ...each, worlds: "day", desk: deskOf(at) }, tomorrow, true));
    expect(ids[0]).toBe(worldAt(1, "windmill"));
    expect(new Set(ids).size).toBe(3);
  });

  test("a screen shows the world somebody gave it, and goes on from there in turns", () => {
    const now = new Date(2026, 11, 24, 15, 30);
    const given = { ...since("day", now), worlds: "off", worldsEach: true, desk: deskOf(0, "1920_0"), screenWorlds: JSON.stringify({ "1920_0": "lighthouse" }) };
    expect(worldOfNow(given, now, true)).toBe("lighthouse");
    expect(worldOfNow({ ...given, code: encodeState(defaultState("mesh")) }, now, true)).toBe("lighthouse");
    expect(worldOfNow({ ...given, worlds: "day" }, new Date(2026, 11, 25, 9), true)).toBe(worldAt(1, "lighthouse"));
    // One this Lens doesn't have: Lens chooses again.
    expect(worldOfNow({ ...given, screenWorlds: JSON.stringify({ "1920_0": "gone" }) }, now, true)).toBe(worldAt(0, "windmill", 1));
    // Lens follows the pointer for it, also when the main screen shows a look alone.
    const plain = { preset: "custom", code: encodeState(defaultState("mesh")), followTheme: false, worldsEach: true };
    expect(reactsToPointer(plain, true)).toBe(false);
    expect(reactsToPointer({ ...plain, screenWorlds: JSON.stringify({ "1920_0": "lighthouse" }) }, true)).toBe(true);
    expect(givenWorlds({ screenWorlds: JSON.stringify({ "1920_0": "lighthouse", "0_0": 3 }) })).toEqual({ "1920_0": "lighthouse" });
    expect(givenWorlds({ screenWorlds: "not a list" })).toEqual({});
    expect(givenWorlds({})).toEqual({});
  });

  test("the Lab saves when it began, and Lens follows the pointer for the worlds to come", () => {
    const settings = { sceneOptions: {}, workspaceScenes: {}, interactive: false } as unknown as WallpaperSettings;
    const saved = liveSettings(settings, decodeState(code("windmill"))!, { worlds: "day" }).sceneOptions!.backdrop as Record<string, string>;
    expect(Number(saved.worldsSince)).toBe(turnNumber(new Date(), "day"));
    expect(liveSettings(settings, defaultState("mesh"), { worlds: "off" }).sceneOptions!.backdrop).not.toHaveProperty("worldsSince");
    const plain = { preset: "custom", code: encodeState(defaultState("mesh")), followTheme: false, worlds: "day" };
    expect(reactsToPointer(plain, true)).toBe(true);
    expect(reactsToPointer({ ...plain, code: code("windmill", false) }, true)).toBe(false);
  });

  test("worlds that are over make room", () => {
    keepWorld(world("windmill"));
    keepWorld(lighthouse);
    keepOnly("lighthouse");
    expect(worldNow("windmill")).toBe(undefined);
    expect(worldNow("lighthouse")).toBe(lighthouse);
  });
});

describe("the switch", () => {
  test("Lens Live shows worlds; builds hide them and leave their files out", () => {
    expect(read("vite.config.ts")).toContain('__LENS_WORLDS__: JSON.stringify(command === "serve" || process.env.LENS_WORLDS === "1")');
    for (const shown of [false, true]) {
      const outDir = mkdtempSync(join(tmpdir(), "lens-worlds-"));
      mkdirSync(join(outDir, "worlds"));
      const plugin = hiddenWorlds(shown) as unknown as { configResolved(c: object): void; closeBundle(): void };
      plugin.configResolved({ root, build: { outDir } });
      plugin.closeBundle();
      expect(existsSync(join(outDir, "worlds"))).toBe(shown);
      rmSync(outDir, { recursive: true });
    }
  });

  test("with it off, a look that carries a world is drawn without it", async () => {
    // Not one of the worlds put in place above.
    expect(await loadWorld("moon-base")).toBeNull();
    expect(worldNow("moon-base")).toBeNull();
  });
});
