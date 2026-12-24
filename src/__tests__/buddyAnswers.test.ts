// Lens Buddy, what it can answer by itself: "how do I" about Lens, from the Guide, with the place to
// show; small questions about right now; and what it was told to remember. Then the same through a
// whole talk: what goes first, "show me", "do it", Undo, and what an AI brain is and isn't given.
import { afterEach, beforeAll, afterAll, describe, expect, mock, test } from "bun:test";

const core = { calls: [] as { cmd: string; args?: Record<string, unknown> }[], answer: {} as Record<string, (args?: Record<string, unknown>) => unknown> };
const sent: { name: string; payload: unknown }[] = [];
mock.module("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args?: Record<string, unknown>) => {
    core.calls.push(args === undefined ? { cmd } : { cmd, args });
    const answer = core.answer[cmd];
    if (!answer) throw new Error("no backend");
    return answer(args);
  },
  transformCallback: () => 0,
  convertFileSrc: (p: string) => p,
  isTauri: () => false,
}));
mock.module("@tauri-apps/api/event", () => ({
  listen: async () => () => undefined,
  emit: async (name: string, payload: unknown) => void sent.push({ name, payload }),
  emitTo: async () => undefined,
}));

import { defaultSettings } from "../buddy/store";
import type { ActPlan, ActPort } from "../buddy/talk/act";
import { asksHow, cited, lookUp, notesFor, placeNamed, withoutMarks, type GuideNotes, type ShowPlace } from "../buddy/talk/guide";
import { leadOf } from "../guide/lead";
import { lensGuide } from "../buddy/talk/lensGuide";
import { lensTell } from "../buddy/talk/lensTell";
import { HUSHED, bubbleOf, forVoice, wordsOf } from "../buddy/talk/machine";
import { promptFor } from "../buddy/talk/persona";
import type { AskRequest, GuidePort, ListenHandlers, TalkPorts } from "../buddy/talk/ports";
import { quickReply, wordFor } from "../buddy/talk/quick";
import { MEMORY_LINE, MEMORY_MAX, calledFrom, memoryFor, readMemory, rememberAsked, saidBack } from "../buddy/talk/remember";
import { TalkRunner, type TalkOptions } from "../buddy/talk/runner";
import {
  appSaid, batteryLine, diskLine, lengthOf, memoryLine, noticesLine, playingLine, slowLine, tellAsked, timersLine, todayLine, type Tell,
} from "../buddy/talk/tell";
import { setCallReporter } from "../failsafe/calls";
import { GUIDE_EVENTS } from "../guide/coach";
import { GUIDE_INDEX } from "../guide/indexData";
import type { AppGroup, CoreMonitorSample, DriveInfo, TimerItem } from "../types/generated";

const settle = () => new Promise<void>((r) => setTimeout(r, 0));
const g = globalThis as Record<string, unknown>;
const windowBefore = Object.getOwnPropertyDescriptor(globalThis, "window");
const logged: string[] = [];
let reporterBefore: ReturnType<typeof setCallReporter>;
beforeAll(() => {
  g.window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
  reporterBefore = setCallReporter((_level, error) => void logged.push(String(error)));
});
afterAll(() => {
  if (windowBefore) Object.defineProperty(globalThis, "window", windowBefore);
  else delete g.window;
  setCallReporter(reporterBefore);
});
afterEach(() => {
  core.calls.length = 0;
  core.answer = {};
  sent.length = 0;
  logged.length = 0;
});

const found = (say: string, acts = true) => {
  const asked = asksHow(say);
  return asked && lookUp(GUIDE_INDEX, asked, acts);
};

// ── Lens itself, from the Guide ────────────────────────────────────────────────────────────────

