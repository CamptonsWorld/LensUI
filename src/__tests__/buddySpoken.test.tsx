// Lens Buddy as the face of a spoken talk (src/buddy/SpokenTalk.tsx): Lens Voice's conversation works
// as it always did, and with the Buddy in it, it does what Lens does. Also the hello on setup's last page.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { SpokenTalk, loudnessOf, spokenPhase } from "../buddy/SpokenTalk";
import { BuddyEngine } from "../buddy/engine";
import { SETTINGS_KEY, defaultSettings, readSettings, writeSettings } from "../buddy/store";
import { SPOKEN_COPY } from "../buddy/studio/model";
import { VoiceReactor } from "../buddy/voice";
import { Conversation, type ConversationProps } from "../voice/Conversation";
import { INITIAL_CONV, type ConvState } from "../voice/convoState";

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const none = () => {};
const talk = (state: Partial<ConvState> = {}): ConversationProps => ({
  state: { ...INITIAL_CONV, open: true, status: "speaking", question: "Which one?", answer: "The XM6. It is quieter.", spokenWord: 1, ...state },
  view: "panel", levels: [0, 0.4], elapsedMs: 61_000, reducedMotion: false, frozenT: 1, onMute: none, onStop: none, onClose: none,
});

const had = { document: globalThis.document, window: globalThis.window };
let note: string | null = null;
beforeEach(() => {
  const storage = { getItem: (k: string) => (k === SETTINGS_KEY ? note : null), setItem: (k: string, v: string) => void (k === SETTINGS_KEY && (note = v)), removeItem: none };
  Object.assign(globalThis, {
    document: { documentElement: { dataset: { scheme: "dark" } } },
    window: { localStorage: storage, addEventListener: none, removeEventListener: none },
  });
});
afterEach(() => {
  note = null;
  Object.assign(globalThis, had);
});
const kept = (spoken: boolean, name = "Luma") => (note = writeSettings({ ...defaultSettings(), name, spoken }));

describe("the panel", () => {
  test("until the person says so, it is Lens Voice's own, with one more key in the corner", () => {
    kept(false);
    const plain = renderToStaticMarkup(<Conversation {...talk()} />), ours = renderToStaticMarkup(<SpokenTalk {...talk()} />);
    const key = /<button[^>]*class="lc-corner[^"]*"[\s\S]*?<\/button>/.exec(ours)![0];
    expect(ours.replace(key, "")).toBe(plain);
    expect(key).toContain('aria-label="Show Luma"');
    expect(key).toContain('data-tip="Show Luma"');
  });

  test("with it there, everything Lens Voice says and every one of its keys is still in place", () => {
    kept(true);
    const ours = renderToStaticMarkup(<SpokenTalk {...talk()} />);
    for (const has of ["has-figure", 'class="lc-figure" aria-hidden="true"', "Lens is speaking", "Which one?", "XM6.", 'aria-label="Mute mic"', 'aria-label="Stop"', "Close conversation (Esc)", 'aria-label="Hide Luma"']) expect(ours).toContain(has);
    // It stands behind the light, and under the words.
    expect(ours.indexOf("lc-figure")).toBeGreaterThan(ours.indexOf("lc-answer"));
    expect(ours.indexOf("lc-figure")).toBeLessThan(ours.indexOf("lc-aurora"));
  });

  test("the choice is off to begin with, and is kept", () => {
    expect(defaultSettings().spoken).toBe(false);
    expect(readSettings('{"spoken":true}').spoken).toBe(true);
    expect(readSettings('{"spoken":"yes"}').spoken).toBe(false);
    expect(read("settings/pages/BuddyPage.tsx")).toContain("checked={settings.spoken}");
    expect([SPOKEN_COPY.key("Luma", false), SPOKEN_COPY.key("Luma", true)]).toEqual(["Show Luma", "Hide Luma"]);
  });

  test("it hears nothing itself, asks nothing and says nothing: Lens Voice does", () => {
    const ours = read("buddy/SpokenTalk.tsx").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(ours).not.toMatch(/getUserMedia|openMic|invoke\(|voiceSay|aiAsk|listen\(|fetch\(/);
  });
});

describe("what it does", () => {
  test("it goes along with Lens: listening, thinking, speaking", () => {
    for (const status of ["idle", "listening", "thinking", "speaking"] as const) expect(spokenPhase({ status, muted: false })).toBe(status);
    // Muted, nobody is listened to. An answer goes on all the same.
    expect(spokenPhase({ status: "listening", muted: true })).toBe("idle");
    expect(spokenPhase({ status: "speaking", muted: true })).toBe("speaking");
  });

  test("Lens Voice's level is loudness again: a voice makes it lean in, a silent room doesn't", () => {
    expect([loudnessOf(0), loudnessOf(1)]).toEqual([-60, -10]);
    // The meter is Lens Core's, and this is that sum the other way round.
    expect(readFileSync(new URL("../../src-tauri/src/voice/audio.rs", import.meta.url), "utf8")).toContain("((db + 60.0) / 50.0).clamp(0.0, 1.0)");
    const feel = (level: (t: number) => number): number => {
      const ears = new VoiceReactor();
      let most = 0;
      for (let i = 0; i < 180; i++) most = Math.max(most, ears.sample(loudnessOf(level(i / 60)), 1 / 60).energy);
      return most;
    };
    expect(feel(() => 0)).toBeLessThan(0.05);
    expect(feel((t) => (t < 1 ? 0.05 : 0.6))).toBeGreaterThan(0.3);
  });

  test("each phase looks different on it", () => {
    const pose = (phase: "idle" | "listening" | "thinking" | "speaking") => {
      const e = new BuddyEngine({ seed: 4 });
      e.settle();
      e.setTalk(phase);
      for (let i = 0; i < 90; i++) e.step(1 / 60);
      return JSON.stringify([e.pose.armL, e.pose.armR, e.pose.pitch, e.pose.yaw].map((x) => x.toFixed(2)));
    };
    expect(new Set((["idle", "listening", "thinking", "speaking"] as const).map(pose)).size).toBe(4);
  });
});

describe("a long answer", () => {
  test("goes along with the voice instead of being cut short", () => {
    const css = read("voice/Conversation.css");
    expect(css).not.toContain("line-clamp");
    expect(/\.lc-answer \{[^}]*overflow-y: auto;/.test(css)).toBe(true);
    // offsetTop counts from the nearest positioned parent, so the box has to be one.
    expect(/\.lc-answer \{[^}]*position: relative;/.test(css)).toBe(true);
    expect(read("voice/Conversation.tsx")).toContain('behavior: reducedMotion ? "auto" : "smooth"');
  });
});

describe("the hello at the end of setup", () => {
  const wizard = read("components/SetupWizard.tsx");
  test("only on the last page, and it copies nobody there", () => {
    expect(wizard.match(/<SetupBuddy\b/g)!.length).toBe(1);
    const at = wizard.indexOf("<SetupBuddy ");
    expect(at).toBeGreaterThan(wizard.indexOf('{page === "done" && ('));
    expect(wizard.slice(at, at + 90)).toContain("copies={false}");
  });
  test("where the words are next to it they make room, and it leaves a narrow window to them", () => {
    const css = read("setup/setup.css");
    expect(css).toContain(".wiz-done-words:has(.wiz-buddy) .wiz-sub");
    expect(/@media \(max-width: 860px\) \{\s*\.wiz-buddy\.buddy-view \{\s*display: none;/.test(css)).toBe(true);
  });
});
