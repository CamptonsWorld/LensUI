// Palette / Dock routing for AI: which queries ask ai_intent, which offer "Ask AI", which are left alone.
import { describe, expect, mock, test } from "bun:test";

mock.module("@tauri-apps/api/core", () => ({
  invoke: async () => null,
  convertFileSrc: (p: string) => `asset://localhost/${encodeURIComponent(p)}`,
  transformCallback: () => 0,
}));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => {}, emit: async () => {} }));

const { routeQuery, decideIntent, isCommand, leads, worthReading } = await import("../ai/intent");
const { aiPaletteItems } = await import("../ai/paletteAi");
const { tells } = await import("../ai/runFromSearch");

const h = { openAsk: mock(() => {}), runIntent: mock(() => {}), runQuickAction: mock(() => {}) };

describe("routeQuery", () => {
  test("explicit prefixes go straight to Ask", () => {
    expect(routeQuery("ai: why is my fan loud")).toEqual({ kind: "ask-exclusive", prompt: "why is my fan loud" });
    expect(routeQuery("/ask hello")).toEqual({ kind: "ask-exclusive", prompt: "hello" });
    expect(routeQuery("@claude hi")).toEqual({ kind: "ask-exclusive", prompt: "hi" });
  });
  test("other features' prefixes are never routed", () => {
    for (const q of ["> ipconfig", "? weather", "= 2+2"]) expect(routeQuery(q).kind).toBe("none");
  });
  test("imperatives are commands, questions are questions", () => {
    expect(routeQuery("turn on night light").kind).toBe("command");
    expect(routeQuery("mute spotify").kind).toBe("command");
    expect(routeQuery("how do I change my wallpaper").kind).toBe("question");
    expect(routeQuery("best pizza dough?").kind).toBe("question");
  });
  test("a command put politely is still asked of Lens, and a question to an AI isn't", () => {
    for (const q of ["can you mute spotify?", "Could you please turn on dark mode", "hey Lens, would you open Notepad", "please can you hide the dock"]) {
      expect(routeQuery(q), q).toEqual({ kind: "question", prompt: q, nicely: true });
      expect(worthReading(routeQuery(q), q), q).toBe(true);
    }
    for (const q of ["can I mute spotify?", "how do you mute spotify", "why can you do that", "will it rain today"]) {
      expect(worthReading(routeQuery(q), q), q).toBe(false);
    }
  });
  test("a sentence that calls somebody is asked of Lens first, where it may be for Lens Buddy", () => {
    for (const q of ["Buddy, what's the time?", "hey Pip, how are you?", "ask Buddy what time it is", "tell Pip to dance", "Sir Fluff, dance", "make Buddy blue", "Buddy, dance"]) {
      expect(worthReading(routeQuery(q, true, true), q), q).toBe(true);
    }
    // In a Lens without a Buddy, and for a question to nobody, nothing changes.
    for (const q of ["Buddy, what's the time?", "tell Pip to dance"]) expect(routeQuery(q, true, false)).toEqual({ kind: "question", prompt: q });
    for (const q of ["what is a black hole", "why is the sky blue, really?", "how do I hide the dock?"]) expect(routeQuery(q, false, true)).toEqual({ kind: "question", prompt: q });
  });
  test("what is still to happen is asked of Lens first, though it starts like a question", () => {
    const later = ["Tell me when the download is done", "tell me once Blender closes", "when the download is done, shut down the PC", "When Blender closes pause the music", "what are you waiting for", "What is Lens waiting for?", "notify me when it's done"];
    for (const q of later) {
      expect(routeQuery(q), q).toEqual({ kind: "question", prompt: q, nicely: true });
      expect(worthReading(routeQuery(q), q), q).toBe(true);
    }
    // These read as something to try already.
    for (const q of ["remind me to stretch every hour", "every 20 minutes, remind me to look away", "turn on dark mode every day at 8 pm", "every weekday at 9 am open slack", "stop reminding me", "no more reminders", "pause the music in 20 minutes", "at 11 shut down my pc", "once photoshop opens, mute spotify", "let me know when it's done"]) {
      expect(worthReading(routeQuery(q), q), q).toBe(true);
    }
    // What isn't a command is a question like any other: Lens has to be sure.
    const guess = { action: "open_app", args: {}, confidence: 0.6, summary: "" };
    const reads = (q: string, i: typeof guess) => isCommand(routeQuery(q), q, i);
    expect(reads("when did the war end", guess)).toBe(false);
    expect(reads("tell me when the download is done", { ...guess, action: "tell_when", confidence: 0.95 })).toBe(true);
    for (const q of ["what is a black hole", "tell a joke about cats", "whenever you like it"]) expect(routeQuery(q).kind === "question" && "nicely" in routeQuery(q), q).toBe(false);
  });
  test("short searches stay searches", () => {
    expect(routeQuery("chrome").kind).toBe("none");
    expect(routeQuery("visual studio").kind).toBe("none");
    expect(routeQuery("").kind).toBe("none");
  });
});

