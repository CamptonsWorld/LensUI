// The Dock gear's pop-out wears the Dock's finish (DESIGN.md §3.9). Clicking the gear opens Settings
// joined to the Dock (`.dock-pill.is-fused-top`). Twice this looked wrong on Campton's PC: Settings
// drew the theme's own look instead of the finish, and the joined Dock pill dropped its material and
// rim for the theme's surface, so one click changed the Dock's finish and edge. For each finish and
// rim this opens Settings from the Dock, then checks:
//   - the Settings window carries the finish and rim (body classes) and paints its panel with it;
//   - the joined Dock pill paints the same material as the Settings panel above it, not the
//     theme's surface, keeps the rim, and uses the same ink (text colour) as Settings;
//   - the pill looks the same with Settings open as closed, apart from the joined top edge, for a
//     material without a scrim (Matte, Paper).
//
//   node tools/robust/build.mjs && node tools/robust/dock-gear-finish.mjs
import { serve, launch, openSurface, setConfig } from "./lib.mjs";

const CASES = [
  ["matte", "none"],
  ["matte", "chamfer"],
  ["paper", "none"],
  ["saddle", "groove"],
  ["navy", "razor"],
  ["liquid", "pillow"],
  ["classic", "chamfer"],
];
const server = await serve();
const browser = await launch();
const fails = [];
const set = (page, finish, edge) =>
  setConfig(page, new Function("c", `c.dock.finish='${finish}'; c.dock.edge='${edge}';`)).then(() => page.waitForTimeout(120));
// The plate's material, ignoring an empty scrim layer and the solid base under an opaque gradient.
const sameMaterial = (a, b) => {
  const norm = (p) => {
    const [img, color] = p.split("|");
    const i = img.replace(/^linear-gradient\(rgba\(0, 0, 0, 0\), rgba\(0, 0, 0, 0\)\), /, "");
    return i === "none" ? `none|${color}` : i;
  };
  return norm(a) === norm(b);
};
const paintOf = (page, sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { cls: el.className, bg: `${cs.backgroundImage}|${cs.backgroundColor}`, shadow: cs.boxShadow, fg: cs.getPropertyValue("--lens-fg").trim(), body: document.body.className };
  }, sel);

for (const preset of ["obsidian", "alabaster-daylight"]) {
  const colorScheme = preset.includes("daylight") ? "light" : "dark";
  const dock = await openSurface(browser, server.base, { surface: "dock", preset, width: 1200, height: 260, reducedMotion: true, colorScheme });
  const settings = await openSurface(browser, server.base, { surface: "settings", preset, width: 1024, height: 700, reducedMotion: true, colorScheme });
  await dock.evaluate(() => { window.__lensVisible = { settings: false }; });
  for (const [finish, edge] of CASES) {
    const tag = `${preset} ${finish}/${edge}`;
    await set(dock, finish, edge);
    await set(settings, finish, edge);
    // Gear closed, then the gear opens Settings joined to this Dock.
    await dock.evaluate(() => { window.__lensVisible = { settings: false }; window.__lensEmit("lens://settings-open", false); });
    await dock.waitForTimeout(250);
    const closed = await paintOf(dock, ".dock-pill");
    await dock.evaluate(() => { window.__lensVisible = { settings: true }; window.__lensEmit("lens://settings-open", true); });
    await dock.waitForTimeout(350);
    const open = await paintOf(dock, ".dock-pill");
    const panel = await paintOf(settings, ".cc-shell");
    if (!open || !panel || !closed) { fails.push(`${tag}: missing Dock pill or Settings panel`); continue; }
    if (!open.cls.includes("is-fused-top")) { fails.push(`${tag}: the gear did not join Settings to the Dock (${open.cls})`); continue; }
    const wantFinish = finish === "classic" ? null : `df-${finish}`;
    if (wantFinish && !panel.body.includes(wantFinish)) fails.push(`${tag}: Settings does not wear the finish (body "${panel.body}")`);
    if (edge !== "none" && !panel.body.includes(`de-${edge}`)) fails.push(`${tag}: Settings does not wear the rim (body "${panel.body}")`);
    if (finish !== "classic") {
      if (open.bg !== panel.bg) fails.push(`${tag}: the joined Dock is painted differently from Settings above it\n    dock     ${open.bg}\n    settings ${panel.bg}`);
      if (open.fg !== panel.fg) fails.push(`${tag}: the joined Dock's ink ${open.fg} differs from Settings' ${panel.fg}`);
      if ((finish === "matte" || finish === "paper") && sameMaterial(closed.bg, open.bg) === false)
        fails.push(`${tag}: the Dock's material changed when the gear opened Settings\n    closed ${closed.bg}\n    open   ${open.bg}`);
    }
    if (edge !== "none" && !/inset/.test(open.shadow)) fails.push(`${tag}: the joined Dock lost its rim (box-shadow ${open.shadow})`);
    const errs = [...dock.problems.errors, ...settings.problems.errors];
    if (errs.length) fails.push(`${tag}: ${errs[0]}`);
    console.log(`${tag}: checked`);
  }
  await dock.context().close();
  await settings.context().close();
}
await browser.close();
server.close?.();
for (const f of fails) console.log(`FAIL ${f}`);
console.log(fails.length ? `${fails.length} failures` : "dock gear finish ok");
process.exit(fails.length ? 1 : 0);
