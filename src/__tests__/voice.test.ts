// Voice control: HUD state machine and view, helpers for settings, earcons.
import { describe, expect, test } from "bun:test";
import { DEFAULT_VOICE_CONFIG, VOICE_EVENTS, prettyKeys, validHotkey, type VoiceResultEvent, type VoiceStateEvent } from "../voice/contract";
import { INITIAL_HUD, LEVEL_BARS, besides, filterCommands, hudView, phaseShown, readAloud, reduceHud, staysFor, waveHeights, type HudAction, type HudState } from "../voice/hudState";
import { howToTalk } from "../voice/VoiceHud";
import { earconFor } from "../voice/sounds";

const st = (phase: VoiceStateEvent["phase"], extra: Partial<VoiceStateEvent> = {}): HudAction => ({
  kind: "state",
  payload: { phase, enabled: true, muted: false, listening: phase === "listening", by_ptt: true, activation: "ptt", paused_reason: null, hud_position: "dock", sounds: true, ...extra },
});
const res = (status: VoiceResultEvent["status"], extra: Partial<VoiceResultEvent> = {}): HudAction => ({
  kind: "result",
  payload: { status, heard: "", command: null, label: "", message: "", confidence: 1, undo: null, suggestion: null, ...extra },
});
const run = (actions: HudAction[], start: HudState = INITIAL_HUD) => actions.reduce(reduceHud, start);

