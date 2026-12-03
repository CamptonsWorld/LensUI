// Lens Voice instant answers: the card's reading of an answer, how long it stays, and which
// typed text Command sends to the lookup (docs/plans/lens-voice.md §5.5).
import { describe, expect, test } from "bun:test";
import { answerChip, answerView, dwellMs, looksLikeLookup, safeHttps } from "../voice/answerState";
import { DEFAULT_VOICE_CONFIG, VOICE_EVENTS, type VoiceAnswer } from "../voice/contract";

const base: VoiceAnswer = {
  kind: "summary",
  title: "Monad",
  subtitle: "Design pattern",
  lines: ["A monad combines program fragments.", "It wraps values.", "Third.", "Fourth.", "Fifth."],
  links: [],
  image: "https://upload.wikimedia.org/x.png",
  source: "Wikipedia",
  sourceUrl: "https://en.wikipedia.org/wiki/Monad",
  spoken: "A monad combines program fragments.",
  ms: 240,
  cached: false,
};

describe("instant answer card", () => {
  test("a summary shows four lines, its source and timing, and offers more", () => {
    const v = answerView(base);
    expect(v.tag).toBe("About");
    expect(v.lines).toHaveLength(4);
    expect(v.source).toBe("From Wikipedia · 240 ms");
    expect(v.image).toBe("https://upload.wikimedia.org/x.png");
    expect(v.more).toBe(true);
    expect(v.moreAsk).toBe("tell me more about Monad");
  });

  test("only safe links and images", () => {
    const v = answerView({
      ...base,
      kind: "search",
      image: "https://evil.example/x.png",
      sourceUrl: "javascript:alert(1)",
      links: [
        { title: "ok", url: "https://a.com/", site: "a.com", snippet: "" },
        { title: "bad", url: "http://b.com/", site: "b.com", snippet: "" },
        { title: "bad2", url: "file:///c", site: "", snippet: "" },
      ],
    });
    expect(v.image).toBeNull();
    expect(v.sourceUrl).toBeNull();
    expect(v.links.map((l) => l.title)).toEqual(["ok"]);
    expect(v.more).toBe(false);
    expect(safeHttps("https://x.y/a b")).toBeNull();
  });

  test("answers from this PC and saved copies say so", () => {
    expect(answerView({ ...base, kind: "spell", source: "This PC" }).source).toBe("From this PC");
    expect(answerView({ ...base, cached: true }).source).toBe("From Wikipedia · saved copy");
    expect(answerView({ ...base, ms: 1500 }).source).toBe("From Wikipedia · 1.5 s");
  });

  test("stays long enough to read, never forever", () => {
    expect(dwellMs({ ...base, lines: ["short"] })).toBe(6000);
    expect(dwellMs({ ...base, lines: ["x".repeat(5000)] })).toBe(20000);
    expect(answerChip({ kind: "weather", place: "" }, { ...base, title: "Paris", lines: ["Clear 21°C"] })).toBe("Weather in Paris: Clear 21°C");
  });

  test("Command only looks up lookup-shaped text", () => {
    for (const q of ["define ephemeral", "who was Ada Lovelace", "what's a monad", "google flights to lisbon", "weather in Paris", "how do you spell necessary", "synonym for quick"]) {
      expect(looksLikeLookup(q)).toBe(true);
    }
    for (const q of ["notepad", "dark mode", "def", "spell check on", "open chrome", "what"]) {
      expect(looksLikeLookup(q)).toBe(false);
    }
  });

  test("contract carries the new events and defaults", () => {
    expect(VOICE_EVENTS.answer).toBe("lens://voice/answer");
    expect(VOICE_EVENTS.wakeHit).toBe("lens://voice/wake-hit");
    expect(DEFAULT_VOICE_CONFIG.answers_web).toBe("yes");
    expect(DEFAULT_VOICE_CONFIG.wake_when).toBe("present");
  });
});

import { calibration, SETUP_STEPS, TRY_COMMANDS } from "../voice/setupFlow";

describe("setup's Hear Lens step", () => {
  test("three ticks, then done", () => {
    expect(calibration(0).ticks).toEqual([false, false, false]);
    expect(calibration(0).line).toContain("Hey Lens");
    expect(calibration(1).line).toBe("Heard once. Once more, then one more.");
    expect(calibration(2).ticks).toEqual([true, true, false]);
    expect(calibration(9).done).toBe(true);
    expect(calibration(-1).ticks).toEqual([false, false, false]);
  });
  test("the step is listed and an instant answer is offered to try", () => {
    expect(SETUP_STEPS.map((s) => s.id)).toContain("wake");
    expect(TRY_COMMANDS).toContain("define ephemeral");
  });
});