describe("asking how something in Lens works", () => {
  test("what counts as asking, and what it is about", () => {
    const about = (say: string) => {
      const a = asksHow(say);
      return a && `${a.kind}${a.show ? "!" : ""} ${a.about}`;
    };
    expect(about("how do I hide the Dock?")).toBe("how hide the Dock");
    expect(about("Hey Lens, can you show me how to hide the Dock please")).toBe("how! hide the Dock");
    expect(about("where’s the clipboard history")).toBe("where the clipboard history");
    expect(about("show me where hot corners are")).toBe("where! hot corners");
    expect(about("point at the Dock")).toBe("where! the Dock");
    expect(about("what is Lens Magic")).toBe("what Lens Magic");
    expect(about("how does the Shelf work")).toBe("what Shelf");
    expect(about("is there a way to snap windows")).toBe("how snap windows");
    expect(about("take me on a tour of my desktop")).toBe("what! tour of my desktop");
    // Orders, talk, and a command Lens already has are none of these.
    for (const say of ["hide the Dock", "show me the theme settings", "show desktop", "open Notepad", "hello", "how are you", "tell me a joke", "can you open Notepad", "read this to me"]) expect(about(say)).toBeNull();
  });

  test("it answers by itself when it is sure, in the words people see, with the place to show", () => {
    const settings = (say: string) => {
      const f = found(say);
      return f?.sure ? { text: f.text, label: f.show?.target.label, section: f.show?.target.section } : null;
    };
    expect(settings("how do I hide the dock")).toEqual({ text: '"Auto-hide" is in Settings › Dock & Bar › Behaviour. The Dock slides away so it never covers your windows.', label: "Auto-hide", section: "behaviour" });
    expect(settings("how do I make the dock smaller")).toMatchObject({ label: "Icon size", section: "layout" });
    expect(settings("how do I move the dock to the left")).toMatchObject({ label: "Screen edge", section: "layout" });
    expect(settings("how do I change my accent colour")).toMatchObject({ label: "Accent colour" });
    expect(settings("where are hot corners")).toMatchObject({ label: "Hot corners" });
    expect(settings("how do I uninstall Lens")).toMatchObject({ label: "Uninstall Lens completely" });
    expect(found("what is Lens Magic")?.text).toStartWith("Lens Magic. Ask Lens anything");
    expect(settings("how do I set up my phone")).toMatchObject({ label: "Setup", section: "phone" });
    expect(found("how do I free up space")).toMatchObject({ sure: true, show: { target: { surface: "lesson", lesson: "free-up-space" } } });
    expect(found("take me on a tour of my desktop")).toMatchObject({ sure: true, show: { target: { surface: "lesson", lesson: "desktop-tour" } } });
  });

  test("what the PC's own pages hold is known too, in the words people use for it", () => {
    const place = (say: string) => {
      const f = found(say);
      return f?.sure ? `${f.show?.target.tab}: ${f.show?.target.label}` : null;
    };
    expect(place("where is night light")).toBe("display: Night light");
    expect(place("where is the wifi")).toBe("network: Wi-Fi");
    expect(place("how do I turn off Wi-Fi")).toBe("network: Wi-Fi");
    expect(place("how do I turn on Bluetooth")).toBe("network: Bluetooth");
    expect(place("how do I change my time zone")).toBe("time: Time zone");
    expect(place("how do I change the refresh rate")).toBe("display: Refresh rate");
    expect(place("where are startup apps")).toBe("apps: Startup apps");
    expect(place("how do I make the screen warmer")).toBe("display: Warmth");
    // What Lens does itself comes before a link to where Windows does it.
    expect(found("how do I check for updates")?.show?.target.card).toBe("UpdatesCard");
  });

  test("a setting that can be asked for in words is answered with the words, and shown where it is", () => {
    expect(found("how do I turn on night light")).toMatchObject({ text: 'Say "night light on" and I\'ll do it.', command: true, show: { target: { tab: "display", label: "Night light" } } });
    expect(found("how do I make the screen brighter", false)).toMatchObject({ text: 'Type "brightness 60" in Lens Command and Lens does it.', show: { target: { tab: "display", label: "Brightness" } } });
    // Asked where it is, that is the answer.
    expect(found("where is night light")?.text).toBe('"Night light" is in Settings › Display.');
  });

  test("asked where the Dock is, it is the Dock that is marked, not its page in Settings", () => {
    expect(found("where is the dock")?.show?.target).toEqual({ surface: "dock", anchor: "dock" });
    expect(found("what is the dock")?.show?.target).toMatchObject({ surface: "settings", tab: "dock" });
  });

  test("a plain command is said, not shown, and an example says more than one word where it can", () => {
    expect(found("how do I start a timer")).toMatchObject({ sure: true, command: true, show: null, text: 'Say "timer 5 minutes" and I\'ll do it.' });
    expect(found("how do I start a timer", false)?.text).toBe('Type "timer 5 minutes" in Lens Command and Lens does it.');
    expect(found("how do I change the volume")?.text).toContain('"volume 40"');
  });

  test("it is never sure about things that are not Lens", () => {
    for (const say of [
      "how do I boil an egg", "what is the capital of France", "what is a black hole", "where is my phone", "what is your name", "how do I look", "what is a mouse", "how do I fix a bike", "where is Paris",
      "how do I write a cover letter", "how do I dock a boat", "how do I open a bank account", "how do I pin a tweet", "what is this", "what is love", "how do I clean a mouse", "how do I set a table",
      "how do I charge my phone", "how do I drive a car", "how do I focus better", "where is my battery", "how do I improve my vision",
    ])
      expect({ say, sure: found(say)?.sure ?? false }).toEqual({ say, sure: false });
  });

  test("every place it can name can be shown, and nothing it says ends in a list of labels", () => {
    for (const entry of GUIDE_INDEX.entries) {
      const f = lookUp(GUIDE_INDEX, { kind: "what", about: entry.title, show: false }, true);
      if (!f) continue;
      expect(f.text).not.toContain(" · ");
      expect(f.text.length).toBeLessThan(420);
      if (f.show) expect(["settings", "command", "palette", "guide", "topbar", "dock", "lesson"]).toContain(f.show.target.surface);
    }
  });

  test("the first sentences of an entry, without what is only there to be found by", () => {
    const lead = (text: string, kind: "setting" | "card" | "lesson" = "setting", title = "X") => leadOf({ text, kind, title });
    expect(lead("One. Two words. Three. Four.")).toBe("One. Two words. Three.");
    expect(lead("A page of keys. Copy · Paste · Undo")).toBe("A page of keys.");
    expect(lead("All of your keys. Shortcuts. More.", "card")).toBe("All of your keys.");
    expect(lead("Called Dim before Lens 0.6.")).toBe("");
    expect(lead("Pair your phone. Open Settings. Scan.", "lesson")).toBe("Pair your phone.");
    // One long sentence is still said whole.
    expect(lead(`${"a".repeat(300)}. And more.`)).toBe(`${"a".repeat(300)}.`);
  });

  test("what a brain is given to answer from, and its marks taken out again", () => {
    const notes = notesFor(GUIDE_INDEX, asksHow("how do I hide the dock")!)!;
    expect(notes.text.split("\n").length).toBe(notes.places.length);
    expect(notes.text).toStartWith("[1] ");
    expect(notes.text).toContain("Settings › Dock & Bar");
    expect(notesFor(GUIDE_INDEX, asksHow("how do I boil an egg")!)).toBeNull();
    const two: GuideNotes = { text: "", places: [null, { target: { surface: "settings", tab: "dock" }, title: "Icon size", note: "" }] };
    expect(cited("Use Icon size [2]. It is in Settings [1].", two)).toEqual({ text: "Use Icon size. It is in Settings.", show: two.places[1] });
    expect(cited("Just a chat.", two)).toEqual({ text: "Just a chat.", show: null });
    expect(cited("From nowhere [7].", two).show).toBeNull();
    // Still being written: half a mark is not shown either.
    for (const half of ["Use it [", "Use it [2", "Use it [2]", "Use it [2, 1]"]) expect(withoutMarks(half)).toBe("Use it");
  });

  test("a path is said with pauses, and its words still count the same", () => {
    const line = '"Auto-hide" is in Settings › Dock & Bar › Behaviour.';
    expect(forVoice(line)).toBe('"Auto-hide" is in Settings , Dock & Bar , Behaviour.');
    expect(wordsOf(forVoice(line)).length).toBe(wordsOf(line).length);
  });
});

