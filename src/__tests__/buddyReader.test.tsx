// Lens Buddy with a screen reader and a keyboard: what is said about the talk and when, what everything
// is called, and the order it comes in. Each panel is drawn as the window draws it.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { shapeWords } from "../buddy/render/shape";
import { RotaryDial } from "../components/RotaryDial";
import { STUDIO_TABS, defaultSettings, writeSettings, type BuddySettings, type StudioTab } from "../buddy/store";
import { BuddyStudio } from "../buddy/studio/BuddyStudio";
import { Choices, tabWord } from "../buddy/studio/Choices";
import { ClipMaker } from "../buddy/studio/ClipMaker";
import { MoreTab } from "../buddy/studio/MoreTab";
import { ShareTab } from "../buddy/studio/ShareTab";
import { SpeechBubble } from "../buddy/studio/SpeechBubble";
import { SwitchRow } from "../buddy/studio/SwitchRow";
import { TalkNews } from "../buddy/studio/TalkNews";
import { LENS_STATES, REEL_KEY, TAB_COPY, TALK_KEY, newsOf } from "../buddy/studio/model";
import { moveForKey } from "../buddy/moves";
import { styleFor } from "../buddy/style";
import { INITIAL_TALK, bubbleOf, reduceTalk, type TalkEvent, type TalkState } from "../buddy/talk/machine";
import type { TalkPorts } from "../buddy/talk/ports";
import type { Talk } from "../buddy/talk/useTalk";
import { DEFAULT_RIG } from "../buddy/types";
import { Row, Toggle } from "../settings/ui/primitives";

const nothing = () => undefined;
const ports = {
  brains: ["lens", "claude-plan"], ask: async () => "", speak: async () => undefined, listen: () => ({ stop: nothing, drop: nothing }),
  voices: [{ id: "a", label: "Warm" }, { id: "b", label: "Bright" }], act: {}, walk: {}, wallpaper: async () => null,
} as unknown as TalkPorts;

