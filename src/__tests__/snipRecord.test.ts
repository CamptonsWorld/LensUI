import { describe, expect, it } from "vitest";
import { barWidth, recClock } from "../snip/recordModel";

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
  });
});
