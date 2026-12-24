// How Lens Buddy is drawn on this PC: what the graphics card is called, whether there is one at all, how
// long it takes over a picture, how finely it is asked to draw because of that, and the line that says so.
import { afterEach, describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { BuddyEngine } from "../buddy/engine";
import { CardClock, SHARPNESS, SMOOTH_MS, TIMED, isStandIn, nextSharpness, tidyCard, typical } from "../buddy/render/card";
import { drawing, drawingLog, type Drawing } from "../buddy/render/drawing";
import { drawnLine } from "../buddy/studio/model";

const D: Drawing = { card: "NVIDIA GeForce RTX 3070", byProcessor: false, ms: 0.84, fps: 59.7, width: 1240, height: 1310, sharp: 1, readyMs: 1840, roundMs: 2310 };

describe("the graphics card", () => {
  test("goes by the name on its box", () => {
    const names: [string, string][] = [
      ["ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 (0x00002484) Direct3D11 vs_5_0 ps_5_0, D3D11)", "NVIDIA GeForce RTX 3070"],
      ["ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)", "Intel UHD Graphics 620"],
      ["ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6) Direct3D11 vs_5_0 ps_5_0, D3D11)", "Intel Iris Xe Graphics"],
      ["ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)", "AMD Radeon Graphics"],
      ["ANGLE (AMD, AMD Radeon RX 7900 XTX (0x0000744C) Direct3D11 vs_5_0 ps_5_0, D3D11-32.0.12033.1030)", "AMD Radeon RX 7900 XTX"],
      ["ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) X1-85 GPU (0x36334330) Direct3D11 vs_5_0 ps_5_0, D3D11)", "Qualcomm Adreno X1-85 GPU"],
      ["ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)", "ANGLE Metal Renderer: Apple M2"],
      ["NVIDIA GeForce GTX 1060/PCIe/SSE2", "NVIDIA GeForce GTX 1060/PCIe/SSE2"],
      ["", ""],
    ];
    for (const [says, box] of names) expect(tidyCard(says)).toBe(box);
    expect(tidyCard("x".repeat(400)).length).toBeLessThanOrEqual(60);
  });

  test("a program that stands in for one is known by its name, and a real one never is", () => {
    for (const name of [
      "ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11)",
      "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
      "llvmpipe (LLVM 15.0.7, 256 bits)",
    ]) expect(isStandIn(name)).toBe(true);
    for (const name of ["ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 (0x00002484) Direct3D11 vs_5_0 ps_5_0, D3D11)", "Intel(R) HD Graphics", ""]) expect(isStandIn(name)).toBe(false);
  });
});

/** A graphics card that answers `late` pictures afterwards. */
const slowCard = ({ timer = true, late = 3, took = 2e6 } = {}) => {
  const asked: { at: number; done: boolean }[] = [];
  let now = 0, open = 0, disjoint = false, alive = 0;
  const ext = { TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 };
  const gl = {
    QUERY_RESULT_AVAILABLE: 3, QUERY_RESULT: 4,
    getExtension: () => (timer ? ext : null),
    createQuery: () => (alive++, { at: now, done: false }),
    deleteQuery: () => void alive--,
    beginQuery: (_: number, q: { at: number; done: boolean }) => (open++, asked.push(q)),
    endQuery: () => void open--,
    getQueryParameter: (q: { at: number }, what: number) => (what === 3 ? now - q.at >= late : took),
    getParameter: () => {
      const was = disjoint;
      disjoint = false;
      return was;
    },
  };
  return { gl: gl as unknown as WebGL2RenderingContext, asked, next: () => void now++, come: () => void (disjoint = true), open: () => open, alive: () => alive };
};

describe("how long a picture takes", () => {
  test("one in a few is timed, never two at once, and nothing waits for the answer", () => {
    const card = slowCard(), clock = new CardClock(card.gl);
    const got: number[] = [];
    for (let i = 0; i < 60; i++) {
      clock.begin();
      expect(card.open()).toBeLessThanOrEqual(1);
      clock.end();
      expect(card.open()).toBe(0);
      got.push(...clock.answers());
      card.next();
    }
    expect(card.asked.length).toBe(10);
    expect(got).toEqual(Array(got.length).fill(2));
    expect(got.length).toBeGreaterThanOrEqual(9);
  });

  test("a card that never answers is asked a few times and then left alone", () => {
    const card = slowCard({ late: Infinity }), clock = new CardClock(card.gl);
    for (let i = 0; i < 600; i++) {
      clock.begin();
      clock.end();
      expect(clock.answers()).toEqual([]);
    }
    expect(card.asked.length).toBe(4);
    clock.forget();
    expect(card.alive()).toBe(0);
  });

  test("where it can't be asked, nothing is", () => {
    const card = slowCard({ timer: false }), clock = new CardClock(card.gl);
    for (let i = 0; i < 20; i++) {
      clock.begin();
      clock.end();
      expect(clock.answers()).toEqual([]);
    }
    expect(card.asked).toEqual([]);
  });

  test("an answer from while something came between says nothing, nor do those behind it", () => {
    const card = slowCard({ late: 8 }), clock = new CardClock(card.gl);
    for (let i = 0; i < 8; i++) {
      clock.begin();
      clock.end();
      card.next();
    }
    card.come();
    expect(clock.answers()).toEqual([]);
    expect(card.alive()).toBe(0);
    // And it carries on afterwards.
    const got: number[] = [];
    for (let i = 0; i < 40; i++) {
      clock.begin();
      clock.end();
      card.next();
      got.push(...clock.answers());
    }
    expect(got.length).toBeGreaterThan(3);
  });

  test("what counts is a picture nothing got in the way of", () => {
    expect(typical([3, 3.1, 3.2, 40, 3, 3, 60, 3, 3, 3.3, 3, 9, 3, 3])).toBe(3);
    expect(TIMED).toBeGreaterThan(8);
  });
});

describe("how finely it is drawn", () => {
  const FULL = SHARPNESS.length - 1;
  /** Runs a card that takes `ms(sharp, round)` over a picture until it has settled, and says where it went. */
  const run = (ms: (sharp: number, round: number) => number, everyMs = SMOOTH_MS, rounds = 40, from = FULL): number[] => {
    let at = from, before: number | null = null;
    const been = [at];
    for (let i = 0; i < rounds; i++) {
      const took = ms(SHARPNESS[at], i), next = nextSharpness(at, took, before, everyMs);
      before = next === at ? took : null;
      if (next !== at) been.push((at = next));
    }
    return been;
  };

  test("a card that keeps up is never asked for less", () => {
    for (const ms of [0.4, 2, 5, 9, 14]) expect(run((s) => ms * s * s)).toEqual([FULL]);
  });

  test("a slow one goes straight to what it can do, and stays there", () => {
    for (let full = 15; full < 90; full += 0.5) {
      const been = run((s) => full * s * s);
      expect(been.length).toBe(2);
      const now = full * SHARPNESS[been[1]] ** 2;
      if (been[1] > 0) expect(now).toBeLessThanOrEqual(SMOOTH_MS * 0.62);
      // No coarser than it has to be.
      expect(full * SHARPNESS[been[1] + 1] ** 2).toBeGreaterThan(SMOOTH_MS * 0.62);
    }
  });

  test("a part of the work that is the same at any size doesn't have it going back and forth", () => {
    for (const fixed of [1, 3, 6, 10]) {
      for (let full = 8; full < 60; full += 1) {
        const been = run((s) => fixed + full * s * s);
        const ups = been.filter((at, i) => i > 0 && at > been[i - 1]).length;
        expect([fixed, full, ups]).toEqual([fixed, full, 0]);
      }
    }
  });

  test("a fast card that was asleep to save power is not taken for a slow one", () => {
    expect(run((s, i) => (i === 0 ? 26 : 1.2) * s * s)).toEqual([FULL]);
    // Nor is one that is held up now and then by something else.
    expect(run((s, i) => (i % 2 ? 26 : 4) * s * s)).toEqual([FULL]);
  });

  test("once there is time again it comes back, a step at a time", () => {
    expect(run((s) => 2 * s * s, SMOOTH_MS, 40, 0)).toEqual([0, 1, 2, 3, 4]);
  });

  test("where fewer pictures are asked for, each may take longer", () => {
    expect(run((s) => 24 * s * s, 1000 / 30)).toEqual([FULL]);
    expect(run((s) => 24 * s * s).length).toBe(2);
    // Up to a point: the rest of the screen waits while a card is busy.
    expect(run((s) => 34 * s * s, 1000 / 12).length).toBe(2);
    // A screen with 240 a second gets fewer from it, not coarser ones.
    expect(run((s) => 12 * s * s, 1000 / 240)).toEqual([FULL]);
    // Before anyone has said how much time there is, it is a sixtieth.
    expect(run((s) => 12 * s * s, 0)).toEqual([FULL]);
  });
});

describe("resting", () => {
  const stand = (): BuddyEngine => {
    const e = new BuddyEngine();
    e.settle();
    for (let i = 0; i < 4; i++) e.step(1 / 60);
    return e;
  };

  test("it only breathes: fewer pictures are enough", () => {
    expect(stand().resting).toBe(true);
  });

  test("anything that goes on wants every picture the screen can show", () => {
    const going: Record<string, (e: BuddyEngine) => void> = {
      "a move": (e) => e.perform("dance"),
      "a coin in the air": (e) => void e.holdUp("heads"),
      "a hand on its head": (e) => e.pet(0),
      "looking at something": (e) => e.attend({ x: 0.4, y: 0.1 }, "pointer"),
      "a talk": (e) => e.setTalk("speaking"),
    };
    for (const [what, go] of Object.entries(going)) {
      const e = stand();
      go(e);
      e.step(1 / 60);
      expect([what, e.resting]).toEqual([what, false]);
    }
  });

  test("a blink is part of resting", () => {
    const e = stand();
    e.perform("blink");
    e.step(1 / 60);
    expect(e.resting).toBe(true);
  });
});

describe("saying so", () => {
  afterEach(() => drawing.tell(null));

  test("the line in the studio's settings", () => {
    expect(drawnLine(D)).toBe("Drawn by NVIDIA GeForce RTX 3070 in 0.8 ms, about 60 times a second.");
    expect(drawnLine({ ...D, fps: 143.2 })).toBe("Drawn by NVIDIA GeForce RTX 3070 in 0.8 ms, about 145 times a second.");
    expect(drawnLine({ ...D, card: "", ms: null })).toBe("Drawn by your graphics card, about 60 times a second.");
    expect(drawnLine({ ...D, card: "Intel UHD Graphics 620", ms: 10.4, sharp: 0.7 })).toBe("Drawn by Intel UHD Graphics 620 in 10 ms, about 60 times a second. A little less fine than your screen, so it keeps up.");
    expect(drawnLine({ ...D, card: "", byProcessor: true, ms: 12.1, fps: 11.6 })).toBe("Drawn by your processor in 12 ms, 12 times a second.");
  });

  test("the line in the log says what somebody else needs to know, and nothing about the person", () => {
    expect(drawingLog("the studio", D)).toBe("Lens Buddy, the studio: drawn by NVIDIA GeForce RTX 3070 in 0.8 ms, 60 a second, 1240 x 1310, sharpness 1. Shaders ready after 1.8 s, the round body 2.3 s later.");
    expect(drawingLog("the desktop", { ...D, card: "", byProcessor: true, ms: null, readyMs: 0, roundMs: 0 })).toBe("Lens Buddy, the desktop: drawn by the processor, 60 a second, 1240 x 1310, sharpness 1.");
  });

  test("it is told to whoever asked, until they let go", () => {
    let heard = 0;
    const stop = drawing.subscribe(() => heard++);
    drawing.tell(D);
    expect(drawing.now()).toBe(D);
    stop();
    drawing.tell(null);
    expect([heard, drawing.now()]).toEqual([1, null]);
  });

  test("nothing is said before it has been drawn for a second", () => {
    expect(renderToStaticMarkup(<p>{drawing.now() ? drawnLine(drawing.now()!) : ""}</p>)).toBe("<p></p>");
  });
});
