// The bar that is up while Lens watches what somebody does, and asks whether to keep it (docs/plans/buddy-watches-you.md).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { WatchBar } from "../presence/WatchBar";
import { barWords, BEGINS, isOver, NOTHING_YET, watchBar, type WatchBarEvent, type WatchBarState } from "../presence/watching";
import type { WatchHow, WatchNews } from "../types/generated";

const STEPS = ["go to Notepad", 'click "Format"', 'click "Word Wrap"'];
const news = (how: WatchHow, over: Partial<WatchNews> = {}): WatchNews => ({ id: 1, how, name: null, named: false, steps: STEPS, line: "", said: false, ...over });
const told = (how: WatchHow, over: Partial<WatchNews> = {}): WatchBarEvent => ({ type: "news", news: news(how, over) });
const after = (...events: WatchBarEvent[]): WatchBarState => events.reduce(watchBar, NOTHING_YET);
const words = (...events: WatchBarEvent[]) => barWords(after(...events));
const keys = (...events: WatchBarEvent[]) => words(...events)?.keys.map((k) => k.label);
const named = { name: "Weekly report", named: true };

describe("while Lens watches", () => {
  test("says how many steps it has, and what it noted last", () => {
    expect(words(told("on", { steps: [] }))).toMatchObject({ title: "Lens is watching", line: BEGINS, tells: false });
    expect(words(told("on", { steps: [] }))?.count).toBeUndefined();
    expect(words(told("noted", { steps: [STEPS[0]], line: "Went to Notepad" }))).toMatchObject({ count: "1 step", line: "Went to Notepad", tells: false });
    expect(words(told("noted", { line: 'Clicked "Word Wrap"' }))).toMatchObject({ count: "3 steps", line: 'Clicked "Word Wrap"' });
  });

  test("something that can't be noted isn't to be missed", () => {
    expect(words(told("not", { line: "I left the password out. You type it each time." }))).toMatchObject({ title: "Lens is watching", count: "3 steps", tells: true });
  });

  test("the last step can go once there is one", () => {
    expect(keys(told("on", { steps: [] }))).toEqual(["Cancel", "Done"]);
    expect(keys(told("noted"))).toEqual(["Not that one", "Cancel", "Done"]);
    expect(words(told("noted"))?.keys.filter((k) => k.main).map((k) => k.id)).toEqual(["done"]);
  });
});

describe("once it is over", () => {
  test("asks whether to keep it, with the steps to read", () => {
    expect(words(told("done", named))).toMatchObject({ title: `That's 3 steps. Keep them as "Weekly report"?`, line: 'Go to Notepad, click "Format", click "Word Wrap".', tells: false });
    expect(words(told("done"))?.title).toBe("That's 3 steps. Keep them?");
    expect(words(told("done", { ...named, steps: [STEPS[0]] }))).toMatchObject({ title: `That's one step. Keep it as "Weekly report"?`, line: "Go to Notepad." });
    expect(keys(told("done"))).toEqual(["Forget it", "Do it now", "Keep it"]);
  });

  test("says why it ended when they didn't end it", () => {
    expect(words(told("ended", { line: "The PC was locked, so I stopped watching." }))).toMatchObject({ line: "The PC was locked, so I stopped watching.", tells: true });
  });

  test("a step less is said, and is nothing to worry about", () => {
    expect(words(told("done"), told("changed", { steps: STEPS.slice(0, 2), line: 'Left out: click "Word Wrap"' }))).toMatchObject({ title: "That's 2 steps. Keep them?", line: 'Left out: click "Word Wrap"', tells: false });
  });

  test("with nothing noted there is nothing to ask", () => {
    expect(words(told("done", { steps: [] }))).toMatchObject({ title: "Nothing to keep", line: "There was nothing I could note, so there's nothing to keep.", keys: [] });
    expect(words(told("ended", { steps: [], line: "Nothing happened for five minutes, so I stopped watching." }))?.line).toContain("five minutes");
  });

  test("a name that is taken: they choose, and the safe one is the main one", () => {
    const taken: WatchBarEvent = { type: "answer", answer: { came: "taken", text: "…", learned: news("done", named) } };
    expect(words(told("done", named), taken)).toMatchObject({ title: 'You have a routine called "Weekly report"', line: "Replace it with this one, or keep both?" });
    expect(keys(told("done", named), taken)).toEqual(["Forget it", "Replace it", "Keep both"]);
    expect(words(told("done", named), taken)?.keys.find((k) => k.main)?.id).toBe("both");
    expect(words(told("done", named), taken, told("kept", { name: "Weekly report 2" }))).toMatchObject({ title: 'Kept as "Weekly report 2"', line: `Say "run Weekly report 2" and I'll do it again.` });
  });

  test("kept: how to have it done, and where it is", () => {
    expect(words(told("kept", named))).toMatchObject({ title: 'Kept as "Weekly report"', keys: [{ id: "see", label: "See the steps" }] });
  });

  test("a long name leaves room for the rest of its sentence", () => {
    const name = "The report that goes to everybody on Monday mornings";
    const w = words(told("done", { name }))!;
    expect(w.title).toBe(`That's 3 steps. Keep them as "The report that goes to everybo…"?`);
    expect(words(told("kept", { name }))?.line).toContain(`"run ${name}"`);
  });

  test("dropped, or asked by a Buddy on the desktop: it says nothing more", () => {
    expect(words(told("done"), told("dropped", { steps: [] }))).toBeNull();
    expect(words(told("done", { said: true }))).toBeNull();
    // While Lens watches the bar is there, whoever else is.
    expect(words(told("noted", { said: true }))).not.toBeNull();
    expect(words({ type: "news", news: null })).toBeNull();
  });

  test("a key that comes too late is told so", () => {
    expect(words(told("done"), { type: "answer", answer: null })).toMatchObject({ line: "There's nothing to keep any more.", tells: true });
    expect(words(told("done"), { type: "answer", answer: { came: "said", text: "There's nothing to keep any more.", learned: null } })?.line).toBe("There's nothing to keep any more.");
    // What it says otherwise comes as news.
    expect(words(told("done"), { type: "answer", answer: { came: "kept", text: "Kept.", learned: null } })?.title).toBe("That's 3 steps. Keep them?");
  });
});

