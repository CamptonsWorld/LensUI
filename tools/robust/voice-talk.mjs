// A talk out loud with Lens Voice (src/surfaces/ConversationSurface.tsx, src/voice/useConversation.ts):
// a question opens it, the answer is said and shown word by word, and a talk nobody goes on with ends
// by itself, because the microphone is open for as long as it is there. Lens Core is played by a
// stand-in that sends what src-tauri/src/voice/mod.rs sends, in the same order.
//
//   node tools/robust/build.mjs && node tools/robust/voice-talk.mjs
import { serve, launch, openSurface, settled } from "./lib.mjs";

/** Lens Core's side of a talk. Runs in the page. */
const standIn = () => {
  const emit = (event, payload) => window.__lensEmit(event, payload);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const core = (window.core = {
    talking: false, phase: "idle", speaking: null, lines: 0, said: [], asked: [], shown: false, fails: null, slow: null, silent: false, paused: null,
    state(phase = core.phase) {
      core.phase = phase;
      emit("lens://voice/state", {
        phase, enabled: true, muted: false, listening: core.talking, by_ptt: false, activation: "ptt", paused_reason: core.paused, hud_position: "dock", sounds: true,
        conversation: core.talking, conversation_view: "panel", speaking: core.speaking !== null, armed: true, dock_ui: false,
      });
    },
    stop() {
      if (core.speaking === null) return;
      core.speaking = null;
      emit("lens://voice/speech", { id: 0, word: 0, done: true, interrupted: true });
      core.state();
    },
    talk(on) {
      core.talking = on;
      core.state();
      if (!on) core.stop();
      if (on && !core.shown) ["pre", "open"].forEach((state) => emit("lens://surface-glide", { label: "conversation", state }));
      if (!on && core.shown) emit("lens://surface-glide", { label: "conversation", state: "closing", gen: 1 });
      core.shown = on;
      core.state();
    },
    apply: (action, args) => emit("lens://voice/apply", { action, args }),
    result: (r) => emit("lens://voice/result", { status: "done", heard: "", command: null, label: "", message: "", confidence: 1, undo: null, suggestion: null, unspoken: false, ...r }),
    hear(text) {
      core.state("listening");
      core.state("thinking");
      emit("lens://voice/heard", { text, partial: false, ms: 80 });
    },
    /** `ask_ai` */
    ask(text, more = {}) {
      core.hear(text);
      if (!core.talking && !more.unseen) core.talk(true);
      core.apply("ask", { text, conversation: true, about: {}, source: null, unseen: false, ...more });
      core.result({ command: "ask", label: text, message: "Thinking…", unspoken: true });
      core.state("idle");
    },
    answer(text, error) {
      const id = core.asked.at(-1).id;
      if (text) emit("lens://ai/delta", { id, text });
      emit("lens://ai/done", { id, provider: "local", model: "llama3.2", tokens: null, reported: false, error });
    },
    say(text) {
      core.said.push(text);
      core.speaking = ++core.lines;
      return core.speaking;
    },
    word: (word, id = core.speaking, sound = null) => emit("lens://voice/speech", { id, word, done: false, interrupted: false, sound }),
    end() {
      const id = core.speaking;
      core.speaking = null;
      emit("lens://voice/speech", { id, word: 1e9, done: true, interrupted: false });
      core.state();
    },
    calls: (cmd) => window.__lensCallLog.filter((c) => c.cmd === cmd).map((c) => c.args),
  });
  window.__lensAnswers = {
    voice_status: () => ({ config: { enabled: true, conversation: "panel" }, phase: "idle", muted: false, conversation: !!window.talkIsOn }),
    voice_say: async ({ text }) => {
      if (core.silent) throw "Windows has nothing to play sound on.";
      return core.say(text);
    },
    voice_stop_speaking: () => core.stop(),
    voice_converse: async ({ on }) => {
      await wait(20);
      core.state(); // said before it heard of this, and there after the page closed: the old talk, still
      await wait(20);
      core.talk(on);
    },
    ai_ask: async ({ req }) => {
      if (core.fails) throw core.fails;
      const id = `r${core.asked.length + 1}`;
      core.asked.push({ id, req });
      if (core.instant) core.answer(core.instant); // worked out here, and done before its number is back
      if (core.slow) await new Promise((r) => core.slow.push(r)); // its number is on the way
      return id;
    },
  };
};

