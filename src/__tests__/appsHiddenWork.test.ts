// Timers and subscriptions in Lens Apps, the core apps and Mission Control: nothing runs while
// the window is hidden, and every subscription is dropped when its screen closes. Checked in the
// source, since the effects themselves need a live window.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = (rel: string) => readFileSync(join(import.meta.dir, "..", rel), "utf8");

/** The body of the `setInterval` callback that starts at `from`. */
function intervalBody(text: string, from: number): string {
  const start = text.indexOf("setInterval(", from);
  return text.slice(start, text.indexOf("\n  }, [", start));
}

describe("work while hidden", () => {
  test("Mission Control's live log asks for nothing while its window is hidden", () => {
    const t = src("missioncontrol/pages/LocalLens.tsx");
    const tick = t.slice(t.indexOf("const tick = "), t.indexOf("window.setInterval(tick"));
    expect(tick).toContain("mc_log_since");
    expect(tick.indexOf("document.hidden")).toBeGreaterThan(-1);
    expect(tick.indexOf("document.hidden")).toBeLessThan(tick.indexOf("mc_log_since"));
  });

  test("an app's screenshots stop changing while Lens Apps is hidden", () => {
    const t = src("apps/visuals.tsx");
    expect(intervalBody(t, t.indexOf("Crossfade through screenshots"))).toContain("document.hidden");
    const g = src("apps/Gallery.tsx");
    expect(intervalBody(g, g.indexOf("Move on by itself"))).toContain("document.hidden");
  });
});

describe("subscriptions", () => {
  test("Messages drops its unread subscription even when it closes before the subscription is ready", () => {
    const t = src("coreapps/apps/Messages.tsx");
    // The old shape kept the unsubscribe in a variable that was still empty at an early close.
    expect(t).not.toMatch(/let un: \(\(\) => void\) \| null/);
    expect(t).toMatch(/const un = listen\(EVT_UNREAD[\s\S]{0,160}return \(\) => \{\s*un\.then\(\(f\) => f\(\)\)/);
  });
});