const had = ["document", "window"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
let kept = "";
beforeAll(() => {
  Object.defineProperty(globalThis, "document", { value: { documentElement: { dataset: { scheme: "dark" } } }, configurable: true });
  Object.defineProperty(globalThis, "window", { value: { localStorage: { getItem: () => kept, setItem: nothing } }, configurable: true });
});
afterAll(() => {
  for (const [k, was] of had) {
    if (was) Object.defineProperty(globalThis, k, was);
    else Reflect.deleteProperty(globalThis, k);
  }
});
const studio = (over: Partial<BuddySettings> = {}): string => {
  kept = writeSettings({ ...defaultSettings(), ...over });
  return renderToStaticMarkup(<BuddyStudio ports={ports} still />);
};

/** The words of a piece of markup, as they are read. */
const words = (html: string): string =>
  html
    .replace(/<(svg|span)[^>]*aria-hidden="true"[^>]*>.*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
const attr = (tag: string, name: string): string | null => {
  const v = tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
  return v === undefined ? null : words(v);
};
const plain = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Every key in it: its tag, what it is called, and the words on it. */
const buttons = (html: string): { tag: string; name: string; seen: string }[] =>
  [...html.matchAll(/(<button[^>]*>)(.*?)<\/button>/g)].map(([, tag, inside]) => {
    const by = attr(tag, "aria-labelledby");
    const name = attr(tag, "aria-label") ?? (by ? words(html.match(new RegExp(`id="${by}"[^>]*>(.*?)</`))?.[1] ?? "") : words(inside));
    return { tag, name, seen: words(inside) };
  });

// ── The studio, panel by panel ─────────────────────────────────────────────────────────────────

describe("the studio, read out", () => {
  test.each([...STUDIO_TABS])("%s: one panel, named by the tab that is chosen", (tab: StudioTab) => {
    const html = studio({ tab });
    const rail = html.slice(html.indexOf('class="bst-choices bst-rail"'), html.indexOf('class="bst-panel"'));
    expect(rail).toContain('role="tablist"');
    expect(rail.match(/role="tab"/g)).toHaveLength(STUDIO_TABS.length);
    expect(rail.match(/aria-selected="true"/g)).toHaveLength(1);
    const panel = html.match(/<div class="bst-panel" role="tabpanel" id="([^"]+)" aria-labelledby="([^"]+)"/)!;
    const [chosen] = buttons(rail).filter((b) => b.tag.includes('aria-selected="true"'));
    expect(chosen.tag).toContain(`data-choice="${tab}"`);
    expect(attr(chosen.tag, "aria-controls")).toBe(panel[1]);
    expect(rail).toContain(`id="${panel[2]}">${TAB_COPY[tab].label}</span>`);
  });

  test.each([...STUDIO_TABS])("%s: everything has a name, and the name has the words on it in it", (tab: StudioTab) => {
    const html = studio({ tab });
    for (const b of buttons(html)) {
      expect(b.name).not.toBe("");
      expect([b.name, plain(b.name).includes(plain(b.seen))]).toEqual([b.name, true]);
    }
    // What names or describes something is there, and no id is used twice.
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [, by] of html.matchAll(/ aria-(?:labelledby|describedby|controls)="([^"]+)"/g)) expect([by, ids.includes(by)]).toEqual([by, true]);
    // A panel belongs to a tab, and a file picker is never a key of its own.
    expect(html.match(/role="tabpanel"/g)!.length).toBe(html.match(/role="tablist"/g)!.length);
    for (const [input] of html.matchAll(/<input[^>]*type="file"[^>]*>/g)) expect(input).toContain(" hidden");
  });

  test("the bubble comes right before the talk box, and the panel last", () => {
    const html = studio();
    const at = ['<header class="bst-head"', '<div class="bst-view"', '<main class="bst-stage"', '<div class="bst-talk"', '<aside class="bst-side"', '<p class="lens-sr-only" role="status"'].map((s) => html.indexOf(s));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at[0]).toBeGreaterThan(-1);
  });

  test("a key whose words change says it that way, and is not also pressed", () => {
    const studioFile = readFileSync("src/buddy/studio/BuddyStudio.tsx", "utf8");
    expect(studioFile).not.toContain("aria-pressed");
    expect(readFileSync("src/buddy/studio/TalkBox.tsx", "utf8")).not.toContain("aria-pressed");
    // The keys that stay down: what it shows while Lens works, and Copy me. Their words stay as they are.
    expect(readFileSync("src/buddy/studio/KeyPad.tsx", "utf8").match(/aria-pressed/g)).toHaveLength(1);
    expect(readFileSync("src/buddy/studio/MovesTab.tsx", "utf8").match(/pressed: [^,]*/g)).toEqual(["pressed: l.holds ? magic === l.id : undefined"]);
    expect(readFileSync("src/buddy/studio/CopyMe.tsx", "utf8").match(/aria-pressed=\{\w+\}/g)).toEqual(["aria-pressed={on}"]);
  });

  test("the popovers are dialogs with a name, not tabs with none", () => {
    const share = renderToStaticMarkup(<ShareTab settings={defaultSettings()} onSettings={nothing} />);
    const more = renderToStaticMarkup(
      <MoreTab name="Pip" level="passive" follow desk={null} onLevel={nothing} onFollow={nothing} rig={{ ...DEFAULT_RIG }} onRig={nothing} onLook={nothing} mic="off" micAllowed onMic={nothing} />,
    );
    const clip = renderToStaticMarkup(<ClipMaker name="Pip" style={styleFor("ray")} temper="calm" onBack={nothing} />);
    for (const html of [share, more, clip]) expect(html).not.toContain("tabpanel");
    expect(clip).not.toContain("<header");
  });
});

describe("the Lens Buddy page in Settings", () => {
  test("every part of it can be searched for", () => {
    const page = readFileSync("src/settings/pages/BuddyPage.tsx", "utf8");
    const parts = [...page.matchAll(/<Section id="(\w+)"/g)].map((m) => m[1]);
    const listed = readFileSync("src/settings/registry.ts", "utf8").match(/id: "buddy",\n[\s\S]*?sections: \[([\s\S]*?)\n    \]/)![1];
    for (const part of parts) expect(listed).toContain(`{ id: "${part}", label: `);
  });
});

// ── The keys that choose ───────────────────────────────────────────────────────────────────────

