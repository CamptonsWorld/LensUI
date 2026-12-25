// Backdrop Lab's courtesy rules (Fable pass, chunk D2): a renderer gives its GPU context back when
// it is let go, and the live wallpaper asks and copies nothing while it isn't moving.
import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";

const invoked: string[] = [];
mock.module("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string) => {
    invoked.push(cmd);
    return null;
  },
  convertFileSrc: (p: string) => p, transformCallback: () => 0, SERIALIZE_TO_IPC_FN: "__TAURI_TO_IPC_KEY__",
  Channel: class {}, Resource: class {}, PluginListener: class {}, addPluginListener: async () => ({}), isTauri: () => false,
}));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => {}, emit: async () => {}, emitTo: async () => {} }));

import { BackdropRenderer } from "../studio/backdrop/engine/renderer";
import { presetById, defaultWorld, keepWorld, readWorld, HERO_PRESET_ID } from "../studio/backdrop/engine";

/** A WebGL2 context that accepts every call and counts them. */
function fakeGL() {
  const calls: Record<string, number> = {};
  let lost = false;
  const loseContext = () => {
    calls.loseContext = (calls.loseContext ?? 0) + 1;
    lost = true;
  };
  const gl = new Proxy(
    {},
    {
      get(_t, name: string) {
        if (name === "isContextLost") return () => lost;
        if (name === "getExtension") return (ext: string) => (ext === "WEBGL_lose_context" ? { loseContext } : null);
        if (name === "getProgramParameter") return () => true;
        if (/^[A-Z0-9_]+$/.test(name)) return 1;
        return (..._args: unknown[]) => {
          calls[name] = (calls[name] ?? 0) + 1;
          return {};
        };
      },
    }
  );
  return { gl, calls, lost: () => lost };
}

function fakeCanvas(gl: unknown, extra: Record<string, unknown> = {}) {
  return {
    width: 64,
    height: 36,
    isConnected: false,
    getContext: (kind: string) => (kind === "webgl2" ? gl : null),
    addEventListener() {},
    removeEventListener() {},
    ...extra,
  } as unknown as HTMLCanvasElement;
}

const hero = presetById(HERO_PRESET_ID)!.state;

describe("Backdrop renderer: the GPU context is given back", () => {
  test("dispose frees what it made and loses the context, once", () => {
    const f = fakeGL();
    const r = new BackdropRenderer(fakeCanvas(f.gl));
    r.replace(hero);
    r.render(1);
    r.dispose();
    expect(f.calls.loseContext).toBe(1);
    expect(f.calls.deleteVertexArray).toBe(1);
    // Every shader that was compiled is deleted with its program (they used to be left attached).
    expect(f.calls.deleteShader).toBe(f.calls.createShader);
    expect(f.calls.deleteProgram).toBe(f.calls.createProgram);
    r.dispose();
    r.release();
    expect(f.calls.loseContext).toBe(1);
    expect(r.render(2)).toBe(false);
  });

  test("a world gives back everything it made too", () => {
    keepWorld(readWorld(Uint8Array.from(readFileSync(new URL("../../public/worlds/lighthouse.lensworld", import.meta.url))).buffer));
    const f = fakeGL();
    const r = new BackdropRenderer(fakeCanvas(f.gl));
    r.replace({ ...hero, world: defaultWorld("lighthouse") });
    expect(r.render(1)).toBe(true);
    // Larger, then without the world again: nothing of the old size is left behind.
    r.replace({ ...hero, world: { ...defaultWorld("lighthouse"), pixels: "small" } });
    r.render(2);
    r.replace(hero);
    r.render(3);
    r.dispose();
    for (const thing of ["Texture", "Framebuffer", "Renderbuffer", "Buffer", "VertexArray", "Shader", "Program"]) {
      expect([thing, f.calls[`delete${thing}`] ?? 0]).toEqual([thing, f.calls[`create${thing}`] ?? 0]);
    }
  });

  test("keepContext leaves the canvas usable until release()", () => {
    const f = fakeGL();
    const r = new BackdropRenderer(fakeCanvas(f.gl));
    r.release(); // not let go yet: nothing happens
    r.dispose({ keepContext: true });
    expect(f.calls.loseContext).toBeUndefined();
    expect(f.lost()).toBe(false);
    r.release();
    expect(f.calls.loseContext).toBe(1);
  });

  test("the Lab's canvases: released once the canvas left the page, kept while it is still there", async () => {
    const { retire } = await import("../studio/backdrop/ui/LiveCanvas");
    const gone = fakeGL();
    const here = fakeGL();
    const later: (() => void)[] = [];
    retire(new BackdropRenderer(fakeCanvas(gone.gl, { isConnected: false })), (fn) => later.push(fn));
    retire(new BackdropRenderer(fakeCanvas(here.gl, { isConnected: true })), (fn) => later.push(fn));
    retire(null, (fn) => later.push(fn));
    expect(later.length).toBe(2);
    expect(gone.calls.loseContext).toBeUndefined();
    later.forEach((fn) => fn());
    expect(gone.calls.loseContext).toBe(1);
    expect(here.calls.loseContext).toBeUndefined();
  });

  test("closing the Lab lets the compare canvas go too", async () => {
    const src = await Bun.file(new URL("../studio/backdrop/ui/LiveCanvas.tsx", import.meta.url)).text();
    const unmount = src.slice(src.indexOf("// Renderers live as long as the canvas."), src.indexOf("}, [compare]);"));
    expect(unmount).toContain("retire(rA.current)");
    expect(unmount.split("retire(rB.current)").length).toBeGreaterThanOrEqual(3);
    expect(src).not.toMatch(/r[AB]\.current\?\.dispose\(\)/);
  });
});

