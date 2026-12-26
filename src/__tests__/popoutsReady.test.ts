// Pop-outs open ready (docs/plans/quick-menu.md): the page is woken as the pointer arrives, waits
// see-through before its first open, and shows the last answers while it asks for new ones.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WARM_EVERY_MS, warmDue } from "../ui/motion/origin";
import { keepAnswer, lastAnswer } from "../utils/lastAnswer";
import { useSurfaceGlide } from "../hooks/useLensState";
import { useSurfaceTransition } from "../ui/motion/useSurfaceTransition";

const src = (p: string) => readFileSync(join(import.meta.dir, "..", p), "utf8");

describe("pop-outs open ready", () => {
  test("a page is woken once per visit, and again before it could be asleep", () => {
    const asked = new Map<string, number>();
    expect(warmDue(asked, "quicksettings", 0)).toBe(true);
    expect(warmDue(asked, "quicksettings", WARM_EVERY_MS - 1)).toBe(false);
    expect(warmDue(asked, "settings", 5)).toBe(true);
    expect(warmDue(asked, "quicksettings", WARM_EVERY_MS)).toBe(true);
    const core = readFileSync(join(import.meta.dir, "../../src-tauri/src/app/suspend.rs"), "utf8");
    const sleepsAfter = Number(core.match(/SUSPEND_AFTER: Duration = Duration::from_secs\((\d+)\)/)![1]) * 1000;
    expect(WARM_EVERY_MS).toBeLessThan(sleepsAfter);
  });

  test("the last answer is kept per question, and an empty one is forgotten", () => {
    expect(lastAnswer("t_wifi")).toBeNull();
    keepAnswer("t_wifi", undefined, { on: true });
    expect(lastAnswer<{ on: boolean }>("t_wifi")).toEqual({ on: true });
    keepAnswer("t_audio", { flow: "render" }, [1]);
    expect(lastAnswer("t_audio", { flow: "capture" })).toBeNull();
    keepAnswer("t_wifi", undefined, null);
    expect(lastAnswer("t_wifi")).toBeNull();
  });

  test("one phase machine for every pop-out: a close cancels the open's waiting frames", () => {
    expect(useSurfaceGlide).toBe(useSurfaceTransition);
    const hook = src("ui/motion/useSurfaceTransition.ts");
    const closing = hook.slice(hook.indexOf('p.state === "closing") {\n        cancel'));
    expect(closing.indexOf("cancelAnimationFrame(raf2)")).toBeLessThan(closing.indexOf('setPhase("is-closing")'));
    expect(hook).toContain("rests === true && alive && !heard");
  });
});
