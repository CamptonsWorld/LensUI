// Screenshots Lens Forum (home, a topic with its answer, a poll, the new-topic sheet, signed out)
// in obsidian and alabaster-daylight against the real server code. Fails on page or console errors.
//   node tools/parity/forum/build.mjs && node tools/parity/forum/shoot.mjs
// Env: PARITY_CHROME, PARITY_PLAYWRIGHT, PARITY_OUT (as the other rigs). Needs bun for the server.
import { spawn } from "node:child_process";
import { mkdir, copyFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const shots = join(here, "shots");
await mkdir(shots, { recursive: true });
const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const port = 8798;
const server = spawn("bun", [join(here, "serve.mjs"), String(port)], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise((ok, bad) => {
  server.stdout.on("data", (d) => String(d).includes("ready") && ok());
  server.on("exit", (code) => bad(new Error(`rig server stopped (${code})`)));
});
const SCENES = [["home", 760], ["topic", 1100], ["poll", 760], ["compose", 760], ["signed-out", 760], ["id-new", 760], ["id-edit", 760]];
const browser = await chromium.launch(process.env.PARITY_CHROME ? { executablePath: process.env.PARITY_CHROME } : {});
let failed = 0;
for (const [scene, h] of SCENES) {
  for (const preset of (process.env.PARITY_PRESETS || "obsidian,alabaster-daylight").split(",")) {
    const page = await browser.newPage({ viewport: { width: 1120, height: h }, deviceScaleFactor: 1 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && !/favicon/.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
    await page.goto(`http://127.0.0.1:${port}/out/harness.html?scene=${scene}&preset=${preset}`);
    await page.waitForTimeout(1500);
    const name = `forum-${scene}-${preset}.png`;
    await page.screenshot({ path: join(shots, name) });
    if (process.env.PARITY_OUT) {
      await mkdir(process.env.PARITY_OUT, { recursive: true });
      await copyFile(join(shots, name), join(process.env.PARITY_OUT, name));
    }
    if (errors.length) failed++;
    console.log(`${errors.length ? "FAIL" : "ok  "} ${scene} ${preset}${errors.length ? "\n      " + errors.join("\n      ") : ""}`);
    await page.close();
  }
}
await browser.close();
server.kill();
console.log(`[parity:forum] ${failed ? `${failed} shot(s) failed` : "every forum scene rendered cleanly"}`);
process.exit(failed ? 1 : 0);
