// How a Buddy sounds: its voice, speed and pitch (src/buddy/sounds.ts), asked for in words
// (talk/sounding.ts), chosen in the Voice panel (studio/SoundPick.tsx), kept with it (store.ts), and
// its mouth moving with what is heard (engine.ts, states.ts).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BuddyEngine } from "../buddy/engine";
import { BUDDY_PITCHES, BUDDY_SPEEDS, mannerOf, soundName, windowsId, windowsName, type BuddySound } from "../buddy/sounds";
import { mouthFor } from "../buddy/states";
import { defaultSettings, readSettings, soundOf, withKept, withSaved, writeSettings, type BuddySettings } from "../buddy/store";
import { SOUND_COPY } from "../buddy/studio/model";
import { SoundPick } from "../buddy/studio/SoundPick";
import { bubbleOf } from "../buddy/talk/machine";
import type { SpeakOptions, TalkPorts, VoiceChoice } from "../buddy/talk/ports";
import { TalkRunner, type TalkOptions } from "../buddy/talk/runner";
import { soundAsked, voiceAsked, voiceFor } from "../buddy/talk/sounding";
import { voiceboxId } from "../buddy/talk/voicebox";
import type { Loudness } from "../voice/loudness";

const USUAL: BuddySound & { speak: boolean } = { voice: "", speed: "usual", pitch: "usual", speak: true };

describe("what Lens Voice is told", () => {
  test("nothing where nothing differs from Settings, and only what does", () => {
    expect(mannerOf(USUAL)).toBeUndefined();
    expect(mannerOf({ voice: "" })).toBeUndefined();
    expect(mannerOf({ ...USUAL, voice: windowsId("Microsoft Zira") })).toEqual({ voice: "Microsoft Zira" });
    expect(mannerOf({ ...USUAL, speed: "quicker" })).toEqual({ speed: 1.22 });
    expect(mannerOf({ ...USUAL, pitch: "lower" })).toEqual({ pitch: 0.7 });
    // Voicebox has its own ways: a line that falls back to Windows is said in the voice of Settings.
    expect(mannerOf({ ...USUAL, voice: voiceboxId("Aurora"), speed: "slower" })).toEqual({ speed: 0.82 });
  });

  test("slower is slower and higher is higher, and all of it inside what Windows can do", () => {
    const speeds = BUDDY_SPEEDS.map((speed) => mannerOf({ ...USUAL, speed })?.speed ?? 1);
    const pitches = BUDDY_PITCHES.map((pitch) => mannerOf({ ...USUAL, pitch })?.pitch ?? 1);
    for (const list of [speeds, pitches]) {
      expect([...list].sort((a, b) => a - b)).toEqual(list);
      expect(list[1]).toBe(1);
      expect(Math.min(...list)).toBeGreaterThanOrEqual(0.5);
      expect(Math.max(...list)).toBeLessThanOrEqual(1.8);
    }
  });

  test("a voice's name, wherever it comes from", () => {
    expect(windowsName(windowsId("Microsoft Zira"))).toBe("Microsoft Zira");
    for (const other of ["", "windows:", voiceboxId("Aurora"), "airy"]) expect([other, windowsName(other)]).toEqual([other, null]);
    expect(soundName(windowsId("Microsoft Zira"))).toBe("Microsoft Zira");
    expect(soundName(voiceboxId("Old radio"))).toBe("Old radio");
    expect(soundName("")).toBe("Lens Voice");
  });
});

