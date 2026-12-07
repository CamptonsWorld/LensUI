// Draws the film's Lens shots from the real frontend (robust and parity harnesses), so the film
// shows today's Lens: every Dock style in the default Matte finish, the retro looks (Bevel 95,
// Gel Candy, Sky Glass, Phosphor) as whole desks, and the Linux Suite theme packs.
// Writes public/shots/*.webp (committed, so the film renders without the harnesses).
//
// From the repo root, once:  bun install && node tools/robust/build.mjs && node tools/parity/build.mjs && node tools/parity/backdrop/build.mjs
// Then:                      cd tools/media/films && npm run shoot
// Needs playwright resolvable from the repo (cloud: ln -s /opt/node-tools/node_modules/playwright* node_modules/).
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../../..");
const out = join(here, "../public/shots");
const tmp = join(tmpdir(), "lens-films-shoot");
mkdirSync(out, { recursive: true });
mkdirSync(tmp, { recursive: true });
const ffmpeg = (args) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });
const webp = (png, file, width, q = 84) => ffmpeg(["-i", png, "-vf", `scale=${width}:-2:flags=lanczos`, "-c:v", "libwebp", "-quality", String(q), join(out, file)]);

// 1. Dock styles, default Matte finish, transparent, at 2x.
const { serve, launch, openSurface, setConfig } = await import(join(root, "tools/robust/lib.mjs"));
const src = readFileSync(join(root, "src/dock/styles.ts"), "utf8");
const STYLES = [...src.split("export const DOCK_STYLES")[1].split("];")[0].matchAll(/id: "([a-z]+)",\s*label: "([^"]+)"/g)].map((m) => [m[1], m[2]]);
const robust = await serve();
const browser = await launch();
for (const [style] of STYLES) {
  const page = await openSurface(browser, robust.base, { surface: "dock", width: 960, height: 200, reducedMotion: true, fixedTime: "2026-12-07T09:41:00", settle: 900, deviceScaleFactor: 2 });
  await setConfig(page, new Function("c", `c.dock.style = ${JSON.stringify(style)}; c.dock.finish = "matte";`));
  await page.waitForTimeout(500);
  const png = join(tmp, `dock-${style}.png`);
  writeFileSync(png, await page.screenshot({ omitBackground: true }));
  await page.context().close();
  webp(png, `dock-${style}.webp`, 1920, 90);
  console.log("dock", style);
}
await browser.close();
writeFileSync(join(out, "dock-styles.json"), JSON.stringify(STYLES));

// 2. Retro looks as whole Lens desks (tools/parity/looks).
const RETRO = ["look-bevel-95", "look-gel-candy", "look-sky-glass", "look-phosphor"];
execFileSync("node", [join(root, "tools/parity/looks/shoot.mjs")], { stdio: "inherit", env: { ...process.env, LOOKS_OUT: join(tmp, "looks"), LOOKS_ONLY: RETRO.join(",") } });
for (const id of RETRO) webp(join(tmp, "looks", `${id}-desk.png`), `${id}.webp`, 1366);

// 3. Linux Suite theme packs (tools/parity/themes).
const LINUX = ["catppuccin-mocha", "tokyo-night", "hyprland-neon", "gruvbox-warm"];
execFileSync("node", [join(root, "tools/parity/themes/shoot.mjs")], { stdio: "inherit", env: { ...process.env, PARITY_OUT: join(tmp, "packs"), PARITY_LOOKS: LINUX.join(",") } });
for (const id of LINUX) webp(join(tmp, "packs", `look-${id}.png`), `pack-${id}.webp`, 1600);
console.log("shots →", out);
