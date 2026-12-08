import { describe, expect, test } from "bun:test";
import { buildQueue, MAX_PART, nextSpeed, pickVoice, ReadAloud, speedLabel, splitSentences, textSource, voiceLabel, voicesFor, type ReadSource, type ReadState, type Sentence, type UtteranceLike, type VoiceLike } from "../browser/readAloud";

const parts = (text: string) => splitSentences(text).map((s) => text.slice(s.start, s.end));

describe("splitting into sentences", () => {
  test("ends at . ! ? and keeps offsets into the raw text", () => {
    const text = "  Oysters taste of where they grew.  Cold water makes them firm! Why?\nA river makes them sweet.";
    expect(parts(text)).toEqual(["Oysters taste of where they grew.", "Cold water makes them firm!", "Why?", "A river makes them sweet."]);
    expect(splitSentences(text)[0].start).toBe(2);
  });
  test("doesn't stop at abbreviations, initials, decimals or a lowercase follow-on", () => {
    expect(parts("Ask Dr. Lee about it. It costs 3.50 today.")).toEqual(["Ask Dr. Lee about it.", "It costs 3.50 today."]);
    expect(parts("Bring e.g. lemons and ice. Then serve.")).toEqual(["Bring e.g. lemons and ice.", "Then serve."]);
    expect(parts("J. R. Smith wrote it. Read it.")).toEqual(["J. R. Smith wrote it.", "Read it."]);
    expect(parts("Wait... and then it opened. Done.")).toEqual(["Wait... and then it opened.", "Done."]);
  });
  test("quotes after the full stop stay with the sentence; CJK full stops split too", () => {
    expect(parts('He said "go." She went.')).toEqual(['He said "go."', "She went."]);
    expect(parts("今日は晴れ。明日は雨。")).toEqual(["今日は晴れ。", "明日は雨。"]);
  });
  test("very long sentences are spoken in parts, at a comma when there is one", () => {
    const long = `${"word ".repeat(40)}and then, ${"more ".repeat(60)}end.`;
    const p = splitSentences(long);
    expect(p.length).toBeGreaterThan(1);
    for (const x of p) expect(x.end - x.start).toBeLessThanOrEqual(MAX_PART);
    expect(long.slice(p[0].start, p[0].end).endsWith(",")).toBe(true);
  });
  test("blocks with no words are skipped", () => {
    expect(parts("  —  ")).toEqual([]);
  });
});

describe("the queue", () => {
  const blocks = ["Title", "One. Two. Three.", "Four."];
  test("reads every block in order, paragraph by paragraph", () => {
    expect(buildQueue(blocks).map((s) => [s.block, s.text])).toEqual([[0, "Title"], [1, "One."], [1, "Two."], [1, "Three."], [2, "Four."]]);
  });
  test("starts from the selection: mid-sentence at the selected word", () => {
    const q = buildQueue(blocks, { block: 1, offset: 5 });
    expect(q.map((s) => s.text)).toEqual(["Two.", "Three.", "Four."]);
    const mid = buildQueue(["Cold water makes them firm."], { block: 0, offset: 11 });
    expect(mid[0]).toEqual({ block: 0, start: 11, end: 27, text: "makes them firm." });
  });
});

describe("speed and voice", () => {
  test("speed steps 0.75 to 2 and comes round again", () => {
    expect(nextSpeed(1)).toBe(1.25);
    expect(nextSpeed(2)).toBe(0.75);
    expect(speedLabel(1.25)).toBe("1.25×");
    expect(speedLabel(5)).toBe("2×");
  });
  const v = (name: string, lang: string, o: Partial<VoiceLike> = {}): VoiceLike => ({ voiceURI: name, name, lang, ...o });
  const voices = [v("Microsoft David - English (United States)", "en-US", { default: true }), v("Microsoft Aria Online (Natural) - English (United States)", "en-US"), v("Microsoft Hedda - German (Germany)", "de-DE"), v("Google français", "fr-FR")];
  test("voices for the page's language, Natural voices first; every voice when none match", () => {
    expect(voicesFor(voices, "en-GB").map(voiceLabel)).toEqual(["Aria (Natural)", "David"]);
    expect(voicesFor(voices, "de").map(voiceLabel)).toEqual(["Hedda"]);
    expect(voicesFor(voices, "ja").length).toBe(4);
  });
  test("keeps the voice picked before when it suits the page", () => {
    expect(pickVoice(voices, "en", "Microsoft David - English (United States)")?.name).toContain("David");
    expect(pickVoice(voices, "de", "Microsoft David - English (United States)")?.name).toContain("Hedda");
  });
});

