// Desk Buddy (docs/plans/lens-buddy.md): where it points while Lens works in an app, its choices
// kept by Lens Core, and the window it stands in.
import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const calls: { cmd: string; args?: Record<string, unknown> }[] = [];
let note = "";
mock.module("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args?: Record<string, unknown>) => (calls.push({ cmd, args }), cmd === "buddy_note" ? note : null),
}));

const { HOLD_S, Pointer, pointing, wayTo } = await import("../buddy/pointing");
const { DeskLife, GROOVE, alongWith, carried, landing, peeking, timerLine, toldLine, voicePhase } = await import("../buddy/deskLife");
const { grooving } = await import("../buddy/groove");
const { BuddyEngine } = await import("../buddy/engine");
const { restoreNote } = await import("../buddy/keepNote");
const { SETTINGS_KEY, defaultSettings, loadSettings, writeSettings } = await import("../buddy/store");
const { DESK_SIZES, nextSize, sizeOf } = await import("../buddy/deskSize");
const { DESK_COPY, deskMenu } = await import("../buddy/studio/model");
import type { PresenceEvent } from "../presence/types";

const read = (rel: string) => readFileSync(join(import.meta.dir, "..", "..", rel), "utf8");
const step = (over: Partial<PresenceEvent>): PresenceEvent =>
  ({
    kind: "click",
    target: { x: 100, y: 50, w: 40, h: 20 },
    dest: null,
    monitor: { rect: { x: 1920, y: 0, w: 2560, h: 1440 }, scale: 1.5 },
    ...over,
  }) as PresenceEvent;

describe("where it points", () => {
  test("with the arm on that side, looking the same way, and nothing at all when there is nowhere to point", () => {
    const left = pointing({ x: -1, y: 0 }, 1), right = pointing({ x: 1, y: 0 }, 1);
    expect(left.armL).toBeGreaterThan(1);
    expect(left.armR).toBe(0);
    expect(right.armR).toBeCloseTo(left.armL, 6);
    expect(right.armL).toBe(0);
    expect(left.look!.x).toBeLessThan(0);
    expect(right.look!.x).toBeGreaterThan(0);
    // Up on the screen is up for the arm and the eyes.
    expect(pointing({ x: 1, y: -1 }, 1).armR).toBeGreaterThan(right.armR);
    expect(pointing({ x: 1, y: -1 }, 1).look!.y).toBeGreaterThan(0);
    const none = pointing({ x: 0, y: 0 }, 1);
    expect([none.armL, none.armR, none.look]).toEqual([0, 0, null]);
  });

  test("it raises the arm, holds it, and lets it down by itself", () => {
    const p = new Pointer();
    expect(p.sample(0.016)).toBeNull();
    p.at({ x: 1, y: 0 });
    let top = 0, t = 0;
    for (; t < 10; t += 1 / 60) {
      const d = p.sample(1 / 60);
      if (!d) break;
      top = Math.max(top, d.lookWeight);
    }
    expect(top).toBe(1);
    expect(t).toBeGreaterThan(HOLD_S);
    expect(t).toBeLessThan(HOLD_S + 1);
    // A second step before the arm is down carries on from where the arm is, with no jump.
    p.at({ x: 1, y: 0 });
    for (let i = 0; i < 30; i++) p.sample(1 / 60);
    p.at({ x: 1, y: 0.2 });
    expect(p.sample(1 / 60)!.lookWeight).toBe(1);
  });

  test("the middle of what the step is on, across displays and their scales", () => {
    expect(wayTo(step({}), { x: 0, y: 0 })).toEqual({ x: 1920 + 120 * 1.5, y: 60 * 1.5 });
    expect(wayTo(step({ dest: { x: 0, y: 0, w: 10, h: 10 } }), { x: 1920, y: 0 })).toEqual({ x: 7.5, y: 7.5 });
    expect(wayTo(step({ target: null }), { x: 0, y: 0 })).toBeNull();
    expect(wayTo(step({ monitor: null }), { x: 0, y: 0 })).toBeNull();
    expect(wayTo(step({ kind: "done" }), { x: 0, y: 0 })).toBeNull();
  });
});