// ── Right now ──────────────────────────────────────────────────────────────────────────────────

describe("small questions about right now", () => {
  test("only a whole sentence that is one of them", () => {
    const all: [string, Tell | null][] = [
      ["what time is it?", "time"], ["What's the date today", "date"], ["what day is it", "date"], ["what's on today", "today"], ["what do I have today", "today"],
      ["what's playing", "playing"], ["who sings this", "playing"], ["what song is this", "playing"], ["how long is left on my timer", "timers"], ["my timers", "timers"],
      ["any new notifications", "notices"], ["read me my notifications", "notices"], ["how much battery is left", "battery"], ["am I plugged in", "battery"],
      ["what's using my memory", "memory"], ["which app is using my RAM", "memory"], ["why is my PC so slow", "slow"], ["what's slowing my PC down", "slow"], ["how much space is left", "disk"],
      ["what time is it in Tokyo", null], ["what's playing at the cinema", null], ["what is memory", null], ["timer 5 minutes", null], ["turn off notifications", null], ["battery saver on", null], ["what's the time complexity of quicksort", null],
    ];
    for (const [say, what] of all) expect({ say, what: tellAsked(say) }).toEqual({ say, what });
  });

  test("the song, the timers and the battery, in words", () => {
    expect(playingLine({ hasSession: true, isPlaying: true, title: "Weightless", artist: "Marconi Union" })).toBe('This is "Weightless" by Marconi Union.');
    expect(playingLine({ hasSession: true, isPlaying: false, title: "Weightless", artist: "" })).toBe('"Weightless" is paused.');
    for (const none of [null, { hasSession: false, isPlaying: false, title: "", artist: "" }]) expect(playingLine(none)).toBe("Nothing is playing.");
    const timer = (over: Partial<TimerItem>): TimerItem => ({ id: 1, label: "Timer", kind: "timer", endsAtMs: null, paused: false, remainingMs: 0, done: false, ...over }) as TimerItem;
    expect(timersLine([timer({ endsAtMs: 180_000 }), timer({ id: 2, label: "Tea", endsAtMs: 60_000 }), timer({ id: 3, done: true })], 0)).toBe("Tea has 1 minute left and your timer has 3 minutes left.");
    expect(timersLine([], 0)).toContain("No timer is running");
    expect(lengthOf(40_000)).toBe("40 seconds");
    expect(lengthOf(3_900_000)).toBe("1 hour 5 minutes");
    const battery = { hasBattery: true, percent: 62, charging: false, pluggedIn: false, secondsLeft: 7200 };
    expect(batteryLine(battery)).toBe("The battery is at 62%, with about 2 hours left.");
    expect(batteryLine({ ...battery, charging: true })).toBe("The battery is at 62% and charging.");
    expect(batteryLine({ ...battery, hasBattery: false })).toBe("This PC has no battery. It runs from the wall.");
  });

  test("the newest notifications, each once, and none from before today", () => {
    const n = (id: string, minutes: number, title: string, body = "", appName = "Slack") => ({ id, title, body, appName, tsMs: 1e9 - minutes * 60_000 });
    const line = noticesLine([n("a", 5, "Ana", "Lunch?"), n("a", 5, "Ana", "Lunch?"), n("b", 9, "Build done", "", "GitHub"), n("c", 60 * 30, "Old")], 1e9);
    expect(line).toBe("2 notifications. Slack: Ana, Lunch. GitHub: Build done.");
    expect(noticesLine([n("c", 60 * 30, "Old")], 1e9)).toBe("Nothing new.");
  });

  const app = (name: string, memoryMb: number, cpu = 0): AppGroup => ({ name, pids: [1], cpu, memoryMb, diskBps: 0, protected: false, exe: null }) as unknown as AppGroup;
  const sample = (over: { cpu?: number; mem?: number; apps?: AppGroup[] }): CoreMonitorSample =>
    ({
      telemetry: { cpuUsage: over.cpu ?? 5, memUsedGb: 12, memTotalGb: 16, memPercent: over.mem ?? 75, uptimeMinutes: 60 },
      perf: { diskBusyPct: 0, gpuPct: 0 }, apps: over.apps ?? [], processCount: 1, cpuCount: 8, takenMs: 0,
    }) as unknown as CoreMonitorSample;

  test("what is using the memory and slowing the PC, with apps called what people call them", () => {
    expect(appSaid("msedge")).toBe("Edge");
    expect(appSaid("notepad.exe")).toBe("Notepad");
    expect(memoryLine(sample({ apps: [app("chrome", 3072), app("UnrealEditor", 6144), app("tiny", 4)] }))).toBe("Unreal Editor uses the most, 6.0 GB. Then Chrome with 3.0 GB. 4.0 of 16 GB is free.");
    expect(slowLine(sample({ cpu: 92, apps: [app("chrome", 900, 640)] }))).toBe("The processor is flat out. Chrome is using about 80% of it. Closing it will help most.");
    expect(slowLine(sample({}))).toStartWith("Nothing is slowing your PC down.");
  });

  test("a drive that is nearly full says so", () => {
    const drive = (root: string, free: number, total: number) => ({ root, kind: "fixed", freeBytes: free * 1024 ** 3, totalBytes: total * 1024 ** 3 }) as unknown as DriveInfo;
    expect(diskLine([drive("C:\\", 200, 500)])).toEqual({ line: "C: has 200 GB free of 500 GB.", low: false });
    expect(diskLine([drive("C:\\", 20, 500), drive("D:\\", 100, 200)])).toEqual({ line: "C: has 20 GB free of 500 GB and D: has 100 GB free of 200 GB. Lens Cleaner can make room.", low: true });
  });

  test("what is still to come today", () => {
    const now = new Date(2026, 11, 23, 14, 0);
    const e = (id: string, title: string, time: string, dateKey = "2026-12-23") => ({ id, title, time, dateKey, done: false });
    expect(todayLine([e("1", "Dentist", "09:00"), e("2", "Call Ana", "15:30"), e("3", "Buy milk", ""), e("4", "Trip", "10:00", "2026-12-24")], now)).toMatch(/^Today: Call Ana at .*3:30.* and Buy milk\.$/);
    expect(todayLine([], now)).toBe("Nothing more on your Lens calendar today.");
  });

  test("inside Lens each only reads, what is private leaves only a note, and a failure is one plain line", async () => {
    core.answer.get_notification_center_cmd = () => ({ items: [{ id: "1", title: "Ana", body: "Lunch?", appName: "Slack", tsMs: Date.now() }], windows: { status: "ok", reason: "", items: [] } });
    expect(await lensTell("notices")).toEqual({ line: "One notification. Slack: Ana, Lunch.", noted: "I read out your notifications." });
    core.answer.sys_drives_cmd = () => [{ root: "C:\\", kind: "fixed", freeBytes: 1024 ** 3, totalBytes: 500 * 1024 ** 3 }];
    expect((await lensTell("disk")).offer).toEqual({ say: "free up space", line: "Open Lens Cleaner" });
    expect(core.calls.map((c) => c.cmd)).toEqual(["get_notification_center_cmd", "sys_drives_cmd"]);
    expect(await lensTell("battery")).toEqual({ line: "I couldn't look that up just now." });
    expect(logged.length).toBe(1);
    expect(await lensTell("today")).toMatchObject({ noted: "I read out today's calendar." });
  });
});

