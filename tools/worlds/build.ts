/**
 * Builds the worlds that come with Backdrop Lab (docs/plans/splat-worlds.md):
 *
 *   bun tools/worlds/build.ts [id…]       public/worlds/<id>.lensworld, all of them without an id
 *   node tools/worlds/pictures.mjs [id…]  then their small pictures for the Lab's tiles
 *   bun tools/worlds/build.ts --index     only public/worlds/index.json, what the Lab searches
 *
 * A world takes several seconds, so a few are built at the same time.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync } from "node:zlib";
import { readWorld, WORLD_LIMITS, writeWorld } from "../../src/studio/backdrop/engine/world-file";
import type { WorldCard } from "../../src/studio/backdrop/ui/world-search";
import { SCENES } from "./scenes";
import { type Scene, sculpt } from "./sculpt";

/** How far every world may be turned each way, in radians: about 34 degrees. */
const TURN = 0.6;
const here = fileURLToPath(import.meta.url);
const out = join(dirname(here), "../../public/worlds");

/** What a scene has more of than Lens draws. Known at once, so nobody waits for discs that can't be used. */
function tooMany(scene: Scene): string[] {
  // Only a lamp with a halo is drawn. The light of the others is already on the discs.
  const has = { materials: scene.materials.length, parts: scene.parts.length, followers: scene.followers.length, lamps: scene.lamps.filter((l) => l.halo > 0).length, bursts: scene.bursts.length, spots: scene.spots.length };
  const over = (Object.keys(has) as (keyof typeof has)[]).filter((k) => has[k] > WORLD_LIMITS[k]).map((k) => `${has[k]} ${k} (at most ${WORLD_LIMITS[k]})`);
  const busy = scene.spots.filter((s) => s.acts.length > WORLD_LIMITS.acts).map((s) => `${s.acts.length} acts in "${s.name}" (at most ${WORLD_LIMITS.acts})`);
  if (scene.materials.length > WORLD_LIMITS.materials) over.push(`its materials are ${scene.materials.map((m) => m.name).join(", ")}`);
  return [...over, ...busy];
}

function build(id: string): void {
  const started = Date.now();
  const { scene: make, cell } = SCENES[id];
  const scene = make();
  const over = tooMany(scene);
  if (over.length) throw new Error(`${id} has too many: ${over.join("; ")}.`);
  const { world, facts } = sculpt(scene, { cell, turn: TURN });
  const file = new Uint8Array(writeWorld(world));
  readWorld(file.buffer); // the same checks Lens makes
  writeFileSync(join(out, `${id}.lensworld`), file);
  const packed = Math.round(brotliCompressSync(file).length / 1024);
  console.log(`${id}: ${facts.discs} discs, ${world.header.still} of them still, ${Math.round(file.length / 1024)} KB (${packed} KB packed), ${Math.round((Date.now() - started) / 1000)} s`);
}

/** What each light is called when somebody looks for it. */
const LIGHT_WORDS = { night: "night", dusk: "dusk evening sunset", day: "day daytime sunny" };

/** Writes what is known about every world without opening its file, one world to a line. */
function writeIndex(): void {
  const lines = Object.keys(SCENES)
    .sort()
    .map((id) => {
      const { about, words, light, spots } = SCENES[id].scene();
      const card: WorldCard = { about, words: `${words} ${LIGHT_WORDS[light]}`, touches: spots.map((s) => s.name) };
      return `${JSON.stringify(id)}: ${JSON.stringify(card)}`;
    });
  writeFileSync(join(out, "index.json"), `{\n${lines.join(",\n")}\n}\n`);
}

const [first, ...rest] = process.argv.slice(2);
if (first === "--one") {
  build(rest[0]);
} else if (first === "--index") {
  writeIndex();
} else {
  const wanted = first ? [first, ...rest] : Object.keys(SCENES);
  const unknown = wanted.filter((id) => !SCENES[id]);
  if (unknown.length) throw new Error(`No scene called ${unknown.join(", ")}. There are: ${Object.keys(SCENES).join(", ")}.`);
  mkdirSync(out, { recursive: true });
  const next = async (): Promise<void> => {
    const id = wanted.shift();
    if (!id) return;
    const one = Bun.spawn([process.execPath, here, "--one", id], { stdout: "inherit", stderr: "inherit" });
    if (await one.exited) throw new Error(`${id} couldn't be built.`);
    return next();
  };
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, next));
  writeIndex();
}