describe("one of several", () => {
  const three = [{ id: "a" }, { id: "b" }, { id: "c" }] as const;
  const stops = (html: string) => buttons(html).filter((b) => b.tag.includes('tabindex="0"')).map((b) => attr(b.tag, "data-choice"));

  test("Tab lands on what is chosen, or on what was", () => {
    const keys = (value: "" | "a" | "b" | "c", rest?: "a" | "b" | "c") => renderToStaticMarkup(<Choices label="Which" value={value} rest={rest} options={three} onChange={nothing} render={(o) => o.id} />);
    expect(stops(keys("b"))).toEqual(["b"]);
    expect(stops(keys(""))).toEqual(["a"]);
    expect(stops(keys("", "c"))).toEqual(["c"]);
    expect(stops(keys("a", "c"))).toEqual(["a"]);
  });

  test("tabs for a panel, a radio group for a choice", () => {
    const tabs = renderToStaticMarkup(<Choices label="Which" panel="p" value="b" options={three} onChange={nothing} render={(o) => <i id={tabWord("p", o.id)}>{o.id}</i>} />);
    expect(tabs).toMatch(/role="tab" aria-selected="true" aria-controls="p"[^>]*data-choice="b"/);
    expect(tabs.match(/aria-controls/g)).toHaveLength(1);
    expect(tabs).not.toContain("aria-checked");
    const radios = renderToStaticMarkup(<Choices label="Which" value="b" options={three} onChange={nothing} render={(o) => o.id} />);
    expect(radios).toMatch(/role="radio" aria-checked="true"[^>]*data-choice="b"/);
  });

  test("the arrow keys take the focus along, here and in Lens's own switch of a few", () => {
    for (const file of ["src/buddy/studio/Choices.tsx", "src/ui/Segmented.tsx"]) expect(readFileSync(file, "utf8")).toMatch(/onChange\(next(\.id)?\);[\s\S]{0,260}\.focus\(\)/);
  });

  test(`${TALK_KEY} jumps to the talk box and is no move's key`, () => {
    expect(moveForKey(TALK_KEY)).toBeNull();
    expect([REEL_KEY, ...LENS_STATES.map((s) => s.key)]).not.toContain(TALK_KEY);
    expect(studio()).toMatch(new RegExp(`<input[^>]*aria-keyshortcuts="${TALK_KEY}"[^>]*>`));
  });
});

// ── Rows and bars ──────────────────────────────────────────────────────────────────────────────

describe("a switch and a bar", () => {
  test("a switch is called what its row is called, and described by its line", () => {
    const html = renderToStaticMarkup(<SwitchRow title="Lashes" line="Three on each eye." checked onChange={nothing} />);
    const [, by] = html.match(/aria-labelledby="([^"]+)"/)!;
    const [, says] = html.match(/aria-describedby="([^"]+)"/)!;
    expect(html).toContain(`<b id="${by}">Lashes</b>`);
    expect(html).toContain(`<span id="${says}">Three on each eye.</span>`);
    expect(renderToStaticMarkup(<SwitchRow live title="Voice" line="Off." checked={false} onChange={nothing} />)).toContain('role="status">Off.</span>');
  });

  test("so is every switch on a Settings row, and one with no line has none", () => {
    const row = (desc?: string) => renderToStaticMarkup(<Row label="Auto-hide" desc={desc}><Toggle label="Auto-hide" checked onChange={nothing} /></Row>);
    const [, says] = row("The Dock slides away.").match(/aria-describedby="([^"]+)"/)!;
    expect(row("The Dock slides away.")).toContain(`id="${says}">The Dock slides away.</div>`);
    expect(row()).not.toContain("aria-describedby");
  });

  test("a dial says its name and value once, and its line describes it", () => {
    const html = renderToStaticMarkup(<RotaryDial layout="knob" label="Lens" description="Flat to wide" unit="%" min={0} max={100} value={35} onChange={nothing} />);
    const [, says] = html.match(/role="slider"[^>]*aria-label="Lens"[^>]*aria-valuetext="35%"[^>]*aria-describedby="([^"]+)"/)!;
    expect(html).toContain(`<div id="${says}"`);
    for (const seen of ["Lens", "35%"]) expect(html).toMatch(new RegExp(`aria-hidden="true"[^>]*>${seen}</div>`));
  });

  test("a bar for a part says which way it has gone, not how full the bar is", () => {
    expect(shapeWords("waist", 0)).toBe("As drawn");
    expect(shapeWords("waist", 0.2)).toBe("Wider 20");
    expect(shapeWords("legs", -1)).toBe("Shorter 100");
    expect(studio({ tab: "body" })).toMatch(/role="slider"[^>]*aria-label="Waist"[^>]*aria-valuetext="As drawn"/);
  });
});

