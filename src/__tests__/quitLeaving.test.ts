// Quit fades every window out together before Lens hides them (src/ui/motion/leaving.ts,
// src-tauri/src/commands/power.rs `quit`, docs/plans/architecture-assessment.md "Smoother Quit").
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), "utf8");

describe("leaving on Quit", () => {
  test("every surface listens for the event Quit sends", () => {
    const leaving = read("src", "ui", "motion", "leaving.ts");
    const power = read("src-tauri", "src", "commands", "power.rs");
    const name = power.match(/LEAVING_EVENT: &str = "([^"]+)"/)?.[1];
    expect(name).toBe("lens://leaving");
    expect(leaving).toContain(`"${name}"`);
    // One handler for every page: main.tsx is the one entry of every surface window.
    expect(read("src", "main.tsx")).toContain("installLeaving(surfaceName)");
  });

  test("the fade is the soft exit, from the shared tokens, and stops clicks", () => {
    const css = read("src", "styles", "motion.css");
    const rule = css.slice(css.indexOf(".lens-leaving {"), css.indexOf("}", css.indexOf(".lens-leaving {")));
    expect(rule).toContain("var(--lens-dur-exit)");
    expect(rule).toContain("var(--lens-ease-exit)");
    expect(rule).toContain("pointer-events: none");
    // Opacity only: the Dock and the bars stay where they are while they fade.
    const frames = css.slice(css.indexOf("@keyframes lens-leave"), css.indexOf(".lens-leaving {"));
    expect(frames).not.toContain("transform");
  });

  test("the wallpaper does not fade: it goes with the taskbar swap", () => {
    const leaving = read("src", "ui", "motion", "leaving.ts");
    expect(leaving).toMatch(/surface !== "wallpaper"/);
  });
});
