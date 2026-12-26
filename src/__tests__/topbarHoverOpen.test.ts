// Top Bar hover-to-open (src/topbar/hoverOpen.ts, DESIGN.md §5.0.3): Volume and the gear open
// their flyout when the pointer rests on them, never when it passes over.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHoverIntent, HOVER_OPEN_MS, HOVER_POLL_MS, type HoverPhase, type Timers } from "../topbar/hoverOpen";

function fakeTimers() {
  let t = 0;
  let next: { at: number; fn: () => void } | null = null;
  const timers: Timers = {
    set: (fn, ms) => (next = { at: t + ms, fn }),
    clear: () => (next = null),
    now: () => t,
  };
  const advance = (ms: number) => {
    const end = t + ms;
    while (next && next.at <= end) {
      const n = next;
      next = null;
      t = n.at;
      n.fn();
    }
    t = end;
  };
  return { timers, advance };
}

function setup() {
  const phases: HoverPhase[] = [];
  const { timers, advance } = fakeTimers();
  const intent = createHoverIntent((p) => phases.push(p), timers);
  return { phases, intent, advance };
}

describe("Top Bar hover-to-open", () => {
  test("resting on the button opens after the delay, once", () => {
    const { phases, intent, advance } = setup();
    intent.enter(100, 10);
    intent.move(103, 11);
    advance(HOVER_OPEN_MS - HOVER_POLL_MS);
    expect(phases).toEqual(["over"]);
    advance(HOVER_POLL_MS * 3);
    expect(phases).toEqual(["over", "open"]);
    advance(2000);
    expect(phases).toEqual(["over", "open"]);
  });

  test("passing over the button never opens it", () => {
    const { phases, intent, advance } = setup();
    intent.enter(100, 10);
    advance(150);
    intent.leave();
    advance(2000);
    expect(phases).toEqual(["over", "leave"]);
  });

  test("a button that comes to a still pointer opens nothing until the pointer moves on it", () => {
    // Lens starting, or a hidden bar sliding in under a pointer waiting at the top edge.
    const { phases, intent, advance } = setup();
    intent.enter(100, 10);
    intent.move(100, 10); // the browser sends one of these when the page moves under the pointer
    intent.move(101, 10);
    advance(5000);
    expect(phases).toEqual(["over"]);
    intent.move(104, 10);
    advance(HOVER_POLL_MS * 2);
    expect(phases).toEqual(["over", "open"]);
  });

  test("a pointer still moving across the button doesn't open it", () => {
    const { phases, intent, advance } = setup();
    intent.enter(100, 10);
    for (let i = 1; i <= 10; i++) {
      intent.move(100 + i * 10, 10);
      advance(HOVER_POLL_MS);
    }
    expect(phases).toEqual(["over"]);
    advance(HOVER_POLL_MS * 2);
    expect(phases).toEqual(["over", "open"]);
  });

  test("a press cancels the pending open (the click does its own thing)", () => {
    const { phases, intent, advance } = setup();
    intent.enter(100, 10);
    advance(200);
    intent.press();
    advance(2000);
    expect(phases).toEqual(["over"]);
  });

  test("the Top Bar wires Volume and the gear, and Quick settings pins on a press", () => {
    const bar = readFileSync(join(import.meta.dir, "../surfaces/TopBarSurface.tsx"), "utf8");
    expect(bar).toContain('hoverOpenHandlers("audio", "audio")');
    expect(bar).toContain('hoverOpenHandlers("quick", "quick")');
    expect(bar).toContain("{...volumeHover.props}");
    expect(bar).toContain("{...quickHover.props}");
    const qs = readFileSync(join(import.meta.dir, "../surfaces/QuickSettingsSurface.tsx"), "utf8");
    expect(qs).toContain('invoke("qs_hover_cmd", { phase: "pin" })');
    const core = readFileSync(join(import.meta.dir, "../../src-tauri/src/lib.rs"), "utf8");
    expect(core).toContain("commands::surfaces::qs_hover_cmd");
  });
});
