// Feature setups (src/setup/feature/flows.ts): the pages, what Finish writes, and that Skip puts
// voice back as it was. Plus the gestures window's fixes that can be checked without a camera.
import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  GESTURE_PAGES,
  GESTURE_TUTORIAL,
  VOICE_PAGES,
  gestureDraft,
  gesturePatch,
  gestureSummary,
  matchTry,
  moveLine,
  rateLine,
  slideLevel,
  voiceDraft,
  voicePatch,
  voiceRestore,
} from "../setup/feature/flows";
import { Classifier, synthHand } from "../gestures/classify";

const root = path.resolve(import.meta.dir, "../..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

describe("camera gestures setup", () => {
  test("opens with what it is, checks the camera, teaches every move, then choices and Done", () => {
    expect(GESTURE_PAGES.map((p) => p.id)).toEqual(["welcome", "camera", "wake", "swipes", "pinch", "holds", "choices", "done"]);
    for (const id of ["wake", "swipes", "pinch", "holds"]) expect(GESTURE_TUTORIAL.has(id)).toBe(true);
  });

  test("the draft starts from what's saved, and bad values fall back to the defaults", () => {
    expect(gestureDraft(null)).toEqual({ when: "media", sensitivity: 3, flip: false, hints: true, camera: "" });
    expect(gestureDraft({ when: "always", sensitivity: 5, flip: true, hints: false, camera: "cam-1" })).toEqual({ when: "always", sensitivity: 5, flip: true, hints: false, camera: "cam-1" });
    expect(gestureDraft({ when: "whenever", sensitivity: 99 }).when).toBe("media");
    expect(gestureDraft({ sensitivity: 99 }).sensitivity).toBe(3);
  });

  test("Finish turns gestures on, marks the setup done and keeps the person's own map", () => {
    const p = gesturePatch({ enabled: false, when: "media", sensitivity: 3, off: ["point"], map: { pinch: "mute" } }, { when: "games", sensitivity: 4, flip: true, hints: false, camera: "" });
    expect(p).toMatchObject({ enabled: true, setupDone: true, when: "games", sensitivity: 4, flip: true, hints: false, off: ["point"], map: { pinch: "mute" } });
    expect(gestureSummary({ when: "games", sensitivity: 4, flip: true, hints: false })).toContain("Camera may be on: Only in games");
  });

  test("the tutorial cards follow the swipe direction picked in the draft", () => {
    expect(moveLine({}, gestureDraft(null), "swipe_left")).toBe("Slides to your next desktop.");
    expect(moveLine({}, { ...gestureDraft(null), flip: true }, "swipe_left")).toBe("Slides back to your previous desktop.");
  });

  test("the volume preview moves 2 % per tenth of a hand, up is louder", () => {
    expect(slideLevel(0)).toBe(50);
    expect(slideLevel(0.35)).toBe(56);
    expect(slideLevel(-0.35)).toBe(44);
    expect(slideLevel(9)).toBe(100);
    expect(slideLevel(-9)).toBe(0);
  });

  test("a slow PC is told so in plain words", () => {
    expect(rateLine(null)).toBeNull();
    expect(rateLine(0)).toBeNull();
    expect(rateLine(4)).toContain("a little slower");
    expect(rateLine(15)).toBe("Lens checks your hand 15 times a second.");
  });

  test("turning gestures on the first time opens the setup, not the camera", () => {
    const page = read("src/settings/pages/MobilePage.tsx");
    expect(page).toContain('if (on && !g.setupDone) openFeatureSetup("gestures")');
    expect(page).not.toContain("onChange={(v) => setGestures({ enabled: v })}");
  });
});

describe("voice setup", () => {
  test("engine, microphone and how to start, then real commands to try and what to say", () => {
    expect(VOICE_PAGES.map((p) => p.id)).toEqual(["welcome", "engine", "mic", "start", "try", "say", "done"]);
  });

  test("Finish writes the choices; Skip puts back exactly what was there", () => {
    expect(voiceDraft({ activation: "wake", mic_id: "m1" })).toEqual({ start: "both", micId: "m1" });
    expect(voicePatch({ start: "ptt", micId: "" })).toEqual({ enabled: true, activation: "ptt", mic_id: "" });
    expect(voiceRestore({ enabled: false, activation: "wake", mic_id: "x" })).toEqual({ enabled: false, activation: "wake", mic_id: "x" });
  });

  test("a try ticks only when every key word was heard", () => {
    expect(matchTry("Lens, open Notepad.")).toBe(0);
    expect(matchTry("lens close notepad")).toBe(1);
    expect(matchTry("Lens, show all windows")).toBe(2);
    expect(matchTry("Lens, open Paint")).toBe(-1);
  });

  test("Settings opens the full setup instead of the old inline steps", () => {
    const card = read("src/components/VoiceCard.tsx");
    expect(card).toContain('openFeatureSetup("voice")');
    expect(card).not.toContain("<VoiceSetup");
  });
});

describe("the gestures window", () => {
  const src = read("src/gestures/GesturesSurface.tsx");

  test("reads frames as the camera makes them, so a hidden window's slow timers don't matter", () => {
    expect(src).toContain("MediaStreamTrackProcessor");
    expect(src).toContain('"lens://gestures/plan"');
  });

  test("a start that finishes after a stop backs out and closes the camera", () => {
    expect(src).toContain("if (mine !== generation || disposed) {\n        got.getTracks().forEach((t) => t.stop());");
  });

  test("a missing hand model is said once, not retried every 2 seconds", () => {
    expect(src).toContain("modelMissing = true");
    expect(src).toContain("RETRY_CAMERA_MS");
  });

  test("Practice and the setup stop the camera when their window is hidden", () => {
    expect(read("src/gestures/useHandFeed.ts")).toContain("visibilitychange");
  });

  test("the classifier forgets a half-made move when the camera closes", () => {
    const c = new Classifier({ sensitivity: 3 });
    for (let t = 0; t <= 700; t += 66) c.push(t, synthHand("palm"));
    expect(c.awake).toBe(true);
    c.reset();
    expect(c.awake).toBe(false);
    expect(c.drag.active).toBe(false);
  });
});
