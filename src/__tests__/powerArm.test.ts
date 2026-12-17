// A double-click must never restart, shut down or sign out (src/ui/powerArm.ts).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ARM_SETTLE_MS, confirmStep, isRepeatClick } from "../ui/powerArm";

const read = (p: string) => readFileSync(join(import.meta.dir, "../..", p), "utf8");

describe("power confirm", () => {
  test("first click arms, a too-quick second click waits, a deliberate one runs", () => {
    expect(confirmStep("shutdown", null, 0, 1000)).toBe("arm");
    expect(confirmStep("shutdown", "restart", 0, 1000)).toBe("arm");
    expect(confirmStep("shutdown", "shutdown", 1000, 1000 + 150)).toBe("wait");
    expect(confirmStep("shutdown", "shutdown", 1000, 1000 + ARM_SETTLE_MS)).toBe("run");
    expect(ARM_SETTLE_MS).toBeGreaterThanOrEqual(500);
  });

  test("the second click of a double-click never counts", () => {
    expect(isRepeatClick({ detail: 2 })).toBe(true);
    expect(isRepeatClick({ detail: 3 })).toBe(true);
    expect(isRepeatClick({ detail: 1 })).toBe(false);
    expect(isRepeatClick({ detail: 0 })).toBe(false); // keyboard
    expect(isRepeatClick(undefined)).toBe(false);
  });

  test("every place that can end the session uses the guard", () => {
    for (const f of [
      "src/ui/PowerButtons.tsx",
      "src/lensmenu/LensMenu.tsx",
      "src/surfaces/LauncherSurface.tsx",
      "src/settings/pages/PowerPage.tsx",
      "src/components/AccountModule.tsx",
    ]) {
      const src = read(f);
      expect(src).toContain("confirmStep(");
      expect(src).toContain("isRepeatClick(e)");
    }
  });
});