describe("asking it to sound another way", () => {
  const to = (s: string, now = USUAL) => soundAsked(s, now)?.to;

  test("quicker and slower, a step at a time, and it says so at either end", () => {
    for (const s of ["talk faster", "speak a bit quicker", "you talk too slowly", "too slow", "faster", "read more quickly"]) expect([s, to(s)]).toEqual([s, { speed: "quicker" }]);
    for (const s of ["talk slower", "speak more slowly", "slow down", "slow down a little", "not so fast", "too fast", "you're too fast"]) expect([s, to(s)]).toEqual([s, { speed: "slower" }]);
    const quick = { ...USUAL, speed: "quicker" as const };
    expect(soundAsked("slow down", quick)).toEqual({ to: { speed: "usual" }, line: "Back to my usual speed." });
    expect(soundAsked("talk faster", quick)).toEqual({ to: {}, line: "This is as quick as I get." });
    expect(soundAsked("slower", { ...USUAL, speed: "slower" })).toEqual({ to: {}, line: "This is as slow as I get." });
  });

  test("deeper and higher", () => {
    for (const s of ["use a deeper voice", "talk in a low voice", "talk lower", "deeper voice", "speak with a much deeper voice"]) expect([s, to(s)]).toEqual([s, { pitch: "lower" }]);
    for (const s of ["use a higher voice", "try a squeaky voice", "talk higher", "a bit higher pitch"]) expect([s, to(s)]).toEqual([s, { pitch: "higher" }]);
    expect(soundAsked("use a deeper voice", { ...USUAL, pitch: "lower" })?.line).toBe("This is as low as I get.");
  });

  test("back to usual, and voices everyone can imagine", () => {
    const changed = { ...USUAL, speed: "quicker" as const, pitch: "higher" as const };
    for (const s of ["talk normally", "use your normal voice", "go back to your usual voice", "talk like yourself again", "back to your own voice"]) expect([s, to(s, changed)]).toEqual([s, { speed: "usual", pitch: "usual" }]);
    expect(soundAsked("talk normally", USUAL)).toEqual({ to: {}, line: "This is my usual voice." });
    expect(to("talk like a chipmunk")).toEqual({ speed: "quicker", pitch: "higher" });
    expect(to("sound like a giant")).toEqual({ speed: "slower", pitch: "lower" });
  });

  test("aloud or only in writing", () => {
    for (const s of ["talk out loud", "read your answers aloud", "unmute yourself", "answer out loud"]) expect([s, to(s, { ...USUAL, speak: false })]).toEqual([s, { speak: true }]);
    for (const s of ["mute yourself", "stop talking out loud", "don't speak out loud", "just write", "just show me the words"]) expect([s, to(s)]).toEqual([s, { speak: false }]);
    expect(soundAsked("mute yourself", { ...USUAL, speak: false })?.to).toEqual({});
    // A change nobody can hear says how to hear it.
    expect(soundAsked("talk faster", { ...USUAL, speak: false })?.line).toBe('Quicker, like this. Say "talk out loud" to hear it.');
  });

  test("what is about the PC, or about anything else, is not about its voice", () => {
    const others = [
      "turn it up", "louder", "mute", "unmute", "mute spotify", "speed up my pc", "make windows faster", "talk", "talk to me", "read this window to me", "play it faster",
      "speak to claude", "slow", "lower the volume", "higher volume", "stop talking", "stop", "how do i talk faster", "write a letter", "use the microphone",
    ];
    for (const s of others) expect([s, soundAsked(s, USUAL)]).toEqual([s, null]);
  });
});

const VOICES: readonly VoiceChoice[] = [
  { id: "", label: "Lens Voice" },
  { id: windowsId("Microsoft Aria (Natural)"), label: "Aria (Natural)" },
  { id: windowsId("Microsoft Zira"), label: "Zira" },
  { id: voiceboxId("Old radio"), label: "Old radio" },
];

