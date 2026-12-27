// Lens Voice's panel (src/surfaces/VoiceHudSurface.tsx, src/voice/hudState.ts): the list of what to
// say, the hints a Dock has no room for, the key that stops a reading, and all of Lens Voice while no
// Dock shows it. Its window is there only while the page says that something is drawn, and takes
// clicks only there (src-tauri/src/app/notices.rs), so what the page reports is checked too.
//
//   node tools/robust/build.mjs && node tools/robust/voice-panel.mjs
import { readFileSync } from "node:fs";
import { serve, launch, openSurface, settled } from "./lib.mjs";

/** The commands Lens has, from the list they are kept in. */
const COMMANDS = [...readFileSync(new URL("../../src-tauri/src/voice/catalog.rs", import.meta.url), "utf8").matchAll(/CommandInfo \{ id: "([^"]+)", group: "([^"]+)", title: "([^"]+)", examples: &\[([^\]]+)\], risk: "([^"]+)"/g)].map(
  ([, id, group, title, examples, risk]) => ({ id, group, title, examples: JSON.parse(`[${examples}]`), risk }),
);

/** Lens Core's side. Runs in the page. */
const standIn = (commands, config) => {
  const emit = (event, payload) => window.__lensEmit(event, payload);
  const core = (window.core = {
    tones: 0,
    area: null,
    now: { phase: "idle", enabled: true, muted: false, by_ptt: true, activation: config.activation ?? "ptt", paused_reason: null, hud_position: "dock", sounds: true, conversation: false, conversation_view: "panel", speaking: false, armed: true, dock_ui: false, for_window: false, hands_free: false, reading: false },
    state(more = {}) {
      Object.assign(core.now, more);
      emit("lens://voice/state", { ...core.now, listening: core.now.phase === "listening" });
    },
    apply: (action, args) => emit("lens://voice/apply", { action, args }),
    result: (r) => emit("lens://voice/result", { status: "done", heard: "", command: null, label: "", message: "", confidence: 1, undo: null, suggestion: null, unspoken: false, ...r }),
    heard: (text, partial = false) => emit("lens://voice/heard", { text, partial, ms: 80 }),
    pointer: (on) => emit("lens://notice-pointer", on),
    help() {
      core.apply("help", { open: true });
      core.result({ command: "help", label: "Voice commands", message: "Here's what you can say." });
      core.state({ phase: "done" });
      core.state({ phase: "idle" });
    },
    calls: (cmd) => window.__lensCallLog.filter((c) => c.cmd === cmd).map((c) => c.args),
  });
  window.__lensAnswers = {
    voice_status: () => ({ config: { activation: "ptt", ptt_hotkey: "RightCtrl", ptt_style: "hold", wake_phrase: "Hey Lens", require_prefix: false, disabled_commands: [], ...config }, phase: "idle", muted: false }),
    voice_commands: () => commands,
    notice_area_cmd: ({ area }) => void (core.area = { area, drawn: document.querySelectorAll(".lv-card, .lv-help").length }),
  };
  const make = window.AudioContext.prototype.createOscillator;
  window.AudioContext.prototype.createOscillator = function () {
    core.tones++;
    return make.call(this);
  };
};

const server = await serve();
const browser = await launch();
const failures = [];

const look = (p) =>
  p.evaluate(() => {
    const one = (css) => document.querySelector(css)?.textContent ?? null;
    const box = (css) => {
      const b = document.querySelector(css)?.getBoundingClientRect();
      return b && [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)];
    };
    const card = ".lv-card:not([data-leaving])", list = ".lv-help:not([data-leaving])";
    return {
      card: one(`${card} .lv-title`),
      detail: one(`${card} .lv-detail`),
      hint: one(`${card} .lv-hint`),
      keys: [...document.querySelectorAll(`${card} .lv-actions button`)].map((b) => b.textContent.trim()),
      list: one(`${list} .lv-help-head span`),
      drawn: document.querySelectorAll(".lv-card, .lv-help").length,
      cardBox: box(card),
      listBox: box(list),
      area: window.core.area?.area ?? null,
      /** Drawn when that was reported: a card that fades out no longer takes clicks. */
      fading: window.core.area?.drawn ?? 0,
      said: one(".lv-said"),
      tones: window.core.tones,
    };
  });