// ── What it was told ───────────────────────────────────────────────────────────────────────────

describe("remembering, only what it is told to", () => {
  const told = (say: string, memory: readonly string[] = [], latest = "") => rememberAsked(say, memory, latest);
  test("a line in the person's own words, said back the other way round", () => {
    expect(told("Remember that I like tea.")).toEqual({ memory: ["I like tea"], line: "I'll remember: you like tea." });
    expect(told("don't forget my sister is called Ana")?.memory).toEqual(["My sister is called Ana"]);
    expect(told("remember that I like tea", ["I like tea"])).toEqual({ memory: ["I like tea"], line: "I have that already." });
    expect(saidBack("I'm allergic to nuts and you are my favourite")).toBe("you're allergic to nuts and I am my favourite".replace("my", "your"));
  });

  test("a name goes first and there is only one", () => {
    const sam = told("call me sam", ["I like tea"])!;
    expect(sam.memory).toEqual(["Call me Sam", "I like tea"]);
    expect(told("my name is Alex", sam.memory)!.memory).toEqual(["Call me Alex", "I like tea"]);
    expect(calledFrom(sam.memory)).toBe("Sam");
    for (const not of ["call me a taxi", "call me later", "call me when it's done", "my name is on the list of people who came"]) expect(told(not)).toBeNull();
  });

  test("asked what it remembers, and told to forget one thing or all of it", () => {
    const memory = ["Call me Sam", "I like tea", "The bins go out on Tuesday"];
    expect(told("what do you remember about me?", memory)?.line).toBe("I call you Sam. You asked me to remember: you like tea; the bins go out on Tuesday.");
    expect(told("what do you remember")?.line).toStartWith("Nothing yet.");
    expect(told("forget about the tea", memory)).toEqual({ memory: ["Call me Sam", "The bins go out on Tuesday"], line: "Forgotten: you like tea.", hush: true });
    expect(told("forget my name", memory)?.memory).toEqual(["I like tea", "The bins go out on Tuesday"]);
    expect(told("forget everything", memory)).toEqual({ memory: [], line: "All forgotten.", hush: true });
    // "That" is what was remembered last in this talk, wherever it stands. With nothing, it is no order.
    expect(told("forget that", memory, "Call me Sam")?.memory).toEqual(["I like tea", "The bins go out on Tuesday"]);
    expect(told("forget that", memory)).toBeNull();
    expect(told("forget about the rent", memory)).toBeNull();
  });

  test("secrets are refused and leave the talk", () => {
    for (const secret of ["remember that my password is hunter2", "remember my card is 4111 1111 1111 1111", "remember my PIN is 1234", "remember that the API key is sk-abcdefgh1234"])
      expect(told(secret)).toMatchObject({ memory: [], hush: true, line: expect.stringContaining("password manager") });
  });

  test("a routine and a to-do are left to whoever does those", () => {
    for (const not of ["remember that as morning", "remember this as x", "remember to buy milk", "remember me", "remember when we danced", "do you remember the 90s"]) expect(told(not)).toBeNull();
  });

  test("it holds so many lines of so many letters, and reads back only that", () => {
    const full = Array.from({ length: MEMORY_MAX }, (_, i) => `Fact ${i}`);
    expect(told("remember that I like tea", full)).toMatchObject({ memory: full, line: expect.stringContaining(`${MEMORY_MAX} things`) });
    expect(readMemory([...full, "one more", 7, null, "Fact 1"])).toEqual(full);
    expect(readMemory(["x".repeat(500)])[0].length).toBe(MEMORY_LINE);
    for (const junk of [null, "tea", { a: 1 }, 7]) expect(readMemory(junk)).toEqual([]);
    expect(memoryFor([])).toBe("");
    expect(memoryFor(["I like tea"])).toContain("- I like tea");
  });
});

