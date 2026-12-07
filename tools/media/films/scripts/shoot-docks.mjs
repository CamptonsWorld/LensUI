// The Dock close-ups for the cuts: every style in the Frost (glass) finish, floating over the
// particle galaxy, so the glass really blurs the space behind it. Drawn by the real frontend.
// Writes public/shots/dock-cosmic-<style>.webp (1280x720 desk at 3x, galaxy included).
//   From the repo root, once: node tools/robust/build.mjs   Then: node tools/media/films/scripts/shoot-docks.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../../..");
const out = join(here, "../public/shots");
const tmp = join(tmpdir(), "lens-films-docks");
mkdirSync(tmp, { recursive: true });
const { serve, launch, openSurface, setConfig } = await import(join(root, "tools/robust/lib.mjs"));
const src = readFileSync(join(root, "src/dock/styles.ts"), "utf8");
const STYLES = [...src.split("export const DOCK_STYLES")[1].split("];")[0].matchAll(/id: "([a-z]+)",\s*label: "([^"]+)"/g)].map((m) => m[1]);
const space = `data:image/png;base64,${readFileSync(join(here, "../public/lens/galaxy-still.png")).toString("base64")}`;
const robust = await serve();
const browser = await launch();
for (const style of STYLES) {
  const page = await openSurface(browser, robust.base, { surface: "dock", width: 1280, height: 720, reducedMotion: true, fixedTime: "2026-12-07T09:41:00", settle: 900, deviceScaleFactor: 3 });
  await page.addStyleTag({ content: `html,body{background:#05040a url(${space}) center/cover no-repeat !important}` });
  await setConfig(page, new Function("c", `c.dock.style = ${JSON.stringify(style)}; c.dock.finish = "frost";`));
  await page.waitForTimeout(600);
  const png = join(tmp, `${style}.png`);
  writeFileSync(png, await page.screenshot());
  await page.context().close();
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-c:v", "libwebp", "-quality", "88", join(out, `dock-cosmic-${style}.webp`)]);
  console.log("dock", style);
}
await browser.close();
robust.close();
process.exit(0);
