// The two notification windows (docs/plans/notifications.md), in the real pages:
//   1. nothing is drawn at the window's edge, in any Dock finish: a shadow cut off there shows as a
//      box behind the card;
//   2. a toast that arrives pushes the others up with a glide, never a jump;
//   3. the page reports the box its cards fill, so clicks beside them go through;
//   4. one press approves a risky step;
//   5. "Shutting down in a minute" counts down, stays until it is stopped, goes when it was stopped
//      somewhere else, and keeps its Stop in the window whatever comes in after it;
//   6. "what did I miss", asked in search: the whole answer is there to read, also in Do Not Disturb.
// Run after `node tools/parity/build.mjs`. Screenshots land in tools/parity/notices/shots.
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, openSurface, serve, setConfig } from "../../robust/lib.mjs";
import { DOCK_FINISH_IDS } from "../finishes/scenes.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const shots = join(here, "shots");
mkdirSync(shots, { recursive: true });
const srv = await serve([process.env.NOTICES_OUT || join(here, "../out")]);
const browser = await launch();
const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures.push(what);
};
// category "timer": the mocked desktop is in Do not disturb, which only a timer shows through.
const toast = (page, id, extra = {}) =>
  page.evaluate((n) => window.__lensEmit("lens://notification", n), { id, title: "Build finished", body: "Lens built in 4 min 12 s. Restart to update.", appName: "Lens", category: "timer", ...extra });
// A whole answer to "what did I miss", as long as they get.
const MISSED = "You were away for 1 hour 25 minutes. Blender has closed. Time to stretch. 6 notifications: 3 from Slack, 2 from Outlook and 1 from Discord. The newest, from Slack: Dana, Are you coming to the thing at the harbour on Saturday or is that the weekend you are away?";
const glide = (page, state) => page.evaluate((s) => window.__lensEmit("lens://surface-glide", { label: "approval", state: s }), state);

/** The strongest alpha on the window's outermost pixels. */
async function edgeAlpha(page) {
  const png = (await page.screenshot({ omitBackground: true })).toString("base64");
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    [c.width, c.height] = [img.width, img.height];
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    let max = 0;
    for (const [x, y, w, h] of [[0, 0, c.width, 1], [0, c.height - 1, c.width, 1], [0, 0, 1, c.height], [c.width - 1, 0, 1, c.height]]) {
      const d = g.getImageData(x, y, w, h).data;
      for (let i = 3; i < d.length; i += 4) max = Math.max(max, d[i]);
    }
    return max;
  }, png);
}

async function toasts(preset) {
  const page = await openSurface(browser, srv.base, { surface: "notifications", preset, deviceScaleFactor: 2 });
  await toast(page, "a");
  await toast(page, "b", { title: "Spotify is open", body: "Cover it with Lens Music?", appName: "Lens Music", actions: [{ id: "x", label: "Use Lens Music" }, { id: "y", label: "Not now" }] });
  await page.waitForTimeout(600);
  check((await page.locator(".nt-toast").count()) === 2, `${preset}: both toasts show`);
  await page.screenshot({ path: join(shots, `toasts-${preset}.png`), omitBackground: true });
  const bad = [];
  for (const finish of ["classic", ...DOCK_FINISH_IDS]) {
    await setConfig(page, new Function("c", `c.dock.finish = ${JSON.stringify(finish)}`));
    if (!(await page.locator(".nt-slot").count())) await toast(page, `again-${finish}`);
    await page.waitForTimeout(80);
    const a = await edgeAlpha(page);
    if (a > 2) bad.push(`${finish} (${a})`);
  }
  check(!bad.length, `${preset}: toast window edge is clear in every finish ${bad.join(", ")}`);
  await toast(page, "last");
  await page.waitForTimeout(500);
  // Another toast arrives: follow the first one frame by frame.
  const ys = await page.evaluate(async () => {
    const el = [...document.querySelectorAll(".nt-slot")].at(-1);
    const out = [el.getBoundingClientRect().top];
    window.__lensEmit("lens://notification", { id: "c", title: "Tests passed", body: "86 tests.", appName: "Terminal", category: "timer" });
    const t0 = performance.now();
    while (performance.now() - t0 < 600) {
      await new Promise((r) => requestAnimationFrame(r));
      out.push(el.getBoundingClientRect().top);
    }
    return out;
  });
  const total = Math.abs(ys.at(-1) - ys[0]);
  const step = Math.max(...ys.slice(1).map((y, i) => Math.abs(y - ys[i])));
  check(total > 40 && step < total * 0.6, `${preset}: older toasts glide up (${Math.round(total)} px, largest step ${Math.round(step)} px)`);
  check(!page.problems.errors.length, `${preset}: toast page has no errors ${page.problems.errors.join(" | ")}`);
  await page.context().close();
}

