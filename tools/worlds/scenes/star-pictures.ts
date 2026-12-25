import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { dogOf, shadeOn } from "../animals";
import { Drawing, inPixels, looped, PIXEL } from "../drawing";
import { burstOf, HEART, person, pictures, streak, tent } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { capsule, cylinder, flat, noise, pole, shape, sphere, tipped, together, unit, type Vec3 } from "../shapes";
import { skyLike } from "../skies";

type Point = [number, number];
/** How far behind the hill the star pictures hang. */
const SKY = -0.95;

export function starPictures(): Scene {
  const scene = new Scene("star-pictures", "Star pictures", { rock: "#4B4C78", grass: "#3F7A74", wall: "#E4E9FF", roof: "#EC7A5C", wood: "#8A6552", water: "#6EA2FF", light: "#FFF1BE", pine: "#26407F", cloth: "#F4A34E", bloom: "#F7B4CB", metal: "#A9BEF2", snow: "#FFFFFF" });
  scene.about = "The stars over this hill join up into animals: a hound runs to your pointer, and a hare runs from the hound.";
  scene.words = "constellation stars night sky zodiac great bear plough big dipper orion hunter swan cygnus whale scorpion moon phases telescope camping tent children dog astronomy";
  scene.view = { yaw: 0, pitch: 0.2, distance: 17, target: [0, 0.98, 0] };
  scene.turn = 0.14;
  scene.light = "night";
  scene.key = [-0.55, 0.7, 0.55];
  scene.lampColour = "#FFC27A";
  scene.sky = skyLike("pack-solarized-matte", { stops: ["#0A0E2C", "#121A4C", "#26347E", "#5460B4"], loop: 60 });
  const kit = new Kit(scene, 18000);

  // What the sky is drawn with: a veil in each picture, its outline, threads from star to star, and three kinds of stars.
  const [veil, edge2, thread] = [kit.mat("veil", { surface: "pine", gain: 0.8, glow: 0.5, grain: 0, soft: true }), kit.mat("outline", { surface: "water", gain: 0.9, glow: 0.92, grain: 0, soft: true }), kit.mat("thread", { surface: "metal", gain: 1.05, glow: 0.95, grain: 0, soft: true })];
  const star = kit.mat("star", { surface: "snow", gain: 1.02, glow: 1, grain: 0, soft: true });
  const gold = kit.mat("gold star", { surface: "light", gain: 1, glow: 1, grain: 0, soft: true });
  const ember = kit.mat("red star", { surface: "cloth", gain: 0.95, glow: 1, grain: 0, soft: true });
  const night = kit.mat("water at night", { surface: "pine", gain: 0.9, glow: 0.8, grain: 0 });
  const light: [number, number, number, number] = [1, 1, 0, 0];

  // ── the hill, with the children who look up ──
  const hill = (x: number, z: number) => 0.3 * Math.exp(-(x * x) / 2.6 - ((z + 0.1) * (z + 0.1)) / 0.9);
  const grass = kit.mat("grass", { gain: 0.9 });
  const { ground, edge } = kit.island({ r: 1.5, long: 1.85, seed: 8, uneven: 0.5, deep: 0.8, hill, paint: (x, z) => ({ mat: grass, tone: 0.98 + 0.12 * noise(x * 1.7, 2, z * 1.7) }) });
  const POND: Vec3 = [-1.86, ground(-1.86, 0.5) + 0.012, 0.5];
  const wet = (x: number, z: number) => flat((x - POND[0]) / 0.5, (z - POND[2]) / 0.34) + 0.08 * noise(x * 4, 1, z * 4);
  kit.tufts(380, [2.7, 1.45], ground, (x, z) => edge(x, z) < 1.4 && flat((x - 0.05) / 0.86, (z - 0.46) / 0.42) > 1 && flat(x - 1.45, z) > 0.55 && wet(x, z) > 1.12, { mat: kit.mat("tuft", { surface: "grass", gain: 1.35 }), flowers: ["bloom"], often: 0.14, tall: 0.9 });
  scene.add(shape((x, y, z) => Math.max((wet(x, z) - 1) * 0.3, Math.abs(y - POND[1]) - 0.02), POND, 0.6), (x, _y, z) => ({ mat: wet(x, z) > 0.86 ? grass : night, tone: wet(x, z) > 0.86 ? 0.7 : 1 }));
  for (let i = 0; i < 16; i++) { const [a, r] = [i * 2.4, 0.72 * Math.sqrt(shadeOf(i, 7))]; scene.disc({ at: [POND[0] + 0.5 * r * Math.cos(a), POND[1] + 0.03, POND[2] + 0.34 * r * Math.sin(a)], faces: [0, 1, 0.4], r: 0.0125, mat: star, moves: DISC.twinkle, start: i / 16, light }); }
  for (let i = 0; i < 30; i++) scene.disc({ at: [kit.between(-2.3, 2.3), kit.between(0.25, 0.85), kit.between(-0.6, 1.1)], faces: [0, 0, 1], r: 0.0135, mat: gold, moves: DISC.firefly, start: i / 30, light });
  for (const [x, z, r] of [[2.3, -0.3, 0.24], [2.05, -0.62, 0.3], [-2.4, -0.42, 0.2]]) scene.put(kit.bush(r, "grass", { dots: "bloom", dotCount: 9 }), [x, ground(x, z), z]);
  const on = (x: number, z: number, up = 0): Vec3 => [x, ground(x, z) + up, z];

  const check = kit.mat("canvas", { surface: "wall", gain: 0.95, glow: 0.2 });
  const TENT = on(1.5, -0.12);
  scene.put(tent(kit, 0.44, 0.4, 0.62, "roof", { stripe: check }), TENT, { yaw: -0.5 });
  scene.lamp([TENT[0] - 0.12, TENT[1] + 0.26, TENT[2] + 0.22], { reach: 1.15, power: 1.1, group: 0, halo: 0.3 });
  scene.put(new Thing().add(cylinder(0, 0.07, 0, 0.05, 0.05, 0.01), kit.mat("lit")).add(together(cylinder(0, 0.01, 0, 0.06, 0.014), cylinder(0, 0.135, 0, 0.055, 0.014)), kit.mat("iron")), on(1.2, 0.24));

  const shawl = kit.mat("blanket", { surface: "cloth", gain: 0.92, glow: 0.2 });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - 0.02) - 0.62, Math.abs(z - 0.46) - 0.29, Math.abs(y - ground(x, z) - 0.02) - 0.02) * 0.8, [0.02, 0.3, 0.46], 0.8), (x, _y, z) => ((Math.floor((x + 9) / 0.12) + Math.floor((z + 9) / 0.12)) % 2 ? shawl : check));
  const hair = kit.mat("hair", { surface: "wood", gain: 0.7, glow: 0.15 });
  // Two sit on a blanket with a thermos flask, and one of them points.
  scene.put(person(kit, { coat: "bloom", legs: "dark", hat: "hood", hatMat: "bloom", sits: true }), on(-0.24, 0.42, 0.03), { yaw: 0.62, size: 1.3 });
  const P = on(0.26, 0.4, 0.03);
  scene.put(person(kit, { coat: "roof", legs: "dark", hat: "cap", hatMat: hair, sits: true }), P, { yaw: -0.55, size: 1.3 });
  const ARM: Vec3 = [P[0] + 0.08, P[1] + 0.21, P[2] + 0.05];
  const points = scene.part({ pivot: ARM, axis: [0, 0, 1], swing: 0.12, beats: 3 });
  scene.put(new Thing().add(capsule([0, 0, 0], [0.07, 0.2, 0], 0.031), kit.mat("roof")).add(sphere(0.078, 0.23, 0, 0.031), kit.mat("sand")), ARM, { part: points });
  scene.put(new Thing().add(cylinder(0, 0.09, 0, 0.04, 0.09, 0.01), kit.mat("water")).add(cylinder(0, 0.2, 0, 0.033, 0.03, 0.008), check), on(0.02, 0.36, 0.03));

  // One stands at the telescope, which turns on its three legs.
  const EYE: Vec3 = [-1.05, ground(-1.05, 0.2) + 0.5, 0.2];
  scene.add(together(...[0.3, 2.4, 4.5].map((a) => pole([EYE[0] + 0.24 * Math.cos(a), EYE[1] - 0.52, EYE[2] + 0.17 * Math.sin(a)], [EYE[0], EYE[1] - 0.02, EYE[2]], 0.019))), kit.mat("wood"));
  const brass = kit.mat("brass");
  const tube = scene.part({ pivot: EYE, axis: [0, 0, 1] });
  scene.put(new Thing().add(tipped(cylinder(0, 0.08, 0, 0.062, 0.24, 0.01), [0, 0, 0], [0, 0, 1], 0.72), check).add(together(tipped(cylinder(0, 0.32, 0, 0.074, 0.03, 0.008), [0, 0, 0], [0, 0, 1], 0.72), tipped(cylinder(0, -0.2, 0, 0.036, 0.06, 0.006), [0, 0, 0], [0, 0, 1], 0.72)), brass), EYE, { part: tube });
  const looks = scene.part({ pivot: on(-0.74, 0.24) });
  scene.put(person(kit, { coat: "water", legs: "dark", hat: "hood", hatMat: "roof" }), on(-0.74, 0.24), { yaw: -1.35, size: 1.2, part: looks });

  // A dog who would like to catch one.
  const D = on(0.86, 0.5);
  const dog = dogOf(kit, { coat: kit.mat("dog", { surface: "cloth", gain: 1, glow: 0.42 }), marks: check, pattern: "bib", ears: "down", tail: "curl", legs: 0.12, long: 0.86, collar: "roof" });
  const DOG = 0.95;
  const jumps = scene.part({ pivot: D });
  scene.put(dog.body, D, { yaw: -0.5, size: DOG, part: jumps });
  const neck: Vec3 = [D[0] + Math.sin(-0.5) * dog.neck[2] * DOG, D[1] + dog.neck[1] * DOG, D[2] + Math.cos(-0.5) * dog.neck[2] * DOG];
  const nose = scene.part({ pivot: neck, axis: [0, 1, 0], watch: { front: [Math.sin(-0.5), 0, Math.cos(-0.5)], most: 1 } });
  scene.put(dog.head, neck, { yaw: -0.5, size: DOG, part: nose });
  scene.put(shadeOn(kit, 0.2, 0.12), D);

  // ── the star pictures ──
  type Star = [x: number, y: number, size: 1 | 2 | 3, mat?: number];
  /** A star picture, in pixels: a body with a veil in it, more lines, stars, and which of them are joined. */
  const figure = (o: { body?: Point[]; more?: Point[][]; dots?: Star[]; stars: Star[]; joined: [number, number][] }): Drawing => {
    const d = new Drawing();
    for (const shape of o.body ? [o.body] : []) {
      const line = looped(inPixels(shape));
      d.area(line, veil).line([...line, line[0]], edge2, 1.2);
    }
    for (const stroke of o.more ?? []) d.curve(inPixels(stroke), edge2, 1.2);
    for (const [a, b] of o.joined) {
      const [p, q] = [o.stars[a], o.stars[b]];
      const l = flat(q[0] - p[0], q[1] - p[1]);
      const cut = (s: Star, t: Star): Point => [s[0] + ((t[0] - s[0]) / l) * (s[2] + 2), s[1] + ((t[1] - s[1]) / l) * (s[2] + 2)];
      if (l > p[2] + q[2] + 4) d.line(inPixels([cut(p, q), cut(q, p)]), thread, 1);
    }
    for (const [x, y, size, mat = star] of o.stars) {
      const at = inPixels([[Math.round(x), Math.round(y)]])[0];
      const reach = size + (size > 1 ? 1 : 0);
      for (let k = -reach; k <= reach; k++) d.dot(at[0] + k * PIXEL, at[1], mat).dot(at[0], at[1] + k * PIXEL, mat);
      if (size > 1) for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) d.dot(at[0] + a * PIXEL, at[1] + b * PIXEL, mat);
      if (size > 2) for (const [a, b] of [[-2, -1], [-2, 1], [2, -1], [2, 1], [-1, -2], [1, -2], [-1, 2], [1, 2]]) d.dot(at[0] + a * PIXEL, at[1] + b * PIXEL, mat);
    }
    return d;
  };
  const hang = (d: Drawing, at: Vec3, part: number, both = false) => d.put(scene, at, { part, light, both });

  // The Great Bear walks on two pairs of legs.
  const B: Vec3 = [-1.72, 2.2, SKY];
  const bear = scene.part({ pivot: B, axis: [0, 0, 1], swing: 0.012, beats: 1 });
  hang(figure({
    body: [[-54, 2], [-49, 10], [-40, 15], [-28, 17], [-14, 21], [2, 23], [18, 23], [29, 18], [35, 8], [34, -4], [24, -9], [6, -8], [-12, -8], [-26, -5], [-38, -4], [-48, -5]],
    more: [[[-41, 15], [-42, 22], [-35, 21], [-34, 16]], [[33, 14], [44, 15], [55, 19], [67, 27]], [[34, 9], [45, 10], [57, 15], [67, 27]]],
    stars: [[8, 19, 2], [28, 17, 3], [27, -3, 2], [7, -4, 2], [42, 13, 2], [54, 17, 3], [66, 26, 2], [-20, 9, 1], [-51, 2, 2], [-38, 8, 1]],
    joined: [[0, 1], [1, 2], [2, 3], [3, 0], [1, 4], [4, 5], [5, 6], [0, 7], [7, 9], [9, 8], [3, 7]],
  }), B, bear);
  const leg = (hip: Point, bend: number) => {
    const at: Vec3 = [B[0] + hip[0] * PIXEL, B[1] + hip[1] * PIXEL, SKY + 0.01];
    const part = scene.part({ pivot: at, axis: [0, 0, 1], swing: 0.03, beats: 2, start: bend });
    hang(figure({ body: [[-7, 2], [7, 2], [6, -8], [5, -17], [6, -22], [-7, -22], [-5, -12]], stars: [[-1, -20, 2], [0, -4, 1]], joined: [[0, 1]] }), at, part);
    return part;
  };
  const legs = [leg([-20, -6], 0), leg([25, -8], 2)];

  // The hunter, with a belt of three stars, a bow and a club.
  const O: Vec3 = [1.86, 1.84, SKY];
  const hunter = scene.part({ pivot: O, axis: [0, 0, 1], swing: 0.014, beats: 1, start: 1 });
  hang(figure({
    body: [[-13, 21], [-5, 25], [5, 25], [13, 21], [11, 8], [10, -2], [15, -18], [19, -34], [10, -35], [5, -20], [0, -9], [-5, -20], [-10, -35], [-19, -34], [-15, -18], [-10, -2], [-11, 8]],
    more: [[[-5, 26], [-7, 33], [0, 38], [7, 33], [5, 26]], [[12, 21], [24, 19], [36, 20]], [[36, 42], [46, 30], [47, 14], [38, -2]], [[36, 42], [37, 20], [38, -2]]],
    stars: [[-12, 21, 3, ember], [12, 21, 2], [-6, -2, 2], [0, 0, 2], [6, 2, 2], [-14, -33, 2], [14, -33, 3], [0, 32, 1], [36, 42, 1], [46, 28, 1], [46, 12, 1], [38, -2, 1], [0, -10, 1], [1, -15, 1]],
    joined: [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [0, 7], [1, 7], [1, 9], [8, 9], [9, 10], [10, 11]],
  }), O, hunter);
  const SHOULDER: Vec3 = [O[0] - 13 * PIXEL, O[1] + 21 * PIXEL, SKY + 0.01];
  const club = scene.part({ pivot: SHOULDER, axis: [0, 0, 1], swing: 0.05, beats: 2 });
  hang(figure({ body: [[-14, 27], [-9, 27], [2, 42], [4, 51], [-3, 52], [-8, 43]], more: [[[0, 0], [-10, 11], [-13, 26]]], stars: [[-11, 12, 1], [-11, 27, 1], [1, 49, 2]], joined: [[1, 2], [0, 1]] }), SHOULDER, club);

  // The swan beats its wings and flies off over the hill.
  const S: Vec3 = [0.02, 2.36, SKY - 0.05];
  const swan = scene.part({ pivot: S, axis: [1, 0, 0], swing: 0.24, beats: 5 });
  hang(figure({
    body: [[-8, 4], [-14, 16], [-24, 34], [-12, 30], [2, 17], [8, 5], [20, 3], [30, 6], [36, 11], [40, 10], [44, 7], [38, 5], [32, 1], [20, -2], [8, -4], [2, -16], [-10, -28], [-22, -32], [-13, -15], [-8, -4], [-20, -5], [-27, -4], [-23, 0], [-27, 4], [-20, 5]],
    stars: [[-22, 0, 3], [0, 0, 2], [20, 1, 1], [38, 8, 2, gold], [-9, 16, 2], [-20, 31, 1], [-8, -15, 2], [-18, -29, 1]],
    joined: [[0, 1], [1, 2], [2, 3], [1, 4], [4, 5], [1, 6], [6, 7]],
  }), S, swan, true);

  // The scorpion holds its tail over its back.
  const X: Vec3 = [2.72, 0.86, SKY];
  const scorpion = scene.part({ pivot: X, axis: [0, 0, 1], swing: 0.03, beats: 2 });
  hang(figure({
    body: [[-18, 5], [-8, 8], [6, 7], [13, 1], [8, -5], [-6, -7], [-17, -5]],
    more: [[[-16, 4], [-26, 9], [-33, 4], [-27, 3]], [[-16, -4], [-26, -9], [-33, -4], [-27, -3]], [[-8, -7], [-11, -14]], [[-1, -7], [-1, -15]], [[6, -6], [9, -13]]],
    stars: [[-18, 6, 1], [-19, 0, 2], [-18, -5, 1], [-5, 1, 3, ember], [8, 0, 1]],
    joined: [[0, 3], [1, 3], [2, 3], [3, 4]],
  }), X, scorpion);
  const TAIL: Vec3 = [X[0] + 11 * PIXEL, X[1], SKY + 0.01];
  const tail = scene.part({ pivot: TAIL, axis: [0, 0, 1], swing: 0.06, beats: 3 });
  hang(figure({ more: [[[0, 4], [12, 6], [20, 16], [18, 28], [8, 32], [2, 27]], [[0, -4], [16, -1], [27, 14], [25, 32], [10, 39], [2, 27]]], stars: [[8, 0, 1], [18, 6, 2], [24, 17, 1], [22, 29, 2], [11, 35, 1], [2, 27, 2]], joined: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]] }), TAIL, tail);

  // The whale stays where it is until a touch sends it behind the hill, to the other side and back.
  const W: Vec3 = [-2.62, 0.56, SKY - 0.25];
  const whale = scene.follower({ home: W, front: [1, 0, 0], from: [W[0], W[1], W[2]], to: [2.3, W[1] + 0.02, W[2]], speed: 1.15, shy: { near: 0.05 } });
  hang(figure({
    body: [[40, 0], [38, 10], [26, 17], [8, 17], [-10, 11], [-26, 9], [-34, 14], [-45, 22], [-43, 12], [-50, 6], [-38, 5], [-28, 0], [-14, -7], [6, -13], [26, -11]],
    more: [[[38, -2], [28, -3], [20, -6]], [[8, -12], [2, -20], [-4, -14]], [[24, 18], [24, 25], [18, 30]], [[24, 25], [30, 30]]],
    stars: [[30, 5, 2, gold], [14, 14, 1], [-8, 8, 2], [-28, 6, 1], [-44, 19, 2], [-46, 7, 1], [8, -10, 2], [38, 0, 1]],
    joined: [[7, 0], [0, 1], [1, 2], [2, 3], [3, 4], [3, 5], [2, 6], [6, 0]],
  }), W, scene.part({ pivot: W, axis: [0, 0, 1], swing: 0.06, move: [0, 0.05, 0], beats: 2, with: { who: whale, pace: 4 } }), true);

  // A hound runs to your pointer, and a hare runs from the hound.
  const run = { axis: [0, 0, 1] as Vec3, swing: 0.12, move: [0, 0.035, 0] as Vec3, beats: 0 };
  const H: Vec3 = [-0.85, 1.32, SKY + 0.12];
  const hound = scene.follower({ home: H, front: [1, 0, 0], from: [-3, 1.02, H[2]], to: [3, 1.62, H[2]], speed: 1.5, strolls: 45 });
  hang(figure({
    body: [[-25, 3], [-23, 9], [-8, 9], [7, 10], [13, 17], [18, 21], [23, 18], [31, 14], [31, 10], [21, 9], [18, 2], [12, -4], [0, -2], [-12, -1], [-21, -3]],
    more: [[[13, -2], [21, -9], [28, -9]], [[9, -4], [12, -13], [18, -16]], [[-19, -1], [-26, -8], [-33, -7]], [[-14, -1], [-18, -11], [-25, -14]], [[-24, 7], [-33, 11], [-38, 19]], [[17, 21], [12, 24], [10, 18]]],
    stars: [[18, 15, 3], [30, 12, 1], [10, 4, 2], [-8, 4, 1], [-21, 4, 2], [27, -9, 1], [17, -15, 2], [-32, -7, 1], [-24, -13, 2], [-37, 18, 1]],
    joined: [[1, 0], [0, 2], [2, 3], [3, 4], [2, 5], [2, 6], [4, 7], [4, 8], [4, 9]],
  }), H, scene.part({ ...run, pivot: H, with: { who: hound, pace: 11 } }), true);
  const R: Vec3 = [0.82, 1.24, SKY + 0.14];
  const hare = scene.follower({ home: R, front: [1, 0, 0], from: [-3, 1.02, R[2]], to: [3, 1.62, R[2]], speed: 2.1, shy: { near: 0.95, of: hound } });
  hang(figure({
    body: [[-15, 0], [-14, 8], [-4, 12], [6, 9], [11, 12], [17, 11], [20, 7], [16, 3], [10, 1], [5, -4], [-6, -4]],
    more: [[[12, 12], [5, 20], [-2, 23], [3, 15], [10, 12]], [[8, -1], [17, -5], [21, -4]], [[-9, -4], [-16, -9], [-23, -9]], [[-15, 5], [-19, 8], [-15, 9]]],
    stars: [[17, 8, 1], [9, 5, 2], [-9, 5, 2, gold], [20, -4, 1], [-22, -9, 1], [0, 22, 1]],
    joined: [[0, 1], [1, 2], [1, 3], [2, 4], [1, 5]],
  }), R, scene.part({ ...run, swing: 0.2, move: [0, 0.06, 0], pivot: R, with: { who: hare, pace: 13 } }), true);

  // The Moon is a ball with a light and a dark half, so it turns through its phases.
  const MOON: Vec3 = [3.02, 2.4, SKY - 0.35];
  const moon = scene.part({ pivot: MOON, axis: [0, 1, 0] });
  const [bright, dim] = [kit.mat("moon", { surface: "light", gain: 1, glow: 0.96, grain: 0.03, soft: true }), kit.mat("moon's night", { surface: "pine", gain: 0.95, glow: 0.95, grain: 0, soft: true })];
  scene.put(new Thing().add(sphere(0, 0, 0, 0.3), (x, y, z) => {
    if (x * 0.5 + z * 0.87 < 0) return dim;
    const crater = [[0.12, 0.1, 0.07], [-0.02, -0.12, 0.09], [0.2, -0.1, 0.045], [-0.08, 0.13, 0.04]].some(([a, b, r]) => flat(x - a, y - b) < r);
    return crater ? thread : bright;
  }, { shadow: false }), MOON, { part: moon });

  // Stars that belong to nobody.
  for (let i = 0; i < 150; i++) {
    const at: Vec3 = [-3.35 + 6.7 * shadeOf(i, 1), 0.2 + 2.75 * shadeOf(i, 2), SKY - 0.7];
    scene.disc({ at, faces: [0, 0, 1], r: i % 9 ? 0.0115 : 0.019, mat: i % 5 ? thread : gold, moves: DISC.twinkle, start: shadeOf(i, 3), light });
  }

  const falls = [[[0.4, 3.0], [-2.2, 1.9]], [[2.6, 2.95], [0.2, 1.75]], [[3.3, 2.2], [1.2, 1.3]]].map(([a, b], k) => streak(scene, [a[0], a[1], SKY - 0.2 + k * 0.02], [b[0], b[1], SKY - 0.2 + k * 0.02], [star, gold], { seconds: 2, count: 90, r: 0.04 }));
  const puff = burstOf(scene, { speed: 0.5, gravity: -0.15, seconds: 2, whole: true }, pictures(HEART, { x: kit.mat("roof") }, [{ at: [D[0] - 0.1, D[1] + 0.6, D[2]], way: unit([-0.1, 1, 0]), start: 0 }], 0.024));

  // ── what a touch does ──
  const walk = { move: [-0.62, 0, 0] as Vec3 };
  scene.spot("Ask the camp dog to jump", [D[0] - 0.05, D[1] + 0.22, D[2]], 0.22, act.hop(jumps, 0.7, 0.3), act.hop(nose, 0.7, 0.3), act.burst(puff, 0.5));
  scene.spot("Point the telescope left or right", EYE, 0.2, act.flip(tube, 1.4, { turn: -1.44 }), act.hop(looks, 0.5, 0.05));
  scene.spot("Switch the light in the tent", [TENT[0], TENT[1] + 0.26, TENT[2] + 0.1], 0.38, act.lamps(0));
  scene.spot("Send shooting stars over the hill", on(0.02, 0.42, 0.2), 0.42, act.swing(points, 1.2, { turn: 0.5 }), act.burst(falls[0], 0.2), act.burst(falls[1], 0.8), act.burst(falls[2], 1.3));
  scene.spot("Let the star hound leap", { who: hound, at: [H[0], H[1] + 0.05, H[2]] }, 0.36, act.hop({ who: hound }, 0.8, 0.34), act.spin({ who: hound }, 0.8, 1));
  scene.spot("Let the star hare hop", { who: hare, at: [R[0], R[1] + 0.05, R[2]] }, 0.27, act.hop({ who: hare }, 0.4, 0.18), act.hop({ who: hare }, 0.4, 0.18, { after: 0.42 }), act.hop({ who: hare }, 0.5, 0.32, { after: 0.84 }));
  scene.spot("Show the Moon's next phase", MOON, 0.32, act.flip(moon, 0.9, { turn: (Math.PI * 2) / 8, steps: 7 }));
  scene.spot("Let the scorpion strike", [X[0] + 0.1, X[1] + 0.12, X[2]], 0.46, act.swing(tail, 1.6, { turn: 0.9 }), act.go(scorpion, 1.4, { move: [-0.16, 0, 0] }), act.go(tail, 1.4, { move: [-0.16, 0, 0] }));
  scene.spot("Let the swan cross the hill", [S[0], S[1], S[2]], 0.46, act.go(swan, 6, { move: [1.2, -0.5, 0] }), act.swing(swan, 5, { turn: 0.9 }));
  scene.spot("Let the hunter swing his club", [O[0], O[1] + 0.1, O[2]], 0.56, act.swing(club, 2, { turn: 1.1 }), act.swing(hunter, 1.6, { turn: 0.05 }));
  scene.spot("Walk the Great Bear", [B[0], B[1], B[2]], 0.72, act.go(bear, 4.4, walk), act.hop(bear, 1.1, 0.03), act.hop(bear, 1.1, 0.03, { after: 2.8 }), ...legs.flatMap((l, k) => [act.go(l, 4.4, walk), act.swing(l, 2.6, { turn: k ? -0.5 : 0.5 }), act.swing(l, 2.6, { turn: k ? 0.5 : -0.5, after: 2.7 })]));
  scene.spot("Send the whale behind the hill", { who: whale, at: [W[0], W[1] + 0.05, W[2]] }, 0.6, act.send(whale, [2.2, W[1], W[2]], 5));
  return scene;
}