// ── All of it, through a talk ──────────────────────────────────────────────────────────────────

const DOCK: ShowPlace = { target: { surface: "settings", tab: "dock", label: "Auto-hide" }, title: "Auto-hide", note: "The Dock slides away." };

function stage(o: { options?: Partial<TalkOptions>; ports?: Partial<TalkPorts>; plans?: Record<string, Partial<ActPlan> & { says: string }>; answer?: string } = {}) {
  const asks: AskRequest[] = [];
  const read: string[] = [];
  const shown: ShowPlace[] = [];
  const undone: (readonly string[])[] = [];
  const mics: ListenHandlers[] = [];
  const act: ActPort = {
    read: async (say) => {
      read.push(say);
      const p = o.plans?.[say];
      return p ? { summary: `Do ${say}`, ...p, run: async (onStep) => (onStep({ line: "", waits: false, undo: `u-${say}` }), p.says) } : null;
    },
    undo: async (ids) => (undone.push(ids), "Undid it."),
    keep: async (name) => `${name} is saved.`,
  };
  const guide: GuidePort = {
    look: async (asked, acts) => ({ found: lookUp(GUIDE_INDEX, asked, acts), notes: notesFor(GUIDE_INDEX, asked) }),
    place: async (id) => placeNamed(GUIDE_INDEX, id),
    show: async (place) => void shown.push(place),
  };
  const ports: TalkPorts = {
    brains: ["lens", "claude"], act, guide, tell: async (what) => ({ line: `Told ${what}.` }),
    ask: async (req) => (asks.push(req), o.answer ?? "An answer."),
    speak: null, voices: [],
    listen: (on) => (mics.push(on), { stop: () => undefined, drop: () => undefined }),
    ...o.ports,
  };
  const memory = { lines: ["I like tea"] as readonly string[] };
  const look = { now: defaultSettings().style, name: "Pip" };
  const runner = new TalkRunner({ setTalk: () => undefined, word: () => undefined }, ports, { name: "Pip", brain: "lens", speak: false, voice: "", acts: true });
  // What a window does each time its settings change.
  const refresh = () => {
    runner.options = {
      name: look.name, brain: "lens", speak: false, voice: "", acts: true,
      memory: { now: memory.lines, change: (to) => ((memory.lines = to), refresh()) },
      dress: { now: look.now, change: (to) => ((look.now = to.style ?? look.now), (look.name = to.name ?? look.name), refresh()) },
      ...o.options,
    };
  };
  refresh();
  const say = async (text: string) => {
    runner.send(text);
    for (let i = 0; i < 4; i++) await settle();
    return bubbleOf(runner.now())?.text ?? "";
  };
  return { runner, say, asks, read, shown, undone, mics, memory, look };
}