describe("voice HUD", () => {
  test("hidden while off or idle", () => {
    expect(hudView(INITIAL_HUD).visible).toBe(false);
    expect(hudView(run([st("idle")])).visible).toBe(false);
  });

  test("listening shows the waveform and live words", () => {
    let s = run([st("idle"), st("listening"), { kind: "level", level: 0.8 }, { kind: "heard", payload: { text: "minimise th", partial: true } }]);
    const v = hudView(s);
    expect(v.visible).toBe(true);
    expect(v.tone).toBe("listening");
    expect(v.showWave).toBe(true);
    expect(v.detail).toContain("minimise th");
    expect(v.buttons).toEqual(["cancel"]);
    expect(s.levels.length).toBe(LEVEL_BARS);
    expect(s.levels[LEVEL_BARS - 1]).toBe(0.8);
    // Junk levels are clamped.
    s = reduceHud(s, { kind: "level", level: Number.NaN });
    expect(s.levels[LEVEL_BARS - 1]).toBe(0);
  });

  test("recognised command shows a chip and undo", () => {
    const s = run([st("listening"), st("thinking"), { kind: "heard", payload: { text: "Minimize this.", partial: false } }, res("done", { command: "window_action", label: "Minimise the window", message: "Minimise the window.", undo: "Restore the window", heard: "Minimize this." }), st("done")]);
    const v = hudView(s);
    expect(v.tone).toBe("ok");
    expect(v.chip).toBe("Minimise the window");
    expect(v.buttons).toEqual(["undo"]);
    expect(v.detail).toBe(""); // the message says what the title says
    expect(v.hint).toBeNull(); // with a key to hold, the button is shorter
    expect(hudView({ ...s, wake: true }).hint).toBe("Say “Lens, undo” to take it back");
    // After the HUD goes idle the undo stays reachable until dismissed.
    expect(hudView(reduceHud(s, st("idle"))).visible).toBe(true);
    expect(hudView(reduceHud(reduceHud(s, st("idle")), { kind: "dismiss" })).visible).toBe(false);
  });

  test("confirmation asks yes or no, by voice or click", () => {
    const s = run([st("thinking"), res("confirm", { label: "Close Notepad?", heard: "close notepad", command: "close_app" }), st("confirming")]);
    const v = hudView(s);
    expect(v.tone).toBe("ask");
    expect(v.buttons).toEqual(["yes", "no"]);
    expect(v.hint).toBe("Say yes or no");
    // While the spoken answer is captured, the question stays on screen.
    const l = hudView(reduceHud(s, st("listening")));
    expect(l.title).toBe("Close Notepad?");
    expect(l.buttons).toEqual(["yes", "no"]);
  });

  test("errors point to help; refusals explain", () => {
    const e = hudView(run([st("thinking"), res("failed", { label: "Didn't catch that", message: "Say \"Lens, help\"." }), st("error")]));
    expect(e.tone).toBe("error");
    expect(e.buttons).toEqual(["help"]);
    const r = hudView(run([st("thinking"), res("refused", { label: "Type", message: "Lens never types into password fields." }), st("error")]));
    expect(r.tone).toBe("warn");
    expect(r.detail).toContain("password");
  });

  test("muted hint offers unmute", () => {
    const m = hudView(run([st("muted", { muted: true }), res("hint", { label: "Voice is muted", message: "Voice is muted. Press Ctrl+Alt+Shift+V to unmute." })]));
    expect(m.buttons).toEqual(["unmute"]);
    expect(m.detail).toBe("Press Ctrl+Alt+Shift+V to unmute.");
  });

  test("the list of what to say stays until it is closed, with no card about itself", () => {
    const open = run([st("idle"), { kind: "help", open: true }, res("done", { command: "help", label: "Voice commands", message: "Here's what you can say." }), st("done")]);
    expect(open.help).toBe(true);
    expect(hudView(open).visible).toBe(false);
    // The result that opened it fades after two seconds. The list went with it.
    expect(reduceHud(open, { kind: "dismiss" }).help).toBe(true);
    expect(reduceHud(open, st("listening")).help).toBe(true);
    expect(reduceHud(open, { kind: "help", open: false }).help).toBe(false);
    // "Not over a game" is an answer, not a list.
    expect(run([st("idle"), res("failed", { command: "help", label: "Voice commands", message: "The list doesn't open over a game." })]).help).toBe(false);
  });

  test("a Dock that shows voice leaves the panel what it has no room for", () => {
    const dock = (a: HudAction[]) => hudView(run([st("idle", { dock_ui: true }), ...a]));
    expect(dock([st("listening", { dock_ui: true })]).visible).toBe(false);
    expect(dock([res("done", { label: "Minimise Notepad", undo: "Restore the window" })]).visible).toBe(false);
    expect(dock([res("confirm", { label: "Close Notepad?" }), st("confirming", { dock_ui: true })]).visible).toBe(false);
    expect(dock([res("failed", { label: "Didn't catch that" })]).visible).toBe(false);
    const short = dock([res("hint", { label: "That was too short", message: "Hold the key while you speak, then let go." })]);
    expect([short.visible, short.title, short.detail]).toEqual([true, "That was too short", "Hold the key while you speak, then let go."]);
    // "No" to a question: the Dock's card goes, and that says it.
    const no: HudAction[] = [res("confirm", { label: "Close Notepad?" }), res("info", { label: "Cancelled", message: "Cancelled." })];
    expect(dock(no).visible).toBe(false);
    const alone = hudView(run([st("confirming"), ...no]));
    expect([alone.visible, alone.title, alone.detail]).toEqual([true, "Cancelled", ""]);
  });

  test("speech that isn't for Lens shows nothing and takes nothing away", () => {
    const wake = { activation: "wake", by_ptt: false };
    expect(phaseShown({ ...(st("listening", { ...wake, armed: false }) as { payload: VoiceStateEvent }).payload })).toBe("idle");
    const undo = run([st("done", wake), res("done", { label: "Minimise Notepad", undo: "Restore the window" })]);
    const talkNearby = run([st("listening", { ...wake, armed: false }), st("thinking", { ...wake, armed: false })], undo);
    expect(hudView(talkNearby).buttons).toEqual(["undo"]);
    const forLens = hudView(reduceHud(talkNearby, st("listening", { ...wake, armed: true })));
    expect([forLens.tone, forLens.hint]).toEqual(["listening", "Pause when you're done"]);
  });

  test("a talk and a window that asked for the words show them themselves", () => {
    for (const own of [{ conversation: true }, { for_window: true }]) {
      expect(hudView(run([st("listening", own)])).visible).toBe(false);
      expect(hudView(run([st("idle", own), res("done", { label: "Volume", message: "Volume 40 percent." })])).visible).toBe(false);
    }
  });

  test("how to end what you say goes by how it began", () => {
    const hint = (extra: Partial<VoiceStateEvent>) => hudView(run([st("listening", extra)])).hint;
    expect(hint({})).toBe("Let go of the key when you're done");
    expect(hint({ hands_free: true })).toBe("Press the key again when you're done");
    expect(hint({ by_ptt: false, activation: "wake" })).toBe("Pause when you're done");
  });

  test("something read out has a key that stops it, whatever else shows voice", () => {
    const read = run([st("idle", { dock_ui: true, reading: true, enabled: false }), res("done", { label: "Read Notepad", message: "Reading it to you. Press Esc to stop." })]);
    expect(hudView(read)).toMatchObject({ visible: true, tone: "reading", title: "Reading to you", detail: "Press Esc to stop.", buttons: ["stop"] });
    expect(hudView({ ...read, result: null, wake: true }).detail).toBe("Say “Lens, stop” or press Esc to stop.");
    expect(hudView(reduceHud({ ...read, result: null }, st("idle", { dock_ui: true }))).visible).toBe(false);
  });

  test("an answer is in its notification, and here is only the key that stops it", () => {
    const missed = res("done", { label: "Say what you missed", message: "You were away for 25 minutes. Blender has closed.", answer: true });
    expect(hudView(run([st("idle"), missed])).visible).toBe(false);
    expect(hudView(run([st("idle", { dock_ui: true }), missed])).visible).toBe(false);
    expect(hudView(run([missed, st("idle", { dock_ui: true, reading: true })]))).toMatchObject({ visible: true, tone: "reading", buttons: ["stop"] });
    // It can come with something that was done, which has to have its Undo.
    const both = res("done", { label: "Dark mode, then say what you missed", message: "Switched to dark mode. You didn't miss anything.", answer: true, undo: "Dark mode" });
    expect(hudView(run([st("idle"), both]))).toMatchObject({ visible: true, tone: "ok", title: "Dark mode, then say what you missed", detail: "", buttons: ["undo"] });
  });

  test("a question nobody waits for any more goes", () => {
    const asked = run([st("thinking"), res("confirm", { label: "Lock the PC?" }), st("confirming")]);
    expect(hudView(asked).tone).toBe("ask");
    expect(hudView(reduceHud(asked, st("idle"))).visible).toBe(false);
  });

  test("a card stays as long as it takes to read, and a question until it is answered", () => {
    const after = (status: VoiceResultEvent["status"], extra: Partial<VoiceResultEvent>) => staysFor(run([st("idle"), res(status, extra)]));
    expect(after("done", { label: "Dark mode" })).toBe(2200);
    expect(after("done", { label: "Minimise Notepad", undo: "Restore the window" })).toBe(6000);
    expect(after("failed", { label: "Didn't catch that", message: "I didn't understand that. Say \"Lens, help\" to see what you can say." })).toBe(6000);
    expect(after("confirm", { label: "Close Notepad?" })).toBeNull();
    expect(staysFor(INITIAL_HUD)).toBeNull();
  });

  test("a title and its message don't say the same thing twice", () => {
    expect(besides("Cancelled", "Cancelled.")).toBe("");
    expect(besides("Volume", "Volume 40 percent.")).toBe("Volume 40 percent.");
    expect(besides("Voice is muted", "Voice is muted. Press F9 to unmute.")).toBe("Press F9 to unmute.");
  });

  test("a screen reader hears each card once, not every word as it comes in", () => {
    const heard: HudAction = { kind: "heard", payload: { text: "minimise th", partial: true } };
    expect(readAloud(hudView(run([st("listening"), heard])))).toBe("Listening… Let go of the key when you're done.");
    expect(readAloud(hudView(run([st("thinking"), res("confirm", { label: "Close Notepad?", heard: "close notepad" }), st("confirming")])))).toBe("Close Notepad? Heard “close notepad” Say yes or no.");
    expect(readAloud(hudView(INITIAL_HUD))).toBe("");
  });

  test("the list begins with how you talk to Lens on this PC", () => {
    const how = (extra: Partial<typeof DEFAULT_VOICE_CONFIG>) => howToTalk({ ...DEFAULT_VOICE_CONFIG, ...extra });
    expect(how({})).toBe("Hold Right Ctrl and say…");
    expect(how({ ptt_style: "toggle", ptt_hotkey: "Ctrl+Alt+V" })).toBe("Press Ctrl + Alt + V and say…");
    expect(how({ require_prefix: true })).toBe("Hold Right Ctrl and say “Lens”, then…");
    expect(how({ activation: "wake" })).toBe("Say “Hey Lens”, then…");
    expect(how({ activation: "both", wake_phrase: "Okay Lens" })).toBe("Say “Okay Lens” or hold Right Ctrl, then…");
    expect(howToTalk(undefined)).toBe("You can say…");
  });

  test("a late partial never replaces the final words", () => {
    const s = run([st("listening"), st("thinking"), { kind: "heard", payload: { text: "dark mode", partial: false } }, { kind: "heard", payload: { text: "dar", partial: true } }]);
    expect(s.heard).toBe("dark mode");
  });

  test("new utterance clears the previous result unless a question is open", () => {
    const done = run([res("done", { label: "x" }), st("listening")]);
    expect(done.result).toBeNull();
    const asking = run([res("confirm", { label: "Lock the PC?" }), st("listening")]);
    expect(asking.result?.status).toBe("confirm");
  });

  test("waveform heights", () => {
    expect(waveHeights([0, 1, 0.5])).toEqual([3, 22, 15]);
    expect(waveHeights([-1, 2])).toEqual([3, 22]);
  });
});