describe("its life on the desktop", () => {
  const CALM = { shown: true, away: false, quiet: false };
  function stand(level: "resting" | "passive" | "lively" | "showtime" = "lively", calm = false) {
    const did: string[] = [];
    let asked: ReturnType<typeof grooving> | null = null;
    const body = {
      level, calm, asleep: false,
      react: (id: string) => void did.push(id),
      nap: (on: boolean) => {
        if (body.asleep !== on) did.push(on ? "asleep" : "awake");
        body.asleep = on;
      },
      desk: (d: typeof asked) => void (asked = d),
    };
    const life = new DeskLife(body);
    const run = (s: number) => {
      const seen: NonNullable<typeof asked>[] = [];
      for (let t = 0; t < s; t += 1 / 30) {
        life.frame(1 / 30);
        if (asked) seen.push(asked);
      }
      return seen;
    };
    return { life, body, did, run, asks: () => asked };
  }
  const most = (all: { sway: number }[]) => Math.max(0, ...all.map((d) => Math.abs(d.sway)));

  test("it moves to music as much as the person lets it, and stops when the music does", () => {
    const sways = (["resting", "passive", "lively", "showtime"] as const).map((level) => {
      const s = stand(level);
      s.life.music(true);
      return most(s.run(4));
    });
    expect(sways[0]).toBe(0);
    expect(sways[1]).toBeGreaterThan(0);
    expect(sways[2]).toBeGreaterThan(sways[1]);
    expect(sways[3]).toBeGreaterThan(sways[2]);
    expect(GROOVE.resting).toBe(0);
    const s = stand();
    s.life.music(true);
    s.run(2);
    s.life.music(false);
    s.run(1);
    expect(s.asks()).toBeNull();
  });

  test("not in quiet hours, and not with animations off", () => {
    const quiet = stand();
    quiet.life.music(true);
    quiet.life.pc({ ...CALM, quiet: true });
    expect(most(quiet.run(3))).toBe(0);
    const still = stand("lively", true);
    still.life.music(true);
    expect(most(still.run(3))).toBe(0);
  });

  test("it says when something long is done: at once, or when you are back; never in quiet hours", () => {
    const s = stand();
    expect(s.life.hushed).toBe(false);
    expect(s.life.done("download")).toBe("Your download is done.");
    // While you are away it keeps the last one, and says it once.
    expect(s.life.pc({ ...CALM, away: true })).toBeNull();
    expect(s.life.hushed).toBe(true);
    expect([s.life.done("app"), s.life.done("transcript")]).toEqual([null, null]);
    expect(s.life.pc(CALM)).toBe("Your transcript is ready.");
    s.life.pc({ ...CALM, away: true });
    expect(s.life.pc(CALM)).toBeNull();
    // Do Not Disturb, a meeting or Battery saver: not a word, then or later.
    s.life.pc({ ...CALM, quiet: true });
    expect(s.life.hushed).toBe(true);
    expect(s.life.done("answer")).toBeNull();
    expect(s.life.pc(CALM)).toBeNull();
    s.life.pc({ ...CALM, away: true });
    s.life.done("move");
    expect(s.life.pc({ ...CALM, quiet: true })).toBeNull();
    expect(s.life.pc(CALM)).toBeNull();
  });

  test("it sleeps when you step away, wakes when you are back, and waves if you were gone a while", () => {
    const s = stand();
    s.life.pc({ ...CALM, away: true });
    s.run(60);
    s.life.pc(CALM);
    expect(s.did).toEqual(["asleep", "awake"]);
    s.life.pc({ ...CALM, away: true });
    for (let i = 0; i < 10 * 60 + 5; i++) s.life.frame(1);
    s.life.pc(CALM);
    expect(s.did.slice(2)).toEqual(["asleep", "awake", "hello"]);
  });

  test("a timer that rings gets a jump and one line, once; one that rang before it was looking does not", () => {
    const s = stand();
    const tea = { id: 1, label: "Tea", done: true }, eggs = { id: 2, label: "Eggs", done: false };
    expect(s.life.timers([tea, eggs])).toBeNull();
    expect(s.life.timers([tea, { ...eggs, done: true }])).toBe("Eggs: time's up.");
    expect(s.life.timers([tea, { ...eggs, done: true }])).toBeNull();
    expect(s.did).toEqual(["jump"]);
    // "Remind me to stretch in ten minutes" names its timer by what was said.
    expect(timerLine("stretch")).toBe("Stretch: time's up.");
    expect(timerLine("Timer")).toBe("Time's up.");
    expect(timerLine("")).toBe("Time's up.");
  });

  test("what you asked to be told gets a jump and its line; away, it keeps the last three for you", () => {
    const s = stand();
    expect(s.life.told("Blender has closed")).toBe("Blender has closed.");
    expect(s.did).toEqual(["jump"]);
    s.life.pc({ ...CALM, away: true });
    for (const title of ["You're back online", "The battery is full", "Edge says \"ready\"", "cat.zip is in Downloads"]) expect(s.life.told(title)).toBeNull();
    // Yours stand before what is only news, and each is said once.
    expect(s.life.done("download")).toBeNull();
    expect(s.did).toEqual(["jump", "asleep"]);
    expect(s.life.pc(CALM)).toBe('The battery is full. Edge says "ready". cat.zip is in Downloads.');
    s.life.pc({ ...CALM, away: true });
    expect(s.life.pc(CALM)).toBeNull();
    // You asked for it, so quiet hours don't hold it back. Its body stays still.
    const q = stand();
    q.life.pc({ ...CALM, quiet: true });
    expect(q.life.told("The PC looks done")).toBe("The PC looks done.");
    expect(q.did).toEqual(["blinkTwice"]);
    expect(q.life.told("  ")).toBeNull();
    expect(toldLine("Is that it?")).toBe("Is that it?");
  });

  test("a reminder to stretch is stretched along with, and one to look away has it look about", () => {
    const s = stand();
    for (const line of ["Time to stretch", "Time to look away from the screen", "Time to take a break", "Time to drink water"]) expect(s.life.told(line)).toBe(`${line}.`);
    expect(s.did).toEqual(["stretch", "lookAround", "stretch", "jump"]);
    // Only a reminder: an app can be called anything.
    expect(alongWith("Stretch has closed.")).toBeNull();
    const q = stand();
    q.life.pc({ ...CALM, quiet: true });
    q.life.told("Time to stretch");
    expect(q.did).toEqual(["blinkTwice"]);
  });

  test("a minute's notice isn't kept for later, and what was done is said in whole sentences", () => {
    const s = stand();
    expect(s.life.told("Shutting down in a minute. An app with unsaved work asks you first.", true)).toBe("Shutting down in a minute. An app with unsaved work asks you first.");
    s.life.pc({ ...CALM, away: true });
    expect(s.life.told("Going to sleep in a minute.", true)).toBeNull();
    expect(s.life.told("Blender has closed. Paused Spotify.")).toBeNull();
    expect(s.life.pc(CALM)).toBe("Blender has closed. Paused Spotify.");
    const long = `Notepad has closed. ${"The Dock hides itself now. ".repeat(8)}`;
    expect(toldLine(long).length).toBeLessThanOrEqual(160);
    expect(toldLine(long).endsWith("now.")).toBe(true);
  });

  test("a new notification gets a glance that way, and nothing else does", () => {
    const s = stand();
    s.life.notices(["a"], { x: 1, y: 0.5 });
    expect(s.run(0.5)).toEqual([]);
    s.life.notices(["b", "a"], { x: 1, y: 0.5 });
    const looked = s.run(2);
    expect(Math.max(...looked.map((d) => d.look?.x ?? 0))).toBeGreaterThan(0.7);
    expect(Math.min(...looked.map((d) => d.look?.y ?? 0))).toBeLessThan(0);
    s.life.notices(["b"], { x: 1, y: 0.5 }); // one was dismissed
    expect(s.run(0.5)).toEqual([]);
  });

  test("picked up it holds its arms out, and put down its knees take it", () => {
    const s = stand();
    s.life.pickUp();
    for (let i = 0; i < 15; i++) {
      s.life.moved(30, 0);
      s.life.frame(1 / 30);
    }
    const up = s.asks()!;
    expect(up.hop).toBeGreaterThan(0.03);
    // Both arms are out, elbows bent, and the one it is pulled away from is flung the higher.
    expect(up.armR).toBeGreaterThan(0.2);
    expect(up.armL).toBeGreaterThan(up.armR + 0.4);
    expect(Math.min(up.foreL, up.foreR)).toBeGreaterThan(0.2);
    s.life.drop();
    const down = s.run(1);
    expect(Math.max(...down.map((d) => d.crouch))).toBeGreaterThan(0.3);
    expect(s.asks()).toBeNull();
    // Nobody said it was put down: it settles by itself.
    s.life.pickUp();
    s.run(4);
    expect(s.asks()).toBeNull();
    expect(carried(0, { x: 0, y: 0 }, 0).hop).toBe(0);
    expect(landing(5).crouch).toBe(0);
  });

  test("behind the Dock both hands are on its rim, and from the side it looks and leans into the screen", () => {
    const over = peeking("bottom", 0, 1), left = peeking("left", 0, 1), right = peeking("right", 0, 1);
    expect(over.armL).toBeCloseTo(over.armR, 6);
    expect(over.armL).toBeGreaterThan(0.3);
    expect(over.foreL).toBeCloseTo(over.foreR, 6);
    expect(left.look!.x).toBeGreaterThan(0.3);
    expect([left.look!.x + right.look!.x, left.sway + right.sway, left.roll + right.roll].map((n) => Math.abs(n))).toEqual([0, 0, 0]);
    expect([left.armL, left.armR]).toEqual([0, 0]);
    expect(peeking("bottom", 3, 0).armL).toBe(0);
  });

  test("it ducks out of sight now and then, comes out with no jump, and keeps still when it should", () => {
    const s = stand();
    s.life.pc(CALM);
    s.life.peek("bottom");
    const crouch = s.run(20).map((d) => d.crouch);
    expect(Math.max(...crouch)).toBeGreaterThan(0.95);
    expect(crouch.filter((c) => c > 0.05).length / crouch.length).toBeLessThan(0.15);
    // Out for a talk or a hand near it, and gone from the edge: its arms come down over a few frames.
    for (const away of [() => s.life.peek("bottom", true), () => s.life.peek(null)]) {
      s.life.peek("bottom");
      const up = s.run(1).at(-1)!.armL;
      away();
      const arms = s.run(0.5).map((d) => d.armL);
      expect(arms.length).toBeGreaterThan(3);
      let last = up;
      for (const a of arms) expect(last - a).toBeLessThan(up * 0.35), (last = a);
      expect(s.asks()).toBeNull();
    }
    // One hand points, and lets go of the rim for it.
    s.life.peek("bottom");
    s.run(1);
    s.life.at({ x: 1, y: 0 });
    const d = s.run(1).at(-1)!;
    expect(d.armL).toBe(0);
    expect(d.armR).toBeGreaterThan(1);
    for (const still of [stand("lively", true), stand()]) {
      if (!still.body.calm) still.life.pc({ ...CALM, quiet: true });
      still.life.peek("left");
      expect(Math.max(...still.run(20).map((d) => d.crouch))).toBe(0);
    }
  });

  test("pointing keeps the arm steady while music plays", () => {
    const s = stand("showtime");
    s.life.music(true);
    s.run(2);
    s.life.at({ x: 1, y: 0 });
    const d = s.run(1).at(-1)!;
    expect(d.armR).toBeGreaterThan(1);
    expect(d.look!.x).toBeGreaterThan(0.5);
  });

  test("it looks up when Lens Voice is listening for you anywhere in Lens", () => {
    expect(voicePhase({ phase: "listening", armed: true })).toBe("listening");
    // Waiting for its wake phrase is not listening to you.
    expect(voicePhase({ phase: "listening", armed: false })).toBe("idle");
    expect(voicePhase({ phase: "thinking" })).toBe("thinking");
    expect(voicePhase({ phase: "idle", speaking: true })).toBe("speaking");
    expect(voicePhase({ phase: "idle" })).toBe("idle");
  });

  test("the engine takes all of it: asleep it does nothing else, and waking is by the same switch", () => {
    const e = new BuddyEngine();
    e.settle();
    e.nap(true);
    e.nap(true);
    expect(e.asleep).toBe(true);
    e.nap(false);
    expect(e.asleep).toBe(false);
    e.desk(carried(0.1, { x: 0, y: 0 }, 1));
    for (let i = 0; i < 60; i++) e.step(1 / 60);
    expect(e.pose.hop).toBeGreaterThan(0.03);
    expect(Math.min(e.pose.armL, e.pose.armR)).toBeGreaterThan(0.7);
    e.desk(null);
    for (let i = 0; i < 90; i++) e.step(1 / 60);
    expect(e.pose.hop).toBeLessThan(0.01);
  });
});

