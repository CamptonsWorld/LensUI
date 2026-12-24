/**
 * Draws the small picture of each world for the Lab's tiles, with Lens's own engine and on the
 * world's own sky: `node tools/worlds/pictures.mjs [id…]` after build.ts. Writes public/worlds/<id>.webp.
 */
import { createServer } from "node:http";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));
const worlds = join(here, "../../public/worlds");
const [WIDTH, HEIGHT] = [288, 180];

const page = `
  import { BackdropRenderer, defaultWorld, keepWorld, normaliseState, readWorld } from "../../src/studio/backdrop/engine";
  window.picture = async (url) => {
    const world = readWorld(await (await fetch(url)).arrayBuffer());
    keepWorld(world);
    const { id, sky, light } = world.header;
    const canvas = Object.assign(document.createElement("canvas"), { width: ${WIDTH}, height: ${HEIGHT} });
    const renderer = new BackdropRenderer(canvas, { preserve: true });
    // Twice: the second time the lamps and the light have settled.
    renderer.replace(normaliseState({ ...sky, world: { ...defaultWorld(id), light, x: 0.5, y: 0.5, size: 0.98 } }));
    for (const time of [2.9, 3]) renderer.render(time);
    const picture = canvas.toDataURL("image/webp", 0.86);
    renderer.dispose();
    return picture;
  };
`;
const { outputFiles } = await build({
  stdin: { contents: page, resolveDir: here, loader: "ts" },
  bundle: true,
  format: "esm",
  write: false,
  define: { __LENS_WORLDS__: "true" },
});
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname === "/") return res.writeHead(200, { "content-type": "text/html" }).end(`<script type="module">${outputFiles[0].text}</script>`);
  const file = await readFile(join(worlds, pathname.slice(1).replace(/[^a-z0-9.-]/g, ""))).catch(() => null);
  res.writeHead(file ? 200 : 404).end(file);
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));

const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const browser = await chromium.launch({
  ...(process.env.PARITY_CHROME ? { executablePath: process.env.PARITY_CHROME } : {}),
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
try {
  const tab = await browser.newPage();
  await tab.goto(`http://127.0.0.1:${server.address().port}/`);
  await tab.waitForFunction(() => window.picture);
  const asked = process.argv.slice(2);
  const ids = asked.length ? asked : (await readdir(worlds)).filter((f) => f.endsWith(".lensworld")).map((f) => f.replace(".lensworld", ""));
  for (const id of ids) {
    const picture = Buffer.from((await tab.evaluate((url) => window.picture(url), `/${id}.lensworld`)).split(",")[1], "base64");
    await writeFile(join(worlds, `${id}.webp`), picture);
    console.log(`${id}: ${Math.round(picture.length / 1024)} KB`);
  }
} finally {
  await browser.close();
  server.close();
}
