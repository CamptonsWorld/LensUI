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
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";
import { serveClaude } from "../../tools/e2e/claude-api.mjs";

const root = resolve(import.meta.dirname, "../..");
const outDir = join(root, "tests/e2e/out");
mkdirSync(outDir, { recursive: true });
const ONLY = (process.env.E2E_ONLY || "").split(",").filter(Boolean);
const PICTURES = process.env.PICTURES === "1";
const PORT = Number(process.env.E2E_CDP_PORT || 9222);

/**
 * A copy of the program whose windows open a DevTools port. It is compiled without one, and what
 * WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS says never reaches Lens's windows (docs/TESTING.md). wry's
 * default arguments are one string in the program, so in this copy that string says something else
 * of the same length. The program Lens Live runs is never touched.
 */
function withPort(exe) {
  const was = Buffer.from("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection");
  const is = Buffer.from(`--remote-debugging-port=${PORT} --disable-features=msWebOOUI`.padEnd(was.length));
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
  return lines.filter((l) => l.level === "error" || l.level === "warn" || l.area === "buddy" || l.area === "voice" || l.area === "ai").map((l) => `[${l.level} ${l.area}] ${l.message}`.slice(0, 300));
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

// ---- talking to Buddy -----------------------------------------------------------------------------
/** Types into a talk box, presses Enter and waits for the answer. */
async function ask(p, say, ms = 20000) {
  const box = p.locator(".bst-talk-box");
  await box.focus({ timeout: 5000 });
  await box.fill(say);
  const t0 = Date.now();
  await box.press("Enter");
  const read = () =>
    p.evaluate(() => {
      const b = document.querySelector(".bst-bubble");
      if (!b) return { kind: "", text: "" };
      const kind = [...b.classList].find((c) => c.startsWith("is-"))?.slice(3) ?? "";
      return { kind, text: b.querySelector("p")?.textContent?.trim() ?? "", keys: [...b.querySelectorAll("[data-key]")].map((k) => k.dataset.key) };
    });
  await sleep(40);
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
const SPEECH = {
  "Windows' older voices": "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name + ' ' + $_.VoiceInfo.Culture }; try { $s.Speak('Hello'); 'spoke aloud' } catch { 'aloud: ' + $_.Exception.Message }; $s.SetOutputToNull(); Register-ObjectEvent $s SpeakProgress -SourceIdentifier p | Out-Null; $b = New-Object System.Speech.Synthesis.PromptBuilder; $s.SpeakSsml('<speak version=\"1.0\" xmlns=\"http://www.w3.org/2001/10/synthesis\" xml:lang=\"en-US\"><prosody pitch=\"+20%\">Hello there, it is seven.</prosody></speak>'); Start-Sleep -Milliseconds 300; Get-Event -SourceIdentifier p | ForEach-Object { 'word ' + $_.SourceEventArgs.CharacterPosition + ' ' + $_.SourceEventArgs.Text }",
  "Windows' newer voices": "$T = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime]; $T::AllVoices | ForEach-Object { $_.DisplayName + ' ' + $_.Language }; 'usual: ' + $T::DefaultVoice.DisplayName",
  "sound devices": "Get-CimInstance Win32_SoundDevice | ForEach-Object { $_.Name + ' ' + $_.Status }; (Get-Service Audiosrv).Status",
  "graphics": "Get-CimInstance Win32_VideoController | ForEach-Object { $_.Name + ' ' + $_.CurrentHorizontalResolution + 'x' + $_.CurrentVerticalResolution }; (Get-CimInstance Win32_OperatingSystem).Caption; (Get-CimInstance Win32_Processor).Name",
};

// ---- the run --------------------------------------------------------------------------------------
const PAGE = "Lens Buddy on the desktop";
/** How far down its window Buddy's middle is. Lower down there is a gap between its legs. */
const BODY = 0.66;
let failed = 1;
try {
  console.log(`dev server: ${await serve()}`);
  console.log(`screen: ${JSON.stringify(await d("res 1600 1000"))}`);
  const t0 = Date.now();
  s = await startLens();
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
    await open.waitFor({ timeout: 40000 });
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

  await part("card", "a step that needs an OK shows the card, and Not now stops it", async () => {
    const asking = ask(studio, "close Notepad", 40000).catch((e) => ({ kind: "none", text: e.message, ms: 0 }));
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
    await desktop("card");
    const text = await card.locator(".ap-card").first().innerText();
    note(`the card: ${text.replace(/\s+/g, " ").slice(0, 300)}`);
    const keys = await card.locator(".ap-card button").allInnerTexts();
    note(`its keys: ${keys.map((k) => k.replace(/\s+/g, " ").trim()).join(" | ")}`);
    const no = card.locator(".ap-card button").filter({ hasText: /deny|not now|don't|no\b/i }).first();
    await no.evaluate((b) => b.click());
    const r = await asking;
    note(`answer after ${r.ms} ms: ${r.text}`);
    if (!/Notepad/i.test(JSON.stringify(await d("notepadtext"))) && (await d("notepadtext")).text === null) throw new Error("Notepad closed anyway");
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
    await d(`move ${w.x + Math.round(w.w / 2)} ${w.y + Math.round(w.h * BODY)}`); // the figure
    await until("the figure takes the pointer", () => d(`style ${PAGE}`), (x) => !x.transparent, 3000);
    await d("move 800 80");
    await until("it lets clicks through again", () => d(`style ${PAGE}`), (x) => x.transparent, 3000);
  });

  await part("desk-talk", "a click opens its talk box, real keys go in, and the app gets the keyboard back", async () => {
    const w = await d(`win ${PAGE}`);
    const front = await fg();
    const at = `${w.x + Math.round(w.w / 2)} ${w.y + Math.round(w.h * BODY)}`;
    // A person's pointer gets there before they press. Its window takes the pointer within a sixth of a second.
    await d(`move ${at}`);
    await until("the figure takes the pointer", () => d(`style ${PAGE}`), (x) => !x.transparent, 3000);
    await d(`click ${at}`);
    await desk.locator(".bst-talk-box").waitFor({ timeout: 6000 });
    await until("it has the keyboard", fg, (t) => t === PAGE, 4000);
    await d("type what time is it");
    await until("the words are in its box", () => desk.locator(".bst-talk-box").inputValue(), (v) => v === "what time is it", 4000);
    await d("key 13");
    const { last } = await until("its answer", () => desk.evaluate(() => document.querySelector(".bst-bubble.is-reply p")?.textContent ?? ""), Boolean, 10000);
    note(`it said: ${last}`);
    await sleep(900);
    await desktop("desk-talk");
    await d("key 27");
    await sleep(500);
    if (await desk.locator(".bst-talk-box").count()) await d("key 27");
    await until("its box closes", () => desk.locator(".bst-talk-box").count(), (n) => n === 0, 5000);
    const after = await until("the app in front before has the keyboard again", fg, (t) => t === front, 5000).catch((e) => e);
    if (after instanceof Error) throw new Error(`${after.message}; before it was "${front}"`);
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

  await part("voice", "Lens speaks, and says which word it is on", async () => {
    // What this PC has to speak with, and how long each way takes to begin.
    for (const [what, script] of Object.entries(SPEECH)) {
      const t = Date.now();
      const out = await powershell(script).catch((e) => String(e.message));
      for (const l of `${what} (${Date.now() - t} ms): ${out}`.split(/\r?\n/).filter(Boolean).slice(0, 14)) note(l.slice(0, 260));
    }
    const heard = await dock.evaluate(
      async (text) => {
        const T = window.__TAURI_INTERNALS__, t0 = performance.now(), all = [];
        const cb = T.transformCallback((e) => all.push(`${Math.round(performance.now() - t0)} ${JSON.stringify(e.payload)}`));
        const off = await T.invoke("plugin:event|listen", { event: "lens://voice/speech", target: { kind: "Any" }, handler: cb });
        const id = await T.invoke("voice_say", { text }).catch((e) => `refused: ${e}`);
        await new Promise((r) => setTimeout(r, 9000));
        await T.invoke("plugin:event|unlisten", { event: "lens://voice/speech", eventId: off }).catch(() => {});
        return { id, all: all.slice(0, 40) };
      },
      "It’s 7°C at the Café. That’s all.",
    );
    note(`voice_say gave ${JSON.stringify(heard.id)}; ${heard.all.length} events`);
    for (const l of heard.all) note(l.slice(0, 200));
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
  writeFileSync(join(outDir, "buddy.json"), JSON.stringify({ results, notes }, null, 2));
  console.log(`\n[buddy] ${results.filter((r) => r.ok).length} of ${results.length} hold`);
  d.close();
  sampler.close();
  claude.stop();
  if (server) try { spawn("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore" }); } catch {}
  await sleep(500);
  process.exit(failed ? 1 : 0);
}