describe("its choices, kept by Lens Core", () => {
  const g = globalThis as Record<string, unknown>;
  const before = { window: Object.getOwnPropertyDescriptor(globalThis, "window"), StorageEvent: Object.getOwnPropertyDescriptor(globalThis, "StorageEvent") };
  const stored = new Map<string, string>();
  const sent: { type: string; key?: string }[] = [];
  beforeAll(() => {
    g.window = {
      localStorage: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) },
      dispatchEvent: (e: { type: string; key?: string }) => (sent.push({ type: e.type, key: e.key }), true),
    };
    g.StorageEvent = class {
      type: string;
      key?: string;
      constructor(type: string, init: { key?: string }) {
        this.type = type;
        this.key = init.key;
      }
    };
  });
  afterAll(() => {
    for (const [k, was] of Object.entries(before)) {
      if (was) Object.defineProperty(globalThis, k, was);
      else delete g[k];
    }
  });
  const fresh = () => (calls.splice(0), sent.splice(0), stored.clear());

  test("with the window's storage cleared, they come back, and the open window hears of it", async () => {
    fresh();
    note = writeSettings({ ...defaultSettings(), name: "Pip", speak: true });
    await restoreNote();
    expect(loadSettings().name).toBe("Pip");
    expect(loadSettings().speak).toBe(true);
    expect(sent).toContainEqual({ type: "storage", key: SETTINGS_KEY });
  });

  test("what this PC has wins, and is handed over to be kept", async () => {
    fresh();
    note = writeSettings({ ...defaultSettings(), name: "Old" });
    stored.set(SETTINGS_KEY, writeSettings({ ...defaultSettings(), name: "New" }));
    await restoreNote();
    expect(loadSettings().name).toBe("New");
    expect(calls.map((c) => c.cmd)).toEqual(["buddy_note_set"]);
    expect(JSON.parse(calls[0].args!.note as string).name).toBe("New");
  });

  test("a first run has nothing to bring back and writes nothing", async () => {
    fresh();
    note = "";
    await restoreNote();
    expect(stored.size).toBe(0);
    expect(calls.map((c) => c.cmd)).toEqual(["buddy_note"]);
  });
});

