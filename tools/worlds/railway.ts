/**
 * A railway line that runs across several screens (docs/plans/splat-worlds.md, "Across your screens").
 *
 * Each place on it is a world of its own. All of them have the same camera, the same sky and the same two
 * tracks, and are flat where they begin and end, so any place fits next to any other. A steam train goes
 * to the right on the near track, an express to the left on the far one.
 */
import type { WorldAct } from "../../src/studio/backdrop/engine/world-file";
import type { Kit } from "./kit";
import { act, type Paint, type Scene, Thing } from "./sculpt";
import { box, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, tipped, together, uneven, type Shape, type Vec3 } from "./shapes";
import { skyLike } from "./skies";

/** What every place on the line is made of, so that a train keeps its colours from one screen to the next. A
 *  place may give `grass`, `roof` and `bloom` other colours: no train has any of those. */
export const COLOURS = { rock: "#878AA3", grass: "#86B45C", wall: "#FFF1DC", roof: "#B0533F", wood: "#94603F", water: "#5AA6DE", light: "#FFC75E", pine: "#2E7C5C", cloth: "#D9423E", bloom: "#E684B4", metal: "#98A1B4", snow: "#F0F4FF" } as const;

/** Half of a place from end to end, its back and front edge, and where the middle of each track lies. */
export const LINE = { half: 5.8, back: -1.9, front: 1.5, steam: 0.36, express: 0 } as const;
/** How high the rails lie. */
const RAIL = 0.062;
/** The trains start and stop this far from the middle, out of sight. */
const OUT = 7.8;
const STEAM_S = 10.4;
const EXPRESS_S = 6.6;
/** Half the length of each train. */
const HALF = { steam: 1.82, express: 1.86 };

/** A wheel that rolls along x. */
const rolling = (x: number, y: number, z: number, r: number, h: number): Shape => tipped(cylinder(x, y, z, r, h, 0.006), [x, y, z], [1, 0, 0], Math.PI / 2);

const CREAM = { surface: "wall", gain: 1.06, glow: 0.36, grain: 0.03 } as const;
const CARRIAGE = { surface: "cloth", gain: 0.98, glow: 0.3, grain: 0.05 } as const;
const STEAM = { surface: "snow", gain: 0.98, glow: 0.42, grain: 0.06, soft: true } as const;
const LIVERY = { surface: "water", gain: 0.78, glow: 0.24, grain: 0.03 } as const;
const LAMPLIGHT = { surface: "light", gain: 1.05, glow: 1 } as const;

/** The dark under a train, which goes along with it. */
function shade(t: Thing, kit: Kit, half: number): Thing {
  const mat = kit.mat("shade", { surface: "rock", gain: 0.16, grain: 0, soft: true });
  for (let x = -half; x <= half; x += 0.034) for (const z of [-0.1, -0.066, -0.033, 0, 0.033, 0.066, 0.1]) t.disc({ at: [x, 0.066, z], faces: [0, 1, 0], r: 0.024, mat, light: [0.6, 0, 0, 0] });
  return t;
}

/** A lit window, dot by dot, so that its edges stay sharp. It faces +z, and (x, y) is its middle. */
export function pane(t: Thing, kit: Kit, x: number, y: number, z: number, wide: number, high: number): void {
  const tone = 0.86 + 0.2 * fract(Math.sin(x * 57.3) * 43.7);
  const [across, up] = [Math.round(wide / 0.0185), Math.round(high / 0.0185)];
  for (let i = 0; i < across; i++) for (let j = 0; j < up; j++) t.disc({ at: [x + ((i + 0.5) / across - 0.5) * wide, y + ((j + 0.5) / up - 0.5) * high, z], faces: [0, 0.1, 1], r: 0.0145, mat: kit.mat("lit"), tone: tone + (j > up / 2 ? 0.08 : 0) });
}