describe("another app's window", () => {
  const act = (app: string | null) => ({ action: "use_app", args: { say: "x", app }, confidence: 0.95, summary: 'Click "release"' });
  test("its verbs are commands only where Lens has that", () => {
    expect(routeQuery("click Save", true).kind).toBe("command");
    expect(routeQuery("type hello in Notepad", true).kind).toBe("command");
    expect(routeQuery("click Save", false).kind).toBe("none");
  });
  test("a question about something in it is shown there, and any other is still for an AI", () => {
    const show = { action: "show_app", args: { say: "x" }, confidence: 0.95, summary: "Say what you're pointing at" };
    for (const q of ["what's this button?", "which app is this?", "where is the Save button in Notepad?", "hey Lens, where's my mouse?", "how do I print in Word?", "whose window is this?"]) {
      expect(routeQuery(q, true), q).toEqual({ kind: "question", prompt: q, points: true });
      expect([worthReading(routeQuery(q, true), q), isCommand(routeQuery(q, true), q, show)], q).toEqual([true, true]);
      // Where Lens has no part in other apps, it isn't even read.
      expect(worthReading(routeQuery(q, false), q), q).toBe(false);
    }
    // Two words that nobody searches for.
    expect(isCommand(routeQuery("what's this", true), "what's this", show)).toBe(true);
    // Whatever else Lens could make of a question, that is what the person asked for.
    const q = "what's 12 times 8?";
    expect(isCommand(routeQuery(q, true), q, { action: "calculate", args: {}, confidence: 1, summary: "96" })).toBe(false);
    expect(routeQuery("why is the sky blue?", true)).toEqual({ kind: "question", prompt: "why is the sky blue?" });
    expect(decideIntent(show)).toMatchObject({ confirm: false, title: "Say what you're pointing at", subtitle: "Lens action · Enter to run" });
    expect(leads(show)).toBe(true);
    // With a ring there is nothing to read. Without one, search has closed and the words come in a notification.
    expect(tells({ ...show, args: {} })).toBe(true);
  });
  test("what is said while Lens watches somebody do something, and about what it learned", () => {
    const watch = (shows: boolean) => ({ action: "watch_me", args: { say: "x", shows }, confidence: 0.95, summary: "Finish watching" });
    for (const q of ["watch me", "learn this", "let me show you how to do the weekly report", "keep it", "not that one", "done", "Done.", "both"]) {
      expect([worthReading(routeQuery(q, true), q, true), isCommand(routeQuery(q, true), q, watch(true), true)], q).toEqual([true, true]);
    }
    // One word is a name or a search at any other time.
    for (const q of ["dance", "donuts", "bothy"]) expect(worthReading(routeQuery(q, true), q, true), q).toBe(false);
    expect(worthReading(routeQuery("done", false), "done", false)).toBe(false);
    expect([leads(watch(true)), decideIntent(watch(true)).confirm]).toEqual([true, false]);
    // The bar at the top says it, or a Buddy does. What it did or learned is told where they asked.
    expect([tells(watch(true)), tells(watch(false))]).toEqual([false, true]);
  });
  test("one that names no open app never pushes the results down", () => {
    expect(leads(act(null))).toBe(false);
    expect(leads(act("Notepad"))).toBe(true);
    expect(leads({ action: "set_volume", args: {}, confidence: 1, summary: "" })).toBe(true);
    expect(decideIntent(act("Notepad"))).toMatchObject({ confirm: false, subtitle: "In the app you had open · Enter to run" });
  });
});