describe("voice settings helpers", () => {
  test("defaults are off, push-to-talk and local", () => {
    expect(DEFAULT_VOICE_CONFIG.enabled).toBe(false);
    expect(DEFAULT_VOICE_CONFIG.activation).toBe("ptt");
    expect(DEFAULT_VOICE_CONFIG.cloud_speech).toBe(false);
    expect(VOICE_EVENTS.state).toBe("lens://voice/state");
  });

  test("hotkeys", () => {
    expect(validHotkey("Ctrl+Alt+V")).toBe(true);
    expect(validHotkey("ctrl + shift + F9")).toBe(true);
    expect(validHotkey("Alt+Space")).toBe(true);
    expect(validHotkey("V")).toBe(false);
    expect(validHotkey("Ctrl+Alt")).toBe(false);
    expect(validHotkey("Ctrl+Banana")).toBe(false);
    expect(prettyKeys("Ctrl+Alt+V")).toBe("Ctrl + Alt + V");
  });

  test("command search", () => {
    const list = [
      { id: "a", group: "Windows", title: "Minimise, restore", examples: ["minimise this"] },
      { id: "b", group: "Look", title: "Dark or light mode", examples: ["dark mode"] },
    ];
    expect(filterCommands(list, "").length).toBe(2);
    expect(filterCommands(list, "MINIM").map((c) => c.id)).toEqual(["a"]);
    expect(filterCommands(list, "look").map((c) => c.id)).toEqual(["b"]);
    expect(filterCommands(list, "zzz")).toEqual([]);
  });

  test("earcons", () => {
    expect(earconFor("idle", "listening")).toBe("start");
    expect(earconFor("listening", "thinking")).toBe("stop");
    expect(earconFor("thinking", "error")).toBe("error");
    expect(earconFor("thinking", "done")).toBeNull();
  });
});