describe("asking for another voice", () => {
  test("by name, the next one, or which there are", () => {
    for (const s of ["use zira's voice", "use the voice of zira", "talk with zira's voice", "try the zira voice"]) expect([s, voiceAsked(s)]).toEqual([s, { name: "zira", sure: true }]);
    expect(voiceAsked("use the voice old radio")).toEqual({ name: "old radio", sure: true });
    for (const s of ["change your voice", "use another voice", "try a different voice", "next voice", "switch voices"]) expect([s, voiceAsked(s)]).toEqual([s, "next"]);
    for (const s of ["which voices do you have", "what voices are there", "what voices can you use"]) expect([s, voiceAsked(s)]).toEqual([s, "which"]);
    expect(voiceAsked("talk like zira")).toEqual({ name: "zira", sure: false });
    for (const s of ["use notepad", "what is a voice", "read this window to me", "change the wallpaper", "use voice typing"]) expect([s, voiceAsked(s)]).toEqual([s, null]);
  });

  test("the one that is meant, whatever Windows calls it", () => {
    const of = (name: string, sure = true) => voiceFor({ name, sure }, VOICES, { voice: "", speak: true });
    expect(of("zira")).toEqual({ to: { voice: VOICES[2].id }, line: "This is Zira." });
    expect(of("aria")).toEqual({ to: { voice: VOICES[1].id }, line: "This is Aria (Natural)." });
    expect(of("old radio")?.to).toEqual({ voice: VOICES[3].id });
    expect(of("nobody")).toEqual({ to: {}, line: "I have no voice by that name. I can use Lens Voice, Aria (Natural), Zira or Old radio." });
    // "Talk like a pirate" is for whoever answers, not a voice nobody has.
    expect(of("a pirate", false)).toBeNull();
    expect(voiceFor({ name: "zira", sure: true }, VOICES, { voice: VOICES[2].id, speak: true })).toEqual({ to: {}, line: "This is that voice." });
    expect(voiceFor({ name: "zira", sure: true }, VOICES, { voice: "", speak: false })?.line).toBe('Zira it is. Say "talk out loud" to hear it.');
  });

  test("the next one goes round, and a PC with one voice says so", () => {
    let voice = "";
    const heard = VOICES.map(() => (voice = voiceFor("next", VOICES, { voice, speak: true })!.to.voice!));
    expect(heard).toEqual([VOICES[1].id, VOICES[2].id, VOICES[3].id, ""]);
    expect(voiceFor("next", VOICES.slice(0, 1), { voice: "", speak: true })).toEqual({ to: {}, line: "This is the only voice I have." });
    expect(voiceFor("which", VOICES, { voice: "", speak: true })?.line).toBe('I can use Lens Voice, Aria (Natural), Zira or Old radio. Say "use the voice Aria (Natural)".');
    // Said back to it, that works.
    expect(voiceFor(voiceAsked("use the voice aria (natural)")!, VOICES, { voice: "", speak: true })?.to).toEqual({ voice: VOICES[1].id });
    expect(voiceFor("which", VOICES.slice(0, 1), { voice: "", speak: true })?.line).toBe("Only this one.");
  });
});

// ── In a talk ────────────────────────────────────────────────────────────────────────────────

/** A talk whose Buddy can be changed by asking, with every line it says. */
function stage(more: Partial<TalkPorts> = {}) {
  let now: BuddySettings = { ...defaultSettings(), name: "Pip", brain: "claude" };
  const said: { text: string; sound: Partial<BuddySound> }[] = [];
  const heard: Loudness[] = [];
  const asked: string[] = [];
  const ports: TalkPorts = {
    brains: ["claude"],
    ask: async (req) => (asked.push(req.say), "An answer."),
    speak: async (text, { voice, speed, pitch, onSound }: SpeakOptions) => {
      onSound?.({ step: 40, levels: [10, 90] });
      said.push({ text, sound: { voice, speed, pitch } });
    },
    voices: [], findVoices: async () => VOICES.slice(1), listen: null, ...more,
  };
  const options = (): TalkOptions => {
    const { name, brain, speak, voice, speed, pitch, style, saved } = now;
    return { name, brain, speak, voice, speed, pitch, dress: { now: style, saved, change: (to) => ((now = { ...now, ...to }), (runner.options = options())) } };
  };
  const body = { setTalk: () => undefined, word: () => undefined, sound: (s: Loudness) => void heard.push(s) };
  const runner: TalkRunner = new TalkRunner(body, ports, options());
  const say = async (s: string) => {
    runner.send(s);
    for (let i = 0; i < 40; i++) await Promise.resolve();
    return bubbleOf(runner.now())?.text;
  };
  return { runner, said, heard, asked, say, get now() { return now; } };
}
const flush = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};

