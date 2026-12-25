// Light and weather in Backdrop Lab's worlds (docs/plans/splat-worlds.md, Weather and seasons): what
// falls where, the sky by night and by day, "Like outside", and asking for it in words.
// How it looks is checked in tools/parity/backdrop (headless WebGL).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CLIMATES,
  WORLDS,
  WORLD_LIGHTS,
  WORLD_WEATHERS,
  airOf,
  behindWorld,
  decodeState,
  defaultState,
  defaultWorld,
  encodeState,
  fromAbove,
  hexToRgb,
  keepWorld,
  lightWith,
  normaliseState,
  openToSky,
  readWorld,
  seasonColours,
  skyColours,
  srgbToOklch,
  weatherIn,
  withWorld,
  worldUrl,
  type Weather,
  type World,
  type WorldState,
} from "../studio/backdrop/engine";
import { goesOutside, lightOfSun, likeOutside, outsideNow, seasonOf, weatherOutside } from "../studio/backdrop/outside";
import { changeOf, findWorlds, sayAs, worldFor, type WorldCards } from "../studio/backdrop/ui/world-search";

const file = (path: string) => readFileSync(join(import.meta.dir, "../../public", path));
const world = (id: string): World => readWorld(Uint8Array.from(file(worldUrl(id))).buffer);
/** What a world's file says about it, without reading its discs: that takes a while for all of them. */
const headerOf = (id: string): World["header"] => {
  const bytes = file(worldUrl(id));
  return JSON.parse(bytes.toString("utf8", 8, 8 + bytes.readUInt32LE(4)));
};
const windmill = world("windmill");
const cards: WorldCards = JSON.parse(file("worlds/index.json").toString());
const WEATHERS = WORLD_WEATHERS.map((w) => w.id).filter((id): id is Weather => id !== "outside");
/** Bytes a disc takes, and where its height is. */
const [DISC, HEIGHT] = [16, 2];

describe("weather in a world", () => {
  test("rain and snow reach the worlds under a sky, never a room, a cave, the sea bed or space", () => {
    expect(["windmill", "lighthouse", "neon-block", "snow-cabin"].every(openToSky)).toBe(true);
    expect(["night-bedroom", "crystal-cave", "deep-sea", "submarine", "space-station", "four-seasons", "nowhere"].some(openToSky)).toBe(false);
    expect(WORLDS.filter((w) => w.kind === "Home" && w.open)).toEqual([]);
    expect(weatherIn({ ...defaultWorld("windmill"), weather: "snow" })).toBe("snow");
    expect(weatherIn({ ...defaultWorld("submarine"), weather: "snow" })).toBe("own");
    expect(weatherIn({ ...defaultWorld("windmill"), weather: "outside" })).toBe("own");
  });

  test("a drop lands on the highest thing under it, a roof as well as the ground", () => {
    const tops = fromAbove(windmill);
    const heights = tops.map((t) => t.y);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(2);
    const rain = airOf(windmill, "rain")!;
    const view = new DataView(rain.discs.buffer);
    const lands = Array.from({ length: rain.count }, (_, i) => rain.low[1] + (view.getUint16(i * DISC + HEIGHT, true) / 65535) * rain.size[1]);
    for (const y of lands) expect(tops.some((t) => Math.abs(t.y - y) < 0.03)).toBe(true);
    // It starts above the sails.
    expect(rain.rain + Math.min(...heights)).toBeGreaterThan(2);
  });

  test("two screens and an export have the same drops, and few enough for a whole day", () => {
    for (const weather of WEATHERS) {
      const [a, b] = [airOf(windmill, weather), airOf(world("windmill"), weather)];
      if (weather === "own" || weather === "mist") {
        expect(a).toBeNull();
        continue;
      }
      expect(Buffer.compare(a!.discs, b!.discs)).toBe(0);
      expect(a!.count).toBeWithin(20, 1200);
    }
  });

  test("blossom and autumn change trees and grass, and grass keeps some of its own green", () => {
    const own = windmill.header.colours;
    expect(seasonColours("own", own)).toBeNull();
    expect(seasonColours("snow", own)).toBeNull();
    const [grass, ...trees] = seasonColours("autumn", own)!;
    expect(trees).toEqual(CLIMATES.autumn.leaves!.trees);
    const hue = (hex: string) => srgbToOklch(hexToRgb(hex))[2];
    expect(hue(grass)).toBeWithin(Math.min(hue(own.grass), hue("#C6A24A")), Math.max(hue(own.grass), hue("#C6A24A")));
  });
});