import { INITIAL_CONV, QUIET_MS, auroraBars, captionFrom, endsAfter, estimateWordMs, formatElapsed, isLive, isSpoken, onScreen, reduceConv, resultLine, statusLabel, words, type ConvAction } from "../voice/convoState";

const conv = (a: ConvAction[]) => a.reduce(reduceConv, INITIAL_CONV);

describe("conversation mode", () => {
  test("question → streamed answer → spoken word by word", () => {
    let s = conv([{ kind: "open", at: 1000 }]);
    expect(s.open).toBe(true);
    expect(s.status).toBe("listening");
    expect(statusLabel(s)).toBe("Listening");
    s = conv([
      { kind: "open", at: 0 },
      { kind: "question", text: "Which one's quieter on a plane?" },
      { kind: "request", id: "r1" },
      { kind: "delta", id: "r1", text: "The XM6. " },
      { kind: "delta", id: "other", text: "ignored " },
      { kind: "delta", id: "r1", text: "RTINGS measured it quieter." },
      { kind: "answered", id: "r1" },
    ]);
    expect(s.answer).toBe("The XM6. RTINGS measured it quieter.");
    expect(s.status).toBe("speaking");
    expect(statusLabel(s)).toBe("Lens is speaking");
    s = reduceConv(s, { kind: "word", word: 2, synced: true });
    expect([0, 1, 2, 3].map((i) => isSpoken(i, s.spokenWord, false))).toEqual([true, true, true, false]);
    // Progress never goes backwards.
    s = reduceConv(s, { kind: "word", word: 1, synced: true });
    expect(s.spokenWord).toBe(2);
    s = reduceConv(s, { kind: "spoken", interrupted: false });
    expect(isSpoken(5, s.spokenWord, false)).toBe(true);
    expect(s.status).toBe("idle");
  });

  test("barge-in keeps what was said and listens", () => {
    const s = conv([{ kind: "open", at: 0 }, { kind: "say", text: "one two three four" }, { kind: "word", word: 1, synced: true }, { kind: "spoken", interrupted: true }]);
    expect(s.status).toBe("listening");
    expect(s.spokenWord).toBe(1);
  });

  test("reduced motion shows the whole answer at once", () => {
    expect(isSpoken(40, -1, true)).toBe(true);
  });

  const LISTENING: ConvAction = { kind: "voice", phase: "listening", mic: true };
  const THINKING: ConvAction = { kind: "voice", phase: "thinking", mic: true };
  const QUIET: ConvAction = { kind: "voice", phase: "idle", mic: true };
  const ANSWERED: ConvAction[] = [
    { kind: "open", at: 0 },
    { kind: "question", text: "How tall is it?" },
    { kind: "request", id: "r1" },
    { kind: "delta", id: "r1", text: "It is 330 metres tall." },
    { kind: "answered", id: "r1" },
    { kind: "spoken", interrupted: false },
    QUIET,
  ];

  test("words that lead to nothing leave the answer where it was", () => {
    const answered = conv(ANSWERED);
    // "Stop" is heard: it shows while Lens works out what it means…
    let s = [LISTENING, THINKING, { kind: "heard", text: "stop" } as ConvAction].reduce(reduceConv, answered);
    expect(onScreen(s)).toMatchObject({ question: "stop", answer: "", status: "thinking" });
    // …and when nothing comes of it, the talk is as it was.
    s = reduceConv(s, QUIET);
    expect(onScreen(s)).toMatchObject({ question: "How tall is it?", answer: "It is 330 metres tall." });
    // A command's result goes under the words that asked for it.
    s = [{ kind: "heard", text: "volume to forty" } as ConvAction, { kind: "say", text: "Volume 40 percent." } as ConvAction, QUIET].reduce(reduceConv, s);
    expect(onScreen(s)).toMatchObject({ question: "volume to forty", answer: "Volume 40 percent.", status: "speaking", caption: "" });
  });

  test("a quiet talk ends by itself, one that was asked for stays", () => {
    const answered = conv(ANSWERED);
    const after = endsAfter(answered)!;
    expect(after).toBeGreaterThan(QUIET_MS);
    // An answer with more in it stays longer, up to half a minute more.
    const long = endsAfter({ ...answered, answer: "word ".repeat(900) })!;
    expect(long).toBeGreaterThan(after);
    expect(long).toBeLessThanOrEqual(QUIET_MS + 30_000);
    // Not while anybody is talking, or being heard, or Lens is at work.
    for (const a of [LISTENING, THINKING, { kind: "voice", phase: "confirming", mic: true }, { kind: "say", text: "Done." }, { kind: "question", text: "And how old?" }] as ConvAction[])
      expect(endsAfter(reduceConv(answered, a))).toBeNull();
    // "Let's talk" keeps it, muting it closes the microphone, and there is nothing to end in a closed one.
    expect(endsAfter(reduceConv(answered, { kind: "open", at: 9, kept: true }))).toBeNull();
    expect(endsAfter(reduceConv(answered, { kind: "muted", muted: true }))).toBeNull();
    expect(endsAfter(INITIAL_CONV)).toBeNull();
    // Over a game nobody sees it, so it is over with the answer.
    expect(endsAfter(reduceConv(answered, { kind: "unseen", unseen: true }))).toBe(0);
  });

  test("it says that it listens whenever the microphone is open", () => {
    const answered = conv(ANSWERED);
    expect(answered.status).toBe("idle");
    expect([statusLabel(answered), isLive(answered)]).toEqual(["Listening", true]);
    const closed = reduceConv(answered, { kind: "voice", phase: "idle", mic: false });
    expect([statusLabel(closed), isLive(closed)]).toEqual(["Ready", false]);
    const muted = reduceConv(conv([{ kind: "open", at: 0 }]), { kind: "muted", muted: true });
    expect([statusLabel(muted), isLive(muted)]).toEqual(["Mic muted", false]);
    // Events that change nothing are no reason to draw again.
    expect(reduceConv(answered, QUIET)).toBe(answered);
  });

  test("it says why it isn't listening during a call", () => {
    const PAUSED: ConvAction = { kind: "voice", phase: "paused", mic: false, paused: "In a call" };
    for (const s of [conv(ANSWERED), conv([{ kind: "open", at: 0, kept: true }])]) {
      const paused = reduceConv(s, PAUSED);
      expect([statusLabel(paused), isLive(paused)]).toEqual(["Voice paused: In a call", false]);
      // Holding the key still works, and an answer is still read out.
      expect(statusLabel(reduceConv({ ...paused, status: "listening" }, { ...PAUSED, phase: "listening", mic: true }))).toBe("Listening");
      expect(statusLabel(reduceConv(paused, { kind: "say", text: "Done." }))).toBe("Lens is speaking");
      // The call is over: it listens again.
      expect(isLive(reduceConv(paused, QUIET))).toBe(true);
    }
    // One that starts during a call says so from the first moment.
    expect(statusLabel(reduceConv(conv([PAUSED]), { kind: "open", at: 0 }))).toBe("Voice paused: In a call");
  });

  test("what is said about a command", () => {
    const r = (status: VoiceResultEvent["status"], label: string, message = "") => resultLine({ status, label, message });
    expect(r("done", "Volume", "Volume 40 percent.")).toBe("Volume 40 percent.");
    expect(r("confirm", "Close Notepad?", "Close Notepad? Say yes or no.")).toBe("Close Notepad? Say yes or no.");
    expect(r("suggest", 'Did you mean "show desktop"?', 'Did you mean "show desktop"?')).toBe('Did you mean "show desktop"? Say yes or no.');
    expect(r("info", "Remind me", "This one needs your OK. Look at the card.")).toBe("This one needs your OK. Look at the card.");
    expect(r("hint", "Hands-free", "Listening hands-free. Tap again to send.")).toBe("");
  });

  test("close resets but keeps mute", () => {
    const s = conv([{ kind: "open", at: 0 }, { kind: "muted", muted: true }, { kind: "question", text: "x" }, { kind: "close" }]);
    expect(s.open).toBe(false);
    expect(s.question).toBe("");
    expect(s.muted).toBe(true);
  });

  test("words match the backend's whitespace split", () => {
    expect(words("The  XM6.\\nRTINGS ok").map((w) => w.text)).toEqual(["The", "XM6.\\nRTINGS", "ok"]);
    expect(words("a b\nc").map((w) => w.text)).toEqual(["a", "b", "c"]);
    expect(words("")).toEqual([]);
  });

  test("timers, captions and estimates", () => {
    expect(formatElapsed(61_000)).toBe("1:01");
    expect(formatElapsed(-5)).toBe("0:00");
    expect(formatElapsed(3_599_000)).toBe("59:59");
    expect(captionFrom({ source: "the RTINGS review" })).toBe("Reading the RTINGS review…");
    expect(captionFrom({ summary: "Searching files for budget." })).toBe("Searching files for budget…");
    expect(captionFrom({ provider: "local", model: "llama3.2" })).toBe("Answered on this PC · llama3.2");
    expect(captionFrom({})).toBe("");
    expect(estimateWordMs("sits.")).toBeGreaterThan(estimateWordMs("sits"));
  });

  test("aurora stays in range and is still under reduced motion", () => {
    for (const status of ["idle", "listening", "thinking", "speaking"] as const) {
      const b = auroraBars(56, status, [0.2, 0.9, 0.5], 1.3, false);
      expect(b.length).toBe(56);
      expect(b.every((v) => v >= 0 && v <= 1)).toBe(true);
    }
    expect(auroraBars(8, "speaking", [], 0.1, true)).toEqual(auroraBars(8, "speaking", [], 9.7, true));
    // Louder in the middle.
    const mid = auroraBars(9, "idle", [], 0, false);
    expect(mid[4]).toBeGreaterThan(mid[0]);
  });

  test("the light follows Lens's voice where Lens knows how loud it is", () => {
    const at = (voice: number | null, status: "speaking" | "thinking" = "speaking", still = false) => Math.max(...auroraBars(56, status, [], 1.3, still, voice));
    expect(at(1)).toBeGreaterThan(at(0.4));
    expect(at(0.4)).toBeGreaterThan(at(0));
    // Quiet between two words: as low as the microphone's light when nobody speaks.
    expect(at(0)).toBeLessThan(0.25);
    // Only while it speaks, and never for someone who asked for less motion.
    expect(at(1, "thinking")).toBe(at(0, "thinking"));
    expect(at(1, "speaking", true)).toBe(at(0, "speaking", true));
  });
});