describe("a routine by its name", () => {
  const run = { action: "run_routine", args: { say: "run Weekly report" }, confidence: 0.95, summary: "Run Weekly report" };
  test("is a command however it is asked for", () => {
    for (const q of ["run weekly report", "do the weekly report", "do it now", "start my wind down routine", "weekly report routine"]) {
      expect([worthReading(routeQuery(q), q), isCommand(routeQuery(q), q, run)], q).toEqual([true, true]);
    }
    expect(decideIntent(run)).toMatchObject({ confirm: false, subtitle: "Your routine · Enter to run" });
    // What it did is told where they asked.
    expect([leads(run), tells(run)]).toEqual([true, true]);
  });
  test("and a question that starts with do stays one", () => {
    for (const q of ["do I need an umbrella", "do cats sleep a lot", "does the report run"]) expect(routeQuery(q), q).toEqual({ kind: "question", prompt: q });
  });
});

describe("decideIntent", () => {
  test("confident, harmless intents are one key", () => {
    const d = decideIntent({ action: "set_night_light", args: { on: true }, confidence: 0.92, summary: "Turn on night light" });
    expect(d).toMatchObject({ show: true, confirm: false, title: "Turn on night light" });
  });
  test("unsure or risky intents need Enter twice", () => {
    expect(decideIntent({ action: "set_volume", args: {}, confidence: 0.6, summary: "x" }).confirm).toBe(true);
    expect(decideIntent({ action: "close_window", args: {}, confidence: 0.99, summary: "x" }).confirm).toBe(true);
  });
  test("where Lens's own card asks first, search doesn't ask as well", () => {
    const d = decideIntent({ action: "close_app", args: { name: "chrome" }, confidence: 0.92, summary: "Close Chrome" });
    expect(d).toMatchObject({ confirm: false, subtitle: "Lens asks you first · Enter to run" });
    expect(decideIntent({ action: "power", args: { do: "restart" }, confidence: 0.95, summary: "Restart this PC" }).confirm).toBe(false);
    // A guess still takes two Enters.
    expect(decideIntent({ action: "close_app", args: {}, confidence: 0.6, summary: "x" }).confirm).toBe(true);
  });
  test("several things at once are as risky as the riskiest", () => {
    const row = (steps: string[], confidence = 0.88) => decideIntent({ action: "several", args: { say: "x", steps }, confidence, summary: "x" });
    expect(row(["set_mute", "change_setting", "open_app"])).toMatchObject({ confirm: false, subtitle: "3 steps · Enter to run" });
    expect(row(["set_mute", "close_app"])).toMatchObject({ confirm: false, subtitle: "2 steps, and Lens asks before some of them · Enter to run" });
    expect(row(["set_mute", "close_window"]).confirm).toBe(true);
    expect(row(["set_mute", "set_volume"], 0.6).confirm).toBe(true);
  });
  test("weak intents are hidden", () => {
    expect(decideIntent({ action: "x", args: {}, confidence: 0.2, summary: "x" }).show).toBe(false);
    expect(decideIntent(null).show).toBe(false);
  });
});

