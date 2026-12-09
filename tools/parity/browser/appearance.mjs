// Turns each Appearance control in the real frame and checks that what it names changed and that
// words still read (docs/plans/browser-appearance.md). Writes a shot per case to shots/appearance/.
// Build first: node tools/parity/browser/build.mjs. Env: PARITY_CHROME, PARITY_PLAYWRIGHT.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const shots = join(here, "shots", "appearance");
await mkdir(shots, { recursive: true });
const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = join(here, path);
  if (!file.startsWith(join(here, "out"))) return res.writeHead(403).end();
  let body;
  try {
    body = await readFile(file);
  } catch {
    return res.writeHead(404).end();
  }
  res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(body);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PARITY_CHROME ? { executablePath: process.env.PARITY_CHROME } : {});

const DARK = "obsidian";
const LIGHT = "alabaster-daylight";
// name, Lens preset, Appearance laid over the scene's, and what must hold.
const CASES = [
  { name: "follow-lens-dark", preset: DARK, a: {}, tone: "dark" },
  { name: "follow-lens-light", preset: LIGHT, a: {}, tone: "light" },
  { name: "light-on-dark-lens", preset: DARK, a: { scheme: "light" }, tone: "light" },
  { name: "dark-on-light-lens", preset: LIGHT, a: { scheme: "dark" }, tone: "dark" },
  { name: "theme-dusk", preset: DARK, a: { scheme: "dark", theme: "dusk" }, tone: "dark", frame: "#211629" },
  { name: "theme-paper-on-dark-lens", preset: DARK, a: { scheme: "light", theme: "paper" }, tone: "light", frame: "#ebe6da" },
  { name: "theme-ocean-on-light-lens", preset: LIGHT, a: { scheme: "dark", theme: "ocean" }, tone: "dark", frame: "#081a26" },
  { name: "frame-pale", preset: DARK, a: { look: { colors: { frame: "#f2ead8" } } }, tone: "light", frame: "#f2ead8" },
  { name: "frame-red", preset: LIGHT, a: { look: { colors: { frame: "#c0182a" } } }, tone: "dark", frame: "#c0182a" },
  { name: "text-amber", preset: DARK, a: { scheme: "dark", look: { colors: { text: "#ffd9a0" } } }, tone: "dark", text: "#ffd9a0" },
  { name: "accent-own", preset: DARK, a: { accent: "#4ade80" }, tone: "dark", accent: true },
];

const lum = ([r, g, b]) => {
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

const failures = [];
for (const c of CASES) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${base}/out/harness.html?scene=sidebar&preset=${c.preset}&appearance=${encodeURIComponent(JSON.stringify(c.a))}`);
  await page.waitForTimeout(700);
  const got = await page.evaluate(() => {
    const root = document.querySelector(".lb-root");
    // Any CSS colour as three numbers: painted on a canvas over what is under it and read back
    // (color-mix, see-through colours and all).
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    let under = "#000";
    const rgb = (css) => {
      if (!css || css === "rgba(0, 0, 0, 0)") return null;
      ctx.fillStyle = under;
      ctx.fillRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2]];
    };
    // A token as the frame resolves it: set on a probe inside the root.
    const token = (value) => {
      const el = document.createElement("i");
      el.style.cssText = `position:absolute;visibility:hidden;background-color:${value}`;
      root.appendChild(el);
      const css = getComputedStyle(el).backgroundColor;
      el.remove();
      return css;
    };
    const paint = (value) => rgb(token(value));
    const colorOf = (sel) => {
      const el = root.querySelector(sel);
      return el ? rgb(getComputedStyle(el).color) : null;
    };
    const plate = paint("var(--lb-plate)");
    under = token("var(--lb-plate)");
    const tab = root.querySelector(".lb-side .lb-tab.is-active");
    return {
      scheme: root.getAttribute("data-lb-scheme"),
      windowScheme: document.documentElement.getAttribute("data-scheme"),
      plate,
      card: paint("var(--lens-bg-elevated)"),
      page: paint("var(--lens-bg-base)"),
      fg: paint("var(--lens-fg)"),
      secondary: paint("var(--lens-fg-secondary)"),
      accent: paint("var(--lens-accent-ui)"),
      tabWords: colorOf(".lb-side .lb-tab.is-active"),
      idleWords: colorOf(".lb-side .lb-tab:not(.is-active)"),
      tabFill: tab ? getComputedStyle(tab).backgroundColor : null,
      ownAccent: root.classList.contains("lb-own-accent"),
    };
  });
  await page.screenshot({ path: join(shots, `${c.name}.png`) });
  await page.close();

  const bad = (why) => failures.push(`${c.name}: ${why}`);
  for (const e of errors) bad(`page error: ${e}`);
  if (!got.plate || !got.fg) {
    bad("the frame's colours could not be read");
    continue;
  }
  // The frame is light or dark as the case says, whatever the Lens theme around it.
  const tone = ratio(got.plate, [255, 255, 255]) >= ratio(got.plate, [0, 0, 0]) ? "dark" : "light";
  if (tone !== c.tone) bad(`the frame is ${tone} (${hex(got.plate)}), expected ${c.tone}`);
  const follows = !("scheme" in c.a) && !c.frame;
  if (!follows && got.scheme !== c.tone) bad(`data-lb-scheme is ${got.scheme}`);
  if (c.frame && hex(got.plate) !== c.frame) bad(`the frame is ${hex(got.plate)}, expected ${c.frame}`);
  if (c.text && hex(got.fg) !== c.text) bad(`text is ${hex(got.fg)}, expected ${c.text}`);
  // Words read on everything they sit on.
  for (const [what, bg] of [["frame", got.plate], ["cards", got.card], ["pages", got.page]]) {
    if (ratio(got.fg, bg) < 4.5) bad(`text on ${what} is ${ratio(got.fg, bg).toFixed(2)}:1`);
    if (ratio(got.secondary, bg) < 4.5) bad(`second text on ${what} is ${ratio(got.secondary, bg).toFixed(2)}:1`);
  }
  // The words of real tabs, as painted, on the frame under them.
  for (const [what, col] of [["the tab you're on", got.tabWords], ["other tabs", got.idleWords]]) {
    if (col && ratio(col, got.plate) < 4.5) bad(`${what}: words are ${ratio(col, got.plate).toFixed(2)}:1 on the frame`);
  }
  if (c.accent) {
    if (!got.ownAccent) bad("the frame does not know the accent is its own");
    if (ratio(got.accent, got.plate) < 3) bad(`the accent is ${ratio(got.accent, got.plate).toFixed(2)}:1 on the frame`);
    if (!got.tabFill || got.tabFill === "rgba(0, 0, 0, 0)") bad("the tab you're on has no fill");
  }
  console.log(`${failures.some((f) => f.startsWith(`${c.name}:`)) ? "FAIL" : "ok  "} ${c.name}: frame ${hex(got.plate)} text ${hex(got.fg)} (${ratio(got.fg, got.plate).toFixed(1)}:1)`);
}

await browser.close();
server.close();
if (failures.length) {
  console.error(`\n${failures.length} problem${failures.length === 1 ? "" : "s"}:\n${failures.map((f) => `  ${f}`).join("\n")}`);
  process.exit(1);
}
console.log(`\n${CASES.length} Appearance cases hold. Shots in tools/parity/browser/shots/appearance/`);