describe("a talk that knows Lens", () => {
  test("how do I: the Guide answers, no brain is asked, and nothing is done", async () => {
    const s = stage({ options: { brain: "claude" } });
    expect(await s.say("how do I hide the dock?")).toStartWith('"Auto-hide" is in Settings › Dock & Bar');
    expect(s.asks).toEqual([]);
    expect(s.shown).toEqual([]);
    expect(s.runner.now()).toMatchObject({ show: { title: "Auto-hide" }, offer: null, undo: [] });
    s.runner.show();
    expect(s.shown.map((p) => p.title)).toEqual(["Auto-hide"]);
    // Said instead of pressed.
    expect(await s.say("show me")).toBe("Here it is.");
    expect(s.shown.length).toBe(2);
    expect(await s.say("where is it")).toBe("Here it is.");
  });

  test("show me how: it is shown at once", async () => {
    const s = stage();
    await s.say("show me how to hide the dock");
    expect(s.shown.map((p) => p.target.label)).toEqual(["Auto-hide"]);
  });

  test("asked how to do something that is a command, it offers to, and does it only when told", async () => {
    const s = stage({ plans: { "turn on dark mode": { summary: "Turn on dark mode", says: "Dark mode is on." } } });
    expect(await s.say("how do I turn on dark mode")).toBe('Say "turn on dark mode" and I\'ll do it.');
    expect(s.runner.now()).toMatchObject({ offer: { say: "turn on dark mode", line: "Turn on dark mode" }, undo: [] });
    expect(await s.say("yes please")).toBe("Dark mode is on.");
    // It was read and run like any command: the talk holds the command, and it can be put back.
    expect(s.runner.now().turns.at(-2)).toEqual({ from: "you", text: "turn on dark mode" });
    expect(s.runner.now().undo).toEqual(["u-turn on dark mode"]);
    await s.say("how do I turn on dark mode");
    s.runner.doIt();
    for (let i = 0; i < 4; i++) await settle();
    expect(bubbleOf(s.runner.now())?.text).toBe("Dark mode is on.");
  });

  test("a setting it changed can be shown where it is, and put back", async () => {
    const plans = { "hide the dock": { says: "The Dock hides itself now.", place: "setting.dock.docktab.auto-hide" }, "volume 40": { says: "The volume is 40." } };
    const s = stage({ plans });
    expect(await s.say("hide the dock")).toBe("The Dock hides itself now.");
    expect(s.shown).toEqual([]);
    expect(s.runner.now()).toMatchObject({ show: { title: "Auto-hide", target: { tab: "dock", section: "behaviour" } }, undo: ["u-hide the dock"] });
    expect(await s.say("show me")).toBe("Here it is.");
    expect(s.shown.map((p) => p.target.label)).toEqual(["Auto-hide"]);
    // Nothing to show for what has no place of its own.
    await s.say("volume 40");
    expect(s.runner.now().show).toBeNull();
  });

  test("a Guide that can't be read takes nothing away from what was done", async () => {
    const guide: GuidePort = { look: async () => ({ found: null, notes: null }), place: async () => Promise.reject(new Error("gone")), show: async () => undefined };
    const s = stage({ ports: { guide }, plans: { "hide the dock": { says: "The Dock hides itself now.", place: "setting.dock.docktab.auto-hide" } } });
    expect(await s.say("hide the dock")).toBe("The Dock hides itself now.");
    expect(s.runner.now()).toMatchObject({ show: null, trouble: null });
    expect(logged.join(" ")).toContain("gone");
  });

  test("with doing things switched off nothing is offered", async () => {
    const s = stage({ options: { acts: false }, plans: { "turn on dark mode": { says: "Dark mode is on." } } });
    expect(await s.say("how do I turn on dark mode")).toStartWith('Type "dark mode" in Lens Command');
    expect(s.runner.now().offer).toBeNull();
  });

  test("told to do what it can only show, it shows it and says so", async () => {
    const s = stage();
    await s.say("how do I make the dock smaller");
    expect(await s.say("do it for me")).toBe("I can only show you that one. Here it is.");
    expect(s.shown.map((p) => p.target.label)).toEqual(["Icon size"]);
  });

  test("a sum is a question a command answers; an order is never read as a question", async () => {
    const s = stage({ plans: { "what's 12 times 8": { says: "96" }, "open Notepad": { says: "Notepad is open." } } });
    expect(await s.say("what's 12 times 8")).toBe("96");
    expect(await s.say("open Notepad")).toBe("Notepad is open.");
    await s.say("how do I open Notepad");
    expect(s.read.filter((r) => /^how/.test(r))).toEqual([]);
  });

  test("an AI brain gets the Guide's own lines, its marks come out, and the place it used can be shown", async () => {
    const s = stage({ options: { brain: "claude" }, answer: "Use **Sound glow** [1]." });
    expect(await s.say("how do I make the sound glow brighter")).toBe("Use Sound glow.");
    expect(s.asks[0].prompt).toContain("What Lens's own Guide says, numbered.");
    expect(s.asks[0].prompt).toContain("[1] ");
    expect(s.runner.now().show).not.toBeNull();
    // Nothing about Lens in the question: nothing about the Guide in the prompt.
    await s.say("tell me a story");
    expect(s.asks[1].prompt).not.toContain("Guide says");
  });

  test("not sure and with no AI, the closest thing it knows is said as just that", async () => {
    const s = stage();
    expect(await s.say("how do I make the sound glow brighter")).toMatch(/^The closest thing I know of is ".+", in .+\.$|^I didn't catch a command/);
  });

  test("right now comes before any brain, and what is private stays out of the talk", async () => {
    const s = stage({ options: { brain: "claude" }, ports: { tell: async (what) => ({ line: `Secret ${what}.`, noted: "I read out your notifications." }) } });
    expect(await s.say("any new notifications?")).toBe("Secret notices.");
    expect(s.runner.now().turns.at(-1)?.text).toBe("I read out your notifications.");
    await s.say("tell me a story");
    expect(s.asks[0].prompt).not.toContain("Secret");
  });

  test("a Guide that can't be read is logged, and the brain answers", async () => {
    const s = stage({ options: { brain: "claude" }, ports: { guide: { look: () => Promise.reject(new Error("no index")), show: async () => undefined } } });
    expect(await s.say("how do I hide the dock")).toBe("An answer.");
    expect(logged).toEqual(["Lens Buddy: couldn't look for an answer (no index)."]);
  });
});

describe("a talk that remembers", () => {
  test("told, asked and told to forget, with no brain", async () => {
    const s = stage();
    expect(await s.say("remember that I live in Lisbon")).toBe("I'll remember: you live in Lisbon.");
    expect(s.memory.lines).toEqual(["I like tea", "I live in Lisbon"]);
    expect(await s.say("forget that")).toBe("Forgotten: you live in Lisbon.");
    expect(s.memory.lines).toEqual(["I like tea"]);
    // With nothing remembered in this talk, "forget that" only means never mind.
    expect(await s.say("forget that")).toBe("Forgotten: you live in Lisbon.");
    expect(s.memory.lines).toEqual(["I like tea"]);
    expect(s.asks).toEqual([]);
  });

  test("what was forgotten, and a secret, are not in the talk any more", async () => {
    const s = stage();
    await s.say("forget that I like tea");
    await s.say("remember that my password is hunter2");
    const said = JSON.stringify(s.runner.now().turns);
    expect(said).not.toContain("tea");
    expect(said).not.toContain("hunter2");
    expect(said).toContain(HUSHED);
    expect(s.memory.lines).toEqual([]);
  });

  test("Undo brings back what was just forgotten, by key or by word, also after the microphone opened", async () => {
    const s = stage();
    await s.say("forget everything");
    expect(s.memory.lines).toEqual([]);
    s.runner.undo();
    await settle();
    expect(s.memory.lines).toEqual(["I like tea"]);
    expect(bubbleOf(s.runner.now())?.text).toBe("Put back.");
    await s.say("forget everything");
    s.runner.listen();
    expect(s.runner.now().reply).toBe("");
    s.mics[0].final("undo that");
    for (let i = 0; i < 4; i++) await settle();
    expect(s.memory.lines).toEqual(["I like tea"]);
    // Nothing was asked of the PC: this was the Buddy's own.
    expect(s.undone).toEqual([]);
  });

  test("so does Undo after dressing it or naming it", async () => {
    const s = stage();
    const before = s.look.now;
    await s.say("wear a red scarf");
    expect(s.look.now.wear.neck).toBe("scarf");
    expect(await s.say("undo that")).toBe("Back to how I was.");
    expect(s.look.now).toEqual(before);
    await s.say("call yourself Luma");
    expect(s.look.name).toBe("Luma");
    await s.say("take that back");
    expect(s.look.name).toBe("Pip");
  });

  test("it greets by name, and an AI brain is given the lines", async () => {
    const s = stage({ options: undefined });
    await s.say("call me Sam");
    expect(await s.say("hello")).toBe("Hello, Sam. Tell me what to do.");
    const ai = stage({ options: { brain: "claude", memory: { now: ["I like tea"], change: () => undefined } }, ports: { now: () => "Tuesday" } });
    await ai.say("tell me a story");
    expect(ai.asks[0].prompt).toContain("- I like tea");
    expect(ai.asks[0].prompt).toContain("It is Tuesday.");
  });

  test("with nothing to add, a prompt is what it always was", () => {
    const plain = { name: "Pip", brain: "claude" as const, turns: [], say: "Hi" };
    expect(promptFor({ ...plain, now: undefined, memory: "", guide: undefined })).toBe(promptFor(plain));
    expect(promptFor(plain)).not.toContain("remember");
  });

  test("asked to keep a routine before anything was done, it says what is missing", async () => {
    const s = stage();
    expect(await s.say("remember that as morning")).toContain("nothing to keep yet");
  });

  test("forget this talk", async () => {
    const s = stage();
    await s.say("hello");
    expect(await s.say("forget this talk")).toBe("Forgotten.");
    expect(s.runner.now().turns).toEqual([]);
  });
});

describe("words about the last answer", () => {
  test("they are only the whole sentence", () => {
    for (const s of ["show me", "Show me that.", "where is it", "point at it", "ok show me where it is"]) expect(wordFor(s)).toBe("show");
    for (const s of ["yes", "do it", "Yes please", "go ahead", "do that for me"]) expect(wordFor(s)).toBe("do");
    for (const s of ["forget that", "forget it"]) expect(wordFor(s)).toBe("forget");
    for (const s of ["show me the theme settings", "yes I like tea", "do it again tomorrow", "forget that I like tea"]) expect(wordFor(s)).toBeNull();
  });

  test("the built-in brain says it can show how things work", () => {
    expect(quickReply("what can you do", "Pip", true)).toContain("Ask me how to do something in Lens");
  });
});

// ── Inside Lens: opening the place ─────────────────────────────────────────────────────────────

describe("showing a place in Lens", () => {
  test("a setting: its window opens, is waited for, and only then is the page and the ring asked for", async () => {
    let asked = 0;
    core.answer.open_surface = () => null;
    core.answer.is_surface_visible_cmd = () => ++asked > 1;
    await lensGuide.show({ ...DOCK, target: { ...DOCK.target, section: "behaviour" } });
    expect(core.calls.map((c) => c.cmd)).toEqual(["open_surface", "is_surface_visible_cmd", "is_surface_visible_cmd"]);
    expect(sent.map((e) => e.name)).toEqual(["lens://settings-tab", GUIDE_EVENTS.highlight]);
    expect(sent[0].payload).toBe("dock#behaviour");
    expect(sent[1].payload).toMatchObject({ title: "Auto-hide", note: "The Dock slides away." });
  });

  test("a lesson opens in the Guide, a tour plays where it is about", async () => {
    core.answer.open_surface = () => null;
    core.answer.is_surface_visible_cmd = () => true;
    await lensGuide.show({ target: { surface: "lesson", lesson: "free-up-space" }, title: "Free up space safely", note: "" });
    expect(sent).toEqual([{ name: GUIDE_EVENTS.open, payload: { lesson: "free-up-space" } }]);
  });
});