describe("light in a world", () => {
  test("fireflies wait for the evening", () => {
    expect((["night", "dusk", "day"] as const).map((l) => lightWith("fireflies", l))).toEqual(["night", "dusk", "dusk"]);
    expect(lightWith("rain", "day")).toBe("day");
  });

  test("a sky gets darker from day to dusk to night, whatever its colours are", () => {
    const average = (stops: { color: string }[]) => stops.reduce((sum, s) => sum + srgbToOklch(hexToRgb(s.color))[0], 0) / stops.length;
    for (const { id } of WORLDS) {
      const { stops } = normaliseState(headerOf(id).sky);
      const [night, dusk, day] = (["night", "dusk", "day"] as const).map((l) => skyColours(stops, l, null));
      expect([id, average(night) < average(dusk) - 0.1, average(dusk) < average(day) - 0.05]).toEqual([id, true, true]);
      expect(night.map((s) => s.pos)).toEqual(stops.map((s) => s.pos));
      expect(skyColours(stops, null, null)).toEqual(stops);
    }
  });

  test("bad weather takes colour out of a sky, and no light", () => {
    const stops = [{ color: "#2D63C8", pos: 0 }, { color: "#9CC8F5", pos: 1 }];
    const grey = skyColours(stops, null, CLIMATES.rain.haze);
    stops.forEach((s, i) => {
      const [[l0, c0], [l1, c1]] = [s, grey[i]].map((x) => srgbToOklch(hexToRgb(x.color)));
      expect(c1).toBeLessThan(c0 * 0.7);
      expect(l1).toBeCloseTo(l0, 1);
    });
  });
});

describe("what a look keeps of it", () => {
  const look = (over: Partial<WorldState>) => normaliseState({ ...defaultState("mesh"), world: { ...defaultWorld("windmill"), ...over } });

  test("light and weather travel in the share code; a code from before has a world's own", () => {
    for (const { id: light } of WORLD_LIGHTS) for (const { id: weather } of WORLD_WEATHERS) expect(decodeState(encodeState(look({ light, weather })))).toEqual(look({ light, weather }));
    const { weather: _, ...before } = defaultWorld("windmill");
    expect(normaliseState({ ...defaultState("mesh"), world: before }).world!.weather).toBe("own");
    expect(look({ weather: "hail" as never }).world!.weather).toBe("own");
  });

  test("the next world comes in its own weather, unless this one does as it is outside", () => {
    keepWorld(windmill);
    const next = (from: Partial<WorldState>, as = {}) => withWorld(look(from), world("lighthouse"), true, as).world!;
    const own = world("lighthouse").header.light;
    expect(next({ light: "night", weather: "snow" })).toMatchObject({ light: own, weather: "own" });
    expect(next({ light: "outside", weather: "outside" })).toMatchObject({ light: "outside", weather: "outside" });
    expect(next({ weather: "outside" }, { weather: "rain", light: "night" })).toMatchObject({ light: "night", weather: "rain" });
    expect(behindWorld(look({ weather: "snow" }), defaultState("rays")).world!.weather).toBe("snow");
  });
});