describe("changing it in a talk", () => {
  test("the answer is already said the new way, and going back is said the old way", async () => {
    const s = stage();
    expect(await s.say("talk faster")).toBe("Quicker, like this.");
    expect(s.said.at(-1)).toEqual({ text: "Quicker, like this.", sound: { voice: "", speed: "quicker", pitch: "usual" } });
    expect(s.now.speed).toBe("quicker");
    s.runner.undo();
    await flush();
    expect(s.now.speed).toBe("usual");
    // No brain was asked.
    expect(s.asked).toEqual([]);
  });

  test("another voice by name says who it is, in that voice; the one before comes back with Undo", async () => {
    const s = stage();
    expect(await s.say("Use Zira's voice, please.")).toBe("This is Zira.");
    expect(s.said.at(-1)?.sound.voice).toBe(windowsId("Microsoft Zira"));
    expect(s.now.voice).toBe(windowsId("Microsoft Zira"));
    s.runner.undo();
    await flush();
    expect(s.now.voice).toBe("");
    expect(bubbleOf(s.runner.now())?.text).toBe("Back to the voice I had.");
  });

  test("a voice nobody has goes to whoever answers when it could mean something else", async () => {
    const s = stage();
    expect(await s.say("talk like a pirate")).toBe("An answer.");
    expect(s.asked).toEqual(["talk like a pirate"]);
  });

  test("muted, it says nothing aloud, that answer included; asked to speak up, that answer is heard", async () => {
    const s = stage();
    expect(await s.say("mute yourself")).toBe("I'll only write from now on.");
    expect(s.said).toEqual([]);
    expect(s.now.speak).toBe(false);
    expect(await s.say("talk out loud")).toBe("You can hear me now.");
    expect(s.said.map((l) => l.text)).toEqual(["You can hear me now."]);
  });

  test("voices that can't be read don't stop a talk", async () => {
    const s = stage({ findVoices: () => Promise.reject(new Error("no speech here")) });
    expect(await s.say("use zira's voice")).toBe("I have no voice by that name.");
    expect(await s.say("change your voice")).toBe("This is the only voice I have.");
  });

  test("how loud it is goes to the body with every line", async () => {
    const s = stage();
    await s.say("hello there");
    expect(s.heard).toEqual([{ step: 40, levels: [10, 90] }]);
  });

  test("a sample is heard as asked and is no part of the talk", async () => {
    const s = stage();
    await s.say("hello there");
    const turns = s.runner.now().turns;
    s.runner.sample("I'm Pip, and this is how I sound.", { voice: windowsId("Microsoft Zira"), speed: "slower", pitch: "higher" });
    expect(bubbleOf(s.runner.now())?.text).toBe("I'm Pip, and this is how I sound.");
    await flush();
    expect(s.said.at(-1)).toEqual({ text: "I'm Pip, and this is how I sound.", sound: { voice: windowsId("Microsoft Zira"), speed: "slower", pitch: "higher" } });
    expect(s.runner.now().turns).toEqual(turns);
    // Nothing to put back came of it.
    expect(s.runner.now().undo).toEqual([]);
  });
});

// ── Kept, and chosen ─────────────────────────────────────────────────────────────────────────

describe("kept with the Buddy", () => {
  test("its sound is stored, read back, and falls to usual when it is damaged", () => {
    const s = { ...defaultSettings(), voice: windowsId("Microsoft Zira"), speed: "quicker" as const, pitch: "lower" as const };
    expect(readSettings(writeSettings(s))).toMatchObject({ voice: s.voice, speed: "quicker", pitch: "lower" });
    expect(readSettings(JSON.stringify({ ...JSON.parse(writeSettings(s)), speed: "warp", pitch: 7 }))).toMatchObject({ speed: "usual", pitch: "usual" });
  });

  test("a kept Buddy brings its own back; one kept before it had any speaks as now", () => {
    const own: BuddySound = { voice: windowsId("Microsoft Zira"), speed: "slower", pitch: "higher" };
    const s = withSaved({ ...defaultSettings(), name: "Kit", ...own }, "k1");
    expect(s.saved[0]).toMatchObject(own);
    const other = { ...s, voice: "", speed: "quicker" as const, pitch: "usual" as const };
    expect(withKept(other, s.saved[0])).toMatchObject(own);
    const { voice: _v, speed: _s, pitch: _p, ...older } = s.saved[0];
    expect(withKept(other, older)).toMatchObject({ voice: "", speed: "quicker", pitch: "usual" });
    // Kept when it had a voice and no speed: that is the usual speed, not this moment's.
    expect(soundOf({ voice: "" }, other)).toEqual({ voice: "", speed: "usual", pitch: "usual" });
  });
});