async function check(name, steps, config = {}) {
  const p = await openSurface(browser, server.base, { surface: "voicehud", width: 480, height: 560, settle: 0, init: `(${standIn})(${JSON.stringify(COMMANDS)}, ${JSON.stringify(config)})` });
  await p.clock.install();
  await p.reload();
  await p.waitForFunction(() => window.__lensCallLog?.some((c) => c.cmd === "notice_area_cmd"));
  const core = async (fn, ...args) => {
    await p.evaluate(([f, a]) => new Function("core", "args", `return (${f})(core, ...args)`)(window.core, a), [fn.toString(), args]);
    await p.clock.runFor(60);
  };
  const after = async (seconds) => {
    await p.waitForTimeout(40); // what it was told is drawn, and its timers run, before time jumps
    await p.clock.fastForward(seconds * 1000);
    await p.clock.runFor(60);
    await p.waitForTimeout(40);
  };
  const is = async (want, when) => {
    const wrong = (got) =>
      Object.entries(want).flatMap(([k, v]) =>
        (typeof v === "function" ? v(got[k], got) : JSON.stringify(got[k]) === JSON.stringify(v)) ? [] : [`${name}, ${when}: ${k} is ${JSON.stringify(got[k])}${typeof v === "function" ? "" : `, not ${JSON.stringify(v)}`}`],
      );
    failures.push(...(await settled(() => look(p), wrong)));
  };
  try {
    await steps({ p, core, is, after });
  } catch (e) {
    failures.push(`${name}: ${String(e).slice(0, 300)}`);
  }
  const rejections = await p.collectRejections();
  [...p.problems.errors, ...rejections].forEach((e) => failures.push(`${name}: ${e}`));
  await p.context().close();
}

/** "All commands" goes to the list in Settings, also on a page that was never opened before and whose
 *  commands arrive after it went there. The person's own scroll is never pulled back. */
async function inSettings() {
  const p = await openSurface(browser, server.base, { surface: "settings", settle: 0, init: `window.__lensAnswers = { voice_commands: () => new Promise((r) => setTimeout(r, 1200, ${JSON.stringify(COMMANDS)})) }` });
  await p.waitForSelector(".cc-content");
  const top = () => p.evaluate(() => Math.round(document.querySelector("#sec-voice-commands")?.getBoundingClientRect().top ?? -1));
  for (const when of ["the first time", "again, after scrolling away"]) {
    await p.evaluate(() => (document.querySelector(".cc-content").scrollTo(0, 0), window.__lensEmit("lens://settings-tab", "handsfree#voice-commands")));
    failures.push(...(await settled(top, (at) => (at > 0 && at < 300 ? [] : [`the list in Settings, ${when}: it is at ${at}`]), 4000)));
  }
  await p.context().close();

  const q = await openSurface(browser, server.base, { surface: "settings", settle: 0, init: `window.__lensAnswers = { voice_commands: () => new Promise((r) => (window.__commands = () => r(${JSON.stringify(COMMANDS)}))) }` });
  await q.waitForSelector(".cc-content");
  await q.evaluate(() => window.__lensEmit("lens://settings-tab", "handsfree#voice-commands"));
  const down = () => q.evaluate(() => Math.round(document.querySelector(".cc-content").scrollTop));
  failures.push(...(await settled(down, (at) => (at > 100 ? [] : [`the list in Settings, before the commands: scrolled ${at}`]), 4000)));
  await q.locator(".cc-content").hover();
  await q.mouse.wheel(0, -5000);
  failures.push(...(await settled(down, (at) => (at === 0 ? [] : [`the list in Settings, scrolled up by hand: at ${at}`]))));
  await q.evaluate(() => window.__commands());
  await q.waitForTimeout(600);
  const after = await down();
  if (after !== 0) failures.push(`the list in Settings, scrolled up by hand and then the commands came: pulled back to ${after}`);
  await q.context().close();
}

