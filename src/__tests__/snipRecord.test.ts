import { describe, expect, it } from "vitest";
import { barWidth, recClock, resultLine } from "../snip/recordModel";

describe("Snip recording bar", () => {
  it("shows minutes and seconds, and hours on long takes", () => {
    expect(recClock(0)).toBe("00:00");
    expect(recClock(125_400)).toBe("02:05");
    expect(recClock(3_725_000)).toBe("1:02:05");
    expect(recClock(-5)).toBe("00:00");
  });

  it("is as wide as what it shows", () => {
    expect(barWidth({ recording: true, needsFfmpeg: false }, false)).toBe(340);
    expect(barWidth({ recording: false, needsFfmpeg: true }, false)).toBe(470);
    expect(barWidth({ recording: false, needsFfmpeg: false }, false)).toBe(470);
    expect(barWidth({ recording: false, needsFfmpeg: false }, true)).toBe(420);
    const over = { recording: false, needsFfmpeg: false };
    expect(barWidth({ ...over, message: "Saved" }, false)).toBe(470);
    expect(barWidth({ ...over, message: "Saving…" }, false)).toBe(470);
    expect(barWidth({ ...over, message: "Stopped early: the disk is full." }, false)).toBe(700);
    expect(barWidth({ ...over, message: "Stopped early: the disk is full." }, true)).toBe(420);
    expect(barWidth({ ...over, recording: true, message: "No microphone found" }, false)).toBe(340);
  });

  it("says Saved only for a file that is there, with its real length", () => {
    const path = "C:\\Videos\\Take.mp4";
    expect(resultLine({ path, message: "Saved", elapsedMs: 185_000 }, "Take.mp4")).toBe("Saved · 03:05 · Take.mp4");
    expect(resultLine({ path, message: "Stopped early: the disk is full.", elapsedMs: 185_000 }, "Take.mp4")).toBe("Saved 03:05. Stopped early: the disk is full.");
    expect(resultLine({ path, message: "This recording may not open. Try recording again.", elapsedMs: 0 }, "Take.mp4")).toBe("This recording may not open. Try recording again.");
    expect(resultLine({ path: null, message: "Saving…", elapsedMs: 0 }, "Recording")).toBe("Saving…");
    expect(resultLine({ path: null, message: "Nothing was saved. Try recording again.", elapsedMs: 0 }, "Recording")).toBe("Nothing was saved. Try recording again.");
    expect(resultLine({ path: null, message: "", elapsedMs: 0 }, "Recording")).toBe("Nothing was saved.");
  });
});
