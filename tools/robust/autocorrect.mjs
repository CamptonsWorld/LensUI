// Autocorrect in a real Chromium text box (docs/plans/qa-languages-autocorrect.md §3): the same
// script Lens Browser injects (src-tauri/src/browser/autocorrect_page.js, built from
// src/autocorrect/), typed into with the keyboard: corrections, undo with Ctrl+Z and Backspace,
// smart quotes, React-style value tracking, contenteditable, and the boxes it must leave alone.
//
//   node tools/autocorrect/build-page.mjs && node tools/robust/autocorrect.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { launch, root } from "./lib.mjs";

const script = readFileSync(join(root, "src-tauri/src/browser/autocorrect_page.js"), "utf8");
const browser = await launch();
const failures = [];
const check = (name, got, want) => {
  if (got !== want) failures.push(`${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};

async function pageWith(settings) {
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><body>
    <textarea id="t"></textarea>
    <input id="one" type="text" aria-label="Title">
    <input id="search" type="search">
    <input id="addr" type="text" aria-label="Search or type an address">
    <input id="pw" type="password">
    <div id="ce" contenteditable="true"></div>
    <textarea id="code" spellcheck="false"></textarea>
    <textarea id="off" data-autocorrect="off"></textarea>
  </body>`);
  await page.addScriptTag({ content: `window.__LENS_TYPING = ${JSON.stringify(settings)};\n${script}` });
  // Count input events the way React would see them.
  await page.evaluate(() => {
    window.__inputs = 0;
    document.addEventListener("input", () => window.__inputs++, true);
  });
  return page;
}
const val = (page, id) => page.$eval(`#${id}`, (el) => ("value" in el ? el.value : el.textContent));

const page = await pageWith(null);
await page.click("#t");
await page.keyboard.type("i saw teh cat. it was THursday on monday ");
check("textarea", await val(page, "t"), "I saw the cat. It was Thursday on Monday ");
check("input events fire", (await page.evaluate(() => window.__inputs)) > 10, true);

await page.$eval("#t", (el) => (el.value = ""));
await page.click("#t");
await page.keyboard.type("we saw teh ");
await page.keyboard.press("Control+z");
check("ctrl+z undoes", await val(page, "t"), "We saw teh ");
await page.$eval("#t", (el) => (el.value = ""));
await page.click("#t");
await page.keyboard.type("so teh ");
await page.keyboard.press("Backspace");
check("backspace undoes", await val(page, "t"), "So teh");

await page.$eval("#t", (el) => (el.value = ""));
await page.click("#t");
await page.keyboard.type(`She said "hi" and it's done--really `);
check("quotes and dashes", await val(page, "t"), "She said “hi” and it’s done—really ");

await page.click("#one");
// (teh was undone twice above, so like Word it is now left alone: use other typos from here.)
await page.$eval("#t", (el) => (el.value = ""));
await page.click("#t");
await page.keyboard.type("x teh ");
check("undone twice: left alone", await val(page, "t"), "X teh ");
await page.click("#one");
await page.keyboard.type("my adn title ");
check("one-line box: typos yes, first capital no", await val(page, "one"), "my and title ");

for (const id of ["search", "addr", "pw", "code", "off"]) {
  await page.click(`#${id}`);
  await page.keyboard.type("teh monday ");
  check(`left alone: ${id}`, await val(page, id), "teh monday ");
}

await page.click("#ce");
await page.keyboard.type("hello adn world. next ");
check("contenteditable", (await val(page, "ce")).replace(/\u00a0/g, " "), "Hello and world. Next ");
await page.close();

const off = await pageWith({ on: true, browser: false });
await off.click("#t");
await off.keyboard.type("teh ");
check("browser switch off", await val(off, "t"), "teh ");
await off.close();

const own = await pageWith({ custom: [["cmp", "Campton"]], sentenceCaps: false });
await own.click("#t");
await own.keyboard.type("ask cmp ");
check("own list, sentence capitals off", await val(own, "t"), "ask Campton ");
await own.close();

await browser.close();
if (failures.length) {
  console.log(`[autocorrect] ${failures.length} failed:\n` + failures.map((f) => `  - ${f}`).join("\n"));
  process.exitCode = 1;
} else console.log("[autocorrect] all checks pass");