describe("aiPaletteItems", () => {
  const read = (query: string, intent: Parameters<typeof decideIntent>[0], enabled = true) => aiPaletteItems({ query, enabled, hasLocalPlan: false, intent }, h).items;
  const MUTE = { action: "app_volume", args: { name: "spotify", muted: true }, confidence: 0.88, summary: "Mute Spotify" };
  test("a polite command leads, and Ask AI waits below it", () => {
    expect(read("can you mute Spotify?", MUTE).map((i) => [i.badge, i.special])).toEqual([["Do it", "top"], ["Ask", "bottom"]]);
    expect(read("can you mute Spotify?", MUTE, false).map((i) => i.badge)).toEqual(["Do it"]);
    // Not sure it was one: it stays a question.
    expect(read("can you mute Spotify?", { ...MUTE, confidence: 0.6 }).map((i) => [i.badge, i.special])).toEqual([["Ask", "top"]]);
    expect(read("can you mute Spotify?", null).map((i) => [i.badge, i.special])).toEqual([["Ask", "top"]]);
  });
  test("something this PC hasn't got is no row, and a guess waits at the bottom", () => {
    const open = { action: "open_app", args: { name: "pod bay doors", _not_here: true }, confidence: 0.6, summary: "Open Pod Bay Doors" };
    expect(read("open the pod bay doors", open, false)).toEqual([]);
    const half = read("open Notepad and write a poem", { action: "open_app", args: { name: "notepad" }, confidence: 0.6, summary: "Open Notepad" }, false);
    expect(half.map((i) => i.special)).toEqual(["bottom"]);
    expect(half[0].confirm).toBe("Press Enter again to open Notepad");
  });
  test("several commands in one sentence are one, however it starts", () => {
    const row = { action: "several", args: { say: "bigger text and mute Spotify", steps: ["change_setting", "app_volume"] }, confidence: 0.88, summary: "Make text bigger, then mute Spotify" };
    expect(read("bigger text and mute Spotify", row, false).map((i) => [i.title, i.special])).toEqual([["Make text bigger, then mute Spotify", "top"]]);
    expect(read("text and mute Spotify", { ...row, confidence: 0.6 }, false)).toEqual([]);
  });
  test("nothing when AI is off", () => {
    expect(aiPaletteItems({ query: "how do I fix this?", enabled: false, hasLocalPlan: false }, h).items).toHaveLength(0);
    expect(aiPaletteItems({ query: "turn on night light", enabled: false, hasLocalPlan: false }, h).items).toHaveLength(0);
  });
  test("a command for another app uses no AI, so it is there with AI off, on its own", () => {
    const intent = { action: "use_app", args: { say: "close the tab in Edge", app: "Edge" }, confidence: 1, summary: "Close the tab in Edge" };
    const r = aiPaletteItems({ query: "close the tab in Edge", enabled: false, hasLocalPlan: false, intent }, h);
    expect(r.items.map((i) => i.badge)).toEqual(["Do it"]);
  });
  test("intent becomes a 'Do it' row above 'Ask AI'", () => {
    const r = aiPaletteItems(
      { query: "turn on night light", enabled: true, hasLocalPlan: false, intent: { action: "night", args: {}, confidence: 0.9, summary: "Turn on night light" } },
      h
    );
    expect(r.items.map((i) => i.badge)).toEqual(["Do it", "Ask"]);
    expect(r.items[0].confirm).toBeUndefined();
    r.items[0].run();
    expect(h.runIntent).toHaveBeenCalled();
  });
  test("Lens's own plan wins over AI for commands", () => {
    const r = aiPaletteItems(
      { query: "mute spotify", enabled: true, hasLocalPlan: true, intent: { action: "mute", args: {}, confidence: 0.99, summary: "Mute" } },
      h
    );
    expect(r.items).toHaveLength(0);
  });
  test("questions put Ask AI at the top; vaguer text at the bottom", () => {
    expect(aiPaletteItems({ query: "why is the sky blue", enabled: true, hasLocalPlan: false }, h).items[0].special).toBe("top");
    expect(aiPaletteItems({ query: "pizza dough recipe ideas", enabled: true, hasLocalPlan: false }, h).items[0].special).toBe("bottom");
  });
  test("ai: is exclusive and runs openAsk", () => {
    const r = aiPaletteItems({ query: "ai: summarise my day", enabled: true, hasLocalPlan: false }, h);
    expect(r.exclusive).toBe(true);
    r.items[0].run();
    expect(h.openAsk).toHaveBeenCalledWith("summarise my day");
  });
  test("'clipboard' lists quick actions when there's something to act on", () => {
    const r = aiPaletteItems({ query: "clipboard", enabled: true, hasLocalPlan: false, clipboardPreview: "teh quick fox" }, h);
    expect(r.items.map((i) => i.key)).toEqual(["ai-quick:explain", "ai-quick:translate", "ai-quick:fix", "ai-quick:todo"]);
  });
});
