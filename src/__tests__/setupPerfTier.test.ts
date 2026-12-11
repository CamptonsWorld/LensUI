import { describe, expect, test } from "bun:test";
import { forcedTier, missedShare, tierFromSignals } from "../setup/perfTier";

describe("setup quality tier", () => {
  test("a typical PC gets everything", () => {
    expect(tierFromSignals({ cores: 8, memoryGb: 8, renderer: "ANGLE (NVIDIA GeForce RTX 3060)", screenPixels: 2_073_600 })).toBe("full");
  });
  test("software rendering, two cores, 2 GB, 4 cores with 4 GB, a 4K screen on 4 cores, a low battery: lite", () => {
    expect(tierFromSignals({ cores: 8, renderer: "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))" })).toBe("lite");
    expect(tierFromSignals({ cores: 8, renderer: "ANGLE (Microsoft Basic Render Driver)" })).toBe("lite");
    expect(tierFromSignals({ cores: 2, memoryGb: 8 })).toBe("lite");
    expect(tierFromSignals({ cores: 8, memoryGb: 2 })).toBe("lite");
    expect(tierFromSignals({ cores: 4, memoryGb: 4 })).toBe("lite");
    expect(tierFromSignals({ cores: 4, memoryGb: 8, screenPixels: 3840 * 2160 })).toBe("lite");
    expect(tierFromSignals({ cores: 16, memoryGb: 32, lowBattery: true })).toBe("lite");
  });
  test("missing signals don't count against the machine", () => {
    expect(tierFromSignals({})).toBe("full");
  });
  test("missed frames are gaps over two frames at 60 Hz", () => {
    expect(missedShare([16, 17, 16, 50])).toBe(0.25);
    expect(missedShare([])).toBe(0);
  });
  test("?perf= forces a tier", () => {
    expect(forcedTier("?perf=lite")).toBe("lite");
    expect(forcedTier("?a=1&perf=full")).toBe("full");
    expect(forcedTier("?perf=fast")).toBe(null);
  });
});