/** A stand-in speechSynthesis: utterances wait until the test ends them. */
function fakeSynth() {
  const spoken: UtteranceLike[] = [];
  let cancels = 0;
  return {
    spoken,
    get cancels() { return cancels; },
    synth: {
      speak: (u: UtteranceLike) => void spoken.push(u),
      cancel: () => {
        cancels++;
        // Like Chrome: the current utterance reports "interrupted" when cancelled.
        spoken[spoken.length - 1]?.onerror?.({ error: "interrupted" });
      },
      getVoices: () => [{ voiceURI: "v1", name: "Aria", lang: "en-US" }],
    },
  };
}
const make = (text: string): UtteranceLike => ({ text, rate: 1, lang: "", voice: null, onend: null, onerror: null });

describe("the player", () => {
  const source = (marks: Sentence[], cleared: { n: number }): ReadSource => ({ kind: "page", title: "Oysters", lang: "en-US", blocks: ["One. Two.", "Three."], mark: (s) => marks.push(s), clear: () => { cleared.n++; } });

  test("speaks one sentence at a time, lights each, and stops at the end", () => {
    const f = fakeSynth();
    const states: ReadState[] = [];
    const marks: Sentence[] = [];
    const cleared = { n: 0 };
    const r = new ReadAloud(f.synth, make, (s) => states.push(s), { rate: 1.5 });
    expect(r.start(source(marks, cleared))).toBe(3);
    expect(f.spoken.map((u) => u.text)).toEqual(["One."]);
    expect(f.spoken[0].rate).toBe(1.5);
    expect(f.spoken[0].lang).toBe("en-US");
    expect(r.state).toMatchObject({ status: "playing", index: 0, total: 3, voice: "v1", title: "Oysters" });
    f.spoken[0].onend!();
    f.spoken[1].onend!();
    expect(f.spoken.map((u) => u.text)).toEqual(["One.", "Two.", "Three."]);
    expect(marks.map((m) => m.block)).toEqual([0, 0, 1]);
    f.spoken[2].onend!();
    expect(r.state.status).toBe("idle");
    expect(cleared.n).toBe(1);
  });

  test("pause remembers the sentence and play starts it again; a late event from a cancelled one is ignored", () => {
    const f = fakeSynth();
    const r = new ReadAloud(f.synth, make, () => {});
    r.start(source([], { n: 0 }));
    f.spoken[0].onend!();
    r.pause();
    expect(r.state).toMatchObject({ status: "paused", index: 1 });
    f.spoken[1].onend!(); // fires after cancel: must not move on
    expect(r.state.index).toBe(1);
    r.play();
    expect(f.spoken[f.spoken.length - 1].text).toBe("Two.");
    expect(r.state.status).toBe("playing");
  });

  test("a new speed or voice restarts the sentence at once; skip moves by one", () => {
    const f = fakeSynth();
    const r = new ReadAloud(f.synth, make, () => {});
    r.start(source([], { n: 0 }));
    r.setRate(2);
    expect(f.spoken.length).toBe(2);
    expect(f.spoken[1]).toMatchObject({ text: "One.", rate: 2 });
    r.skip(1);
    expect(f.spoken[2].text).toBe("Two.");
    r.skip(-1);
    r.skip(-1);
    expect(r.state.index).toBe(0);
    r.stop();
    expect(r.state.status).toBe("idle");
  });

  test("an error that isn't a cancel stops reading", () => {
    const f = fakeSynth();
    const r = new ReadAloud(f.synth, make, () => {});
    r.start(textSource("First part.\n\nSecond part.", "en"));
    f.spoken[0].onerror!({ error: "synthesis-failed" });
    expect(r.state.status).toBe("idle");
  });

  test("nothing to read leaves the player idle", () => {
    const f = fakeSynth();
    const r = new ReadAloud(f.synth, make, () => {});
    expect(r.start(textSource("   ", "en"))).toBe(0);
    expect(r.state.status).toBe("idle");
    expect(f.spoken.length).toBe(0);
  });
});