import { loudAt } from "../voice/loudness";
import { languageLabel, sortedVoices, voiceLabel, voiceNamed } from "../voice/voices";

describe("how loud Lens's voice is", () => {
  const sound = { step: 40, levels: [0, 50, 100] };

  test("read by the clock, smoothly, and over when that part is", () => {
    expect([0, 20, 40, 60, 80].map((ms) => loudAt(sound, ms))).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(loudAt(sound, 100)).toBeCloseTo(0.5, 5); // it ends in silence
    for (const ms of [120, 5000, -1, Number.NaN]) expect([ms, loudAt(sound, ms)]).toEqual([ms, null]);
    expect(loudAt({ step: 40, levels: [] }, 0)).toBeNull();
    // Whatever comes in, what moves with it stays in range.
    expect(loudAt({ step: 40, levels: [400, -90] }, 0)).toBe(1);
    expect(loudAt({ step: 40, levels: [400, -90] }, 39)).toBe(0);
  });
});

describe("the voices of a PC", () => {
  test("a voice is called what people call it", () => {
    expect(voiceLabel("Microsoft Zira Desktop")).toBe("Zira");
    expect(voiceLabel("Microsoft Aria (Natural) - English (United States)")).toBe("Aria (Natural)");
    expect(voiceLabel("Acapela Heather")).toBe("Acapela Heather");
    expect(voiceLabel("Microsoft")).toBe("Microsoft");
  });

  test("its language in the person's own words", () => {
    expect(languageLabel("en-US", "en")).toBe("English (US)");
    expect(languageLabel("de-DE", "en")).toBe("German (Germany)");
    expect(languageLabel("de-DE", "de")).toBe("Deutsch (Deutschland)");
    expect(languageLabel("not a tag", "en")).toBe("not a tag");
  });

  test("the person's own languages come first, in their order, and nothing is lost", () => {
    const all = [["Hedda", "de-DE"], ["David", "en-US"], ["Helena", "es-ES"], ["Hazel", "en-GB"], ["Zira", "en-US"], ["Hortense", "fr-FR"]].map(([name, language]) => ({ name, language }));
    expect(sortedVoices(all, ["en-GB", "fr"]).map((v) => v.name)).toEqual(["David", "Hazel", "Zira", "Hortense", "Hedda", "Helena"]);
    expect(sortedVoices(all, []).map((v) => v.language)).toEqual(["de-DE", "en-GB", "en-US", "en-US", "es-ES", "fr-FR"]);
  });

  test("a voice chosen before is found under the name Windows' newer voices give it", () => {
    const voices = [{ name: "Microsoft Zira", language: "en-US" }];
    expect(voiceNamed(voices, "Microsoft Zira Desktop")?.name).toBe("Microsoft Zira");
    expect(voiceNamed(voices, "microsoft zira")?.name).toBe("Microsoft Zira");
    expect(voiceNamed(voices, "")).toBeUndefined();
  });
});

