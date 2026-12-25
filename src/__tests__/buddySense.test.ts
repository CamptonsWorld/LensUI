// Lens Buddy: the studio's camera and microphone go through Lens Core (docs/plans/buddy-copies-you.md).
import { beforeEach, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (rel: string) => readFileSync(join(import.meta.dir, "..", "..", rel), "utf8");
const said: string[] = [];
let refuse: unknown = null;
let heard: ((e: { payload: unknown }) => void) | null = null;
mock.module("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args: { what: string; on: boolean }) => {
    // An off that takes its time must still arrive before the on after it.
    await new Promise((r) => setTimeout(r, args.on ? 0 : 5));
    said.push(`${cmd} ${args.what} ${args.on ? "on" : "off"}`);
    if (args.on && refuse) throw refuse;
  },
}));
mock.module("@tauri-apps/api/event", () => ({
  listen: async (_: string, on: typeof heard) => ((heard = on), () => (heard = null)),
}));
const { lensSense } = await import("../buddy/lensSense");
const { SenseError, WHY_OFF, isWhyOff } = await import("../buddy/sense");
const { micLine } = await import("../buddy/studio/model");

beforeEach(() => {
  said.length = 0;
  refuse = null;
});

describe("what the studio may sense", () => {
  test("Lens Core hears of each one in the order it was asked", async () => {
    const sense = lensSense();
    sense.off("camera");
    sense.off("microphone");
    await sense.on("microphone");
    expect(said).toEqual(["buddy_sense camera off", "buddy_sense microphone off", "buddy_sense microphone on"]);
  });

  test("a no comes back as its reason, and the next try is asked afresh", async () => {
    const sense = lensSense();
    refuse = "saver";
    const no = await sense.on("camera").then(() => null, (e: unknown) => e);
    expect(no).toBeInstanceOf(SenseError);
    expect((no as InstanceType<typeof SenseError>).why).toBe("saver");
    refuse = "off"; // a window that isn't the studio, or a Lens with no Buddy
    expect(((await sense.on("camera").then(() => null, (e: unknown) => e)) as InstanceType<typeof SenseError>).why).toBeNull();
    refuse = null;
    await sense.on("camera");
    expect(said).toHaveLength(3);
  });

  test("it hears why Lens ended it", async () => {
    const whys: string[] = [];
    const stop = lensSense().ended((why) => whys.push(why));
    for (const payload of ["call", "hidden", "something new"]) heard!({ payload });
    expect(whys).toEqual(["call", "hidden", "late"]);
    stop();
    await Promise.resolve();
    expect(heard).toBeNull();
  });

  test("every reason Lens Core has gets its own plain words", () => {
    const codes = [...read("src-tauri/src/buddy/sense.rs").matchAll(/Why::\w+ => "([a-z]+)"/g)].map((m) => m[1]);
    expect(codes.length).toBe(5);
    expect([...codes, "late"].sort()).toEqual(Object.keys(WHY_OFF).sort());
    for (const [code, line] of Object.entries(WHY_OFF)) {
      expect(isWhyOff(code)).toBe(true);
      expect(micLine(code as keyof typeof WHY_OFF)).toBe(line);
      expect(line).toMatch(/^[A-Z][^!—]{10,110}\.$/);
    }
    for (const other of ["off", "toString", 3, null]) expect(isWhyOff(other)).toBe(false);
  });

  test("the studio asks Lens before it opens a microphone, and tells it whenever it closes one", () => {
    const studio = read("src/buddy/studio/BuddyStudio.tsx");
    expect(studio).toContain('(sense?.on("microphone") ?? Promise.resolve()).then(() => openMic())');
    const stop = studio.slice(studio.indexOf("const stopMic = "), studio.indexOf("const onMic = "));
    expect(stop.indexOf("openedMic.current?.stop()")).toBeGreaterThan(0);
    expect(stop.indexOf('sense?.off("microphone")')).toBeGreaterThan(stop.indexOf("openedMic.current?.stop()"));
    // A page that was loaded again has nothing on, whatever Lens Core still thinks.
    const page = read("src/surfaces/BuddySurface.tsx");
    for (const what of ["camera", "microphone"]) expect(page).toContain(`sense.off("${what}")`);
  });
});