describe("doing it once, before it is kept", () => {
  const does = (text: string): WatchBarEvent => ({ type: "does", text });

  test("says which step it is at, and can be stopped", () => {
    expect(words(told("done"), does("Running What you showed me.\n"))).toMatchObject({ title: "Doing it now", line: "Go to Notepad", keys: [{ id: "stop", label: "Stop" }] });
    expect(words(told("done"), does('Running X.\n✓ Notepad is in front.\n✓ Clicked "Format"\n'))?.line).toBe('Clicked "Format"');
    expect(words(told("done"), does(""), { type: "waits" })?.line).toBe("This step needs your OK.");
    expect(keys(told("done"), does(""), { type: "stopped" })).toEqual(["Forget it", "Do it now", "Keep it"]);
  });

  test("says how it went, and asks again", () => {
    const all = words(told("done", named), does(""), { type: "did", text: "✓ a\n✓ b\n✓ c\n" });
    expect(all).toMatchObject({ title: `Did all 3 steps. Keep them as "Weekly report"?`, line: 'Go to Notepad, click "Format", click "Word Wrap".', tells: false });
    expect(all?.keys.map((k) => k.label)).toEqual(["Forget it", "Do it again", "Keep it"]);
    expect(words(told("done", { steps: [STEPS[0]] }), { type: "did", text: "✓ a\n" })?.title).toBe("Did it. Keep it?");
  });

  test("a step that didn't work is told, with those that counted on it", () => {
    const miss = 'Nothing called "Format" is showing in Notepad right now.';
    expect(words(told("done", named), { type: "did", text: `✓ a\n✗ ${miss}\n` })).toMatchObject({ title: `Did 1 of 3 steps. Keep them as "Weekly report"?`, line: miss, tells: true });
  });

  test("why it couldn't be done at all", () => {
    expect(words(told("done"), does(""), { type: "failed", why: "Lens is paused." })).toMatchObject({ title: "That's 3 steps. Keep them?", line: "Lens is paused.", tells: true });
  });

  test("a step less, or something else that was watched: how it went before says nothing any more", () => {
    const did: WatchBarEvent = { type: "did", text: "✓ a\n✓ b\n✓ c\n" };
    expect(words(told("done"), did, told("changed", { steps: STEPS.slice(0, 2), line: "Left out: …" }))?.title).toBe("That's 2 steps. Keep them?");
    expect(words(told("done"), did, told("done", { id: 2 }))?.title).toBe("That's 3 steps. Keep them?");
  });
});

describe("the bar itself", () => {
  const html = (w: ReturnType<typeof words>) => renderToStaticMarkup(<WatchBar words={w} onKey={() => {}} />);

  test("the place for its words is there before they are, so a screen reader says them", () => {
    expect(html(null)).toContain('role="status"');
    expect(html(null)).toContain('data-empty=""');
    expect(html(null)).not.toContain("<button");
    expect(html(words(told("noted"))).match(/role="status"/g)).toHaveLength(1);
    expect(html(words(told("noted")))).not.toContain("data-empty");
  });

  test("its window is as wide as its words need", () => {
    // The gallery is where the line of `LINE` letters was seen to fit beside three keys.
    const rust = readFileSync("src-tauri/src/presence/watching.rs", "utf8");
    expect(rust).toContain("const SIZE: (f64, f64) = (700.0, 44.0);");
    expect(readFileSync("tools/parity/presence/entry.tsx", "utf8")).toContain('Number(p.get("w") || 700)');
  });

  test("the page agrees with Lens Core on when it is over", () => {
    const over = (["on", "noted", "not", "back", "done", "stopped", "ended", "dropped", "changed", "kept"] as WatchHow[]).map((how) => isOver(news(how)));
    expect(over).toEqual([false, false, false, false, true, true, true, true, true, true]);
  });
});