/** What takes clicks is what is drawn, once it stands still. */
const same = (area, box) => area && box && area.every((v, i) => Math.abs(v - box[i]) <= 1);

await Promise.all([
  check("the list of what to say", async ({ p, core, is, after }) => {
    await is({ drawn: 0, area: null, said: "" }, "before anything was said");
    await core((c) => (c.state({ dock_ui: true }), c.help()));
    await after(1);
    await is({ list: "Hold Right Ctrl and say…", card: null, area: (a, g) => same(a, g.listBox) }, "asked for");
    const rows = await p.locator(".lv-help li").allTextContents();
    if (!rows.includes("“minimise this”") || rows.includes("“lock the screen”")) failures.push(`the list has ${rows.join(", ")}`);
    const cut = await p.evaluate(() => [...document.querySelectorAll(".lv-help li")].filter((li) => li.scrollWidth > li.clientWidth).map((li) => li.textContent));
    if (cut.length) failures.push(`the list cuts ${cut.join(", ")}`);
    await after(300);
    await is({ list: (l) => l !== null }, "five minutes later");
    await core((c) => c.apply("help", { open: false }));
    await is({ list: null, area: null, fading: 1 }, "\"stop\"");
    await after(0.3);
    await is({ drawn: 0, area: null }, "faded out");
  }, { disabled_commands: ["lock_screen"] }),
  check("closing the list by hand", async ({ p, core, is, after }) => {
    await core((c) => c.help());
    await p.locator(".lv-help .lv-icon-btn").click();
    await after(0.3);
    await is({ drawn: 0, area: null }, "its key");
    await core((c) => c.help());
    await is({ list: (l) => l !== null, area: (a) => a !== null }, "asked for again");
    await p.keyboard.press("Escape");
    await after(0.3);
    await is({ drawn: 0, area: null }, "Esc");
    await core((c) => c.help());
    await p.getByRole("button", { name: "All commands" }).click();
    await after(0.3);
    await is({ drawn: 0 }, "all commands");
    const opened = await p.evaluate(() => [window.core.calls("open_surface").at(-1), window.__lensEmitLog?.at(-1)]);
    if (opened[0]?.label !== "settings") failures.push(`all commands: opened ${JSON.stringify(opened)}`);
  }),
  check("a Dock that shows voice", async ({ core, is, after }) => {
    await core((c) => c.state({ dock_ui: true }));
    await core((c) => (c.state({ phase: "listening" }), c.heard("minimise this"), c.state({ phase: "thinking" }), c.result({ label: "Minimise Notepad", undo: "Restore the window" }), c.state({ phase: "done" })));
    await is({ drawn: 0, area: null, tones: 2 }, "a command");
    await core((c) => (c.state({ phase: "idle" }), c.result({ status: "hint", label: "That was too short", message: "Hold the key while you speak, then let go." })));
    await is({ card: "That was too short", said: "That was too short. Hold the key while you speak, then let go.", area: (a, g) => same(a, g.cardBox) }, "a key let go too soon");
    await after(3);
    await core((c) => c.pointer(true));
    await after(60);
    await is({ card: "That was too short" }, "the pointer rests on it");
    await core((c) => c.pointer(false));
    await after(1);
    await is({ card: "That was too short" }, "a second after it left");
    await after(1);
    await is({ card: null, area: null }, "two seconds after");
  }),
  check("no Dock: a command and its undo", async ({ p, core, is, after }) => {
    await core((c) => c.state({ phase: "listening" }));
    await is({ card: "Listening…", hint: "Let go of the key when you're done", keys: ["Cancel"], area: (a, g) => a !== null && a[2] === 440 }, "the key is held");
    await core((c) => (c.heard("minimise th", true), window.__lensEmit("lens://voice/level", { level: 0.7 })));
    await is({ detail: "“minimise th”" }, "words come in");
    await core((c) => (c.heard("Minimise this."), c.state({ phase: "thinking" }), c.result({ label: "Minimise Notepad", message: "Minimise Notepad.", undo: "Restore the window" }), c.state({ phase: "done" })));
    await core((c) => c.state({ phase: "idle" }));
    await is({ card: "Minimise Notepad", detail: null, keys: ["Undo"] }, "it ran");
    await p.getByRole("button", { name: "Undo" }).click();
    await after(0.3);
    await is({ drawn: 0, area: null }, "undone");
    if ((await p.evaluate(() => window.core.calls("voice_undo").length)) !== 1) failures.push("undo: Lens Core wasn't told");
  }),
  check("no Dock: a question", async ({ p, core, is, after }) => {
    await core((c) => (c.result({ status: "confirm", label: "Close Notepad?", heard: "close notepad" }), c.state({ phase: "confirming" })));
    await after(7);
    await is({ card: "Close Notepad?", detail: "Heard “close notepad”", keys: ["Yes", "No"], hint: "Say yes or no" }, "it waits");
    await p.getByRole("button", { name: "No", exact: true }).click();
    const told = await p.evaluate(() => window.core.calls("voice_answer").at(-1));
    if (told?.yes !== false) failures.push(`a question: Lens Core was told ${JSON.stringify(told)}`);
    await core((c) => (c.result({ status: "info", label: "Cancelled", message: "Cancelled." }), c.state({ phase: "idle" })));
    await is({ card: "Cancelled", detail: null }, "answered");
    await after(5);
    await is({ drawn: 0, area: null }, "later");
  }),
  check("other people talking", async ({ core, is }) => {
    const nearby = { by_ptt: false, armed: false };
    await core((c, n) => (c.state({ ...n, phase: "listening" }), c.state({ phase: "thinking" }), c.state({ phase: "idle" })), nearby);
    await is({ drawn: 0, tones: 0 }, "a sentence that isn't for Lens");
    await core((c, n) => c.state({ ...n, phase: "listening" }), nearby);
    await core((c) => c.state({ armed: true }));
    await is({ card: "Listening…", hint: "Pause when you're done", tones: 1 }, "it began with \"Hey Lens\"");
  }, { activation: "wake" }),
  check("a window read out", async ({ p, core, is, after }) => {
    await core((c) => (c.state({ enabled: false, reading: true, speaking: true }), c.result({ label: "Read Notepad", message: "Reading it to you. Press Esc to stop.", unspoken: true })));
    await after(20);
    await is({ card: "Reading to you", detail: "Press Esc to stop.", keys: ["Stop"] }, "with Voice off, 20 seconds in");
    await p.getByRole("button", { name: "Stop" }).click();
    if ((await p.evaluate(() => window.core.calls("voice_stop_speaking").length)) !== 1) failures.push("a window read out: Lens Core wasn't told to stop");
    await core((c) => c.state({ reading: false, speaking: false }));
    await after(0.3);
    await is({ drawn: 0, area: null }, "stopped");
  }),
  check("a talk", async ({ core, is }) => {
    await core((c) => c.state({ conversation: true, phase: "listening" }));
    await core((c) => (c.result({ status: "failed", label: "Didn't catch that" }), c.state({ phase: "idle" })));
    await is({ drawn: 0, tones: 0 }, "it shows itself in its own window");
    await core((c) => c.help());
    await is({ list: (l) => l !== null, card: null }, "the list beside it");
  }),
  inSettings(),
]);

await browser.close();
server.close();
if (failures.length) {
  console.log(failures.map((f) => `FAIL ${f}`).join("\n"));
  process.exit(1);
}
console.log("[voice-panel] all good: the list, the hints, the reading, and all of Voice without a Dock");