import { IDLE, reduceMorph, splitStable, usedLength, voiceDockLayout, type DockStyleId, type Edge, type MorphAction } from "../dock/voice/dockMorph";
import { HOLD0, holdCancel, holdPress, holdRelease } from "../dock/voice/holdButton";

const vstate = (phase: VoiceStateEvent["phase"], armed = true): MorphAction => ({
  kind: "state",
  now: 0,
  payload: { phase, enabled: true, muted: false, listening: phase === "listening", by_ptt: true, activation: "ptt", paused_reason: null, hud_position: "dock", sounds: true, armed },
});
const vres = (status: VoiceResultEvent["status"], extra: Partial<VoiceResultEvent> = {}, now = 0): MorphAction => ({
  kind: "result",
  now,
  payload: { status, heard: "", command: null, label: "", message: "", confidence: 1, undo: null, suggestion: null, ...extra },
});
const morph = (a: MorphAction[]) => a.reduce(reduceMorph, IDLE);

describe("dock morph", () => {
  test("idle → listening → partial → recognised → undo window → idle", () => {
    let s = morph([vstate("listening")]);
    expect(s.stage).toBe("listening");
    s = reduceMorph(s, { kind: "heard", payload: { text: "Lens minimise", partial: true } });
    expect(s.stage).toBe("partial");
    expect(s.partial).toBe("Lens minimise");
    s = reduceMorph(s, { kind: "heard", payload: { text: "Lens minimise this", partial: true } });
    expect(s.confirmed).toBe("Lens minimise");
    expect(s.partial).toBe("this");
    s = reduceMorph(s, vres("done", { label: "Minimise · Chrome", undo: "Restore the window", latency_ms: 310, early: true }, 1000));
    expect(s.stage).toBe("recognised");
    expect(s.chip).toBe("Minimise · Chrome");
    expect(s.until).toBe(2500);
    expect(s.early).toBe(true);
    expect(reduceMorph(s, { kind: "tick", now: 2400 }).stage).toBe("recognised");
    expect(reduceMorph(s, { kind: "tick", now: 2500 }).stage).toBe("idle");
  });

  test("confirm and error paths", () => {
    const c = morph([vstate("listening"), vstate("thinking"), vres("confirm", { label: "Close Notepad?", heard: "close notepad" })]);
    expect(c.stage).toBe("confirm");
    expect(c.confirm?.label).toBe("Close Notepad?");
    const e = morph([vstate("listening"), vres("failed", { message: "Didn't catch that" }, 100)]);
    expect(e.stage).toBe("error");
    expect(reduceMorph(e, { kind: "tick", now: 100 + 2200 }).stage).toBe("idle");
  });

  test("a question stays up while it waits, and goes with its answer or when it waited too long", () => {
    const asks = [vstate("listening"), vstate("thinking"), vres("confirm", { label: "Close Notepad?", heard: "close notepad" }), vstate("confirming")];
    expect(morph(asks).stage).toBe("confirm");
    // Someone else talks, or the answer wasn't a yes or a no: it still waits.
    expect(morph([...asks, vstate("listening", false), vstate("thinking", false), vstate("confirming")]).confirm?.label).toBe("Close Notepad?");
    expect(morph([...asks, vstate("listening"), vstate("thinking"), vstate("confirming")]).confirm?.label).toBe("Close Notepad?");
    // "No", and a question nobody answers, only come back as Voice at rest.
    for (const rest of ["idle", "muted", "paused", "off"] as const) expect(morph([...asks, vstate(rest)])).toEqual(IDLE);
    const yes = morph([...asks, vstate("listening"), vstate("thinking"), vres("done", { label: "Close Notepad" }), vstate("done"), vstate("idle")]);
    expect([yes.stage, yes.chip, yes.confirm]).toEqual(["recognised", "Close Notepad", null]);
  });

  test("hands-free is told apart from a held key, also when it starts half-way", () => {
    const free = (a: MorphAction): MorphAction => (a.kind === "state" ? { ...a, payload: { ...a.payload, hands_free: true } } : a);
    expect(morph([vstate("listening")]).handsFree).toBe(false);
    const latched = morph([vstate("listening"), { kind: "heard", payload: { text: "open", partial: true } }, free(vstate("listening"))]);
    expect([latched.handsFree, latched.stage, latched.partial]).toEqual([true, "partial", "open"]);
    expect(morph([free(vstate("listening")), vstate("idle"), vstate("listening")]).handsFree).toBe(false);
  });

  test("cancel paths: release-to-cancel, mute, and unarmed wake speech", () => {
    expect(morph([vstate("listening"), vstate("idle")]).stage).toBe("idle");
    expect(morph([vstate("listening"), vstate("muted")]).stage).toBe("idle");
    // Wake mode heard speech without "Lens": no morph at all.
    expect(morph([vstate("listening", false)]).stage).toBe("idle");
    // It morphs the moment the wake word is heard (armed flips).
    expect(morph([vstate("listening", false), vstate("listening", true)]).stage).toBe("listening");
    // Partials arriving before arming are ignored.
    expect(morph([vstate("listening", false), { kind: "heard", payload: { text: "what's for dinner", partial: true } }]).stage).toBe("idle");
  });

  test("stable words", () => {
    expect(splitStable("", "Lens dark")).toEqual({ confirmed: "", partial: "Lens dark" });
    expect(splitStable("Lens dark", "Lens, dark mode")).toEqual({ confirmed: "Lens, dark", partial: "mode" }); // punctuation-insensitive
    expect(splitStable("lens dark", "Lens dark mode and")).toEqual({ confirmed: "Lens dark", partial: "mode and" });
  });
});