const server = await serve();
const browser = await launch();
const failures = [];
const QUESTION = "How tall is the Eiffel Tower?", ANSWER = "It is 330 metres tall.";

/** What a person sees and what Lens Core was told. */
const look = (p) =>
  p.evaluate(() => ({
    there: !!document.querySelector(".lc"),
    glide: ["is-pre-open", "is-open", "is-closing"].find((c) => document.querySelector(".lc")?.classList.contains(c)) ?? null,
    status: document.querySelector(".lc-status span:nth-child(2)")?.textContent ?? null,
    question: document.querySelector(".lc-question")?.textContent ?? null,
    answer: document.querySelector(".lc-answer")?.textContent ?? null,
    bright: document.querySelectorAll(".lc-w.said").length,
    caption: document.querySelector(".lc-caption")?.textContent ?? null,
    light: Math.max(...[...document.querySelectorAll(".lc-aurora-bars i")].map((e) => e.getBoundingClientRect().height)) > (document.querySelector(".lc-aurora-bars")?.clientHeight ?? 0) * 0.55 ? "high" : "low",
    said: window.core.said,
    ended: window.core.calls("voice_converse").length,
    cancelled: window.core.calls("ai_cancel").length,
  }));

async function check(name, steps, init) {
  const p = await openSurface(browser, server.base, { surface: "conversation", width: 480, height: 800, settle: 0, init: `${init ?? ""};(${standIn})()` });
  await p.clock.install();
  await p.reload();
  await p.waitForFunction(() => window.__lensCallLog?.some((c) => c.cmd === "voice_status"));
  // From here on time only goes by when a check says so. An installed clock goes on beside the machine's, and
  // on a busy one that took a fade of 600 ms, or the quiet half of a line, before anybody could look.
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 3000);
  const core = async (fn, ...args) => {
    await p.evaluate(([f, a]) => new Function("core", "args", `return (${f})(core, ...args)`)(window.core, a), [fn.toString(), args]);
    await p.clock.runFor(60);
  };
  const is = async (want, when) => {
    const wrong = (got) => Object.entries(want).flatMap(([k, v]) => (JSON.stringify(got[k]) === JSON.stringify(v) ? [] : [`${name}, ${when}: ${k} is ${JSON.stringify(got[k])}, not ${JSON.stringify(v)}`]));
    failures.push(...(await settled(async () => (await p.clock.runFor(10), look(p)), wrong)));
  };
  try {
    const after = async (seconds) => {
      await p.waitForTimeout(40); // what it was told is drawn, and its timers run, before time jumps
      // Word by word, every timer on the way runs. Over a longer stretch each one that is due runs once.
      await (seconds > 5 ? p.clock.fastForward(seconds * 1000) : p.clock.runFor(seconds * 1000));
      await p.clock.runFor(60);
      await p.waitForTimeout(40);
    };
    await steps({ p, core, is, after });
  } catch (e) {
    failures.push(`${name}: ${String(e).slice(0, 300)}`);
  }
  const rejections = await p.collectRejections();
  [...p.problems.errors, ...rejections].forEach((e) => failures.push(`${name}: ${e}`));
  await p.context().close();
}

const answered = async ({ core }) => {
  await core((c, q) => c.ask(q), QUESTION);
  await core((c, a) => c.answer(a), ANSWER);
  await core((c) => c.word(0));
  await core((c) => c.end());
};

