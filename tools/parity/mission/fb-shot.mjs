import { serve, launch, openSurface } from "../../robust/lib.mjs";
const server = await serve(); const browser = await launch();
for (const preset of ["obsidian", "alabaster-daylight"]) {
  const page = await openSurface(browser, server.base, { surface: "missioncontrol", preset, width: 1180, height: 760, query: "mcmock=1&page=bugs", reducedMotion: true, settle: 900, colorScheme: preset.includes("daylight") ? "light" : "dark" });
  await page.waitForSelector("[data-mission-control]", { timeout: 5000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `/tmp/claude-0/shots/mc-fb-${preset}.png` });
  await page.locator(".mc-row", { hasText: "crypto" }).click().catch(() => {});
  await page.waitForTimeout(500);
  await page.screenshot({ path: `/tmp/claude-0/shots/mc-fb-${preset}-declined.png` });
  console.log(preset, page.problems.errors);
}
await browser.close(); server.close?.();
process.exit(0);
