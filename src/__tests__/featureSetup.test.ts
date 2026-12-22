// Feature setups (src/setup/feature/flows.ts): the pages, what Finish writes, and that Skip puts
// voice back as it was. Plus the gestures window's fixes that can be checked without a camera.
import { ARCADE_ON } from "../features";
import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  GESTURE_PAGES,
  GESTURE_TUTORIAL,
  VOICE_PAGES,
  calibrationFrom,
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
    expect(GESTURE_PAGES.map((p) => p.id)).toEqual(["welcome", "camera", "sit", "wake", "swipes", "pinch", "holds", "choices", "done"]);
    for (const id of ["sit", "wake", "swipes", "pinch", "holds"]) expect(GESTURE_TUTORIAL.has(id)).toBe(true);
  });

  test("the draft starts from what's saved, and bad values fall back to the defaults", () => {
    expect(gestureDraft(null)).toEqual({ when: "media", sensitivity: 3, flip: false, hints: true, camera: "", calibration: null, alwaysLooking: false });
    const cal = { size: 0.15, x: 0.4, y: 0.6, spread: 0.33 };
    expect(gestureDraft({ when: "always", sensitivity: 5, flip: true, hints: false, camera: "cam-1", calibration: cal, alwaysLooking: true })).toEqual({ when: "always", sensitivity: 5, flip: true, hints: false, camera: "cam-1", calibration: cal, alwaysLooking: true });
    expect(gestureDraft({ calibration: { size: Number.NaN, x: 0, y: 0, spread: 0 } }).calibration).toBeNull();
    expect(gestureDraft({ when: "whenever", sensitivity: 99 }).when).toBe("media");
    expect(gestureDraft({ sensitivity: 99 }).sensitivity).toBe(3);
  });

  test("Finish turns gestures on, marks the setup done and keeps the person's own map", () => {
    const d = { when: "games" as const, sensitivity: 4, flip: true, hints: false, camera: "", calibration: null, alwaysLooking: true };
    const p = gesturePatch({ enabled: false, when: "media", sensitivity: 3, off: ["point"], map: { pinch: "mute" } }, d);
    expect(p).toMatchObject({ enabled: true, setupDone: true, when: "games", sensitivity: 4, flip: true, hints: false, off: ["point"], map: { pinch: "mute" }, alwaysLooking: true, calibration: null });
    expect(gestureSummary(d)).toContain(`Camera may be on: ${ARCADE_ON ? "Only in games" : "Only in Practice"}`);
    expect(gestureSummary(d)).toContain("Start with: Always looking");
  });

  test("where you sit: a palm held still about a second sets the size, place and zone", () => {
    const held = Array.from({ length: 20 }, (_, i) => ({ t: i * 66, size: 0.15 + (i % 2) * 0.004, x: 0.4 + (i % 3) * 0.005, y: 0.62 }));
    const cal = calibrationFrom(held);
    expect(cal).not.toBeNull();
    expect(cal!.size).toBeCloseTo(0.15, 1);
    expect(cal!.x).toBeCloseTo(0.405, 2);
    expect(cal!.spread).toBeCloseTo(2.2 * cal!.size, 3); // 2.2 hand-sizes
    // Too short, or moving: not yet.
    expect(calibrationFrom(held.slice(0, 8))).toBeNull();
    expect(calibrationFrom(held.map((s, i) => ({ ...s, x: 0.2 + i * 0.03 })))).toBeNull();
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
    // Camera gestures moved from Lens Mobile to Hands-free on 2026-12-08.
    const page = read("src/settings/pages/HandsFreePage.tsx");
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
    // No speech engine: Finish saves the choices but leaves voice off, so it never looks ready when it isn't.
    expect(voicePatch({ start: "ptt", micId: "" }, false)).toEqual({ enabled: false, activation: "ptt", mic_id: "" });
    const flow = read("src/setup/feature/VoiceFlow.tsx");
    expect(flow).toContain("voicePatch(draft, engineSet)");
    // The mic test is asked again while its page is open, and a picked mic is saved so the bar shows it.
    expect(flow).toContain("window.setInterval(() => void voiceTestMic(true)");
    expect(flow).toContain("onChange={(e) => pickMic(e.target.value)}");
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

// ------------------------------------------------------------------------------- Lens Mobile
import { MOBILE_PAGES, MOBILE_TUTORIAL, mobileDraft, mobileSummary, pairedDuring } from "../setup/feature/flows";

describe("Lens Mobile setup", () => {
  test("starts from what is set, and only known levels", () => {
    expect(mobileDraft("remote").level).toBe("remote");
    expect(mobileDraft("full").level).toBe("full");
    expect(mobileDraft("root").level).toBe("full");
    expect(mobileDraft(null).level).toBe("full");
  });

  test("Skip setup removes only the phones paired during it", () => {
    expect(pairedDuring(["a"], ["a", "b", "c"])).toEqual(["b", "c"]);
    expect(pairedDuring(["a"], ["a"])).toEqual([]);
  });

  test("the summary says what Finish saves", () => {
    expect(mobileSummary({ level: "remote" }, [])).toEqual(["Lens Mobile: on, for your home network only", "Phones can do: Media and apps only", "No phone paired yet (pair one later in Settings › Lens Mobile)"]);
    expect(mobileSummary({ level: "full" }, ["Pixel"])[2]).toBe("Paired: Pixel");
  });

  test("the pages end on Done and only the tour is free to skip", () => {
    expect(MOBILE_PAGES[MOBILE_PAGES.length - 1].id).toBe("done");
    expect([...MOBILE_TUTORIAL]).toEqual(["tour"]);
  });
});
