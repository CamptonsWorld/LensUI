// Lens Buddy and Lens using other apps, on a real Windows desktop (docs/TESTING.md › "Tried on
// Windows"). Both are hidden behind build flags, so the `ready` runs of e2e.yml, which build what
// people get, never reach them. This starts the program Lens Live runs, with the dev server behind
// it as on the maintainer's PC, and uses it with the real pointer and keyboard.
//
// Run on Windows, with a program built with LENS_BUDDY=1 and LENS_PC_CONTROL=1:
//   $env:LENS_EXE = "path\to\lens-ui.exe"; node tests/e2e/buddy.mjs
//   E2E_ONLY=studio,desk for some of it. PICTURES=1 also writes the pictures into the log.
//
// .github/workflows/live-try.yml runs it. The pictures go in the log as base64 lines
// (`[[picture <name> <n>/<of>]]<data>`), because a review environment can read the log and not the
// artifact; tools/e2e/pictures.mjs takes them out again.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { createConnection } from "node:net";
import { existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";
import { serveClaude } from "../../tools/e2e/claude-api.mjs";

const root = resolve(import.meta.dirname, "../..");
const outDir = join(root, "tests/e2e/out");
mkdirSync(outDir, { recursive: true });
const ONLY = (process.env.E2E_ONLY || "").split(",").filter(Boolean);
const PICTURES = process.env.PICTURES === "1";
// Three digits, so that the camera's switch below has room next to it.
const PORT = Number((process.env.E2E_CDP_PORT ||= "922"));

/**
 * A copy of the program whose windows open a DevTools port, with Chromium's own test picture and
 * sound for a camera and a microphone, because this PC has neither. It is compiled without them, and
 * what WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS says never reaches Lens's windows (docs/TESTING.md).
 * wry's default arguments are one string in the program, so in this copy that string says something
 * else of the same length. The program Lens Live runs is never touched.
 */
function withPort(exe) {
  const was = Buffer.from("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection");
  const is = Buffer.from(`--remote-debugging-port=${PORT} --use-fake-device-for-media-stream`.padEnd(was.length));
  const bytes = readFileSync(exe);
  let n = 0;
  for (let i = bytes.indexOf(was); i >= 0; i = bytes.indexOf(was, i + is.length)) n += is.copy(bytes, i) ? 1 : 0;
  if (!n || is.length !== was.length) throw new Error("wry's arguments are not in this program as expected, so no test can attach to it");
  const dir = join(outDir, "try");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "lens-ui.exe"), bytes);
  console.log(`a copy of the program with a DevTools port (${n} place${n === 1 ? "" : "s"} changed)`);
  return join(dir, "lens-ui.exe");
}
process.env.LENS_EXE = withPort(resolve(process.env.LENS_EXE || join(root, "src-tauri/target/release/lens-ui.exe")));
process.env.LENS_SAFE_MODE_CHOICE ||= "normal";
process.env.LENS_BUDDY = "1";
process.env.LENS_PC_CONTROL = "1";