async function notice(preset) {
  const page = await openSurface(browser, srv.base, { surface: "notifications", preset, deviceScaleFactor: 2 });
  const stops = () => page.evaluate(() => window.__lensCallLog.filter((c) => c.cmd === "tellme_stop").map((c) => c.args.id));
  const list = (ids, soon = true) => page.evaluate(([ids, soon]) => window.__lensEmit("lens://tellme", ids.map((id) => ({ id, label: "x", then: "", soon, askedAt: 0 }))), [ids, soon]);
  const shutdown = (id, n) => toast(page, id, { title: "Shutting down in a minute", body: "blender-5.0.msi has finished downloading. An app with unsaved work asks you first.", appName: "Lens Timer", category: "told", actions: [{ id: `told.stop:${n}`, label: "Stop" }] });
  await list([4, 5]);
  await shutdown("s4", 4);
  await page.waitForTimeout(2300);
  const title = await page.locator(".nt-title").innerText();
  check(/^Shutting down in 5[78] seconds$/.test(title), `${preset}: the notice counts down (${title})`);
  await page.screenshot({ path: join(shots, `notice-${preset}.png`), omitBackground: true });
  await list([5]);
  await page.waitForTimeout(500);
  check((await page.locator(".nt-toast").count()) === 0, `${preset}: the notice goes when it was stopped elsewhere`);
  await shutdown("s5", 5);
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Stop" }).click();
  await page.waitForTimeout(400);
  const stopped = await stops();
  check(stopped.length === 1 && stopped[0] === 5 && (await page.locator(".nt-toast").count()) === 0, `${preset}: Stop stops it (${JSON.stringify(stopped)})`);
  // Another download has begun, so Lens goes on waiting and the minute is over.
  await list([7]);
  await shutdown("s7", 7);
  await page.waitForTimeout(400);
  await list([7]);
  await page.waitForTimeout(400);
  const up = await page.locator(".nt-toast").count();
  await list([7], false);
  await page.waitForTimeout(500);
  check(up === 1 && (await page.locator(".nt-toast").count()) === 0, `${preset}: the notice goes when a new download calls it off (${up} before)`);
  // More than fits comes in after it. Stop stays where it can be pressed.
  await list([6]);
  await shutdown("s6", 6);
  for (const id of ["m1", "m2"]) await toast(page, id, { title: "What you missed", body: MISSED, category: "answer" });
  await toast(page, "m3");
  await page.waitForTimeout(700);
  const [box, high] = [await page.locator(".nt-slot").last().boundingBox(), page.viewportSize().height];
  const key = await page.getByRole("button", { name: "Stop" }).boundingBox();
  check(key && key.y > box.y && box.y >= 0 && box.y + box.height <= high, `${preset}: Stop is there under two long answers (${Math.round(box.y)} to ${Math.round(box.y + box.height)} of ${high} px)`);
  await page.screenshot({ path: join(shots, `crowded-${preset}.png`), omitBackground: true });
  check(!page.problems.errors.length, `${preset}: notice page has no errors ${page.problems.errors.join(" | ")}`);
  await page.context().close();
}

async function answer(preset) {
  const page = await openSurface(browser, srv.base, { surface: "notifications", preset, deviceScaleFactor: 2 });
  for (const [name, body] of [["short", "Nothing new in the last 24 hours."], ["long", MISSED]]) {
    await toast(page, name, { title: "What you missed", body, category: "answer" });
    await page.waitForTimeout(500);
    const it = page.locator(".nt-toast").last().locator(".nt-body");
    const [text, full, high] = await it.evaluate((el) => [el.textContent, el.scrollHeight, el.clientHeight]);
    check(text === body && full <= high + 1, `${preset}: the ${name} answer is there in full (${full} of ${high} px)`);
  }
  await page.screenshot({ path: join(shots, `answer-${preset}.png`), omitBackground: true });
  check(!page.problems.errors.length, `${preset}: answer page has no errors ${page.problems.errors.join(" | ")}`);
  await page.context().close();
}

async function approval(preset) {
  const init = () => {
    const base = { kind: "tool", tool: "lens_set", text: "", client: "claude-desktop", createdMs: Date.now(), status: "pending", token: "t" };
    const preview = { question: "Hide the Windows taskbar?", reason: "Claude Desktop wants to hide the Windows taskbar while Lens runs.", verb: "Hide it", kind: "settings", details: [{ label: "Hide Windows taskbar", value: "off → on" }], reversible: true, risk: "confirm", holdToConfirm: true, capabilities: ["change_settings"], source: { client: "claude-desktop", kind: "claude-desktop", label: "Claude Desktop" } };
    window.__lensApprovals = [{ ...base, id: "r1", preview }];
  };
  const page = await openSurface(browser, srv.base, { surface: "approval", preset, width: 462, height: 800, init, deviceScaleFactor: 2, settle: 500 });
  await glide(page, "pre");
  await glide(page, "open");
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(shots, `approval-${preset}.png`), omitBackground: true });
  const a = await edgeAlpha(page);
  check(a <= 2, `${preset}: approval window edge is clear (${a})`);
  const box = await page.locator(".ap-slot").boundingBox();
  check(box && Math.round(box.y + box.height) === 782, `${preset}: the card sits at the bottom of its window`);
  await page.locator(".ap-primary").click();
  await page.waitForTimeout(150);
  check((await page.locator(".ap-card.phase-done, .ap-card.phase-failed, .ap-card.phase-working").count()) === 1, `${preset}: one press answers a risky step`);
  check(!page.problems.errors.length, `${preset}: approval page has no errors ${page.problems.errors.join(" | ")}`);
  await page.context().close();
}

await Promise.all(["obsidian", "alabaster-daylight"].flatMap((p) => [toasts(p), notice(p), answer(p), approval(p)]));
await browser.close();
srv.close();
if (failures.length) process.exit(1);