describe("the window it stands in", () => {
  const conf = JSON.parse(read("src-tauri/tauri.conf.json")) as { app: { windows: Record<string, unknown>[] } };
  const win = conf.app.windows.find((w) => w.label === "deskbuddy")!;

  test("small, see-through, over other windows, off the taskbar, and never built until it is put out", () => {
    expect({ url: win.url, create: win.create, visible: win.visible, focus: win.focus }).toEqual({ url: "index.html?surface=deskbuddy", create: false, visible: false, focus: false });
    expect({ clear: win.transparent, top: win.alwaysOnTop, off: win.skipTaskbar, frame: win.decorations }).toEqual({ clear: true, top: true, off: true, frame: false });
    // Lens Core places it by the size the page was drawn for.
    expect(read("src-tauri/src/buddy/edge.rs")).toContain(`pub const WINDOW: (f64, f64) = (${win.width}.0, ${win.height}.0);`);
  });

  test("Lens Core and the page mean the same sizes, and the figure in the window is as big as Lens Core thinks", () => {
    const edge = read("src-tauri/src/buddy/edge.rs");
    const steps = [...edge.matchAll(/\("(\w+)", ([\d.]+)\)/g)].map(([, id, big]) => ({ id, big: Number(big) }));
    expect(steps).toEqual(DESK_SIZES.map(({ id, big }) => ({ id, big })));
    const [, w, h] = /const FIGURE: \(f64, f64\) = \(([\d.]+), ([\d.]+)\);/.exec(edge)!;
    const css = read("src/surfaces/deskBuddy.css");
    expect(css).toContain(`width: calc(${Number(w)}px * var(--dbd-size, 1));`);
    expect(css).toContain(`height: calc(${Number(h)}px * var(--dbd-size, 1));`);
    // It is out of sight before its window changes size, however late the page hears of it.
    const [, fade] = /const FADE: Duration = Duration::from_millis\((\d+)\);/.exec(read("src-tauri/src/buddy/desk.rs"))!;
    const [, gone] = /opacity (\d+)ms linear;/.exec(css)!;
    expect(Number(fade)).toBeGreaterThan(Number(gone));
    expect(css).toMatch(/\.dbd\[data-sizing\] \.dbd-figure \{\s*opacity: 0;/);
  });

  test("one size up, one down, and no further than the last", () => {
    const names = (from: number, up: boolean) => {
      const all = [sizeOf(from)];
      for (let i = 0; i < 5; i++) all.push(nextSize(all.at(-1)!.big, up));
      return all.map((s) => s.id);
    };
    expect(names(0.75, true)).toEqual(["small", "usual", "large", "huge", "giant", "giant"]);
    expect(names(2.5, false)).toEqual(["giant", "huge", "large", "usual", "small", "small"]);
    expect(sizeOf(1.5).id).toBe("large");
  });

  test("at an edge the window and the figure in it move as one", () => {
    const desk = read("src-tauri/src/buddy/desk.rs"), css = read("src/surfaces/deskBuddy.css");
    const [, ms] = /const GLIDE: Duration = Duration::from_millis\((\d+)\);/.exec(desk)!;
    expect(css).toContain(`transition: transform ${ms}ms cubic-bezier(0.33, 1, 0.68, 1), `);
    // The same curve in Lens Core: what is left of the way, cubed.
    expect(desk).toContain(".clamp(0.0, 1.0).powi(3)");
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.dbd-figure \{\s*transition: none;/);
    // Mirrored, and further out for a talk than for a look.
    // How far the figure's middle goes, in px at each size: the numbers of the stylesheet, worked out.
    const at = (side: string, out: boolean, size: number) => {
      const rule = new RegExp(`\\[data-side="${side}"\\]${out ? "\\[data-out\\]" : ""} \\.dbd-figure \\{\\s*transform: translate[XY]\\((.+?)\\)(?: rotate\\([^)]*\\))?;`).exec(css)![1];
      const sum = rule.replace(/var\(--edge\)/g, String(Math.max(300, 150 * size + 16) / 2)).replace(/var\(--dbd-size, 1\)/g, String(size)).replace(/calc|px/g, "");
      return new Function(`return ${sum}`)() as number;
    };
    for (const { big } of DESK_SIZES) {
      const [behind, out] = [at("right", false, big), at("right", true, big)];
      expect([at("left", false, big), at("left", true, big)]).toEqual([-behind, -out]);
      // Its middle is past the edge, and out for a talk all of it is on the screen.
      const edge = Math.max(300, 150 * big + 16) / 2;
      expect(behind).toBeCloseTo(edge + 31 * big, 6);
      expect(out).toBeCloseTo(edge - 75 * big, 6);
      expect(at("bottom", false, big)).toBeGreaterThan(204 * big * 0.7);
      expect(at("bottom", true, big)).toBe(8);
    }
  });

  test("compiled in only behind the flag, and it asks for no microphone of its own", () => {
    const main = read("src/main.tsx");
    const at = main.indexOf("deskbuddy: lazy(");
    expect(at).toBeGreaterThan(0);
    expect(main.slice(Math.max(0, at - 420), at)).toContain('typeof __LENS_BUDDY__ !== "undefined" && __LENS_BUDDY__');
    expect(read("src/surfaces/DeskBuddySurface.tsx")).not.toMatch(/openMic|getUserMedia/);
  });

  test("putting it away names the way back, and the way back is there", () => {
    expect(deskMenu(false).find((m) => m.id === "away")!.line).toBe("Bring it back in Settings › Lens Buddy.");
    expect(deskMenu(false).map((m) => m.id)).toEqual(["studio", "peek", "size", "film", "hour", "away"]);
    // The ones that turn something on or off say what a press does.
    expect([false, true].map((filmed) => deskMenu(filmed)[3].label)).toEqual(["Show in recordings", "Leave out of recordings"]);
    expect([false, true].map((peeks) => deskMenu(false, peeks)[1].label)).toEqual(["Peek over the Dock", "Stand in the open"]);
    for (const place of ["src/settings/pages/BuddyPage.tsx", "src/buddy/studio/MoreTab.tsx"]) expect(read(place)).toContain("DESK_COPY");
    expect(DESK_COPY.out).toBe("Stand on my desktop");
  });
});
