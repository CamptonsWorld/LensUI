// Screenshots Site studio inside Lens Browser's parity harness (docs/plans/site-studio.md): the
// template gallery, a site being edited, the Check tab, saving, in Obsidian and Alabaster, at full
// width and with the studio ~600 px wide (a split tile: an 880 px window less the left pane). Serves the harness and public/site-studio/ the way Lens does.
//   node tools/parity/browser/build.mjs && node tools/parity/browser/site-studio.mjs [outDir]
// Env: PARITY_PLAYWRIGHT (path to playwright's index.mjs).
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.argv[2] || join(here, "shots");
await mkdir(outDir, { recursive: true });
const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const roots = { "/out/": join(here, "out"), "/site-studio/": join(here, "../../../public/site-studio") };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json", ".webp": "image/webp", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".txt": "text/plain" };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const at = Object.keys(roots).find((r) => path.startsWith(r));
  if (!at) return res.writeHead(404).end();
  const file = normalize(join(roots[at], path.slice(at.length)));
  if (!file.startsWith(roots[at])) return res.writeHead(403).end();
  try {
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const problems = [];

async function run(preset, w, h, tag) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on("pageerror", (e) => problems.push(`${tag}: pageerror ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/favicon/.test(m.text()) && problems.push(`${tag}: ${m.text().slice(0, 200)}`));
  const shot = (name) => page.screenshot({ path: join(outDir, `site-studio-${tag}-${name}.png`) });
  await page.goto(`${base}/out/harness.html?scene=studio&preset=${preset}`);
  await page.waitForTimeout(2000);
  const f = page.frameLocator(".lb-studio-frame");
  await f.locator('[data-kind="all"]').first().click();
  await page.waitForTimeout(1500);
  await shot("gallery");
  await f.locator('.wdz-tpl[data-tpl="cafe"] [data-tpl]').first().click();
  await page.waitForTimeout(2500);
  await shot("edit");
  await f.locator('.wdz-ptabs [data-panel="check"]').first().click();
  await page.waitForTimeout(400);
  await f.locator("#wdz-insp .btn", { hasText: "Check my site" }).first().click();
  await page.waitForTimeout(3000);
  await shot("check");
  // Download HTML and the .zip, from the download menu (it is there at every width).
  for (const [kind, ext] of [["dl-html", "html"], ["dl-zip", "zip"]]) {
    await f.locator('[data-wdz="dlmenu"]').first().click();
    await page.waitForTimeout(300);
    await f.locator(`#wdz-dlmenu [data-wdz="${kind}"]`).first().click();
    await page.waitForTimeout(1500);
    const note = await f.locator(".lx-note").textContent();
    if (!new RegExp(`Saved .*\\.${ext} to Downloads`).test(note ?? "")) problems.push(`${tag}: no saved note for .${ext} (${note})`);
  }
  await shot("saved");
  await page.close();
}

await run("obsidian", 1440, 860, "dark");
await run("alabaster-daylight", 1440, 860, "light");
await run("obsidian", 880, 900, "dark-600");
await run("alabaster-daylight", 880, 900, "light-600");
// The Create flyout with its new row.
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
  await page.goto(`${base}/out/harness.html?scene=make&preset=obsidian`);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: join(outDir, "site-studio-create-flyout.png") });
  await page.close();
}
await browser.close();
server.close();
console.log(problems.length ? `[site-studio] problems:\n${problems.join("\n")}` : `[site-studio] shots in ${outDir}`);
process.exit(problems.length ? 1 : 0);