/** A steam engine with its tender, three coaches and a van, heading for +x. */
function steamTrain(kit: Kit): Thing {
  const t = shade(new Thing(), kit, HALF.steam);
  const [green, red, cream, dark, black, brass, iron, lit, steam] = [
    kit.mat("engine", { surface: "pine", gain: 1.15, glow: 0.24, grain: 0.05 }),
    kit.mat("carriage", CARRIAGE),
    kit.mat("cream", CREAM),
    kit.mat("dark"),
    kit.mat("black"),
    kit.mat("brass"),
    kit.mat("iron"),
    kit.mat("lit"),
    kit.mat("steam", STEAM),
  ];
  // The engine: frame, boiler with brass bands, smokebox, funnel, dome and cab.
  t.add(box(1.24, 0.135, 0, 0.5, 0.022, 0.085, 0.008), black)
    .add(pole([0.96, 0.285, 0], [1.6, 0.285, 0], 0.103), (x) => (Math.abs(fract(x / 0.2) - 0.5) < 0.09 ? brass : green))
    .add(pole([1.57, 0.285, 0], [1.72, 0.285, 0], 0.106), (x, y, z) => (x > 1.7 && flat(y - 0.285, z) < 0.03 ? brass : black))
    .add(pole([1.62, 0.36, 0], [1.62, 0.53, 0], 0.032, 0.044), (_x, y) => (y > 0.5 ? brass : black))
    .add(ellipsoid(1.32, 0.385, 0, 0.05, 0.05, 0.05), brass)
    .add(box(0.86, 0.34, 0, 0.115, 0.18, 0.12, 0.012), (x, y, _z, _nx, _ny, nz) => (Math.abs(nz) > 0.6 && y > 0.36 && y < 0.46 && Math.abs(x - 0.87) < 0.062 ? lit : green))
    .add(box(0.85, 0.53, 0, 0.145, 0.016, 0.145, 0.008), black)
    .add(box(1.76, 0.15, 0, 0.018, 0.034, 0.12, 0.006), red)
    .add(together(box(1.6, 0.15, 0.115, 0.07, 0.036, 0.02, 0.008), box(1.6, 0.15, -0.115, 0.07, 0.036, 0.02, 0.008)), iron)
    .add(sphere(1.745, 0.4, 0, 0.034), kit.mat("lamplight", LAMPLIGHT), { shadow: false });
  for (const side of [-1, 1]) {
    for (const x of [1.02, 1.2, 1.38]) t.add(rolling(x, 0.145, side * 0.1, 0.085, 0.014), (X, y) => ({ mat: flat(X - x, y - 0.145) > 0.062 ? black : red, tone: flat(X - x, y - 0.145) < 0.02 ? 0.5 : 1 }));
    t.add(rolling(1.6, 0.108, side * 0.1, 0.046, 0.014), black);
    for (let x = 1.0; x < 1.52; x += 0.02) t.disc({ at: [x, 0.13, side * 0.122], faces: [0, 0.2, side], r: 0.013, mat: kit.mat("metal") });
  }
  // The tender with its coal.
  t.add(box(0.5, 0.235, 0, 0.19, 0.105, 0.115, 0.012), (_x, y) => (y > 0.3 ? brass : green)).add(uneven(ellipsoid(0.5, 0.34, 0, 0.165, 0.055, 0.09), 0.03, 22, 3), black);
  const coach = (at: number, half: number, low: number, high: number, count: number) => {
    t.add(box(at, 0.27, 0, half, 0.145, 0.118, 0.014), (_x, y) => (y > 0.245 ? high : low));
    for (let i = 0; i < count; i++) pane(t, kit, at + ((i + 0.5) / count - 0.5) * half * 1.9, 0.332, 0.122, 0.078, 0.094);
    t.add(ellipsoid(at, 0.415, 0, half * 1.35, 0.05, 0.128), { mat: dark, tone: 1.1 });
    for (const x of [-half * 0.62, half * 0.62]) for (const side of [-1, 1]) for (const dx of [-0.055, 0.055]) t.add(rolling(at + x + dx, 0.106, side * 0.098, 0.044, 0.012), black);
  };
  coach(-0.06, 0.325, red, cream, 5);
  coach(-0.76, 0.325, red, cream, 5);
  coach(-1.44, 0.3, red, red, 2);
  for (const x of [0.29, -0.41, -1.12]) t.add(box(x, 0.16, 0, 0.045, 0.02, 0.03, 0.006), black);
  t.add(sphere(-1.755, 0.3, 0.05, 0.026), { mat: red, tone: 1.4 }, { shadow: false });
  // Steam trails behind the funnel, thicker the further it is.
  const { rnd } = kit;
  for (let k = 0; k < 15; k++) {
    // It stays below the rooms that a place may have above its tunnel.
    const r = 0.05 + 0.0072 * k;
    const [x, y, z] = [1.6 - 0.1 * k - 0.0035 * k * k, 0.6 + 0.0065 * k + 0.02 * Math.sin(k * 1.7), 0.03 * Math.sin(k * 2.3)];
    for (let i = 0; i < 18 + k * 8; i++) {
      const [a, up] = [rnd() * Math.PI * 2, rnd() * 2 - 1];
      const out: Vec3 = [Math.cos(a) * Math.sqrt(1 - up * up), up, Math.sin(a) * Math.sqrt(1 - up * up)];
      t.disc({ at: [x + out[0] * r, y + out[1] * r * 0.85, z + out[2] * r], faces: out, r: 0.03, mat: steam, tone: 0.86 + 0.16 * up, light: [0.95, up > 0 ? 0.7 : 0.35, 0, 0] });
    }
  }
  return t;
}