describe("dock voice layout (width lock)", () => {
  const styles: [DockStyleId, number, number][] = [
    ["floating", 640, 64],
    ["slim", 420, 44],
    ["taskbar", 1920, 48],
    ["studio", 1366, 48],
    ["minimal", 520, 56],
    ["split", 560, 60],
  ];
  for (const [style, w, h] of styles) {
    test(`${style} fits its pill on every edge`, () => {
      for (const edge of ["bottom", "top"] as Edge[]) {
        const l = voiceDockLayout(style, edge, w, h, 9);
        expect(usedLength(l)).toBeLessThanOrEqual(w);
        expect(l.transcript).toBeGreaterThanOrEqual(96);
        expect(l.flyout).toBe(false);
        expect(l.mic).toBeLessThanOrEqual(h);
      }
      for (const edge of ["left", "right"] as Edge[]) {
        const l = voiceDockLayout(style, edge, h, Math.min(w, 900), 9);
        expect(usedLength(l)).toBeLessThanOrEqual(Math.min(w, 900));
        expect(l.flyout).toBe(true);
        expect(l.mic).toBeLessThanOrEqual(h);
      }
    });
  }
  test("narrow docks drop to a thin strip but still fit", () => {
    for (const w of [120, 200, 300, 360]) {
      const l = voiceDockLayout("slim", "bottom", w, 40, 12);
      expect(usedLength(l)).toBeLessThanOrEqual(w);
    }
  });
});

describe("hold-to-talk button", () => {
  test("hold, release, slide off, double-tap latch", () => {
    let [s, fx] = holdPress(HOLD0, 0);
    expect(fx).toEqual(["start"]);
    [s, fx] = holdRelease(s, 900);
    expect(fx).toEqual(["send"]);
    [s, fx] = holdPress(s, 2000);
    [s, fx] = holdCancel(s);
    expect(fx).toEqual(["cancel"]);
    // Double tap → latch; next tap sends.
    [s, fx] = holdPress(HOLD0, 0);
    [s, fx] = holdRelease(s, 80);
    expect(fx).toEqual(["cancel"]);
    [s, fx] = holdPress(s, 250);
    expect(fx).toEqual(["start"]);
    [s, fx] = holdRelease(s, 320);
    expect(fx).toEqual(["latch"]);
    expect(s.latched).toBe(true);
    [s, fx] = holdPress(s, 4000);
    expect(fx).toEqual([]);
    [s, fx] = holdRelease(s, 4100);
    expect(fx).toEqual(["send"]);
    expect(s.latched).toBe(false);
  });
});
