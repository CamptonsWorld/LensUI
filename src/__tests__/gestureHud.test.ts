// The gesture card above the Dock (src/gestures/GestureHudSurface.tsx): what it says for each state.
import { describe, expect, test } from "bun:test";
import { hudView } from "../gestures/GestureHudSurface";

const g = { map: {}, flip: false, off: [] as string[] };

describe("gesture card", () => {
  test("hidden unless the gestures window asks", () => {
    expect(hudView(null, g)).toBeNull();
    expect(hudView({ show: false }, g)).toBeNull();
    expect(hudView({ show: true }, g)).toBeNull();
  });

  test("a move that ran shows its name with a tick; one that couldn't says why", () => {
    expect(hudView({ show: true, fired: { gesture: "swipe_left", ok: true, label: "Next desktop", note: null } }, g)).toMatchObject({ tone: "done", glyph: "swipe_left", title: "Next desktop" });
    const no = hudView({ show: true, fired: { gesture: "swipe_left", ok: false, label: "Couldn't: Next desktop", note: "You're on the last desktop." } }, g);
    expect(no).toMatchObject({ tone: "missed", line: "You're on the last desktop." });
  });

  test("waking fills the ring; a miss is amber; awake lists the moves", () => {
    expect(hudView({ show: true, cue: { kind: "waking", progress: 0.5 } }, g)).toMatchObject({ tone: "doing", glyph: "wake", progress: 0.5 });
    expect(hudView({ show: true, cue: { kind: "missed", why: "short" } }, g)?.tone).toBe("missed");
    const awake = hudView({ show: true, awake: true }, g);
    expect(awake?.title).toBe("Lens is awake");
    expect(awake?.line.length).toBeGreaterThan(0);
  });

  test("while a pinch slides, the card shows the real volume", () => {
    expect(hudView({ show: true, awake: true, sliding: true, level: null }, g)).toMatchObject({ glyph: "grab", title: "Volume", progress: null });
    expect(hudView({ show: true, awake: true, sliding: true, level: 42 }, g)).toMatchObject({ glyph: "grab", title: "Volume 42 %", progress: 0.42 });
  });
});