/** An express of four cars, heading for -x. */
function express(kit: Kit): Thing {
  const t = shade(new Thing(), kit, HALF.express);
  const [white, blue, black, iron] = [kit.mat("cream", CREAM), kit.mat("livery", LIVERY), kit.mat("black"), kit.mat("iron")];
  const hull = melted(0.08, box(0, 0.255, 0, 1.52, 0.145, 0.118, 0.045), ellipsoid(-1.5, 0.2, 0, 0.36, 0.095, 0.114), ellipsoid(1.5, 0.2, 0, 0.36, 0.095, 0.114));
  const car = 0.86;
  t.add(shape((x, y, z) => Math.max(hull.dist(x, y, z), 0.1 - y), hull.centre, hull.reach), (x, y, _z, nx, ny) => {
    const along = Math.abs(x);
    const joint = along < 1.45 && Math.abs(fract(x / car) - 0.5) > 0.482;
    if (joint) return { mat: black, tone: 1.6 };
    // The driver looks out over the nose.
    if (along > 1.47 && y > 0.255 && y < 0.36 && Math.abs(nx) > 0.35) return { mat: black, tone: 1.4 };
    if (y > 0.18 && y < 0.24 && ny < 0.7) return blue;
    if (ny > 0.75) return { mat: white, tone: 0.86 };
    return y < 0.13 ? iron : white;
  });
  for (let x = -1.36; x < 1.4; x += 0.1088) if (Math.abs(fract(x / car) - 0.5) < 0.44) pane(t, kit, x, 0.312, 0.121, 0.075, 0.075);
  for (const x of [-1.72, 1.72]) for (const z of [-0.055, 0.055]) t.add(sphere(x * 1.055, 0.18, z, 0.024), x < 0 ? kit.mat("lamplight", LAMPLIGHT) : { mat: kit.mat("carriage", CARRIAGE), tone: 1.4 }, { shadow: false });
  for (const x of [-1.42, -1.16, -0.56, -0.3, 0.3, 0.56, 1.16, 1.42]) for (const side of [-1, 1]) t.add(rolling(x, 0.1, side * 0.096, 0.04, 0.012), black);
  // Up to the wire.
  for (const x of [-0.95, 0.75]) for (let k = 0; k <= 26; k++) {
    const u = k / 26;
    t.disc({ at: [x + 0.1 * Math.sin(Math.PI * u), mix(0.4, WIRE - 0.012, u), 0], faces: [0, 0.3, 1], r: 0.011, mat: iron });
    t.disc({ at: [x, WIRE - 0.014, mix(-0.07, 0.07, u)], faces: [0, 1, 0.4], r: 0.011, mat: iron });
  }
  return t;
}

/** How high the wire hangs, and how far back its masts stand. */
const WIRE = 0.66;
const MAST = -0.2;

/** What each train does in a place besides going through, and where somebody touches the track to send it. */
export interface Line {
  /** Seconds after the steam train sets off until its engine is at `x`, and until its last coach has left there. */
  steamAt(x: number): number;
  steamGone(x: number): number;
  /** The same for the express, which comes from the right. */
  expressAt(x: number): number;
  expressGone(x: number): number;
  /** The red of the coaches, the cream they share with the express, the steam, the blue and the light of their lamps, for a place to use as well. */
  red: number;
  cream: number;
  steam: number;
  blue: number;
  light: number;
  /**
   * Lists the two things to touch that send the trains: anywhere on their tracks. What goes with a
   * train at this place comes along; `steamAt` and `expressAt` say when it is where.
   */
  calls(steam: WorldAct[], express: WorldAct[]): void;
}

/**
 * Lays the line through a scene: its camera and sky, the bed with both tracks where `bed` says so, masts
 * and wires at `masts`, and the two trains.
 */
