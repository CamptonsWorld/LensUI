// Screenshots of Settings › Pets and the Pet studio, dark and light, at 2× (docs/plans/pets.md, wave 3).
// Run after `node tools/parity/build.mjs`:
//   ROBUST_PLAYWRIGHT=/opt/node22/lib/node_modules/playwright/index.mjs node tools/parity/pets/settings.mjs [outDir]
// Fails on any page error or a Settings page crash.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "out");
const shots = process.argv[2] || join(here, "shots");
await mkdir(shots, { recursive: true });
const pwPath = process.env.ROBUST_PLAYWRIGHT;
const { chromium } = pwPath ? await import(pathToFileURL(pwPath).href) : createRequire(import.meta.url)("playwright");
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = createServer(async (q, r) => {
  const p = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  try {
    r.writeHead(200, { "content-type": T[extname(p)] || "application/octet-stream" }).end(await readFile(join(out, p)));
  } catch {
    r.writeHead(404).end();
  }
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch();
let failed = 0;

const toSection = (id) => async (pg) => {
  await pg.evaluate((s) => document.querySelector(`[data-section="${s}"]`)?.scrollIntoView({ block: "start" }), id);
  await pg.waitForTimeout(400);
};
const tab = (label) => async (pg) => {
  await toSection("make")(pg);
  await pg.locator(".pst-tabs button", { hasText: label }).first().click();
  await pg.waitForTimeout(500);
};

async function shot(name, query, { w = 1024, h = 760, act } = {}) {
  const pg = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  const errors = [];
  pg.on("pageerror", (e) => errors.push(e.message));
  pg.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  await pg.goto(`${base}/harness.html?surface=settings&tab=pets&${query}`);
  await pg.waitForTimeout(1200);
  if (act) await act(pg);
  await pg.screenshot({ path: join(shots, `${name}.png`) });
  if (errors.length || (await pg.locator(".sh-crash").count())) {
    failed++;
    console.log("FAIL", name, errors.join(" | "));
  } else console.log("ok  ", name);
  await pg.close();
}

for (const [theme, preset] of [
  ["dark", "obsidian"],
  ["light", "alabaster-daylight"],
]) {
  const q = `preset=${preset}&pets=1&petActive=ember&petPreview=1`;
  await shot(`settings-${theme}-top`, q);
  await shot(`settings-${theme}-starters`, q, { act: tab("Starters") });
  await shot(`settings-${theme}-tweak`, q, { act: tab("Tweak") });
  await shot(`settings-${theme}-shelf`, q, {
    act: async (pg) => {
      await toSection("shelf")(pg);
      await pg.locator(".pets-tile").nth(1).click();
      await pg.waitForTimeout(300);
    },
  });
}
await shot("settings-dark-empty", "preset=obsidian");
await shot("settings-dark-dnd", "preset=obsidian&pets=1&petActive=ember&petEnv=dnd&petLevel=lively");
await shot("settings-dark-roll", "preset=obsidian&pets=1&petActive=ember", {
  act: async (pg) => {
    await tab("Roll")(pg);
    await pg.locator(".pst-pane button", { hasText: "Roll" }).first().click();
    await pg.waitForTimeout(400);
  },
});
await shot("settings-dark-describe", "preset=obsidian&pets=1&petActive=ember", {
  act: async (pg) => {
    await tab("Describe")(pg);
    await pg.fill("#pst-describe", "a sleepy moth with a teal scarf");
    await pg.locator(".pst-pane button", { hasText: "Make it" }).click();
    await pg.waitForTimeout(600);
  },
});
await shot("settings-dark-adopted", "preset=obsidian&pets=1&petActive=ember", {
  act: async (pg) => {
    await tab("Starters")(pg);
    await pg.locator(".pst-starter").nth(3).click();
    await pg.locator(".pst-adopt button").click();
    await pg.waitForTimeout(600);
    await toSection("pet")(pg);
  },
});
await shot("settings-dark-more", "preset=obsidian&pets=1&petActive=ember&settingsMode=simple", {
  act: async (pg) => {
    await pg.locator(".ss-more-btn").last().click();
    await pg.waitForTimeout(700);
    await toSection("where")(pg);
  },
});
await shot("settings-light-narrow", "preset=alabaster-daylight&pets=1&petActive=ember", { w: 760, h: 900, act: tab("Starters") });

await browser.close();
srv.close();
process.exit(failed ? 1 : 0);