describe("the choices in the Voice panel", () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  beforeAll(() => void Object.defineProperty(globalThis, "document", { value: { documentElement: { dataset: { scheme: "dark" } } }, configurable: true }));
  afterAll(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else Reflect.deleteProperty(globalThis, "document");
  });
  const ports: TalkPorts = { brains: ["lens"], ask: () => Promise.reject(new Error("Not here.")), speak: async () => undefined, voices: [], listen: null, findVoices: async () => VOICES.slice(1) };
  const page = (sound: Partial<BuddySound> = {}, disabled = false) =>
    renderToStaticMarkup(<SoundPick ports={ports} sound={{ voice: "", speed: "usual", pitch: "usual", ...sound }} disabled={disabled} onSound={() => undefined} />).replace(/&#x27;/g, "'");

  test("a voice, a speed and a pitch, each with what is chosen marked", () => {
    const html = page({ speed: "quicker" });
    for (const word of ["Lens Voice", ...Object.values(SOUND_COPY.speeds), ...Object.values(SOUND_COPY.pitches), SOUND_COPY.speed, SOUND_COPY.pitch]) expect(html).toContain(`>${word}<`);
    const marked = [...html.matchAll(/<button[^>]*aria-(?:checked|selected|pressed)="true"[^>]*>(.*?)<\/button>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
    expect(marked).toEqual(["Lens Voice", "Quicker", "Usual"]);
  });

  test("a voice that isn't here any more stays chosen, and says what speaks instead", () => {
    expect(page({ voice: windowsId("Microsoft Zira") })).toContain("Microsoft Zira isn't on this PC any more, so Lens Voice speaks.");
    const boxed = page({ voice: voiceboxId("Old radio") });
    expect(boxed).toContain(SOUND_COPY.boxAway);
    // Its speed and pitch are Voicebox's to choose.
    expect(boxed).toContain(SOUND_COPY.boxOwn);
    expect(boxed.match(/disabled=""/g)?.length).toBeGreaterThanOrEqual(6);
  });

  test("nothing here to choose while it is silent", () => {
    expect(page({}, true)).not.toMatch(/<button(?![^>]*disabled="")[^>]*>/);
  });
});

describe("its mouth", () => {
  const speaking = (levels: number[]) => {
    const e = new BuddyEngine({ seed: 5 });
    e.level = "passive";
    e.settle();
    e.setTalk("speaking");
    e.sound({ step: 100, levels });
    const open: number[] = [];
    for (let t = 0; t < levels.length * 6; t++) {
      e.step(1 / 60);
      open.push(e.pose.mouth);
    }
    return open;
  };

  test("a loud part opens it, a quiet one and a pause close it", () => {
    expect(mouthFor(0)).toBe(0);
    expect(mouthFor(0.1)).toBe(0);
    expect(mouthFor(1)).toBeCloseTo(0.96, 5);
    for (let v = 0.12; v < 1; v += 0.05) expect(mouthFor(v + 0.05)).toBeGreaterThan(mouthFor(v));
    const open = speaking([...Array<number>(10).fill(90), ...Array<number>(10).fill(0), ...Array<number>(10).fill(60)]);
    expect(Math.max(...open.slice(20, 60))).toBeGreaterThan(0.8);
    expect(open[108]).toBeLessThan(0.05);
    expect(open[175]).toBeGreaterThan(0.4);
    expect(open[175]).toBeLessThan(open[50]);
  });

  test("what was told of one line says nothing about the next", () => {
    const e = new BuddyEngine({ seed: 5 });
    e.settle();
    e.setTalk("speaking");
    e.sound({ step: 100, levels: Array<number>(200).fill(100) });
    e.setTalk("idle");
    e.setTalk("speaking");
    for (let i = 0; i < 120; i++) e.step(1 / 60);
    // As it stands before the first word, and not as loud as that line was.
    expect(e.pose.mouth).toBeLessThan(0.15);
  });
});