await Promise.all([
  check("a question", async ({ core, is, after }) => {
    await is({ there: false }, "before anything was said");
    await core((c, q) => c.ask(q), QUESTION);
    await is({ there: true, question: QUESTION, status: "Lens is thinking", said: [] }, "asked");
    await core((c, a) => c.answer(a), ANSWER);
    await is({ answer: ANSWER, status: "Lens is speaking", said: [ANSWER], caption: "Answered on this PC · llama3.2", bright: 0 }, "answered");
    await core((c) => c.word(1));
    await is({ bright: 2 }, "at its second word");
    // A line said by somebody else (Lens Buddy, a preview in Settings) moves nothing here.
    await core((c) => c.word(3, 99));
    await is({ bright: 2 }, "while somebody else speaks");
    await core((c) => c.end());
    await is({ bright: 5, status: "Listening", glide: "is-open" }, "said");
    await after(15);
    await is({ there: true, ended: 0 }, "15 quiet seconds later");
    await after(7);
    await is({ ended: 1 }, "22 quiet seconds later");
    await after(1);
    await is({ there: false, said: [ANSWER] }, "faded out");
  }),
  check("its light and its voice", async ({ core, is, after }) => {
    await core((c, q) => c.ask(q), QUESTION);
    await core((c, a) => c.answer(a), ANSWER);
    // Two loud seconds, then two quiet ones.
    await core((c) => c.word(0, undefined, { step: 100, levels: [...Array(20).fill(100), ...Array(20).fill(0)] }));
    await is({ light: "high" }, "while it is loud");
    await after(2.3);
    await is({ light: "low", status: "Lens is speaking" }, "between two words");
  }),
  check("a PC with nothing to play sound on", async ({ p, core, is, after }) => {
    await core((c, q) => ((c.silent = true), c.ask(q)), QUESTION);
    await core((c, a) => c.answer(a), ANSWER);
    // A voice that says nothing is waited for a second and a half. No voice at all is not.
    if (!(await look(p)).bright) failures.push("a PC with nothing to play sound on: the words wait for a voice that isn't there");
    await is({ answer: ANSWER, said: [] }, "answered");
    await after(4);
    await is({ bright: 5, status: "Listening" }, "read to the end");
  }),
  check("the last talk while its window fades", async ({ p, core, is, after }) => {
    await answered({ core });
    await p.keyboard.press("Escape");
    await after(0.1);
    await is({ there: true, answer: ANSWER, glide: "is-closing", ended: 1 }, "Esc was pressed");
    await after(1);
    await is({ there: false }, "faded out");
  }),
  check("somebody who is still at it", async ({ p, core, is, after }) => {
    await answered({ core });
    await after(19);
    await p.mouse.move(200, 300);
    await p.mouse.move(210, 310);
    await after(3);
    await is({ there: true, ended: 0 }, "the pointer moved");
    await after(4);
    await is({ ended: 1 }, "it was left alone");
  }),
  check("let's talk", async ({ core, is, after }) => {
    await core((c) => (c.talk(true), c.apply("conversation", { open: true }), c.result({ command: "converse", message: "I'm listening.", unspoken: true })));
    await is({ there: true, answer: "Go ahead, I'm listening.", status: "Listening", said: [] }, "it began");
    await after(600);
    await is({ there: true, ended: 0 }, "ten quiet minutes later");
    await core((c) => (c.talk(false), c.apply("conversation", { open: false })));
    await after(1);
    await is({ there: false, ended: 0 }, "Lens Core ended it");
  }),
  check("a call while the talk is open", async ({ core, is, after }) => {
    await core((c) => (c.talk(true), c.apply("conversation", { open: true })));
    await core((c) => ((c.paused = "In a call"), c.state("paused")));
    await is({ there: true, answer: "I'm not listening right now. The voice key still works.", status: "Voice paused: In a call" }, "the call began");
    await core((c) => ((c.paused = null), c.state("idle")));
    await is({ answer: "Go ahead, I'm listening.", status: "Listening" }, "the call is over");
    await after(60);
    await is({ there: true, ended: 0 }, "a talk that was asked for stays");
  }),
  check("words that lead to nothing", async ({ core, is }) => {
    await answered({ core });
    await core((c) => c.hear("stop"));
    await is({ question: "stop", answer: "Thinking…" }, "heard");
    await core((c) => c.state("idle"));
    await is({ question: QUESTION, answer: ANSWER, status: "Listening" }, "nothing came of them");
  }),
  check("a command in a talk", async ({ core, is }) => {
    await answered({ core });
    await core((c) => (c.hear("volume to forty"), c.result({ command: "set_volume", label: "Volume", message: "Volume 40 percent." }), c.state("idle")));
    await is({ question: "volume to forty", answer: "Volume 40 percent.", said: [ANSWER, "Volume 40 percent."] }, "it ran");
    await core((c) => (c.hear("close it"), c.result({ status: "confirm", label: "Close Notepad?", message: "Close Notepad? Say yes or no." }), c.state("confirming")));
    await is({ answer: "Close Notepad? Say yes or no." }, "it asks");
  }),
  check("a window read out", async ({ core, is }) => {
    await core((c) => c.talk(true));
    await core((c) => (c.result({ message: "Reading it to you.", unspoken: true }), c.apply("read_back", { text: "Trains run late today.", id: c.say("Trains run late today.") })));
    await core((c) => c.word(0));
    await is({ answer: "Trains run late today.", bright: 1, said: ["Trains run late today."], status: "Lens is speaking" }, "it is read");
    await core((c) => c.stop());
    await is({ bright: 1, status: "Listening" }, "it was stopped");
  }),
  check("an answer that is there before its number", async ({ core, is }) => {
    await core((c, q) => ((c.instant = "It is 84."), c.ask(q)), "What is 12 times 7?");
    await is({ answer: "It is 84.", said: ["It is 84."] }, "at once");
  }),
  check("a question about a window", async ({ p, core, is }) => {
    await core((c) => c.ask("Summarise this in a few short sentences.", { about: { page_text: "Trains run late today." }, source: "the window in front" }));
    await is({ caption: "Reading the window in front…" }, "asked");
    const req = await p.evaluate(() => window.core.asked[0].req);
    if (req.allow_tools !== false || req.context.page_text !== "Trains run late today.") failures.push(`a question about a window: asked with ${JSON.stringify(req)}`);
    await core((c) => c.answer("Trains are late."));
    await is({ caption: "Answered on this PC · llama3.2" }, "answered");
  }),
  check("another question before the answer", async ({ core, is }) => {
    await core((c, q) => c.ask(q), QUESTION);
    await core((c) => c.ask("And how old is it?"));
    await is({ question: "And how old is it?", cancelled: 1 }, "asked again");
    await core((c) => (window.__lensEmit("lens://ai/delta", { id: "r1", text: "It is 330 metres tall." }), c.answer("It opened in 1889.")));
    await is({ answer: "It opened in 1889.", said: ["It opened in 1889."] }, "answered");
  }),
  check("another question before the first has its number", async ({ core, is, after }) => {
    await core((c, q) => ((c.slow = []), c.ask(q)), QUESTION);
    await core((c) => c.ask("And how old is it?"));
    await is({ question: "And how old is it?", cancelled: 0 }, "both are on their way");
    await core((c) => c.slow.forEach((arrives) => arrives()));
    await after(0.1);
    await is({ cancelled: 1 }, "both are there");
    await core((c) => (window.__lensEmit("lens://ai/done", { id: "r1", error: "Cancelled." }), c.answer("It opened in 1889.")));
    await is({ answer: "It opened in 1889.", said: ["It opened in 1889."] }, "answered");
  }),
  check("Lens Magic that can't answer", async ({ core, is }) => {
    await core((c, q) => ((c.fails = "Lens Magic is off."), c.ask(q)), QUESTION);
    await is({ answer: "Lens Magic is off.", said: ["Lens Magic is off."] }, "it says so");
  }),
  check("a question over a game", async ({ core, is, after }) => {
    await core((c, q) => c.ask(q, { unseen: true }), QUESTION);
    await core((c, a) => c.answer(a), ANSWER);
    await is({ there: false, said: [ANSWER] }, "answered");
    await core((c) => c.end());
    await after(1);
    // The next one, back on the desktop, is an ordinary talk.
    await core((c) => c.ask("And how old is it?"));
    await is({ there: true, question: "And how old is it?", ended: 0 }, "asked on the desktop");
  }),
  check("a page that starts over", async ({ is, after }) => {
    await after(0.1);
    await is({ there: true, status: "Listening" }, "the talk goes on");
  }, "window.talkIsOn = true"),
]);

await browser.close();
server.close();
if (failures.length) {
  console.log(failures.map((f) => `FAIL ${f}`).join("\n"));
  process.exit(1);
}
console.log("[voice-talk] all good: opens, speaks, reads back, and ends by itself");