/** What the stand-in for Claude was asked. The real Claude Code, where there is one, asks it in place of Claude. */
const claudeAsks = [];
const claude = await serveClaude(0, (a) => claudeAsks.push(a));
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${claude.port}`;
process.env.ANTHROPIC_API_KEY = "made-up";
process.env.CLAUDE_CONFIG_DIR = join(outDir, "claude-home");
process.env.PATH = `${join(process.env.USERPROFILE ?? "", ".local", "bin")}${delimiter}${process.env.PATH}`;
const claudeCode = process.env.PATH.split(delimiter).some((dir) => dir && existsSync(join(dir, "claude.exe")));
const { startLens, surfaces, page, invoke, setConfig, quit, sleep, lensCount } = await import("./lens.mjs");

// ---- the desktop ----------------------------------------------------------------------------------
function helper() {
  const p = spawn("powershell", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", join(root, "tools/e2e/desk.ps1")], { stdio: ["pipe", "pipe", "inherit"] });
  const waiting = [];
  createInterface({ input: p.stdout }).on("line", (l) => waiting.shift()?.(l));
  const call = (cmd) =>
    new Promise((res, rej) => {
      waiting.push((l) => {
        let v;
        try { v = JSON.parse(l); } catch { return rej(new Error(`desk "${cmd}": ${l}`)); }
        if (v?.ok === false && v.error) rej(new Error(`desk "${cmd}": ${v.error}`));
        else res(v);
      });
      p.stdin.write(cmd + "\n");
    });
  call.close = () => { try { p.stdin.end(); p.kill(); } catch {} };
  return call;
}
const d = helper();
const sampler = helper();

// ---- the dev server the program opens its pages from ----------------------------------------------
const listening = (port) =>
  new Promise((res) => {
    const c = createConnection({ port, host: "localhost" }, () => (c.destroy(), res(true)));
    c.on("error", () => res(false));
  });
let server = null;
async function serve() {
  if (await listening(1420)) return "already there";
  const log = openSync(join(outDir, "vite.log"), "w");
  server = spawn("cmd.exe", ["/d", "/c", "bun x vite"], { cwd: root, stdio: ["ignore", log, log], env: process.env });
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    if (await listening(1420)) return `up after ${Date.now() - t0} ms`;
    await sleep(300);
  }
  throw new Error(`the dev server never came up:\n${readFileSync(join(outDir, "vite.log"), "utf8").slice(-1500)}`);
}

// ---- pictures -------------------------------------------------------------------------------------
function emit(name, data) {
  if (!PICTURES) return;
  const all = data.toString("base64"), size = 8000, of = Math.ceil(all.length / size);
  for (let i = 0; i < of; i++) console.log(`[[picture ${name} ${i + 1}/${of}]]${all.slice(i * size, (i + 1) * size)}`);
}
/** The whole desktop, as it is on the screen. */
async function desktop(name, quality = 60) {
  const path = join(outDir, `${name}.jpg`);
  await d(`jpg ${quality} ${path}`);
  emit(name, readFileSync(path));
}
/** One window, as its page draws it. */
async function shot(p, name) {
  const data = await p.screenshot({ type: "jpeg", quality: 70, timeout: 15000 }).catch(() => null);
  if (!data) return void console.log(`      no picture of ${name}`);
  writeFileSync(join(outDir, `${name}.jpg`), data);
  emit(name, data);
}

// ---- results --------------------------------------------------------------------------------------
const results = [];
const notes = [];
const note = (line) => (notes.push(line), console.log(`      ${line}`));
async function until(label, read, ok, ms = 8000, step = 60) {
  const t0 = Date.now();
  let last;
  while (Date.now() - t0 <= ms) {
    last = await read();
    if (ok(last)) return { ms: Date.now() - t0, last };
    await sleep(step);
  }
  throw new Error(`${label} (waited ${ms} ms; last ${JSON.stringify(last)?.slice(0, 400)})`);
}
let s; // the running Lens
let seq = 0; // of its log
async function said() {
  const lines = await invoke(surfaces(s).dock, "tester_log_get", { after: seq, limit: 2000 }).catch(() => []);
  if (lines.length) seq = lines[lines.length - 1].seq;
  const told = ["buddy", "voice", "ai", "timers"];
  return lines.filter((l) => l.level === "error" || l.level === "warn" || told.includes(l.area) || /^Settings is /.test(l.message)).map((l) => `[${l.level} ${l.area}] ${l.message}`.slice(0, 300));
}
async function part(id, title, run) {
  if (ONLY.length && !ONLY.includes(id)) return;
  const t0 = Date.now();
  let ok = true, detail = "";
  try {
    detail = (await run()) || "";
  } catch (e) {
    ok = false;
    detail = String(e?.message || e).slice(0, 1200);
    await desktop(`failed-${id}`).catch(() => {});
  }
  results.push({ id, title, ok, detail, ms: Date.now() - t0 });
  console.log(`${ok ? "PASS" : "FAIL"} ${id}: ${title}${detail ? `\n      ${detail}` : ""}`);
  for (const l of await said().catch(() => [])) console.log(`      lens: ${l}`);
}

/** Keeps every `event` Lens sends from now on, as { at, payload }. Gives back how to read them, and how to stop. */
async function hear(p, event) {
  const off = await p.evaluate(async (event) => {
    const T = window.__TAURI_INTERNALS__, t0 = performance.now(), all = ((window.__heard ??= {})[event] = []);
    const handler = T.transformCallback((e) => all.push({ at: Math.round(performance.now() - t0), payload: e.payload }));
    return T.invoke("plugin:event|listen", { event, target: { kind: "Any" }, handler });
  }, event);
  return {
    read: () => p.evaluate((event) => window.__heard[event], event),
    stop: () => p.evaluate(([event, eventId]) => window.__TAURI_INTERNALS__.invoke("plugin:event|unlisten", { event, eventId }), [event, off]).catch(() => {}),
  };
}

// ---- talking to Buddy -----------------------------------------------------------------------------
/** Types into a talk box, presses Enter and waits for the answer. */
async function ask(p, say, ms = 20000) {
  const box = p.locator(".bst-talk-box");
  await box.focus({ timeout: 5000 });
  await box.fill(say);
  const read = () =>
    p.evaluate(() => {
      const b = document.querySelector(".bst-bubble");
      if (!b) return { kind: "", text: "" };
      const kind = [...b.classList].find((c) => c.startsWith("is-"))?.slice(3) ?? "";
      return { kind, text: b.querySelector("p")?.textContent?.trim() ?? "", keys: [...b.querySelectorAll("[data-key]")].map((k) => k.dataset.key) };
    });
  // The bubble still holds the answer before this one until the page has drawn again.
  const old = await read();
  const t0 = Date.now();
  await box.press("Enter");
  await until("it was heard", read, (r) => r.kind !== old.kind || r.text !== old.text, 1500, 15).catch(() => {});
  const { last } = await until(`an answer to "${say}"`, read, (r) => r.kind === "reply" || r.kind === "trouble", ms, 40);
  return { ...last, ms: Date.now() - t0 };
}
const fg = async () => (await d("fg")).title;
function powershell(script, ms = 40000) {
  return new Promise((res, rej) => {
    const p = spawn("powershell", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (b) => (out += b));
    p.stderr.on("data", (b) => (out += b));
    const t = setTimeout(() => (p.kill(), rej(new Error(`no answer in ${ms} ms: ${out}`))), ms);
    p.on("exit", () => (clearTimeout(t), res(out)));
  });
}
const THIS_PC = {
  "sound devices": "Get-CimInstance Win32_SoundDevice | ForEach-Object { $_.Name + ' ' + $_.Status }; (Get-Service Audiosrv).Status",
  "graphics": "Get-CimInstance Win32_VideoController | ForEach-Object { $_.Name + ' ' + $_.CurrentHorizontalResolution + 'x' + $_.CurrentVerticalResolution }; (Get-CimInstance Win32_OperatingSystem).Caption; (Get-CimInstance Win32_Processor).Name",
};

// ---- the run --------------------------------------------------------------------------------------
const PAGE = "Lens Buddy on the desktop";
/** How far down its window Buddy's middle is. Lower down there is a gap between its legs. */
const BODY = 0.66;
let failed = 1;
let animated = true; // Windows' animations, before this
try {
  console.log(`dev server: ${await serve()}`);
  console.log(`screen: ${JSON.stringify(await d("res 1600 1000"))}`);
  // GitHub's PC has them off. Nearly everyone has them on, and what it does without them is tried in "goes".
  ({ was: animated } = await d("animations on"));
  const t0 = Date.now();
  s = await startLens({ asItIs: true });
  console.log(`DevTools answered after ${Date.now() - t0} ms`);
  const dock = await page(s, "dock", 90000);
  // The windows Lens starts with: the Dock, the Top Bar and what they need. Its log says when they
  // are done, but only its own file, so this waits until no new one has come for a while.
  for (let last = 0, since = Date.now(); Date.now() - since < 4000 && Date.now() - t0 < 60000; await sleep(250)) {
    const n = Object.keys(surfaces(s)).length;
    if (n !== last) [last, since] = [n, Date.now()];
  }
  console.log(`${Object.keys(surfaces(s)).length} windows after ${Date.now() - t0} ms`);
  const { version } = JSON.parse(readFileSync(join(root, "src-tauri/tauri.conf.json"), "utf8"));
  await setConfig(s, (c) => { c.onboardingCompleted = true; c.setupSeenVersion = version; });
  for (const label of ["setup", "settings", "apps", "palette", "launcher"]) await invoke(dock, "hide_surface", { label }).catch(() => {});
  await sleep(1500);
  await desktop("start");

  await part("settings", "Settings › Lens Buddy is there and opens the studio", async () => {
    await invoke(dock, "open_surface", { label: "settings" });
    await dock.evaluate(() => window.__TAURI_INTERNALS__.invoke("plugin:event|emit", { event: "lens://settings-tab", payload: "buddy" }));
    const st = await page(s, "settings", 60000);
    const open = st.getByRole("button", { name: /open the studio/i });
    await open.waitFor({ timeout: 40000 }).catch(async (e) => {
      const on = await st.evaluate(() => [...document.querySelectorAll('[aria-current="page"], [aria-selected="true"], h1, h2')].map((x) => x.textContent.trim().slice(0, 40)).slice(0, 8).join(" | "));
      throw new Error(`Settings shows: ${on}. ${e.message.split("\n")[0]}`);
    });
    await sleep(2500);
    await shot(st, "settings-buddy");
    await open.evaluate((b) => b.click());
    await page(s, "buddy", 60000);
    await invoke(dock, "hide_surface", { label: "settings" }).catch(() => {});
  });

  let studio = surfaces(s).buddy;
  await part("studio", "the studio draws Buddy", async () => {
    if (!studio) {
      await invoke(dock, "open_surface", { label: "buddy" });
      studio = await page(s, "buddy", 60000);
    }
    const bad = [];
    studio.on("pageerror", (e) => bad.push(e.message));
    studio.on("console", (m) => m.type() === "error" && bad.push(m.text().slice(0, 200)));
    await studio.locator(".bst-stage canvas").first().waitFor({ timeout: 60000 });
    await sleep(3000);
    await shot(studio, "studio");
    await desktop("studio-desktop");
    await sleep(12000);
    const line = await studio.evaluate(() => document.querySelector(".bst-stage canvas")?.dataset ?? {});
    if (bad.length) throw new Error(`the page said: ${bad.join(" | ")}`);
    return JSON.stringify(line);
  });

  await part("studio-hears", "its microphone opens when it is turned on, shows that it is on, and closes when nobody can see the studio", async () => {
    await studio.getByRole("button", { name: /^Studio settings/ }).evaluate((b) => b.click());
    const row = studio.locator(".bst-row", { hasText: "React to my voice" });
    const line = () => row.locator("[role=status]").innerText();
    const chip = () => studio.locator(".bst-mic").count();
    const turnOn = async () => {
      await row.getByRole("switch").evaluate((b) => b.click());
      const { last, ms } = await until("the microphone answers", line, (t) => !/^(Asking|It )/.test(t), 15000);
      note(`${ms} ms: ${last}`);
      if (!last.startsWith("Listening") || !(await chip())) throw new Error(`the microphone did not open: ${last}`);
    };
    await turnOn();
    await shot(studio, "studio-hears");
    await row.getByRole("switch").evaluate((b) => b.click());
    await until("its chip goes", chip, (n) => n === 0, 3000);
    await turnOn();
    await invoke(dock, "hide_surface", { label: "buddy" });
    const { last, ms } = await until("Lens ends it", line, (t) => /out of sight/.test(t), 8000);
    note(`hidden, ${ms} ms: ${last}`);
    if (await chip()) throw new Error("its chip still says that it is on");
    await invoke(dock, "open_surface", { label: "buddy" });
    await sleep(6000);
    if (!(await d("style Lens Buddy")).visible) throw new Error("Lens closed the studio's window, or it did not come back");
    await studio.locator("body").press("Escape");
  });

  await part("studio-sees", "\"copy me\" opens its camera, shows that it is on and looks for someone; its chip closes it, and so does Lens when nobody can see the studio", async () => {
    const chip = studio.locator(".bst-mic", { hasText: "Camera on" });
    const line = () => studio.locator(".bst-hint.is-sight").innerText({ timeout: 500 }).catch(() => "");
    // The dev server fetches the models beside itself, and answers for a file it doesn't have with the page.
    const models = () => studio.evaluate(() => Promise.all(["face_landmarker", "pose_landmarker_lite"].map((m) => fetch(`/mediapipe/${m}.task`, { method: "HEAD" }).then((r) => Number(r.headers.get("content-length"))))));
    await until("the models are there", models, (sizes) => sizes.every((n) => n > 3e6), 90000, 500);
    const look = async () => {
      const asked = await ask(studio, "copy me");
      note(`${asked.ms} ms: ${asked.text}`);
      // This PC's camera is Chromium's test picture, which has nobody in it.
      const { ms, last } = await until("it looks for someone", line, (t) => t && !/^Opening/.test(t), 40000);
      note(`${ms} ms: ${last}`);
      if (!last.startsWith("Looking for you") || !(await chip.count())) throw new Error(`the camera did not open: ${last}`);
    };
    await look();
    note(`"can you see me": ${(await ask(studio, "can you see me")).text}`);
    // Long enough for the line in Lens's log that says how often it looks.
    await sleep(12000);
    await shot(studio, "studio-sees");
    await chip.evaluate((b) => b.click());
    await until("its chip goes", () => chip.count(), (n) => n === 0, 3000);
    await look();
    await invoke(dock, "hide_surface", { label: "buddy" });
    const { last, ms } = await until("Lens ends it", line, (t) => /out of sight/.test(t), 8000);
    note(`hidden, ${ms} ms: ${last}`);
    if (await chip.count()) throw new Error("its chip still says that it is on");
    await invoke(dock, "open_surface", { label: "buddy" });
    await sleep(6000);
    if (!(await d("style Lens Buddy")).visible) throw new Error("Lens closed the studio's window, or it did not come back");
  });

  await part("words", "typed sentences are answered with no AI", async () => {
    const out = [];
    for (const say of ["what time is it", "look like a cartoon", "wear a top hat", "flip a coin", "how much disk space do I have", "what is slowing my PC", "how do I hide the Dock", "wave"]) {
      const r = await ask(studio, say).catch((e) => ({ kind: "none", text: e.message, ms: 0 }));
      out.push(`${r.ms} ms  "${say}" (${r.kind}${r.keys?.length ? `; keys ${r.keys.join(", ")}` : ""}): ${r.text}`);
    }
    for (const l of out) note(l);
    await shot(studio, "studio-words");
    if (out.some((l) => /\((none|trouble)/.test(l))) throw new Error("a sentence went unanswered");
  });

  await part("moves", "a row of moves is done one after the other, one of them upside down, and a dance ends when it is told to", async () => {
    const tab = (id) => studio.locator(`.bst-rail [data-choice=${id}]`).evaluate((b) => b.click(), undefined, { timeout: 8000 });
    await tab("moves");
    await sleep(6000);
    await shot(studio, "moves");
    // It goes over by its picture turning on the page, which is done before its answer has been read.
    const turned = () => studio.locator(".bst-stage canvas").first().evaluate((c) => Math.abs(parseFloat(/rotate\(([-\d.]+)rad/.exec(c.style.transform)?.[1] ?? "0")));
    const over = until("it goes over", turned, (r) => r > 1.2 && r < 5.1, 20000, 10).then(async (got) => (await shot(studio, "moves-over"), got));
    const [row, { last }] = await Promise.all([ask(studio, "do a backflip, then take a bow"), over]);
    note(`${row.ms} ms: ${row.text} It was seen ${Math.round((last * 180) / Math.PI)} degrees over.`);
    await until("it is the right way up again", turned, (r) => r === 0, 15000, 100);
    const dance = await ask(studio, "dance for a minute");
    await sleep(4000);
    await shot(studio, "moves-dance");
    const still = await ask(studio, "stand still");
    note(`"${dance.text}" and then "${still.text}"`);
    if (row.text !== "Here goes." || still.text !== "There.") throw new Error("it did not take that for its moves");
    await tab("look");
  });

  await part("sticker", "\"make a sticker\" opens its panel with your words on it, and Copy leaves a file on the clipboard that moves", async () => {
    const asked = await ask(studio, "make a sticker of you jumping that says Yes");
    note(`${asked.ms} ms: ${asked.text}`);
    const panel = studio.locator(".bst-clip");
    await panel.waitFor({ timeout: 8000 });
    const words = await panel.locator("input").inputValue();
    if (words !== "Yes") throw new Error(`it has "${words}" on it`);
    // It plays once all it does has been looked at.
    await sleep(6000);
    await shot(studio, "sticker-plays");
    await panel.getByRole("button", { name: "Copy", exact: true }).evaluate((b) => b.click());
    const { ms, last } = await until("it is made", () => panel.locator("[role=status]").innerText(), Boolean, 300000, 250);
    note(`${ms} ms: ${last}`);
    if (!last.startsWith("Copied")) throw new Error(`it says: ${last}`);
    await sleep(800);
    await shot(studio, "sticker");
    const path = (await powershell("Get-Clipboard -Format FileDropList | ForEach-Object { $_.FullName }")).trim();
    if (!/\\LensUI-buddy\\[^\\]+\.gif$/.test(path)) throw new Error(`the clipboard has: ${path || "no file"}`);
    const file = readFileSync(path);
    if (file.subarray(0, 6).toString("latin1") !== "GIF89a") throw new Error("the file is not a GIF");
    emit("sticker-file", file);
    note(`${path.split("\\").at(-1)}: ${file.length} bytes`);
    await studio.locator("body").press("Escape");
  });

  await part("settings-by-words", "a setting changes by saying so, and goes back", async () => {
    const all = async () => JSON.stringify(await invoke(dock, "get_config"));
    const before = await all();
    const r = await ask(studio, "hide the Dock");
    note(`${r.ms} ms: ${r.text}`);
    await until("the settings change", async () => (await all()) !== before, Boolean);
    const back = await ask(studio, "undo that");
    note(`${back.ms} ms: ${back.text}`);
    await until("they go back", async () => (await all()) === before, Boolean);
  });

  await part("apps", "it opens Notepad, types in it and reads it out", async () => {
    const t = Date.now();
    const opened = await ask(studio, "open Notepad");
    note(`answer after ${opened.ms} ms: ${opened.text}`);
    await until("Notepad comes to the front", fg, (x) => /Notepad/i.test(x), 15000);
    note(`Notepad in front ${Date.now() - t} ms after Enter`);
    const typed = await ask(studio, "type hello from Buddy in Notepad");
    note(`answer after ${typed.ms} ms: ${typed.text}`);
    const words = await until("the words are in Notepad", () => d("notepadtext"), (x) => /hello from buddy/i.test(x.text ?? ""), 8000).catch((e) => e);
    await desktop("apps");
    const read = await ask(studio, "read Notepad to me", 30000);
    note(`answer after ${read.ms} ms: ${read.text}`);
    if (words instanceof Error) throw words;
  });

  /** Says something that needs an OK, looks at its card, and presses No. Nothing in here ever says yes. */
  const turnDown = async (say, picture) => {
    const asking = ask(studio, say, 40000).catch((e) => ({ kind: "none", text: e.message, ms: 0 }));
    let card;
    try {
      card = await page(s, "approval", 8000);
      await card.locator(".ap-card").first().waitFor({ timeout: 8000 });
      await until("it is on the screen", async () => (await d("style Lens: Needs your OK")).visible, Boolean, 5000);
    } catch (e) {
      // Nothing may wait behind the parts that follow.
      await desktop("card-missing").catch(() => {});
      await invoke(dock, "presence_stop");
      await asking;
      throw e;
    }
    await sleep(900);
    if (picture) await desktop(picture);
    const text = (await card.locator(".ap-card").first().innerText()).replace(/\s+/g, " ");
    const keys = (await card.locator(".ap-card button").allInnerTexts()).map((k) => k.replace(/\s+/g, " ").trim());
    note(`the card for "${say}": ${text.slice(0, 300)}`);
    note(`its keys: ${keys.join(" | ")}`);
    const no = card.locator(".ap-card button").filter({ hasText: /deny|not now|don't|no\b/i }).first();
    await no.evaluate((b) => b.click());
    const r = await asking;
    note(`answer after ${r.ms} ms: ${r.text}`);
    await until("the card is gone", () => card.locator(".ap-card").count(), (n) => n === 0, 6000);
    if (!keys.some((k) => /^allow/i.test(k))) throw new Error(`the card for "${say}" has no way to say yes`);
  };

  await part("card", "a step that needs an OK shows the card, and Not now stops it", async () => {
    await turnDown("close Notepad", "card");
    if (!/Notepad/i.test(JSON.stringify(await d("notepadtext"))) && (await d("notepadtext")).text === null) throw new Error("Notepad closed anyway");
    // Lens's own steps, which no other app may ask for.
    for (const say of ["restart my PC", "lock my PC", "hide the taskbar"]) await turnDown(say);
  });

  await part("plan", "Claude on a Claude plan: one Claude Code for the whole talk, Lens's own tools, and a card for what needs one", async () => {
    if (!claudeCode) return "not tried: there is no Claude Code on this PC";
    await setConfig(s, (c) => Object.assign(c.ai, { enabled: true, privacy: "allow_cloud" }));
    await studio.locator('.bst-rail [data-choice="voice"]').evaluate((b) => b.click());
    await studio.locator('.bst-brains [data-choice="claude-plan"]').evaluate((b) => b.click());
    await studio.locator('.bst-plan[data-step="ready"]').waitFor({ timeout: 30000 });
    await sleep(600);
    await shot(studio, "plan");
    const say = async (what, ms) => {
      const from = claudeAsks.length;
      const r = await ask(studio, what, ms);
      note(`${r.ms} ms  "${what}" (${r.kind}): ${r.text}`);
      return { ...r, asks: claudeAsks.slice(from) };
    };
    const first = await say("tell me something nice about otters in the river", 60000);
    if (first.text !== "Heard 1: tell me something nice about otters in the river") throw new Error("Claude's answer isn't in the bubble");
    note(`it was offered ${first.asks[0].tools.length} tools, all Lens's: ${first.asks[0].tools.every((t) => t.startsWith("mcp__lens__"))}`);
    const second = await say("and what do they eat all day long");
    // A second Claude Code would have been told one thing, not two.
    if (!second.text.startsWith("Heard 2:")) throw new Error("it started again instead of going on");
    await d("notepad close").catch(() => {});
    const open = await say('would you use launch_app {"name":"Notepad"} for me', 30000);
    if (!/^It said: .*Notepad/.test(open.text)) throw new Error("it never heard how the step went");
    await until("Notepad comes to the front", fg, (x) => /Notepad/i.test(x), 15000);
    const closing = ask(studio, 'now would you use close_app {"name":"Notepad"} for me', 40000);
    const card = await page(s, "approval", 8000).then((p) => p.locator(".ap-card").first().waitFor({ timeout: 8000 }).then(() => p)).catch((e) => e);
    if (card instanceof Error) {
      await invoke(dock, "presence_stop");
      await closing.catch(() => {});
      throw new Error("no card for a step Claude planned that needs an OK");
    }
    await sleep(700);
    await desktop("plan-card");
    await card.locator(".ap-card button").filter({ hasText: /deny|not now|don't|no\b/i }).first().evaluate((b) => b.click());
    const no = await closing;
    note(`${no.ms} ms, after Not now (${no.kind}): ${no.text}`);
    if (!/Notepad/i.test(await fg())) throw new Error("Notepad closed anyway");
    const running = await powershell("(Get-Process claude -ErrorAction SilentlyContinue | Measure-Object).Count");
    await studio.locator('.bst-brains [data-choice="lens"]').evaluate((b) => b.click());
    return `${running.trim()} Claude Code running for all of it`;
  });

  let desk = null;
  await part("desk", "Buddy comes out on the desktop, and clicks go through beside it", async () => {
    await invoke(dock, "buddy_desk_set", { on: true });
    desk = await page(s, "deskbuddy", 60000);
    await until("its window shows", () => d(`style ${PAGE}`), (w) => w.found && w.visible, 30000, 200);
    await sleep(6000);
    await invoke(dock, "buddy_desk_film", { on: true });
    await sleep(1200);
    await desktop("desk");
    const w = await d(`win ${PAGE}`), st = await d(`style ${PAGE}`);
    note(`window ${JSON.stringify(w)} style ${JSON.stringify(st)}`);
    if (!st.topmost || !st.noactivate) throw new Error("its window is not on top, or takes the keyboard");
    await d(`move ${w.x + 6} ${w.y + 6}`); // an empty corner of its window
    await sleep(700);
    if (!(await d(`style ${PAGE}`)).transparent) throw new Error("the empty corner of its window takes clicks");
    // Its hands hang down to its hips. Beside its shins there is nothing of it, though its box goes on there.
    await d(`move ${w.x + Math.round(w.w / 2) + 48} ${w.y + Math.round(w.h * 0.86)}`);
    await sleep(700);
    if (!(await d(`style ${PAGE}`)).transparent) throw new Error("beside its legs it takes the clicks for what is behind it");
    await d(`move ${w.x + Math.round(w.w / 2)} ${w.y + Math.round(w.h * BODY)}`); // the figure
    await until("the figure takes the pointer", () => d(`style ${PAGE}`), (x) => !x.transparent, 3000);
    await d("move 800 80");
    await until("it lets clicks through again", () => d(`style ${PAGE}`), (x) => x.transparent, 3000);
  });

  /** A person's pointer gets there before they press, and Buddy's window takes the pointer within a sixth of a second. */
  const reach = async (x, y) => {
    await d(`move ${x} ${y}`);
    await until("it takes the pointer", () => d(`style ${PAGE}`), (s) => !s.transparent, 3000);
  };
  /** Clicks a spot in Buddy's window. */
  const clickDesk = async (dx, dy) => {
    const w = await d(`win ${PAGE}`), x = w.x + Math.round(dx), y = w.y + Math.round(dy);
    await reach(x, y);
    await d(`click ${x} ${y}`);
  };
  /** Its chest on the screen, wherever that is in its window: it talks over its head or under its feet. */
  const onIt = async () => {
    const w = await d(`win ${PAGE}`);
    const [x, y] = await desk.evaluate(() => ((r) => [(r.x + r.width / 2) * devicePixelRatio, (r.y + r.height * 0.4) * devicePixelRatio])(document.querySelector(".dbd-figure").getBoundingClientRect()));
    return { x: w.x + Math.round(x), y: w.y + Math.round(y) };
  };
  /** A click on Buddy opens its talk box, and that has the keyboard. */
  const openTalk = async () => {
    const { x, y } = await onIt();
    await desk.evaluate(() => {
      const w = window;
      w.__keys ??= (["focus", "blur"].forEach((kind) => w.addEventListener(kind, () => w.__keys.push([kind, performance.now()]))), []);
      w.__keys.length = 0;
      w.__asked = performance.now();
    });
    /** When its page got the keyboard and when it lost it, since just before the click. */
    const went = () => desk.evaluate(() => window.__keys.map(([kind, at]) => `${kind} ${Math.round(at - window.__asked)}`).join(", ") + `; it ${document.hasFocus() ? "has" : "hasn't"} it now`);
    try {
      await reach(x, y);
      await d(`click ${x} ${y}`);
      await desk.locator(".bst-talk-box").waitFor({ timeout: 6000 });
      await until("it has the keyboard", fg, (t) => t === PAGE, 4000);
    } catch (e) {
      throw new Error(`${e.message} (the keyboard in its page: ${await went()})`);
    }
    return went;
  };
  /** Its talk box is open and has the keyboard. Open still from what was said before, it is clicked into, as anyone would. */
  const inTalk = async () => {
    const spot = await desk.locator(".bst-talk-box").evaluate((b) => ((r, px) => [(r.x + r.width / 2) * px, (r.y + r.height / 2) * px])(b.getBoundingClientRect(), devicePixelRatio), null, { timeout: 100 }).catch(() => null);
    if (!spot) return openTalk();
    if ((await fg()) === PAGE) return;
    await clickDesk(...spot);
    await until("it has the keyboard again", fg, (t) => t === PAGE, 4000);
  };
  /** Says something there, with real keys. Gives the time of Enter. */
  const typeDesk = async (say) => {
    // Words that got no answer wait there. They are marked, so these go in their place.
    const left = await desk.locator(".bst-talk-box").evaluate((b) => (b.value.slice(b.selectionStart, b.selectionEnd) === b.value ? "" : (b.select(), b.value)));
    if (left) note(`"${left}" is still in its box, and isn't marked`);
    await d(`type ${say}`);
    await until("the words are in its box", () => desk.locator(".bst-talk-box").inputValue(), (v) => v === say, 4000);
    const t = Date.now();
    await d("key 13");
    return t;
  };
  /** Closes it, and gives back the title of the app that has the keyboard then. */
  const closeTalk = async (front) => {
    await d("key 27");
    await sleep(500);
    if (await desk.locator(".bst-talk-box").count()) await d("key 27");
    await until("its box closes", () => desk.locator(".bst-talk-box").count(), (n) => n === 0, 5000);
    const after = await until("the app in front before has the keyboard again", fg, (t) => t === front, 5000).catch((e) => e);
    if (after instanceof Error) throw new Error(`${after.message}; before it was "${front}"`);
  };
  /** What it says there. */
  const line = () => desk.evaluate(() => document.querySelector(".bst-bubble.is-reply p")?.textContent.trim() ?? "");
  /** The real pointer on a key in its bubble. */
  const press = async (key) => {
    const spot = await desk.locator(`.bst-bubble [data-key="${key}"]`).evaluate((b) => ((r, px) => [(r.x + r.width / 2) * px, (r.y + r.height / 2) * px])(b.getBoundingClientRect(), devicePixelRatio));
    await clickDesk(...spot);
  };

  await part("desk-talk", "a click opens its talk box, real keys go in, and the app gets the keyboard back", async () => {
    const front = await fg();
    const went = await openTalk();
    // Someone who thinks first finds it open, and theirs.
    await sleep(1500);
    note(`the keyboard in its page: ${await went()}`);
    if (!(await desk.locator(".bst-talk-box").count())) throw new Error("its talk box closed before a word was typed");
    if ((await fg()) !== PAGE) throw new Error("it lost the keyboard before a word was typed");
    await typeDesk("what time is it");
    const { last } = await until("its answer", () => desk.evaluate(() => document.querySelector(".bst-bubble.is-reply p")?.textContent ?? ""), Boolean, 10000);
    note(`it said: ${last}`);
    await sleep(900);
    await desktop("desk-talk");
    await closeTalk(front);
    // Its menu has the keyboard too for as long as it is open, and Escape closes it.
    const { x, y } = await onIt();
    await reach(x, y);
    await d(`rclick ${x} ${y}`);
    const menu = desk.locator(".dbd-menu");
    await menu.waitFor({ timeout: 6000 });
    await sleep(1500);
    await desktop("desk-menu");
    if (!(await menu.count())) throw new Error("its menu closed by itself");
    if ((await fg()) !== PAGE) throw new Error("its menu hasn't got the keyboard");
    await d("key 27");
    await until("its menu closes", () => menu.count(), (n) => n === 0, 4000);
    await until("the app in front before its menu has the keyboard again", fg, (t) => t === front, 5000);
  });

  await part("desk-drag", "it can be dragged, and stays where it is put", async () => {
    const a = await d(`win ${PAGE}`);
    const x = a.x + Math.round(a.w / 2), y = a.y + Math.round(a.h * BODY);
    await d(`drag ${x} ${y} ${x + 420} ${y - 160} 40 12`);
    await sleep(1500);
    const b = await d(`win ${PAGE}`);
    note(`moved by ${b.x - a.x}, ${b.y - a.y}`);
    if (Math.abs(b.x - a.x - 420) > 12 || Math.abs(b.y - a.y + 160) > 12) throw new Error(`it went ${b.x - a.x}, ${b.y - a.y} instead of 420, -160`);
    await sleep(1500);
    await desktop("desk-dragged");
  });

  await part("peek", "dragged off the side, or asked to, it peeks out from there, and comes out again", async () => {
    const side = async () => (await invoke(dock, "buddy_desk_hit", { rects: [] })).side;
    const out = () => desk.evaluate(() => document.querySelector(".dbd").hasAttribute("data-out"));
    const a = await d(`win ${PAGE}`);
    const y = a.y + Math.round(a.h * BODY);
    await d(`drag ${a.x + Math.round(a.w / 2)} ${y} 0 ${y} 60 12`);
    await until("it is behind the left edge", side, (x) => x === "left", 4000);
    await d("move 800 80");
    // The answer from before stays over its head for twelve seconds, and it stays out for that.
    await until("it goes behind it when the pointer leaves", out, (o) => !o, 20000);
    await sleep(1200);
    const l = await d(`win ${PAGE}`);
    note(`its window: ${l.x}, ${l.y}`);
    await desktop("peek-left");
    if (l.x !== 0) throw new Error(`its window stands at ${l.x}, not at the edge`);
    await d(`move ${l.x + 12} ${l.y + 272}`); // its head
    await until("it comes out for the pointer", out, Boolean, 4000);
    await sleep(700);
    await desktop("peek-left-out");
    await d("move 800 80");
    await until("it goes back", out, (o) => !o, 4000);
    for (const [say, want, picture] of [["peek over the Dock", "bottom", "peek-dock"], ["come out", null, "peek-over"]]) {
      const r = await ask(studio, say);
      note(`${r.ms} ms  "${say}": ${r.text}`);
      await until(`"${say}" is done`, side, (x) => (x ?? null) === want, 4000);
      await sleep(1500);
      await desktop(picture);
    }
  });

  await part("size", "it grows and shrinks from its feet when it is asked to, and takes a click on any part of it", async () => {
    // Its soles, not the foot of its window: the room under them grows with it (edge.rs).
    const at = async () => {
      const w = await d(`win ${PAGE}`), big = (w.h - 236) / 204;
      return { x: w.x, y: w.y, w: w.w, h: w.h, big, feet: w.y + w.h - Math.round(8 + 26.3 * big), middle: w.x + w.w / 2 };
    };
    const usual = await at(), wrong = [];
    // From its hat to its shins: the pointer rests there, and a click would reach its page.
    const through = async (is) => {
      const out = [];
      for (const up of [0.9, 0.7, 0.5, 0.3, 0.2]) {
        // Between its legs there is nothing of it, so lower down it is a shin.
        const x = Math.round(is.middle + (up < 0.4 ? 13 * is.big : 0)), y = Math.round(is.feet - 152 * is.big * up);
        await d(`move ${x} ${y}`);
        await sleep(400);
        const takes = !(await d(`style ${PAGE}`)).transparent, there = await d(`at ${x} ${y}`);
        if (!takes || there.title !== PAGE) out.push(`${is.h} px high, ${is.feet - y} px over its soles, ${y - is.y} px under its window's top edge: ${takes ? "it takes the pointer" : "it lets the pointer through"}, and a click reaches ${JSON.stringify(there)}`);
      }
      return out;
    };
    try {
      for (const [say, h, picture] of [["be huge", 624, "desk-huge"], ["go back to your usual size", 440, "desk-usual"]]) {
        const r = await ask(studio, say);
        const { last: is } = await until(`"${say}" is done`, at, (w) => w.h === h, 4000);
        note(`${r.ms} ms  "${say}": ${r.text} ${JSON.stringify(is)}`);
        await sleep(1200);
        await desktop(picture);
        if (Math.abs(is.feet - usual.feet) > 2 || Math.abs(is.middle - usual.middle) > 2) wrong.push(`its feet went from ${usual.middle}, ${usual.feet} to ${is.middle}, ${is.feet}`);
        if (await desk.evaluate(() => document.querySelector(".dbd").hasAttribute("data-sizing"))) wrong.push(`${h} px high it is still faded out`);
        wrong.push(...(await through(is)));
      }
      if (wrong.length) throw new Error(wrong.join(" | "));
    } finally {
      await d("move 800 80");
      await invoke(dock, "buddy_desk_size", { big: 1 });
    }
  });

  await part("sign", "a sign with your words goes up in both its hands, one counts down a timer that it starts, and it comes down again", async () => {
    // How it looks is a note the studio and the desktop share, so this is what both of them show.
    const hand = () => desk.evaluate(() => ((s) => `${s?.wear.hand} ${s?.sign?.shows} ${s?.sign?.words}`)(JSON.parse(localStorage.getItem("lens.buddy.v2") ?? "{}").style));
    const timers = () => invoke(dock, "coreapp_timers");
    const before = await hand(), had = new Set((await timers()).map((t) => t.id));
    const mine = async () => (await timers()).filter((t) => !had.has(t.id));
    try {
      for (const [say, want, is, picture] of [
        ["hold a sign that says back in five", /^My sign says "Back in five"\.$/, "sign words Back in five", "sign"],
        ["hold up a ten minute timer", /^Starting now/, "sign timer Back in five", "sign-timer"],
      ]) {
        const r = await ask(studio, say);
        note(`${r.ms} ms  "${say}": ${r.text}`);
        if (!want.test(r.text)) throw new Error(`"${say}" was not taken as asked`);
        await until("it is on the sign", hand, (h) => h === is, 4000);
        await sleep(1800);
        await desktop(picture);
      }
      const [timer] = await mine();
      note(`the timer: ${JSON.stringify(timer)}`);
      if (!timer) throw new Error("no timer was started");
      const down = await ask(studio, "put the sign down");
      note(`"put the sign down": ${down.text}`);
      await until("its hand is as it was", hand, (h) => h.split(" ")[0] === before.split(" ")[0], 4000);
    } finally {
      for (const { id } of await mine().catch(() => [])) await invoke(dock, "coreapp_timer_action", { id, action: "remove" }).catch((e) => note(`the timer is still there: ${e?.message ?? e}`));
    }
  });

  await part("together", "it breathes with you in time, answers in between and goes on, stretches with you when a reminder says so, and rests your eyes to the end", async () => {
    const now = () => desk.evaluate(() => document.querySelector(".bst-now")?.textContent ?? "");
    const front = await fg();
    const had = new Set((await invoke(dock, "coreapp_timers")).map((t) => t.id));
    try {
      await openTalk();
      await typeDesk("breathe with me for a minute");
      const { last: how } = await until("it says how", line, (t) => t.startsWith("Sit comfortably"), 4000);
      note(how);
      // When each next thing to do came up in its bubble, by its page's own clock.
      const came = desk.evaluate(() => new Promise((done) => {
        const all = [], tell = () => {
          const say = document.querySelector(".bst-now")?.textContent;
          if (say && say !== all.at(-1)?.say) all.push({ say, at: Math.round(performance.now()) });
          if (all.length > 3) end();
        };
        const watch = new MutationObserver(tell), late = setTimeout(() => end(), 40000);
        const end = () => (watch.disconnect(), clearTimeout(late), done(all));
        watch.observe(document.body, { childList: true, subtree: true, characterData: true });
      }));
      await until("it begins", now, (t) => t === "Breathe in", 12000);
      const cost = d("cpu 8");
      await sleep(4300);
      const c = await cost;
      note(`with someone it breathes with: Lens ${c.lens} %, its pages ${c.pages} % of one of ${c.cores} cores`);
      const all = await came, after = all.map((s) => s.at - all[0].at);
      note(all.map((s, i) => `${after[i]} ms ${s.say}`).join(", "));
      if (all.map((s) => s.say).join() !== "Breathe in,Breathe out,Breathe in,Breathe out") throw new Error("that is no breathing");
      if (after.some((ms, i) => Math.abs(ms - i * 5000) > 400)) throw new Error("it is not in time");
      await until("the next breath in", now, (t) => t === "Breathe in", 6000);
      await sleep(4000);
      await desktop("together-in");
      await until("the breath out", now, (t) => t === "Breathe out", 3000);
      await sleep(4300);
      await desktop("together-out");
      await typeDesk("what time is it");
      note(`in the middle of it: ${(await until("it answers", line, Boolean, 5000)).last}`);
      note(`it went on by itself after ${(await until("it goes on", now, (t) => t === "Breathe in", 10000)).ms} ms`);
      await d("key 27");
      note(`Esc: ${(await until("it ends", line, (t) => t.startsWith("We'll leave it there"), 3000)).last}`);

      await typeDesk("remind me to stretch in 3 seconds");
      note(`the reminder: ${(await until("it takes that", line, (t) => t && !t.startsWith("We'll"), 8000)).last}`);
      await until("the reminder comes, with a key", () => desk.locator('.bst-bubble [data-key="do"]').allInnerTexts(), (k) => k.join() === "Stretch with me", 15000);
      await sleep(500);
      await desktop("together-reminder");
      await press("do");
      await until("it says how", line, (t) => t.startsWith("Stand up, or stay in your chair"), 4000);
      await press("pause"); // It says Start now, and Pause from then on.
      await until("it begins", now, (t) => t === "Reach for the ceiling", 3000);
      await sleep(2200);
      await desktop("together-reach");
      await press("next");
      await until("the next one", now, (t) => t === "Lean to your left", 3000);
      await sleep(2200);
      await desktop("together-lean");
      await press("out");
      await until("it ends", line, (t) => t.startsWith("We'll leave it there"), 3000);

      await inTalk();
      await typeDesk("rest my eyes with me");
      await until("it says where to look", line, (t) => t.startsWith("Find something far away"), 4000);
      await until("it begins", now, (t) => t === "Look far away", 12000);
      const t0 = Date.now();
      await sleep(3000);
      await desktop("together-eyes");
      const { last: over } = await until("it comes to its end", line, Boolean, 40000);
      note(`after ${((Date.now() - t0) / 1000).toFixed(1)} s: ${over}`);
      if (over.split(" ")[0] !== "There." || Math.abs(Date.now() - t0 - 25000) > 1500) throw new Error("it didn't rest for as long as it said");
      await sleep(900);
      await desktop("together-over");
      await closeTalk(front);
    } finally {
      if (await now().catch(() => "")) await d("key 27");
      for (const t of await invoke(dock, "coreapp_timers").catch(() => [])) if (!had.has(t.id)) await invoke(dock, "coreapp_timer_action", { id: t.id, action: "remove" }).catch((e) => note(`the timer is still there: ${e?.message ?? e}`));
    }
  });

  await part("hands", "it sits down and its talk box comes down to it, it holds up a hand that a click or its key meets, and it gets up again", async () => {
    const boxAt = () => desk.locator(".bst-talk-box").evaluate((b) => Math.round(b.getBoundingClientRect().y * devicePixelRatio));
    const says = async (is, ms = 4000) => note(`"${is}" after ${(await until(`it says "${is}"`, line, (t) => t === is, ms)).ms} ms`);
    const front = await fg();
    await openTalk();
    const stood = await boxAt();
    await typeDesk("sit down");
    await says("That's better.");
    const { last: sat, ms } = await until("its talk box comes down to it", boxAt, (y) => y > stood + 40, 5000);
    await sleep(900);
    note(`its talk box went from ${stood} to ${await boxAt()} px, past ${sat} px after ${ms} ms`);
    await desktop("sit");
    await typeDesk("high five");
    await says("Up top.");
    await sleep(900);
    await desktop("five-up");
    // The real pointer on it is your hand. It must not shut the talk box, as a click on it does at other times.
    const w = await d(`win ${PAGE}`);
    await clickDesk(w.w / 2, w.h * 0.8);
    await says("Nice one.", 2000);
    await desktop("five-met");
    if (!(await desk.locator(".bst-talk-box").count())) throw new Error("its hand was met, and its talk box closed");
    await press("do"); // Down low
    await says("Down low.");
    await sleep(700);
    await press("do");
    await says("Too slow.", 2000);
    await sleep(350);
    await desktop("five-slow");
    await typeDesk("fist bump");
    await says("Right here.");
    await sleep(900);
    await desktop("fist");
    await press("do");
    await says("Boom.", 2000);
    await typeDesk("stand up");
    await says("Up I get.");
    await until("its talk box goes back up with it", boxAt, (y) => Math.abs(y - stood) <= 1, 5000);
    await closeTalk(front);
  });

  await part("goes", "it comes to your pointer, sits on the Dock and goes down with it, comes along with you, walks there and back, and stops when it is told to", async () => {
    const ways = await hear(desk, "lens://buddy/desk-way");
    const place = async () => ((w) => ({ x: w.x, y: w.y, middle: w.x + w.w / 2, foot: w.y + w.h }))(await d(`win ${PAGE}`));
    const near = (a, b, by = 3) => Math.abs(a - b) <= by;
    /** Looks at its window all the way there: how long that takes, how evenly, and how far it is from where its page has it at that moment. */
    const along = async (what, start, { picture, at = 1200 } = {}) => {
      const had = (await ways.read()).length, seen = [], t0 = Date.now();
      let there = false, told = [];
      const watching = (async () => {
        while (!there && Date.now() - t0 < 20000) {
          await sleep(120);
          told = (await ways.read()).slice(had).map((e) => e.payload);
          there = told.length > 1 && told.at(-1) === null;
        }
      })();
      const taking = picture ? sleep(at).then(() => desktop(picture)) : null;
      const started = start();
      while (!there && Date.now() - t0 < 20000) {
        const from = Date.now(), w = await sampler(`win ${PAGE}`);
        seen.push([(from + Date.now()) / 2, w.x, w.y]);
      }
      await Promise.all([started, watching, taking]);
      if (!there) throw new Error(`${what}: ${told.length ? "it was not there after 20 s" : "it never went"}`);
      const is = await place();
      const { secs, off } = await desk.evaluate(async ([legs, at, seen, x, y]) => {
        const { moved, longOf } = await import("/src/buddy/way.ts");
        const got = (t) => legs.reduce((all, l) => { const m = moved(l, Math.min(Math.max(t, 0), l.secs)); t -= l.secs; return [all[0] + m.x, all[1] + m.y]; }, [0, 0]);
        const secs = longOf(legs), all = got(secs), from = [x - all[0], y - all[1]];
        const during = seen.filter(([t]) => t >= at && t <= at + secs * 1000);
        return { secs, off: during.map(([t, wx, wy]) => { const [dx, dy] = got((t - at) / 1000); return Math.round(Math.hypot(wx - from[0] - dx, wy - from[1] - dy)); }).sort((a, b) => a - b) };
      }, [told.at(-2).legs, told.at(-2).at, seen, is.x, is.y]);
      const moves = seen.filter((s, i) => i && (s[1] !== seen[i - 1][1] || s[2] !== seen[i - 1][2])).length;
      note(`${what}: ${secs.toFixed(1)} s, ${told.at(-2).legs.map((l) => l.kind).join(" ")}; its window moved ${Math.round(moves / secs)} times a second, ${off[Math.floor(off.length / 2)]} px from its page in the middle, ${off.at(-1)} at most (${off.length} looks)`);
      if (moves / secs < 8) throw new Error(`${what}: its window hardly moved on the way`);
      return { ...is, secs };
    };
    const tells = (say) => async () => note(`"${say}": ${(await ask(studio, say)).text}`);
    /** Said to Lens instead of to it. */
    const lens = (text) => async () => {
      const intent = await invoke(dock, "ai_intent", { text });
      if (intent?.action !== "ask_buddy") throw new Error(`"${text}" was read as ${JSON.stringify(intent)}`);
      await invoke(dock, "ai_run_intent", { intent });
    };
    const side = async () => (await invoke(dock, "buddy_desk_hit", { rects: [] })).side;

    await d("move 1180 330");
    const came = await along("come here", tells("come here"), { picture: "goes-walk" });
    await sleep(700);
    await desktop("goes-came");
    if (Math.abs(came.middle - 1180) > 230 || came.y > 330 || came.foot < 330) throw new Error(`the pointer is at 1180, 330 and it stands at ${JSON.stringify(came)}`);

    // Where its seat is over the foot of its window (edge.rs `under`), on this screen.
    const SEAT = 73;
    const sat = await along("sit on the Dock", tells("sit on the Dock"), { picture: "goes-leap" });
    const top = (await d("win Lens Dock")).y + (await dock.evaluate(() => Math.round(document.querySelector(".dock-pill").getBoundingClientRect().top * devicePixelRatio)));
    note(`it sits at ${sat.foot - SEAT}, on a Dock whose top is at ${top}`);
    await until("it is on the Dock", side, (x) => x === "dock", 3000);
    await sleep(900);
    await desktop("goes-dock");
    if (!near(sat.foot - SEAT, top)) throw new Error("it does not sit on the Dock's top edge");
    // The Dock slides away under it, and comes back.
    const was = (await invoke(dock, "get_config")).dock.autoHide;
    const onFloor = async () => ({ ...(await place()), floor: ((w) => w.y + w.h)(await d("work")) });
    try {
      await d("move 800 80");
      await setConfig(s, (c) => { c.dock.autoHide = "always"; });
      await until("it goes down with the Dock", onFloor, (p) => near(p.foot - SEAT, p.floor), 8000);
      await sleep(600);
      await desktop("goes-dock-away");
    } finally {
      await setConfig(s, (c) => { c.dock.autoHide = was; });
    }
    await until("it comes up with the Dock", place, (p) => near(p.foot - SEAT, top), 8000);

    // Real words in its own talk box, which closes by itself: it is in the way of someone who is to be followed.
    const front = await fg();
    await openTalk();
    await typeDesk("follow me");
    await until('it says "After you."', line, (t) => t === "After you.", 4000);
    await until("its talk box closes by itself", () => desk.locator(".bst-talk-box").count(), (n) => n === 0, 7000);
    await until("the app in front before has the keyboard again", fg, (t) => t === front, 5000);
    const with1 = await along("follow me", () => d("move 330 420"));
    if (Math.abs(with1.middle - 330) > 230) throw new Error(`the pointer is at 330 and it came to ${with1.middle}`);
    const with2 = await along("and again", () => d("move 1250 420"));
    if (Math.abs(with2.middle - 1250) > 230) throw new Error(`the pointer is at 1250 and it came to ${with2.middle}`);
    await desktop("goes-follows");
    await tells("stay here")();
    await d("move 330 420");
    await sleep(2500);
    if (!near((await place()).x, with2.x)) throw new Error("it came along after it was told to stay");

    const before = await place(), walked = await along("go for a walk", tells("go for a walk"));
    if (!near(walked.x, before.x) || !near(walked.y, before.y)) throw new Error(`it walked from ${before.x}, ${before.y} and came back to ${walked.x}, ${walked.y}`);
    const ran = await along("take Buddy for a run, and stop", async () => {
      await lens("take Buddy for a run")();
      await sleep(900);
      await tells("stay here")();
    });
    note(`told to stay, it stands at ${ran.x}, ${ran.y}`);
    await sleep(1000);
    if (near(ran.x, walked.x, 20) || !near((await place()).x, ran.x)) throw new Error("it did not stop on its way");

    const home = await along("put Buddy back in his corner", lens("put Buddy back in his corner"));
    await desktop("goes-home");
    note(`its corner: ${home.x}, ${home.y}`);

    // With them off it is there at once, and does there what it was asked for.
    await d("animations off");
    await sleep(1500);
    await d("move 900 420");
    const told = (await ways.read()).length;
    await tells("come here and wave")();
    await until("it is there at once", place, (p) => Math.abs(p.middle - 900) < 230 && p.y < 420 && p.foot > 420, 3000);
    if ((await ways.read()).length !== told) throw new Error("it was told of a way with Windows' animations off");
    await d("animations on");
    await d("move 800 80");
    await ways.stop();
  });

  await part("called", "said to it by name in Lens search, it answers where it is: on the desktop, or in the studio", async () => {
    const call = async (text, where, want) => {
      const intent = await invoke(dock, "ai_intent", { text });
      if (intent?.action !== "ask_buddy") throw new Error(`"${text}" was read as ${JSON.stringify(intent)}`);
      const t0 = Date.now();
      await invoke(dock, "ai_run_intent", { intent });
      const { last } = await until(`its answer to "${text}"`, () => where.evaluate(() => document.querySelector(".bst-bubble.is-reply p")?.textContent ?? ""), (t) => want.test(t), 10000);
      note(`${Date.now() - t0} ms  "${text}": ${last}`);
    };
    await call("Buddy, what's 12 times 8", desk, /96/);
    await sleep(700);
    await desktop("called");
    await invoke(dock, "buddy_desk_set", { on: false });
    try {
      await until("it leaves the desktop", () => d(`style ${PAGE}`), (w) => !w.visible, 8000, 200);
      await call("hey Buddy, what's 7 times 8", studio, /56/);
    } finally {
      await invoke(dock, "buddy_desk_set", { on: true });
      await until("it comes back", () => d(`style ${PAGE}`), (w) => w.found && w.visible, 30000, 200);
      // Its window was closed meanwhile, so this is another page.
      desk = await page(s, "deskbuddy", 20000);
    }
  });

  await part("shows", "it shows things in other apps: what is under the pointer, where a command is in Notepad's menus with a ring round each press, \"Press it for me\", and the steps of an AI", async () => {
    await invoke(dock, "buddy_desk_film", { on: true });
    await d("notepad close").catch(() => {});
    await d("notepad normal");
    await until("Notepad comes to the front", fg, (x) => /Notepad/i.test(x), 15000);
    await sleep(1500);
    const pad = await d("fg"), news = await hear(desk, "lens://pc/show");
    const wrong = [];
    /** One of these tells what is wrong with it, and the rest is tried all the same. */
    const check = async (what, run) => {
      try {
        await run();
      } catch (e) {
        wrong.push(`${what}: ${String(e?.message || e).slice(0, 400)}`);
        note(`WRONG: ${wrong.at(-1)}`);
        const told = (await news.read().catch(() => [])).slice(-4).map(({ at, payload: p }) => `${at} ${p.how} "${p.name}"`);
        note(`told last: ${told.join(", ")}; the ring by the program: ${JSON.stringify(await invoke(dock, "presence_ring").catch(() => null))?.slice(0, 300)}; in front: ${await fg()}`);
        await desktop(`shows-wrong-${wrong.length}`).catch(() => {});
      }
      // Nothing of it may be in the way of the next one: a menu that is open, a ring, or its talk box.
      await invoke(dock, "pc_show_say", { id: null, word: "stop" }).catch(() => {});
      for (let i = 0; i < 3; i++) await d("key 27");
      await home().catch((e) => note(e.message));
    };
    const place = async () => ((w) => `${w.x} ${w.y} ${w.w} ${w.h}`)(await d(`win ${PAGE}`));
    /** Waits until its window has stood still for a moment. */
    const stands = async (ms = 12000) => {
      let was = "", since = Date.now();
      for (const t0 = since; Date.now() - since < 500; await sleep(40)) {
        if (Date.now() - t0 > ms) throw new Error("it doesn't stand still");
        const now = await place();
        if (now !== was) [was, since] = [now, Date.now()];
      }
      return since;
    };
    await d("move 800 80");
    await stands();
    const left = await place();
    const home = async () => {
      const { ms } = await until("it goes back to where it was", place, (p) => p === left, 20000, 100);
      if (ms > 200) note(`back where it was ${ms} ms later`);
      await stands();
    };
    /** The ring as its page draws it, in px of the screen. It is on no picture: nothing that takes the screen gets it. */
    const ring = async () =>
      (await surfaces(s).presence?.evaluate(() => {
        const on = document.querySelector(".pr-here[data-on]"), r = on?.getBoundingClientRect();
        return on && { at: [r.x, r.y, r.width, r.height].map((v) => Math.round(v * devicePixelRatio)), round: "round" in on.dataset, says: document.querySelector(".pr-says[data-on]")?.textContent ?? "" };
      }).catch(() => null)) ?? null;
    const near = (r, [x, y, w, h]) => !!r && [x - 4, y - 4, w + 8, h + 8].every((v, i) => Math.abs(v - r.at[i]) <= 3);
    const box = (m) => [m.x, m.y, m.w, m.h];
    /** The ring is where Windows itself has that line of the menus. */
    const rings = async (way, ms = 5000) => {
      const { last } = await until(`the ring is round ${way}`, async () => ({ ring: await ring(), menu: await d(`menu ${way}`) }), (x) => x.menu.shown && near(x.ring, box(x.menu)), ms, 20);
      return last.menu;
    };
    /** Neither its body nor its words are over a place. */
    const leavesFree = async (what, m) => {
      await stands();
      const w = await d(`win ${PAGE}`);
      const { body, says } = await desk.evaluate(([x, y]) => {
        const px = devicePixelRatio, on = (r, a, b, c, e) => [x + (r.x + r.width * a) * px, y + (r.y + r.height * b) * px, r.width * c * px, r.height * e * px].map(Math.round);
        const words = document.querySelector(".bst-bubble")?.getBoundingClientRect();
        // The figure without its arms, in its box.
        return { body: on(document.querySelector(".dbd-figure").getBoundingClientRect(), 0.3, 0.09, 0.4, 0.74), says: words ? on(words, 0, 0, 1, 1) : null };
      }, [w.x, w.y]);
      note(`${what} is at ${box(m)}; it stands at ${body}, and its words at ${says}`);
      for (const [name, r] of [["its body", body], ["its words", says]]) {
        if (r && r[0] < m.x + m.w && r[0] + r[2] > m.x && r[1] < m.y + m.h && r[1] + r[3] > m.y) throw new Error(`${name} cover ${what}`);
      }
    };
    const says = () => desk.evaluate(() => document.querySelector(".bst-bubble.is-reply p, .bst-bubble.is-step p")?.textContent.trim() ?? "");
    /** Asked in its own talk box, with real keys. `x`, `y`: where the pointer is by then, instead of on it. */
    const asks = async (say, want, x, y) => {
      await inTalk();
      if (x) await d(`move ${Math.round(x)} ${Math.round(y)}`);
      const t = await typeDesk(say);
      const { last } = await until(`its answer to "${say}"`, says, (l) => want.test(l), 12000, 20);
      note(`${Date.now() - t} ms  "${say}": ${last}`);
      return t;
    };
    const hears = async (from, how, ms = 6000) => (await until(`"${how}"`, async () => (await news.read()).slice(from).map((e) => e.payload), (all) => all.some((n) => n.how === how), ms)).last;

    await check("what is under the pointer", async () => {
      const edit = await d("menu Edit");
      let first = true;
      // Said, and not typed: then the pointer is on what is meant. Those without words to look for are only noted.
      for (const [what, x, y, want] of [
        ["Edit in Notepad's menu bar", edit.x + edit.w / 2, edit.y + edit.h / 2, /\bEdit\b.*Notepad/],
        ["Lens's own red button on Notepad", pad.x + pad.w - 18, pad.y + 15, /Close/],
        ["Notepad's page", pad.x + pad.w / 2, pad.y + pad.h / 2, /Notepad/],
        ["its status bar", pad.x + pad.w * 0.66, pad.y + pad.h - 12, /^That says ".*Ln \d+, Col/],
        ["its scroll bar", pad.x + pad.w - 9, pad.y + pad.h * 0.4],
        ["the Start button", 556, 876],
        ["the clock", 1534, 876],
        ["the Dock", 955, 824],
        ["an icon on the desktop", 30, 28],
        ["the desktop", 1590, 500],
      ]) {
        await d(`move ${Math.round(x)} ${Math.round(y)}`);
        await sleep(200);
        const t = Date.now(), answer = await invoke(dock, "pc_show", { say: "what's this?", typed: false, need: "any" }).catch((e) => ({ news: { words: `(${e.message})` } }));
        const ms = Date.now() - t, is = answer?.news;
        note(`${ms} ms  ${what}: ${is?.words}${is?.at ? `  [${is.kind}, ${is.at}]` : ""}`);
        if (want && !want.test(is?.words ?? "")) throw new Error(`${what} is "${is?.words}"`);
        if (want && is.at) {
          // The first one since Lens started has to wait for its window.
          const { ms: up } = await until(`the ring is round ${what}`, ring, (r) => near(r, is.at), first ? 12000 : 3000, 20);
          if (first) note(`the first ring was up after another ${up} ms`);
          first = false;
          // For as long as it takes to read, also round what has a state of its own, such as a menu.
          await sleep(900);
          if (!near(await ring(), is.at)) throw new Error(`the ring round ${what} went again at once`);
        }
      }
      const whose = await invoke(dock, "pc_show", { say: "whose window is this?", typed: false, need: "any" });
      note(`whose window: ${whose?.news?.words}`);
      const mouse = await invoke(dock, "pc_show", { say: "where's my mouse?", typed: false, need: "any" });
      note(`the pointer: ${mouse?.news?.words}`);
      await until("the ring is round the pointer", ring, (r) => r?.round, 2000, 20);
    });

    await check("typed where it stands, it waits for the pointer", async () => {
      const help = await d("menu Help");
      await asks("what's this?", /^Rest your pointer on it\.$/);
      const t = Date.now();
      await d(`move ${help.x + 12} ${help.y + 9}`);
      await until("it says what is there", says, (l) => /\bHelp\b/.test(l), 6000);
      note(`${Date.now() - t} ms after the pointer came to rest: ${await says()}`);
      await asks("and this?", /\bEdit\b/, ...(({ x, y }) => [x + 12, y + 9])(await d("menu Edit")));
    });

    await check("where a command is, and the ring goes on with each press", async () => {
      const from = (await news.read()).length;
      const t = await asks("where's Word Wrap?", /in the menu "Format"/);
      let menu = await rings("Format");
      note(`the ring was up ${Date.now() - t} ms after Enter, and it stood there after ${(await stands()) - t} ms`);
      await sleep(900);
      await desktop("shows-format");
      await leavesFree("Format", menu);
      // Notepad is pushed aside by its title bar, on the other side of him, and the ring goes along.
      const bar = `${pad.x + 900} ${pad.y + 14}`;
      note(`on its title bar is ${JSON.stringify(await d(`at ${bar}`))}`);
      await d(`drag ${bar} ${pad.x + 1020} ${pad.y + 64} 20 12`);
      await sleep(300);
      const now = await d("fg");
      if (now.x === pad.x) throw new Error(`Notepad didn't move; in front is ${JSON.stringify(now)}`);
      const moved = await rings("Format");
      note(`Notepad moved by ${moved.x - menu.x}, ${moved.y - menu.y}, and the ring with it`);
      menu = moved;
      await d(`click ${menu.x + 12} ${menu.y + 9}`);
      const next = (await hears(from, "next")).find((n) => n.how === "next");
      note(`then it says: ${next.words}`);
      const wrap = await rings("Format>Word Wrap");
      await sleep(900);
      await desktop("shows-word-wrap");
      await leavesFree("Word Wrap", wrap);
      if (!/Word Wrap/.test(await says())) throw new Error(`its bubble says "${await says()}"`);
      const { wraps: was } = await d("notepadtext");
      await d(`click ${wrap.x + 40} ${wrap.y + 10}`);
      await hears(from, "used");
      await until("the ring goes", ring, (r) => !r, 3000);
      await until("Notepad's lines wrap", () => d("notepadtext"), (n) => n.wraps !== was, 4000);
      await sleep(500);
      await desktop("shows-used");
    });

    await check("it presses it for them", async () => {
      await asks("where's Time/Date?", /in the menu "Edit"/);
      await rings("Edit");
      await stands();
      await desktop("shows-press");
      await press("do");
      const { ms, last } = await until("the time is in Notepad", () => d("notepadtext"), (n) => /\d:\d\d/.test(n.text ?? ""), 12000);
      note(`${ms} ms after "Press it for me", Notepad has "${last.text.trim()}", and it says: ${await says()}`);
      await until("the ring goes", ring, (r) => !r, 4000);
    });

    await check("a step that isn't there", async () => {
      const say = 'click "Edit" in Notepad, then click "Purple elephant"';
      await asks(say, /Nothing called "Purple elephant"/);
      const { ms } = await until("the menu closes", () => d("menu Edit>Undo"), (m) => !m.shown, 2000, 20);
      const box = await desk.locator(".bst-talk-box").evaluate((b) => ({ has: b.value, marked: b.value.slice(b.selectionStart, b.selectionEnd) }));
      note(`the menu that was opened for it is closed ${ms} ms later, and what was said is back in the box: ${JSON.stringify(box)}`);
      if (box.has !== say || box.marked !== say) throw new Error("what was said isn't in the box to be changed or typed over");
      await asks("what time is it", /\d:\d\d/);
    });

    await check("what things are, one after the other", async () => {
      const from = (await news.read()).length;
      await asks("tell me as I point", /^Rest your pointer on anything/);
      for (const what of ["View", "Edit"]) {
        const m = await d(`menu ${what}`), t = Date.now();
        await d(`move ${m.x + 12} ${m.y + 9}`);
        await until(`it says what "${what}" is`, says, (l) => l.includes(`"${what}"`), 5000, 20);
        const told = Date.now() - t;
        await until(`the ring is round ${what}`, ring, (r) => near(r, box(m)), 3000, 20);
        note(`${told} ms after the pointer came there: ${await says()}`);
      }
      await sleep(600);
      await desktop("shows-each");
      await d("key 27");
      await hears(from, "stopped");
      await until("the ring goes", ring, (r) => !r, 3000);
    });

    await check("what isn't there", async () => {
      await asks("where's Page Break in Notepad?", /Page Break/);
      if (await ring()) throw new Error("there is a ring for something that isn't there");
    });

    if (claudeCode) {
      await studio.locator('.bst-rail [data-choice="voice"]').evaluate((b) => b.click());
      await studio.locator('.bst-brains [data-choice="claude-plan"]').evaluate((b) => b.click());
      await studio.locator('.bst-plan[data-step="ready"]').waitFor({ timeout: 30000 });
      /** The stand-in for Claude shows a control, with these words. */
      const claude = async (on, words) => {
        await inTalk();
        const t = await typeDesk(`would you use lens_pc_show ${JSON.stringify({ window: "Notepad", on, say: words })} for me`);
        await until("the step is in its bubble", says, (l) => l.includes(words), 40000);
        const menu = await rings(on);
        note(`${Date.now() - t} ms after Enter it shows ${on}: ${await says()}`);
        await stands();
        return menu;
      };
      const told = async (want) => note(`Claude heard: ${(await until("what Claude heard", says, (l) => want.test(l), 20000)).last.slice(0, 260)}`);

      await check("an AI's step, pressed by the person", async () => {
        const menu = await claude("Edit", "Undo is in Edit, so press that.");
        await desktop("shows-step");
        await leavesFree("Edit", menu);
        await d(`click ${menu.x + 12} ${menu.y + 9}`);
        await told(/^It said: The user pressed "Edit"/);
      });
      await check("an AI's step, and Next", async () => {
        await claude("View", "The status bar is in View.");
        await press("next");
        await told(/^It said: The user says that step is done/);
      });
      await check('an AI\'s step, and "Do it for me"', async () => {
        await claude("Format", "The font is in Format.");
        await press("do");
        await told(/^It said: The user had Lens do that step/);
        await desktop("shows-did");
      });
      await check("an AI's step, and Stop", async () => {
        await claude("Help", "Its version is in Help.");
        await press("out");
        await until("the ring goes", ring, (r) => !r, 4000);
      });
      await studio.locator('.bst-brains [data-choice="lens"]').evaluate((b) => b.click());
    } else note("no steps of an AI tried: there is no Claude Code on this PC");

    await news.stop();
    await d("move 800 80");
    if (wrong.length) throw new Error(wrong.join("\n      "));
  });

  await part("watches", "\"watch me\": what you do in an app becomes steps, typed text too but never a password; it does them, keeps them and runs them by their name", async () => {
    const BAR = "Lens is watching", SECRET = "hunter2";
    await invoke(dock, "buddy_desk_film", { on: true });
    await d("notepad close").catch(() => {});
    await d("notepad normal");
    await until("Notepad comes to the front", fg, (x) => /Notepad/i.test(x), 15000);
    await sleep(1500);
    const pad = await d("fg"), news = await hear(dock, "lens://pc/watch"), wrong = [];
    const routines = await invoke(dock, "magic_get"), settings = await invoke(dock, "get_config");
    const all = async () => (await news.read()).map((e) => e.payload);
    const last = async () => (await all()).at(-1) ?? { how: "", steps: [], line: "" };
    /** One of these tells what is wrong with it, and the rest is tried all the same. */
    const check = async (what, run) => {
      try {
        await run();
      } catch (e) {
        wrong.push(`${what}: ${String(e?.message || e).slice(0, 400)}`);
        note(`WRONG: ${wrong.at(-1)}`);
        for (const n of (await all().catch(() => [])).slice(-5)) note(`told: ${n.how} "${n.line}" ${JSON.stringify(n.steps)}`);
        note(`in front: ${await fg()}; the bar: ${JSON.stringify(await d(`style ${BAR}`))}`);
        await desktop(`watches-wrong-${wrong.length}`).catch(() => {});
        await invoke(dock, "pc_watch_say", { word: "drop" }).catch(() => {});
        await invoke(dock, "pc_watch", { say: "forget it" }).catch(() => {});
      }
      for (let i = 0; i < 2; i++) await d("key 27");
    };
    /** Waits until something like that is among the steps. `t`: when it was done. */
    const noted = async (want, t, ms = 5000) => {
      const { last: n } = await until(`${want} is a step`, last, (n) => want.test(n.steps.join("\n")), ms, 15);
      note(`noted ${Date.now() - t} ms after it was done: ${n.line}`);
      return n.steps;
    };
    const says = () => desk.evaluate(() => document.querySelector(".bst-bubble.is-reply p, .bst-bubble.is-trouble p")?.textContent.trim() ?? "");
    const asks = async (say, want, ms = 15000) => {
      await inTalk();
      const t = await typeDesk(say);
      const { last: line } = await until(`its answer to "${say}"`, says, (l) => want.test(l), ms, 20);
      note(`${Date.now() - t} ms  "${say}": ${line}`);
      return t;
    };
    /** The real pointer on a key of the bar. */
    const key = async (id) => {
      const w = await d(`win ${BAR}`), [x, y] = await surfaces(s).watchbar.locator(`[data-key="${id}"]`).evaluate((b) => ((r, px) => [(r.x + r.width / 2) * px, (r.y + r.height / 2) * px])(b.getBoundingClientRect(), devicePixelRatio));
      await d(`click ${w.x + Math.round(x)} ${w.y + Math.round(y)}`);
    };
    const words = () => surfaces(s).watchbar.evaluate(() => [...document.querySelectorAll(".pr-watch-words b, .pr-watch-line")].map((e) => e.textContent.trim()).join(" / "));
    /** A spot on Notepad's page that nothing stands in front of. */
    const page0 = async () => {
      for (const [fx, fy] of [[0.4, 0.35], [0.7, 0.35], [0.25, 0.6], [0.6, 0.6], [0.15, 0.3]]) {
        const x = Math.round(pad.x + pad.w * fx), y = Math.round(pad.y + pad.h * fy);
        if (/Notepad/i.test((await d(`at ${x} ${y}`)).title)) return `${x} ${y}`;
      }
      throw new Error("Notepad's page is covered");
    };
    const letters = async () => ((await d("notepadtext")).text ?? "").split("Dear team,").length - 1;
    let steps = [], wraps = false;

    await check("it watches, and what is pressed and typed becomes steps", async () => {
      await asks("let me show you how to do the weekly note", /^Go ahead, I'm watching/, 20000);
      const bar = await d(`style ${BAR}`), at = await d(`win ${BAR}`);
      note(`the bar is at ${[at.x, at.y, at.w, at.h]}: ${JSON.stringify(bar)}, "${await words()}"`);
      if (!bar.visible || !bar.topmost || !bar.noactivate) throw new Error("the bar isn't up as it should be");
      // The first press goes to Notepad, and is no step by itself.
      await d(`click ${await page0()}`);
      await until("Notepad has the keyboard", fg, (x) => /Notepad/i.test(x), 4000);
      ({ wraps } = await d("notepadtext"));
      // Quick, like somebody who knows the way.
      const format = await d("menu Format");
      await d(`click ${format.x + 12} ${format.y + 9}`);
      const { last: wrap } = await until("the menu is open", () => d("menu Format>Word Wrap"), (m) => m.shown, 3000, 20);
      let t = Date.now();
      await d(`click ${wrap.x + 40} ${wrap.y + 10}`);
      steps = await noted(/"Word Wrap"/, t);
      await sleep(500);
      steps = (await last()).steps;
      if (!new RegExp(`turn ${wraps ? "off" : "on"} "Word Wrap"`).test(steps.join("\n"))) throw new Error(`it doesn't know that it was turned ${wraps ? "off" : "on"}: ${JSON.stringify(steps)}`);
      await desktop("watches-on");
      await d(`click ${await page0()}`);
      await d("type Dear team,");
      await d("key 13");
      t = Date.now();
      await d("key 116");
      steps = await noted(/F5/, t);
      if (!/"Dear team,"/.test(steps.join("\n"))) throw new Error(`what was typed is no step: ${JSON.stringify(steps)}`);
      note(`the bar: "${await words()}"`);
      await sleep(400);
      await desktop("watches-steps-so-far");
      const { lens, pages } = await d("cpu 4");
      note(`while it watches and nothing happens Lens takes ${lens} % of a core, and its pages ${pages} %`);
      // "Not that one", and then the same again.
      const n = steps.length;
      await key("back");
      const { last: less } = await until("the last step is gone", last, (x) => x.how === "back", 3000, 20);
      if (/F5/.test(less.steps.join("\n"))) throw new Error(`it is still there: ${JSON.stringify(less.steps)}`);
      if (!/Notepad/i.test(await fg())) throw new Error("the bar took the keyboard");
      note(`"Not that one": ${less.line}, and ${less.steps.length} of ${n} lines are left`);
      t = Date.now();
      await d("key 116");
      steps = await noted(/F5/, t);
      // What it is told meanwhile is a step as well.
      await asks("hide the Dock", /Dock/i);
      steps = await noted(/hide the dock/i, Date.now());
    });

    await check("it asks what to do with them", async () => {
      await asks("done", /^That's \d+ steps\. Keep them as "Weekly note"\?$/);
      steps = (await last()).steps;
      const shown = await desk.evaluate(() => [...document.querySelectorAll(".bst-bubble-steps li")].map((l) => l.textContent.trim()));
      note(`its list: ${JSON.stringify(shown)}`);
      if (shown.length !== steps.length || steps.length < 4) throw new Error(`it has ${steps.length} steps: ${JSON.stringify(steps)}`);
      if ((await d(`style ${BAR}`)).visible) throw new Error("the bar is still there, and he asks already");
      await sleep(600);
      await desktop("watches-asks");
    });

    await check("it does them", async () => {
      const had = await letters(), t = Date.now();
      await press("say-0");
      const { last: line } = await until("it has done them", says, (l) => /^Did /.test(l), 60000, 50);
      note(`${Date.now() - t} ms after "Do it now": ${line}`);
      if (!/^Did all \d+ steps\./.test(line)) throw new Error("not all of them worked");
      const now = await d("notepadtext");
      if ((await letters()) !== had + 1) throw new Error(`Notepad has "${now.text}"`);
      if (now.wraps === wraps) throw new Error("Word Wrap went back");
      await desktop("watches-did");
    });

    await check("it keeps them, and runs them by their name", async () => {
      const t = Date.now();
      await press("do");
      await until("it is kept", says, (l) => /^Kept as "Weekly note"/.test(l), 5000);
      const kept = (await invoke(dock, "magic_get")).routines.find((r) => r.name === "Weekly note");
      note(`${Date.now() - t} ms after "Keep it": ${await says()} ${JSON.stringify(kept?.steps)}`);
      if (JSON.stringify(kept?.steps) !== JSON.stringify(steps)) throw new Error("the routine has other steps");
      for (const say of ["do the weekly note", "run my weekly note again", "start the weekly note routine", "weekly note"]) {
        const intent = await invoke(dock, "ai_intent", { text: say });
        if ((intent?.action === "run_routine") !== (say !== "weekly note")) throw new Error(`"${say}" was read as ${JSON.stringify(intent)}`);
      }
      const had = await letters();
      await asks("run the weekly note", /^Weekly note (is done\.|did|didn't)/, 60000);
      if ((await letters()) !== had + 1 || !/is done/.test(await says())) throw new Error(`Notepad has "${(await d("notepadtext")).text}"`);
    });

    await check("a password is never noted, and the bar asks where no Buddy is", async () => {
      await invoke(dock, "buddy_desk_set", { on: false });
      await until("it leaves the desktop", () => d(`style ${PAGE}`), (w) => !w.visible, 8000, 200);
      try {
        await d("signin open");
        await until("the sign-in window comes to the front", fg, (x) => x === "Try sign-in", 8000);
        const parts = async () => (await d("parts Try sign-in")).all;
        const has = await parts(), [name, word] = has.filter((p) => /edit/.test(p.is)), named = (says) => has.find((p) => p.says === says);
        const click = (p) => d(`click ${p.x + 12} ${p.y + Math.round(p.h / 2)}`);
        const said = async () => (await parts()).find((p) => /^(Hello|Nobody)/.test(p.says))?.says;
        const from = (await all()).length, t = Date.now();
        const answer = await invoke(dock, "pc_watch", { say: "watch me" });
        note(`${Date.now() - t} ms  "watch me": ${answer?.came}, ${answer?.text}`);
        await click(name);
        await d("type Ada");
        await click(word);
        await d(`type ${SECRET}`);
        await click(named("Keep me signed in"));
        const at = Date.now();
        await click(named("Go on"));
        await noted(/"Go on"/, at);
        // These hands are quicker than any person's. What a box is a moment later says what they did to it.
        const got = (await until("it knows that the box was ticked", last, (n) => /turn on "Keep me signed in"/.test(n.steps.join("\n")), 3000, 20).catch(last)).last?.steps ?? (await last()).steps;
        note(`it noted: ${JSON.stringify(got)}, and the window says "${await said()}"`);
        const told = (await all()).slice(from);
        if (!told.some((n) => n.how === "not" && /password/i.test(n.line))) throw new Error("it doesn't say that it left the password out");
        if (JSON.stringify(told).includes(SECRET)) throw new Error("the password is in what it tells");
        if (!/"User name" with "Ada"/.test(got.join("\n")) || !/turn on "Keep me signed in"/.test(got.join("\n"))) throw new Error("a step is missing");
        // What it does itself, such as "Do it now" below, is in there as ever.
        const log = await invoke(dock, "tester_log_get", { after: 0, limit: 5000 });
        if (log.some((l) => l.message.includes(SECRET) || /User name|Keep me signed in/.test(l.message))) throw new Error("the log says what was done in that window");
        await sleep(300);
        await desktop("watches-sign-in");
        await key("done");
        const { last: title } = await until("the bar asks", words, (w) => /Keep them/.test(w), 4000);
        note(`the bar: "${title}"`);
        await sleep(400);
        await desktop("watches-bar");
        await key("try");
        const { ms, last: went } = await until("it has done them", words, (w) => /^Did /.test(w), 40000, 50);
        note(`${ms} ms after "Do it now": "${went}", and the window says "${await said()}"`);
        if (!/^Did all/.test(went) || (await said()) !== "Hello Ada, kept, 2") throw new Error("it didn't do the same again");
        await key("forget");
        await until("the bar goes", () => d(`style ${BAR}`), (w) => !w.visible, 4000);
        if (await invoke(dock, "pc_watch_now")) throw new Error("it still has the steps");
      } finally {
        await d("signin close").catch(() => {});
        await invoke(dock, "buddy_desk_set", { on: true });
        await until("it comes back", () => d(`style ${PAGE}`), (w) => w.found && w.visible, 30000, 200);
        desk = await page(s, "deskbuddy", 20000);
      }
    });

    await check("it stops by itself where the bar can't be seen", async () => {
      await d("notepad close");
      await d("notepad normal");
      await until("Notepad comes to the front", fg, (x) => /Notepad/i.test(x), 15000);
      const answer = await invoke(dock, "pc_watch", { say: "watch me" });
      if (answer?.came !== "watches") throw new Error(`it doesn't watch: ${JSON.stringify(answer)}`);
      await sleep(600);
      const t = Date.now();
      await d("game");
      const { last: n } = await until("it stops", last, (n) => n.how === "ended", 12000);
      note(`${Date.now() - t} ms after an app filled the screen: ${n.line}`);
    });

    await d("notepad close").catch(() => {});
    await invoke(dock, "magic_save", { store: routines });
    await setConfig(s, (c) => { c.dock = settings.dock; });
    await news.stop();
    await d("move 800 80");
    if (wrong.length) throw new Error(wrong.join("\n      "));
  });

  await part("desk-film", "a screenshot leaves it out until the person asks for it", async () => {
    await invoke(dock, "buddy_desk_film", { on: false });
    await sleep(900);
    const off = await d(`style ${PAGE}`);
    await desktop("desk-not-filmed");
    await invoke(dock, "buddy_desk_film", { on: true });
    await sleep(900);
    const on = await d(`style ${PAGE}`);
    note(`affinity ${off.affinity}, then ${on.affinity}`);
    if (off.affinity !== 17 || on.affinity !== 0) throw new Error("its window isn't left out of screenshots, or can't be put in");
  });

  await part("tell-when", "it says when something has happened: a window closed, a download, a busy program", async () => {
    const promised = async (say, want) => {
      const r = await ask(studio, say);
      note(`${r.ms} ms  "${say}": ${r.text}`);
      if (!want.test(r.text)) throw new Error(`"${say}" was not taken as asked`);
    };
    const told = await hear(dock, "lens://told");
    const happened = (title, ms) => until(`"${title}"`, told.read, (all) => all.some((e) => title.test(e.payload.title)), ms, 200);
    // Works on one core for a while, then does nothing: what a render looks like from outside.
    const work = "$end = (Get-Date).AddSeconds(30); while ((Get-Date) -lt $end) {}; Start-Sleep 60";
    const busy = Number((await powershell(`(Start-Process powershell -PassThru -ArgumentList '-NoProfile','-Command','${work}').Id`)).trim());
    const half = join(process.env.USERPROFILE, "Downloads", "try-out.zip.crdownload");
    try {
      // An alarm comes through Do Not Disturb, and so does this.
      await invoke(dock, "set_dnd_cmd", { enabled: true });
      await until("a window for the busy program", () => d("win powershell"), (w) => w.w > 0, 8000, 200).catch((e) => note(e.message));
      await promised("tell me when PowerShell is done", /^Lens will tell you when .*PowerShell/);
      await d("notepad normal");
      await promised("tell me when Notepad closes", /^Lens will tell you when Notepad closes/);
      mkdirSync(join(half, ".."), { recursive: true });
      writeFileSync(half, Buffer.alloc(200_000));
      await promised("let me know when the download is done", /^Lens will tell you when try-out\.zip/);
      await promised("what are you waiting for", /PowerShell .*Notepad to close.* try-out\.zip to download/);
      note(`its list: ${JSON.stringify(await invoke(dock, "tellme_list"))}`);
      for (let i = 2; i < 5; i++) {
        await sleep(1000);
        writeFileSync(half, Buffer.alloc(200_000 * i));
      }
      renameSync(half, half.replace(".crdownload", ""));
      await happened(/^try-out\.zip has finished downloading$/, 12000);
      const toast = await page(s, "notifications", 5000);
      const { last } = await until("the notification", () => toast.locator(".nt-toast").allInnerTexts(), (all) => all.some((t) => /try-out\.zip/.test(t)), 5000);
      note(`it says: ${last.join(" / ").replace(/\s+/g, " ")}`);
      await sleep(400);
      await desktop("told");
      if (!last.some((t) => /Show it/.test(t))) throw new Error("the notification has no way to the file");
      await d("notepad close");
      await happened(/^Notepad has closed$/, 12000);
      const bubble = await desk.evaluate(() => document.querySelector(".bst-bubble p")?.textContent ?? "");
      note(`Buddy on the desktop says: ${bubble}`);
      await happened(/PowerShell looks done$/, 60000);
      for (const e of await told.read()) note(`${e.at} ms: ${e.payload.title}`);
      await until("the list is empty", () => invoke(dock, "tellme_list"), (all) => !all.length, 5000);
      await promised("tell me when the internet goes out", /^Lens will tell you when the internet goes out/);
      await promised("stop waiting", /^Lens has stopped waiting for the internet to go out\.$/);
      if (!/closed/.test(bubble)) throw new Error("Buddy on the desktop didn't say it");
    } finally {
      try { process.kill(busy); } catch {}
      // What it was still waiting for is no part of what comes next.
      for (const w of await invoke(dock, "tellme_list").catch(() => [])) await invoke(dock, "tellme_stop", { id: w.id }).catch(() => {});
      await told.stop();
      await invoke(dock, "set_dnd_cmd", { enabled: false }).catch(() => {});
      for (const f of [half, half.replace(".crdownload", "")]) rmSync(f, { force: true });
    }
  });

  await part("when-do", "it does something then: at once and with Undo, or after a minute's notice with Stop", async () => {
    const notices = await page(s, "notifications", 5000);
    const toasts = () => notices.locator(".nt-toast").allInnerTexts();
    const toast = (label, want, ms) => until(label, toasts, (all) => all.some((t) => want.test(t)), ms, 100);
    const press = (name) => notices.getByRole("button", { name, exact: true }).last().evaluate((b) => b.click());
    const settings = async () => JSON.stringify(await invoke(dock, "get_config"));
    /** Asks for something that has a card of its own, and agrees to it there. */
    const agreed = async (say, want) => {
      const asking = ask(studio, say, 40000).catch((e) => ({ kind: "none", text: e.message }));
      const card = await page(s, "approval", 8000);
      const up = card.locator(".ap-card .ap-primary").first().waitFor({ timeout: 8000 }).then(() => null, () => "nothing came up");
      const instead = await Promise.race([up, asking.then((r) => `it said "${r.text}" (${r.kind})`)]);
      if (instead) {
        const waiting = (await invoke(dock, "list_mcp_actions_cmd")).filter((a) => a.status === "pending").map((a) => a.text);
        const bubble = await studio.locator(".bst-bubble").first().innerText().catch(() => "none");
        const drawn = (await card.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 200);
        note(`no card for "${say}": ${instead}; waiting: ${JSON.stringify(waiting)}; the bubble: ${bubble.replace(/\s+/g, " ")}; the card's page: "${drawn}"; its window: ${JSON.stringify(await d("style Lens: Needs your OK").catch((e) => e.message))}`);
        await desktop("card-later-missing").catch(() => {});
        throw new Error("no card for something put off that needs one");
      }
      await sleep(900);
      const text = (await card.locator(".ap-card").first().innerText()).replace(/\s+/g, " ");
      note(`the card: ${text.slice(0, 260)}`);
      if (!want.test(text)) throw new Error("the card doesn't say what and when");
      await desktop("card-later");
      await card.locator(".ap-card .ap-primary").first().evaluate((b) => b.click());
      const r = await asking;
      note(`"${say}": ${r.text}`);
    };
    try {
      await d("notepad normal");
      const before = await settings();
      const r = await ask(studio, "when Notepad closes, hide the Dock");
      note(`${r.ms} ms: ${r.text}`);
      if (!/^Lens will .* when Notepad closes/.test(r.text)) throw new Error("that was not taken as asked");
      await d("notepad close");
      const { last } = await toast("it says what it did", /Notepad has closed[\s\S]*Undo/, 12000);
      note(`it says: ${last.join(" / ").replace(/\s+/g, " ")}`);
      await until("the setting changes", async () => (await settings()) !== before, Boolean);
      await press("Undo");
      await until("Undo puts it back", async () => (await settings()) === before, Boolean);

      await d("notepad normal");
      await agreed("close Notepad in 5 seconds", /Close Notepad in 5 s.*minute's notice/i);
      const notice = await toast("the notice", /Closing Notepad in \d+ seconds/, 15000);
      note(`the notice: ${notice.last.join(" / ").replace(/\s+/g, " ")}`);
      await desktop("notice");
      await press("Stop");
      await until("nothing is waited for", () => invoke(dock, "tellme_list"), (all) => !all.length, 3000);
      if ((await d("notepadtext")).text === null) throw new Error("Notepad closed although it was stopped");

      // And once to the end, with "stop" typed for a second one.
      await agreed("close Notepad in 5 seconds", /Close Notepad/);
      await toast("the notice comes again", /Closing Notepad in \d+ seconds/, 15000);
      const t0 = Date.now();
      await until("Notepad closes", () => d("notepadtext"), (n) => n.text === null, 75000, 400);
      note(`Notepad closed ${Math.round((Date.now() - t0) / 1000)} s after the notice`);
      if (Date.now() - t0 < 50000) throw new Error("that was no minute");
      await d("notepad normal");
      await agreed("close Notepad in 5 seconds", /Close Notepad/);
      await toast("the third notice", /Closing Notepad in \d+ seconds/, 15000);
      const stop = await ask(studio, "stop");
      note(`"stop": ${stop.text}`);
      if (!/^Lens won't close Notepad/.test(stop.text)) throw new Error('"stop" didn\'t stop it');
    } finally {
      await ask(studio, "stop waiting").catch(() => {});
    }
  });

  await part("every", "it reminds you again and again, lists it, and stops when it is told to", async () => {
    try {
      const r = await ask(studio, "remind me to stretch every hour");
      note(`${r.ms} ms: ${r.text}`);
      if (!/stretch every hour/.test(r.text)) throw new Error("that was not taken as asked");
      const [row] = await invoke(dock, "tellme_list");
      if (row?.often !== "every hour" || !/stretch/.test(row.label)) throw new Error(`Lens Timer would list ${JSON.stringify(row)}`);
      const stop = await ask(studio, "stop reminding me");
      note(`"stop reminding me": ${stop.text}`);
      await until("nothing is waited for", () => invoke(dock, "tellme_list"), (all) => !all.length, 3000);
    } finally {
      await ask(studio, "stop waiting").catch(() => {});
    }
  });

  await part("day", "it says what you missed and what the day holds, in Buddy and wherever else you ask Lens", async () => {
    const missed = await ask(studio, "what did I miss");
    note(`${missed.ms} ms  "what did I miss": ${missed.text}`);
    // By now a few things have finished, and Lens told about each. The notices before them are over.
    if (missed.kind !== "reply" || !/has closed|Asked .* to close/.test(missed.text)) throw new Error("it doesn't say what came");
    if (/in a minute/.test(missed.text)) throw new Error("it still names a notice that is over");
    const today = await ask(studio, "what's my day like");
    note(`${today.ms} ms  "what's my day like": ${today.text}`);
    if (!/^It's \w+day, /.test(today.text)) throw new Error("it doesn't say which day it is");
    // Search and Voice ask Lens Core, which asks the notification window for the words.
    const said = await hear(dock, "lens://ai/delta");
    try {
      const intent = await invoke(dock, "ai_intent", { text: "what's on tomorrow" });
      if (intent?.action !== "catch_up") throw new Error(`"what's on tomorrow" was read as ${JSON.stringify(intent)}`);
      await invoke(dock, "ai_run_intent", { intent });
      const { ms, last } = await until("Lens Core says it too", said.read, (all) => all.length > 0, 8000);
      note(`${ms} ms  "what's on tomorrow": ${last.map((e) => e.payload.text).join("")}`);
      if (!/^Tomorrow is \w+day/.test(last[0].payload.text)) throw new Error("that is no answer");
    } finally {
      await said.stop();
    }
  });

  await part("desk-quiet", "it costs little while nobody is looking, and Lens stays quick", async () => {
    await invoke(dock, "hide_surface", { label: "buddy" }).catch(() => {});
    await d("move 800 80");
    await sleep(4000);
    const f = sampler("freeze 6000");
    const c = await d("cpu 8");
    const z = await f;
    note(`with Buddy out: Lens ${c.lens} %, its pages ${c.pages} % of one of ${c.cores} cores; the main thread answered within ${z.mainMaxMs} ms`);
    await invoke(dock, "buddy_desk_set", { on: false });
    await sleep(4000);
    const without = await d("cpu 8");
    note(`without: Lens ${without.lens} %, its pages ${without.pages} %`);
    await invoke(dock, "buddy_desk_set", { on: true });
    await until("it comes back", () => d(`style ${PAGE}`), (w) => w.found && w.visible, 30000, 200);
    if (z.mainMaxMs > 1000 || z.hung) throw new Error(`Lens's main thread took ${z.mainMaxMs} ms (${z.hung} times not at all)`);
  });

  await part("desk-game", "it hides over a full screen app and comes back", async () => {
    await d("notepad normal");
    await sleep(800);
    await d("game");
    await until("it hides", () => d(`style ${PAGE}`), (w) => !w.visible, 8000, 200);
    await d("notepad close");
    await until("it comes back", () => d(`style ${PAGE}`), (w) => w.visible, 12000, 200);
  });

  await part("voice", "Lens makes its own voice, with every word's place in it, and says when nothing can play it", async () => {
    for (const [what, script] of Object.entries(THIS_PC)) {
      const out = await powershell(script).catch((e) => String(e.message));
      for (const l of `${what}: ${out}`.split(/\r?\n/).filter(Boolean).slice(0, 14)) note(l.slice(0, 260));
    }
    const timed = async (cmd, args) => {
      const t = Date.now();
      const v = await invoke(dock, cmd, args);
      return { v, ms: Date.now() - t };
    };
    for (const older of [false, true]) {
      const { v, ms } = await timed("voice_list_tts_voices", { older });
      note(`${older ? "with the older ones" : "voices"} (${ms} ms): ${v.map((x) => `${x.name} ${x.language}`).join(", ")}`);
      if (!v.length) throw new Error("no voice found on this PC");
    }
    // Eight words, and what an old code page would spoil.
    const text = "It’s 7°C at the Café. That’s all. Bye.";
    const seconds = (x) => (x.sound.length * 3) / 4 / 2 / x.rate;
    const { v: made, ms } = await timed("voice_sound", { text });
    note(`${seconds(made).toFixed(2)} s of sound by ${made.voice} made in ${ms} ms; words ${made.words.map(([at, i]) => `${i}@${at}`).join(" ")}; loudest ${Math.max(...made.levels)}`);
    if (made.words.map(([, i]) => i).join() !== "0,1,2,3,4,5,6,7") throw new Error("a word has no place in the sound");
    if (made.words.some(([at], i) => i && at <= made.words[i - 1][0])) throw new Error("the words are out of order");
    if (Math.max(...made.levels) < 20 || Math.abs(made.levels.length * made.step - seconds(made) * 1000) > 200) throw new Error("how loud it is doesn't fit the sound");
    const { v: fast } = await timed("voice_sound", { text, manner: { speed: 1.7, pitch: 1.2 } });
    note(`faster and higher: ${seconds(fast).toFixed(2)} s`);
    if (seconds(fast) > seconds(made) * 0.8) throw new Error("a faster voice takes as long");
    const speech = await hear(dock, "lens://voice/speech");
    const t = Date.now();
    const id = await invoke(dock, "voice_say", { text }).catch((e) => e);
    if (id instanceof Error) {
      await speech.stop();
      // GitHub's PC has no sound device.
      if (!/nothing to play sound on/.test(id.message)) throw id;
      return `nothing to play it on, and Lens says so after ${Date.now() - t} ms`;
    }
    await sleep(seconds(made) * 1000 + 1500);
    const all = await speech.read();
    await speech.stop();
    for (const e of all.slice(0, 30)) note(`${e.at} ${JSON.stringify(e.payload)}`.slice(0, 200));
    if (!all.length) throw new Error("it spoke, and said nothing about how far it was");
  });

  await part("quit", "Lens closes and leaves nothing running", async () => {
    const t = Date.now();
    await quit(s);
    const left = lensCount();
    if (left) throw new Error(`${left} Lens still running after ${Date.now() - t} ms`);
    s = null;
    return `closed after ${Date.now() - t} ms`;
  });
  failed = results.filter((r) => !r.ok).length;
} catch (e) {
  console.log(`FAIL the run: ${e.stack || e}`);
  await desktop("failed-run").catch(() => {});
  if (s) console.log(s.logs.join("").slice(-4000));
} finally {
  if (s) await quit(s).catch(() => {});
  if (!animated) await d("animations off").catch(() => {});
  writeFileSync(join(outDir, "buddy.json"), JSON.stringify({ results, notes }, null, 2));
  console.log(`\n[buddy] ${results.filter((r) => r.ok).length} of ${results.length} hold`);
  d.close();
  sampler.close();
  claude.stop();
  if (server) try { spawn("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore" }); } catch {}
  await sleep(500);
  process.exit(failed ? 1 : 0);
}
