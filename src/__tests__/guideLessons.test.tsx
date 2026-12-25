// The Guide's lessons: every thing a step waits for is something Lens says, and what a ring and a
// tour show while someone is taken through one.
import { describe, expect, mock, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const heard = new Map<string, Set<(e: { payload: unknown }) => void>>();
const fire = (name: string, payload: unknown) => [...(heard.get(name) ?? [])].forEach((fn) => fn({ payload }));
mock.module("@tauri-apps/api/event", () => ({
  listen: async (name: string, fn: (e: { payload: unknown }) => void) => {
    if (!heard.has(name)) heard.set(name, new Set());
    heard.get(name)!.add(fn);
    return () => void heard.get(name)!.delete(fn);
  },
  emit: async () => undefined,
  emitTo: async () => undefined,
}));

const { LESSON_EVENTS, followLesson } = await import("../guide/lessonEvents");
const { GUIDE_EVENTS } = await import("../guide/coach");
const { GUIDE_INDEX } = await import("../guide/indexData");
const { TourDots, TourKeys } = await import("../guide/TourKeys");
const settle = () => new Promise<void>((r) => setTimeout(r, 0));

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? (f === "__tests__" ? [] : files(p)) : /\.tsx?$/.test(f) && !/indexData/.test(f) ? [p] : [];
  });

describe("what a step waits for", () => {
  test("every event in a lesson is one that somebody says", () => {
    const asked = GUIDE_INDEX.lessons.flatMap((l) => l.steps.flatMap((s) => [...(s.check ?? "").matchAll(/event:([a-z-]+)/g)].map((m) => m[1])));
    expect(asked.length).toBeGreaterThan(3);
    for (const name of asked) expect(LESSON_EVENTS as readonly string[]).toContain(name);
    const source = files("src").map((p) => readFileSync(p, "utf8")).join("\n");
    for (const name of LESSON_EVENTS) {
      const says = source.includes(`guideEvent("${name}")`) || source.includes(`emit("lens://guide/event", "${name}")`) || source.includes(`add("${name}")`);
      expect([name, says]).toEqual([name, true]);
    }
  });

  test("the search box and Lens Voice are heard as they are", async () => {
    const said: string[] = [];
    const stop = followLesson((name) => void said.push(name));
    fire("lens://dock-search-open", false);
    fire("lens://dock-search-open", true);
    fire("lens://topbar-search-open", true);
    fire("lens://voice/result", { status: "failed" });
    fire("lens://voice/result", { status: "done" });
    fire("lens://voice/apply", { action: "help", args: {} });
    fire("lens://voice/apply", { action: "ask", args: { text: "how do I" } });
    fire(GUIDE_EVENTS.event, "phone-paired");
    expect(said).toEqual(["palette-opened", "palette-opened", "voice-intent", "voice-ask", "phone-paired"]);
    stop();
    await settle();
    expect([...heard.values()].every((s) => s.size === 0)).toBe(true);
  });
});

describe("the keys of a step", () => {
  const keys = (at: number, of = 3) => [...renderToStaticMarkup(<TourKeys at={at} of={of} out="Skip tour" onOut={() => {}} onBack={() => {}} onNext={() => {}} />).matchAll(/<button[^>]*>([^<]+)</g)].map((m) => m[1]);

  test("Skip, Back and Next, and Done on the last one", () => {
    expect(keys(0)).toEqual(["Skip tour", "Next"]);
    expect(keys(1)).toEqual(["Skip tour", "Back", "Next"]);
    expect(keys(2)).toEqual(["Skip tour", "Back", "Done"]);
  });

  test("how far it is, in dashes for the eye and in words for a screen reader", () => {
    const html = renderToStaticMarkup(<TourDots at={1} of={3} />);
    expect(html).toContain('aria-label="Step 2 of 3"');
    expect([...html.matchAll(/<span class="([a-z]*)"/g)].map((m) => m[1])).toEqual(["done", "on", ""]);
  });

  test("a tour and a ring show the same ones, and a window with no room for words shows only the ring", () => {
    const coach = readFileSync("src/guide/CoachMarkLayer.tsx", "utf8");
    const tour = readFileSync("src/guide/TourLayer.tsx", "utf8");
    for (const file of [coach, tour]) {
      expect(file).toContain("<TourDots");
      expect(file).toContain("<TourKeys");
    }
    expect(coach).toContain("{low ? null : (");
    // Placed by their real height: a step's words and keys are taller than a plain one's.
    expect(coach).toContain("placeCard(ring, vw, vh, tipH, TIP_W)");
    // Taken away in every window at once.
    expect(readFileSync("src/guide/coach.ts", "utf8")).toContain("export const unmark = (): Promise<void> => mark(null);");
  });
});