describe("Backdrop wallpaper: nothing is asked or copied while it isn't moving", () => {
  const g = globalThis as Record<string, unknown>;
  const saved = { window: g.window, document: g.document };
  const polls: (() => void)[] = [];
  let keepDraws = 0;
  const realNow = performance.now.bind(performance);
  let clock = 10_000;

  beforeAll(() => {
    g.window = { setInterval: (fn: () => void) => (polls.push(fn), 1), clearInterval() {}, devicePixelRatio: 1 };
    g.document = {
      documentElement: { dataset: {} },
      createElement: () => ({
        width: 0,
        height: 0,
        style: {},
        isConnected: false,
        setAttribute() {},
        remove() {},
        getContext: () => ({ drawImage: () => void keepDraws++ }),
      }),
    };
    performance.now = () => clock;
  });
  afterAll(() => {
    g.window = saved.window;
    g.document = saved.document;
    performance.now = realNow;
  });

  test("the system poll waits for a moving wallpaper; the kept frame is copied once every few seconds", async () => {
    const { backdropScene, KEEP_EVERY_MS } = await import("../studio/backdrop/scene");
    const f = fakeGL();
    const canvas = fakeCanvas(f.gl, { parentElement: { append() {} }, style: {} });
    const instance = backdropScene.create({
      canvas,
      width: 640,
      height: 360,
      dpr: 1,
      palette: { base: { r: 9, g: 9, b: 11 }, accent: { r: 250, g: 250, b: 250 }, dark: true } as never,
      options: { warmWhenBusy: true, focusCalm: true },
      seed: 1,
      preview: false,
    });
    expect(polls.length).toBe(1);
    const input = { x: 0, y: 0, inside: false, buttons: 0, alt: false, events: [] };

    // Never stepped (a still frame, or paused from the start): the poll asks nothing.
    invoked.length = 0;
    polls[0]();
    expect(invoked).toEqual([]);

    // Moving: one second of frames at 30 fps copies the kept frame once, not thirty times.
    for (let i = 0; i < 30; i++) {
      clock += 33;
      instance.step(1 / 30, input);
      instance.render();
    }
    expect(keepDraws).toBe(1);
    polls[0]();
    expect(invoked.sort()).toEqual(["get_dnd_status_cmd", "get_telemetry_cmd"]);

    // Still moving a few seconds on: one more copy.
    clock += KEEP_EVERY_MS;
    instance.step(1 / 30, input);
    instance.render();
    expect(keepDraws).toBe(2);

    // Paused or covered (no step for a while): quiet again.
    invoked.length = 0;
    clock += 5000;
    polls[0]();
    expect(invoked).toEqual([]);

    instance.dispose();
    expect(f.calls.loseContext).toBe(1);
  });
});
