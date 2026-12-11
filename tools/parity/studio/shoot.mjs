// Screenshots Lens Studio, the everything editor (docs/plans/lens-studio.md): each part in Simple, a
// few in Advanced, and a light theme. Fails on page or console errors.
//   node tools/parity/studio/build.mjs && node tools/parity/studio/shoot.mjs
// Env: PARITY_CHROME, PARITY_PLAYWRIGHT, PARITY_OUT (as the other rigs).
import { createServer } from "node:http";
import { mkdir, copyFile, readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const shots = join(here, "shots");
await mkdir(shots, { recursive: true });
const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer(async (req, res) => {
  const path = normalize(new URL(req.url, "http://x").pathname).replace(/^([/\\])+/, "");
  if (!path.startsWith("out")) return res.writeHead(404).end();
  try {
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(await readFile(join(here, path)));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const port = server.address().port;
const SCENES = (process.env.STUDIO_SCENES ||
  "looks:simple:obsidian,desktop:simple:obsidian,dock:simple:obsidian,windows:simple:obsidian,chat:simple:obsidian,icons:simple:obsidian,colour:simple:obsidian,motion:simple:obsidian,share:simple:obsidian,dock:advanced:obsidian,chat:advanced:obsidian,looks:simple:alabaster-daylight")
  .split(",")
  .map((s) => s.split(":"));
const browser = await chromium.launch(process.env.PARITY_CHROME ? { executablePath: process.env.PARITY_CHROME } : {});
let failed = 0;
for (const [part, mode, preset] of SCENES) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/favicon/.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
  await page.goto(`http://127.0.0.1:${port}/out/harness.html?part=${part}&mode=${mode}&preset=${preset}`);
  await page.waitForSelector(".lse-railkey", { timeout: 8000 }).catch((e) => errors.push(`no editor: ${e.message}`));
  await page.waitForTimeout(600);
  const name = `studio-${part}-${mode}-${preset}.png`;
  await page.screenshot({ path: join(shots, name) });
  if (process.env.PARITY_OUT) {
    await mkdir(process.env.PARITY_OUT, { recursive: true });
    await copyFile(join(shots, name), join(process.env.PARITY_OUT, name));
  }
  if (errors.length) failed++;
  console.log(`${errors.length ? "FAIL" : "ok  "} ${part} ${mode} ${preset}${errors.length ? "\n      " + errors.join("\n      ") : ""}`);
  await page.close();
}
await browser.close();
server.close();
console.log(`[parity:studio] ${failed ? `${failed} shot(s) failed` : "every Studio scene rendered cleanly"}`);
process.exit(failed ? 1 : 0);
