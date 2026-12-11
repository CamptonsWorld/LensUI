// Lens's own sounds open a Windows audio stream only while they play, and close it before Quit
// takes the page away (src/ui/sound/output.ts, docs/SAFETY_PROTOCOL.md segment 4).
import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { closeAudio, output, releaseAfter, resetForTests } from "../ui/sound/output";

const ROOT = join(import.meta.dir, "..", "..");
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), "utf8");

class FakeGain {
  gain = { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} };
  connect() {}
}
let made = 0;
class FakeContext {
  state: "running" | "suspended" | "closed" = "running";
  currentTime = 0;
  destination = {};
  constructor() {
    made++;
  }
  createGain() {
    return new FakeGain();
  }
  resume() {
    this.state = "running";
    return Promise.resolve();
  }
  suspend() {
    this.state = "suspended";
    return Promise.resolve();
  }
  close() {
    this.state = "closed";
    return Promise.resolve();
  }
}

afterEach(() => {
  resetForTests();
  made = 0;
  delete (globalThis as Record<string, unknown>).AudioContext;
});

describe("the shared sound output", () => {
  test("nothing is opened until a sound plays, and one output is shared", () => {
    (globalThis as Record<string, unknown>).AudioContext = FakeContext;
    expect(made).toBe(0);
    const a = output();
    const b = output();
    expect(made).toBe(1);
    expect(a?.ctx).toBe(b?.ctx);
  });

  test("it is suspended once quiet and closed on leaving, for good", async () => {
    (globalThis as Record<string, unknown>).AudioContext = FakeContext;
    const out = output()!;
    releaseAfter(0);
    await new Promise((r) => setTimeout(r, 1600));
    expect((out.ctx as unknown as FakeContext).state).toBe("suspended");
    output(); // a new sound resumes it
    expect((out.ctx as unknown as FakeContext).state).toBe("running");
    await closeAudio();
    expect((out.ctx as unknown as FakeContext).state).toBe("closed");
    expect(output()).toBeNull();
  });

  test("no audio at all: silent, never throws", () => {
    expect(output()).toBeNull();
  });

  test("earcons use it, and every page silences itself on Quit and when it goes away", () => {
    const sounds = read("src", "voice", "sounds.ts");
    expect(sounds).toContain("from \"../ui/sound/output\"");
    expect(sounds).not.toContain("new AC()");
    const leaving = read("src", "ui", "motion", "leaving.ts");
    expect(leaving).toContain("silencePage()");
    expect(leaving).toContain("\"pagehide\"");
    // Sound is silenced before the fade starts, on the wallpaper too.
    expect(leaving.indexOf("silencePage();")).toBeLessThan(leaving.indexOf("if (fades) markLeaving();"));
  });
});
