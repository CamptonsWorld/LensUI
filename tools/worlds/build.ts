/**
 * Builds the worlds that come with Backdrop Lab (docs/plans/splat-worlds.md):
 *
 *   bun tools/worlds/build.ts [id…]       public/worlds/<id>.lensworld, all of them without an id
 *   node tools/worlds/pictures.mjs [id…]  then their small pictures for the Lab's tiles
 *
 * A world takes several seconds, so a few are built at the same time.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync } from "node:zlib";
import { readWorld, writeWorld } from "../../src/studio/backdrop/engine/world-file";
import { SCENES } from "./scenes";
import { sculpt } from "./sculpt";

/** How far every world may be turned each way, in radians: about 34 degrees. */
const TURN = 0.6;
const here = fileURLToPath(import.meta.url);
const out = join(dirname(here), "../../public/worlds");

function build(id: string): void {
  const started = Date.now();
  const { scene, cell } = SCENES[id];
  const { world, facts } = sculpt(scene(), { cell, turn: TURN });
  const file = new Uint8Array(writeWorld(world));
  readWorld(file.buffer); // the same checks Lens makes
  writeFileSync(join(out, `${id}.lensworld`), file);
  const packed = Math.round(brotliCompressSync(file).length / 1024);
  console.log(`${id}: ${facts.discs} discs, ${world.header.still} of them still, ${Math.round(file.length / 1024)} KB (${packed} KB packed), ${Math.round((Date.now() - started) / 1000)} s`);
}

const [first, ...rest] = process.argv.slice(2);
if (first === "--one") {
  build(rest[0]);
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
}