// ── The talk ───────────────────────────────────────────────────────────────────────────────────

describe("what a screen reader is told about the talk", () => {
  const after = (...events: TalkEvent[]): TalkState => events.reduce(reduceTalk, INITIAL_TALK);
  const asked: TalkEvent = { kind: "say", text: "hide the Dock", ask: 1 };
  const answer = (over: Partial<Extract<TalkEvent, { kind: "answered" }>> = {}): TalkEvent => ({ kind: "answered", ask: 1, text: "The Dock hides now.", aloud: false, ...over });
  const told = (s: TalkState, aloud = false) => newsOf(bubbleOf(s), s, aloud);

  test("nothing while the microphone is open, which would hear it", () => {
    expect(told(after({ kind: "listen" }))).toBe("");
    expect(told(after({ kind: "listen" }, { kind: "heard", text: "hide the" }))).toBe("");
  });

  test("that it is thinking, once, and never half an answer", () => {
    expect(told(after(asked))).toBe("Thinking");
    expect(told(after(asked, { kind: "delta", ask: 1, text: "The Do" }))).toBe("Thinking");
    expect(told(after(asked, { kind: "delta", ask: 1, text: "The Dock hides" }))).toBe("Thinking");
  });

  test("each step, and that one waits for the person", () => {
    expect(told(after(asked, { kind: "step", ask: 1, line: "Open Notepad", waits: false }))).toBe("Open Notepad");
    expect(told(after(asked, { kind: "step", ask: 1, line: "Send the email", waits: true }))).toBe("Needs your OK: Send the email");
  });

  test("the whole answer, with the keys under it, or why there is none", () => {
    expect(told(after(asked, answer()))).toBe("The Dock hides now.");
    const place = { page: "dock", section: "" } as never;
    expect(told(after(asked, answer({ show: place, offer: { say: "hide the Dock", line: "Hides the Dock" } })))).toBe("The Dock hides now. Keys: Show me, Do it for me.");
    expect(told(after(asked, answer({ offer: { say: "x", line: "y", label: "Show me around" } })))).toBe("The Dock hides now. Keys: Show me around.");
    expect(told(after(asked, { kind: "failed", ask: 1, line: "Claude isn't signed in." }))).toBe("Claude isn't signed in.");
  });

  test("where a lesson is, and its keys on the first step only", () => {
    const step = (at: number) => told(after(asked, answer({ text: "Your Dock.", walk: { at, of: 5, out: "Skip tour", here: true } })));
    expect(step(0)).toBe("1 of 5. Your Dock. Keys: Skip tour, Next.");
    expect(step(2)).toBe("3 of 5. Your Dock.");
  });

  test("nothing its own voice is saying", () => {
    const speaking = after(asked, answer({ aloud: true }));
    expect(speaking.phase).toBe("speaking");
    expect(renderToStaticMarkup(<TalkNews state={speaking} bubble={bubbleOf(speaking)} />)).toBe('<p class="lens-sr-only" role="status"><span></span></p>');
    // A line of its own on the desktop is no part of what the voice said.
    expect(renderToStaticMarkup(<TalkNews state={speaking} bubble={{ kind: "reply", text: "Your timer is done." }} />)).toContain("Your timer is done.");
    // Nothing at all still leaves the line there, so the next words are news.
    expect(renderToStaticMarkup(<TalkNews state={INITIAL_TALK} bubble={null} />)).toBe('<p class="lens-sr-only" role="status"><span></span></p>');
  });

  test("the bubble is there to read and announces nothing itself, so nothing is said twice", () => {
    const s = after(asked, answer({ walk: { at: 1, of: 5, out: "Skip tour", here: true } }));
    const html = renderToStaticMarkup(<SpeechBubble bubble={bubbleOf(s)!} name="Pip" talk={{ state: s, canSpeak: true } as unknown as Talk} onHide={nothing} />);
    expect(html).not.toMatch(/role="status"|aria-live/);
    expect(html).toContain('role="group"');
    expect(words(html.match(/<b class="bst-bubble-who"[^>]*>.*?<\/b>/)![0])).toBe("Pip 2 of 5");
    // Next keeps its place under the keyboard from one step to the following.
    for (const key of ["out", "back", "next", "hide"]) expect(html).toContain(`data-key="${key}"`);
    expect(studio().match(/role="status"/g)!.length).toBe(2);
  });
});