describe("like outside", () => {
  test("the light follows the Sun: dusk while it is near the horizon, on both sides of it", () => {
    expect([60, 8, 5, -5, -8, -60].map(lightOfSun)).toEqual(["day", "day", "dusk", "dusk", "night", "night"]);
  });

  test("seasons turn round south of the equator, and the tropics have none", () => {
    const at = (latitude: number) => [0, 3, 6, 9, 11].map((month) => seasonOf(month, latitude));
    expect(at(48)).toEqual(["winter", "spring", "summer", "autumn", "winter"]);
    expect(at(-34)).toEqual(["summer", "autumn", "winter", "spring", "summer"]);
    expect(at(1.3)).toEqual([null, null, null, null, null]);
  });

  test("what the Weather widget says wins, and without it the season decides", () => {
    const [clear, fog, rain, snow, storm] = [0, 45, 61, 73, 95];
    expect([fog, rain, snow, storm].map((code) => weatherOutside(code, "spring", "day", 48))).toEqual(["mist", "rain", "snow", "rain"]);
    // A clear day still wears the season, but it doesn't snow from a clear sky.
    expect(weatherOutside(clear, "autumn", "day", 48)).toBe("autumn");
    expect(weatherOutside(clear, "winter", "day", 48)).toBe("own");
    expect(weatherOutside(null, "winter", "day", 48)).toBe("snow");
    expect(weatherOutside(null, "winter", "day", 33.4)).toBe("own");
    expect((["day", "dusk", "night"] as const).map((light) => weatherOutside(null, "summer", light, 48))).toEqual(["own", "fireflies", "fireflies"]);
    expect(weatherOutside(null, null, "night", 1.3)).toBe("own");
  });

  test("only what is set to it changes", () => {
    const s = (over: Partial<WorldState>) => normaliseState({ ...defaultState("mesh"), world: { ...defaultWorld("windmill"), ...over } });
    const now = () => ({ light: "night", weather: "rain" }) as const;
    expect(likeOutside(s({ light: "outside", weather: "outside" }), now).world).toMatchObject(now());
    expect(likeOutside(s({ light: "day", weather: "outside" }), now).world).toMatchObject({ light: "day", weather: "rain" });
    const plain = s({ light: "day", weather: "snow" });
    expect(likeOutside(plain, now)).toBe(plain);
    expect(likeOutside(defaultState("mesh"), now)).toEqual(defaultState("mesh"));
    expect([s({ light: "outside" }), s({ weather: "outside" }), plain, defaultState("mesh")].map(goesOutside)).toEqual([true, true, false, false]);
  });

  test("without a widget to ask there is still an answer, marked as a guess", () => {
    const { light, weather, told } = outsideNow();
    expect(["night", "dusk", "day"]).toContain(light);
    expect(WEATHERS).toContain(weather);
    expect(told).toBe(false);
  });
});

describe("asking for light and weather", () => {
  test("a description brings the world in the light and the weather it names", () => {
    const asked: Record<string, [string, object] | undefined> = {
      "a windmill in the snow": ["Windmill", { weather: "snow" }],
      "Lens, make me a lighthouse in the rain at night": ["Lighthouse", { light: "night", weather: "rain" }],
      "a foggy harbour": ["Fishing harbour", { weather: "mist" }],
      "the night train by day": ["Night train", { light: "day" }],
      // Made that way already, or without a sky to rain from.
      "a warm cosy cabin in the snow": ["Snowed-in cabin", {}],
      "a cat in the rain": ["Bookshop in the rain", {}],
      "a submarine in the snow": ["Inside the submarine", {}],
      "sunset": undefined,
    };
    for (const [text, want] of Object.entries(asked)) {
      const found = worldFor(text, cards);
      expect([text, found && [found.name, found.as ?? {}]]).toEqual([text, want ?? null]);
    }
  });

  test("the search box offers it only when no world has the words itself", () => {
    expect(findWorlds("windmill snow", cards)[0]).toMatchObject({ name: "Windmill", as: { weather: "snow" } });
    expect(findWorlds("cat in the rain", cards).every((w) => !w.as)).toBe(true);
    expect(findWorlds("submarine snow", cards)).toEqual([]);
  });

  test("words for light and weather alone change the world on show", () => {
    expect(changeOf("make it snow")).toEqual({ weather: "snow" });
    expect(changeOf("Lens, make it rain at night, please")).toEqual({ light: "night", weather: "rain" });
    expect(changeOf("a windmill in the snow")).toBeNull();
    expect(changeOf("make it darker")).toBeNull();
  });

  test("it is said the way a person would", () => {
    expect([sayAs({ weather: "snow", light: "night" }), sayAs({ light: "day" }), sayAs({}), sayAs()]).toEqual(["In the snow, at night", "By day", "", ""]);
  });
});