export function railway(scene: Scene, kit: Kit, o: { bed?: (x: number) => boolean; masts?: number[]; wires?: (x: number) => boolean } = {}): Line {
  scene.view = { yaw: 0, pitch: 0.3, distance: 17, target: [0, 0.32, 0] };
  scene.shows = { below: 1.3, above: 1.9 };
  scene.turn = 0.16;
  scene.key = [0.4, 0.56, 0.62];
  scene.light = "dusk";
  scene.lampColour = "#FFCB7D";
  scene.sky = skyLike("look-dune-dusk", {
    stops: ["#221B45", "#4A2F6B", "#A2507F", "#2E2C66", "#E58C7A", "#FFDDA8"],
    params: { a: 4, b: 0.35, c: 0.5, d: 0.35 },
    handles: [{ x: 0.6, y: 0.2 }, { x: 0.5, y: 0.5 }],
    loop: 40,
  });
  const [stone, wood, rail, iron] = [kit.mat("ballast", { surface: "rock", gain: 0.92, grain: 0.34 }), kit.mat("dark"), kit.mat("metal", { gain: 1.2, glow: 0.12 }), kit.mat("iron")];
  const bed = o.bed ?? (() => true);
  const middle = (LINE.steam + LINE.express) / 2;
  scene.add(
    shape((x, y, z) => Math.max(Math.abs(x) - LINE.half, (Math.abs(z - middle) - 0.37 + (y > 0 ? y * 0.9 : 0)) * 0.75, y - 0.045, -0.06 - y), [0, 0, middle], LINE.half + 0.5),
    (x, y, z) => {
      if (!bed(x)) return null;
      const across = Math.min(Math.abs(z - LINE.steam), Math.abs(z - LINE.express));
      return y > 0.02 && across < 0.135 && fract(x / 0.14) < 0.44 ? { mat: wood, tone: 0.95 } : stone;
    }
  );
  for (const track of [LINE.steam, LINE.express])
    for (const side of [-0.078, 0.078]) for (let x = -LINE.half; x <= LINE.half; x += 0.021) scene.disc({ at: [x, RAIL, track + side], faces: [0, 1, 0.35], r: 0.0145, mat: rail });
  // Only the express needs a wire. Its masts stand behind it and throw no shadow, so that they stay thin.
  for (const x of o.masts ?? [-5.2, -3.4, -1.6, 0.2, 2.0, 3.8, 5.6]) {
    scene.add(pole([x, -0.03, MAST], [x, WIRE + 0.13, MAST], 0.021, 0.015), iron, { shadow: false });
    for (let k = 0; k <= 12; k++) scene.disc({ at: [x, WIRE + 0.09 - 0.05 * (k / 12) ** 2, mix(MAST, LINE.express, k / 12)], faces: [0, 0.4, 1], r: 0.012, mat: iron });
  }
  for (let x = -LINE.half; x <= LINE.half; x += 0.0145) if (o.wires?.(x) ?? true) scene.disc({ at: [x, WIRE, LINE.express], faces: [0, 0.3, 1], r: 0.0095, mat: iron });

  const [puffing, fast] = [scene.part({ away: true }), scene.part({ away: true })];
  scene.put(steamTrain(kit), [0, 0, LINE.steam], { part: puffing });
  scene.put(express(kit), [0, 0, LINE.express], { part: fast });
  const pace = { steam: (2 * OUT) / STEAM_S, express: (2 * OUT) / EXPRESS_S };
  return {
    steamAt: (x) => (x + OUT - HALF.steam) / pace.steam,
    steamGone: (x) => (x + OUT + HALF.steam) / pace.steam,
    expressAt: (x) => (OUT - HALF.express - x) / pace.express,
    expressGone: (x) => (OUT + HALF.express - x) / pace.express,
    red: kit.mat("carriage", CARRIAGE),
    cream: kit.mat("cream", CREAM),
    steam: kit.mat("steam", STEAM),
    blue: kit.mat("livery", LIVERY),
    light: kit.mat("lamplight", LAMPLIGHT),
    calls(steam, back) {
      const spot = (name: string, z: number, pass: WorldAct, acts: WorldAct[]) => scene.spot(name, [[-LINE.half, 0.16, z], [LINE.half, 0.16, z]], 0.32, pass, ...acts.map(act.late));
      spot("Send the steam train through", LINE.steam, act.pass(puffing, STEAM_S, [OUT, 0, 0]), steam);
      spot("Send the express back", LINE.express, act.pass(fast, EXPRESS_S, [-OUT, 0, 0]), back);
    },
  };
}

export interface LandOptions {
  /** How high the land is. */
  hill?: (x: number, z: number) => number;
  /** How far down its front goes. At both ends of a place that is half a unit, so that it fits the next one. */
  deep?: (x: number) => number;
  /** What is taken out of it: below 0 there is nothing. */
  cut?: (x: number, y: number, z: number) => number;
  /** `up` is 1 where it faces the sky, `below` how far a point lies under the top. */
  paint: (x: number, y: number, z: number, up: number, below: number) => Paint | null;
}

/** The land of a place: a long block, open at the front. Gives back how high it is. */
export function land(scene: Scene, { hill = () => 0, deep = () => 0.5, cut = () => 9, paint }: LandOptions): (x: number, z: number) => number {
  const { half, back, front } = LINE;
  const middle = (back + front) / 2;
  scene.add(
    shape(
      (x, y, z) => Math.max(Math.abs(x) - half, (Math.abs(z - middle) - (front - back) / 2), (y - hill(x, z)) * 0.55, (-deep(x) - 0.08 * noise(x * 1.6, 0, z * 1.6) - y) * 0.8, -cut(x, y, z)),
      [0, 0, middle],
      half + 2
    ),
    (x, y, z, _nx, up) => paint(x, y, z, up, hill(x, z) - y)
  );
  return hill;
}
