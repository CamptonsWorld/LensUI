// Lens Buddy follows what is going on: what comes to its head and its hand and when (src/buddy/wear.ts,
// `wearNow`), the smooth swap from one thing to the next (changing.ts), what the events Lens already
// sends say about long jobs and Focus sessions (around.ts), and the note that turns it on (store.ts).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DONE_LINE, FocusRounds, JOB_EVENTS, LONG_MS, LongJobs, focusing, jobNews, type FocusTimer, type JobNews } from "../buddy/around";
import { COME_S, Changing, GO_S, Wardrobe, comeIn } from "../buddy/changing";
import { BuddyEngine, PARTY_S, PARTY_STALE_MS } from "../buddy/engine";
import { dressIn, outfitById, outfitOn } from "../buddy/outfits";
import { SETTINGS_EDITION, defaultSettings, readSettings, writeSettings } from "../buddy/store";
import { styleFor } from "../buddy/style";
import { dressAsked } from "../buddy/talk/dress";
import { NOTHING_AROUND, WEAR_SLOTS, type Around, type BuddyLevel, type BuddyStyle, type MagicState } from "../buddy/types";
import { AUTO_COPY, AUTO_WEAR, FOLLOWING_THINGS, NO_WEAR, noWear, startWear, wearById, wearNow, type Doing } from "../buddy/wear";
import { AI_EVENT } from "../pets/life/magicLink";

const ROOT = join(import.meta.dir, "..", "..");
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
const doing = (d: { magic?: MagicState; asleep?: boolean } & Partial<Around> = {}): Doing => {
  const { magic = "idle", asleep = false, ...around } = d;
  return { magic, asleep, around: { ...NOTHING_AROUND, ...around } };
};
const bare = styleFor("ray");
const head = (d?: Parameters<typeof doing>[0]) => wearNow(bare, doing(d)).wear.head;
const hand = (d?: Parameters<typeof doing>[0]) => wearNow(bare, doing(d)).wear.hand;

describe("what follows Lens", () => {
  test("nothing at all until something is going on", () => {
    expect(wearNow(bare, doing()).wear).toEqual(noWear());
    for (const magic of ["waiting", "done", "error"] as const) expect(wearNow(bare, doing({ magic })).wear).toEqual(noWear());
  });

  test("the head: headphones with music, a party hat when something long is done, a nightcap asleep", () => {
    expect(head({ music: true })).toBe("headphones");
    expect(head({ party: true })).toBe("party");
    expect(head({ asleep: true })).toBe("nightcap");
    // One at a time: asleep comes first, then the party.
    expect(head({ music: true, party: true })).toBe("party");
    expect(head({ music: true, party: true, asleep: true })).toBe("nightcap");
  });

  test("the hand: a magnifier while Lens thinks, a wand while it works, a pencil while it learns, a book with the Guide, a mug in a Focus session", () => {
    expect(hand({ magic: "thinking" })).toBe("magnifier");
    expect(hand({ magic: "acting" })).toBe("wand");
    expect(hand({ guide: true })).toBe("book");
    expect(hand({ focus: true })).toBe("mug");
    // What Lens is doing for the person comes first, and asleep it holds nothing.
    expect(hand({ magic: "thinking", guide: true, focus: true })).toBe("magnifier");
    expect(hand({ guide: true, focus: true })).toBe("book");
    expect([hand({ learns: true, guide: true }), hand({ learns: true, magic: "acting" })]).toEqual(["pencil", "wand"]);
    expect(hand({ magic: "acting", guide: true, focus: true, asleep: true })).toBe(NO_WEAR);
  });

  test("the lines in the Outfit panel name everything that can come, and nothing else", () => {
    const wordOf = (id: string) => wearById(id)!.label.toLowerCase();
    // A birthday and New Year are a surprise: the panel doesn't tell of what is in its hand then.
    for (const id of FOLLOWING_THINGS) if (id !== "balloon" && id !== "sparkler") expect(AUTO_COPY[wearById(id)!.slot as keyof typeof AUTO_COPY].line.toLowerCase()).toContain(wordOf(id));
    // Everything there is, tried in every mix.
    const seen = new Set<string>();
    const outside = [{}, { falling: "rain" }, { falling: "snow" }, { air: "cold" }, { air: "hot" }, { day: "birthday" }, { day: "newyear" }] as const;
    for (const magic of ["idle", "thinking", "acting", "waiting", "done", "error"] as const)
      for (let bits = 0; bits < 64 * outside.length; bits++) {
        const now = doing({ magic, music: !!(bits & 1), guide: !!(bits & 2), focus: !!(bits & 4), party: !!(bits & 8), asleep: !!(bits & 16), learns: !!(bits & 32), ...outside[bits >> 6] });
        const { wear } = wearNow(bare, now);
        for (const slot of WEAR_SLOTS) {
          expect(wear[slot]).not.toBe(AUTO_WEAR);
          if (wear[slot] !== NO_WEAR) expect(wearById(wear[slot])?.slot).toBe(slot);
          seen.add(wear[slot]);
        }
      }
    seen.delete(NO_WEAR);
    expect([...seen].sort()).toEqual([...FOLLOWING_THINGS].sort());
  });

  test("a thing the person picked stays whatever goes on, and so does Nothing", () => {
    const all = doing({ magic: "acting", music: true, guide: true, focus: true, party: true });
    const picked: BuddyStyle = { ...bare, wear: { ...noWear(), head: "cap", hand: "umbrella" } };
    expect(wearNow(picked, all)).toEqual(picked);
    expect(wearNow({ ...bare, wear: noWear() }, all).wear).toEqual(noWear());
    // Only what is worn is touched, and the style that was given stays as it was.
    const { wear, ...rest } = wearNow(bare, all);
    expect(wear).toEqual({ ...noWear(), head: "party", hand: "wand" });
    expect({ ...rest, wear: bare.wear }).toEqual(bare);
    expect(bare.wear).toEqual(startWear());
  });

  test("an outfit is still that outfit while the places it leaves empty follow Lens", () => {
    // Some leave the hand or the head free: those go on following. The face and the neck are as the outfit has them.
    for (const id of ["wizard", "cat", "holidays"]) {
      const on = dressIn(bare, outfitById(id)!);
      expect(outfitOn(on)?.id).toBe(id);
      for (const slot of WEAR_SLOTS) {
        const its = outfitById(id)!.wear[slot];
        expect(on.wear[slot]).toBe(its ?? (slot === "head" || slot === "hand" ? AUTO_WEAR : NO_WEAR));
      }
    }
  });
});

describe("one thing makes way for the next", () => {
  const DT = 1 / 60;
  /** Every size it is drawn at, with what was there. */
  const watch = (c: Changing, want: string, s: number) => {
    const seen: { id: string; size: number }[] = [];
    for (let t = 0; t < s; t += DT) {
      c.step(want, DT);
      seen.push({ id: c.id, size: c.size });
    }
    return seen;
  };

  test("the new one grows a touch past its size and settles", () => {
    expect(comeIn(0)).toBeCloseTo(0, 6);
    expect(comeIn(COME_S)).toBe(1);
    expect(comeIn(9)).toBe(1);
    const all = Array.from({ length: 101 }, (_, i) => comeIn((i / 100) * COME_S));
    expect(Math.max(...all)).toBeGreaterThan(1.03);
    expect(Math.max(...all)).toBeLessThan(1.12);
    expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
  });

  test("the old one shrinks away first, and there is never a jump", () => {
    const c = new Changing("cap");
    const seen = watch(c, "headphones", GO_S + COME_S + 0.1);
    const swap = seen.findIndex((x) => x.id === "headphones");
    expect(swap * DT).toBeCloseTo(GO_S, 1);
    // Down to next to nothing before the other one is there, which starts from next to nothing.
    expect(seen[swap - 1].size).toBeLessThan(0.2);
    expect(seen[swap].size).toBeLessThan(0.2);
    for (let i = 1; i < swap; i++) expect(seen[i].size).toBeLessThan(seen[i - 1].size);
    for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i].size - seen[i - 1].size)).toBeLessThan(0.21);
    expect(seen.at(-1)).toEqual({ id: "headphones", size: 1 });
  });

  test("nothing takes no time to go, and a thing put away leaves nothing", () => {
    const c = new Changing(NO_WEAR);
    expect(c.step("mug", DT)).toBe(true);
    expect(c.id).toBe("mug");
    watch(c, "mug", COME_S + 0.1);
    expect(c.size).toBe(1);
    watch(c, NO_WEAR, GO_S + 0.05);
    expect(c.id).toBe(NO_WEAR);
  });

  test("called back while it is still leaving, it stays; and with animations off everything is there at once", () => {
    const c = new Changing("book");
    c.step(NO_WEAR, DT);
    c.step(NO_WEAR, DT);
    expect(c.size).toBeLessThan(1);
    expect(c.step("book", DT)).toBe(false);
    expect([c.id, c.size]).toEqual(["book", 1]);
    expect(c.step("mug", DT, true)).toBe(true);
    expect([c.id, c.size]).toEqual(["mug", 1]);
    expect(c.step("mug", DT, true)).toBe(false);
  });

  test("the whole wardrobe: the style it hands over changes only when something on it does", () => {
    const now = { ...doing(), version: 1 };
    const w = new Wardrobe(bare, now);
    const first = w.shown;
    expect(first.wear).toEqual(noWear());
    for (let i = 0; i < 10; i++) w.step(bare, now, DT, false);
    // The first step takes note of the version; from then on it is the same object.
    const settled = w.shown;
    for (let i = 0; i < 10; i++) w.step(bare, now, DT, false);
    expect(w.shown).toBe(settled);
    // Music starts: headphones grow in, and the hand is left alone.
    const music = { ...doing({ music: true }), version: 2 };
    w.step(bare, music, DT, false);
    expect(w.shown.wear.head).toBe("headphones");
    expect(w.size.head).toBeLessThan(0.3);
    expect(w.size.hand).toBe(1);
    for (let i = 0; i < 40; i++) w.step(bare, music, DT, false);
    expect(w.size.head).toBe(1);
    // A new colour is there at once, on the same thing.
    const red: BuddyStyle = { ...bare, palette: "ember" };
    w.step(red, music, DT, false);
    expect(w.shown.palette).toBe("ember");
    expect(w.shown.wear.head).toBe("headphones");
    // Without a new version nothing is looked up again.
    w.step(red, { ...doing(), version: 2 }, DT, false);
    expect(w.shown.wear.head).toBe("headphones");
  });
});

describe("what its body knows", () => {
  const RUN = 1 / 30;
  function up(level: BuddyLevel = "passive", calm = false) {
    let ms = 1_000_000;
    const engine = new BuddyEngine({ seed: 5, clock: () => ms });
    engine.level = level;
    engine.calm = calm;
    engine.settle();
    const run = (s: number) => {
      for (let t = 0; t < s; t += RUN) {
        ms += RUN * 1000;
        engine.step(RUN);
      }
    };
    return { engine, run, skip: (by: number) => void (ms += by) };
  }

  test("it is told, and says so once: the same news again changes nothing", () => {
    const { engine } = up();
    expect(engine.around).toBe(NOTHING_AROUND);
    const before = engine.version;
    engine.notice({ music: false, guide: false });
    expect([engine.around, engine.version]).toEqual([NOTHING_AROUND, before]);
    engine.notice({ music: true });
    expect(engine.around).toEqual({ ...NOTHING_AROUND, music: true });
    expect(engine.version).toBeGreaterThan(before);
    const heard = engine.around;
    engine.notice({ music: true });
    expect(engine.around).toBe(heard);
    // The look the person chose has no part in this.
    expect(wearNow(bare, engine).wear.head).toBe("headphones");
  });

  test("the party hat stays on for a while of being seen in it", () => {
    const { engine, run } = up();
    engine.celebrate();
    expect(engine.around.party).toBe(true);
    run(PARTY_S - 1);
    expect(engine.around.party).toBe(true);
    // Another one done in the meantime starts the time again.
    engine.celebrate();
    run(PARTY_S - 1);
    expect(engine.around.party).toBe(true);
    run(1.5);
    expect(engine.around.party).toBe(false);
  });

  test("asleep it waits for the person, but not for ever", () => {
    const { engine, run, skip } = up();
    engine.nap(true);
    engine.celebrate();
    run(PARTY_S + 5);
    expect(engine.around.party).toBe(true);
    expect(wearNow(bare, engine).wear.head).toBe("nightcap");
    engine.nap(false);
    run(1);
    expect(wearNow(bare, engine).wear.head).toBe("party");
    engine.nap(true);
    skip(PARTY_STALE_MS + 1);
    run(RUN);
    expect(engine.around.party).toBe(false);
  });

  test("it cheers only when it is lively enough, awake, allowed to move and not in the middle of a talk", () => {
    const cheers = (level: BuddyLevel, more?: (e: BuddyEngine) => void, calm = false, still = false) => {
      const { engine } = up(level, calm);
      more?.(engine);
      engine.celebrate(still);
      expect(engine.around.party).toBe(true);
      return engine.isPlaying("cheer");
    };
    expect(cheers("lively")).toBe(true);
    expect(cheers("showtime")).toBe(true);
    expect(cheers("passive")).toBe(false);
    expect(cheers("resting")).toBe(false);
    expect(cheers("lively", undefined, true)).toBe(false);
    expect(cheers("lively", undefined, false, true)).toBe(false);
    expect(cheers("lively", (e) => e.nap(true))).toBe(false);
    expect(cheers("lively", (e) => e.setTalk("speaking"))).toBe(false);
  });
});

describe("something long is done", () => {
  const T0 = 5_000_000;
  const going = (kind: JobNews["kind"], job = "1", since?: number): JobNews => ({ kind, job, since });
  const over = (kind: JobNews["kind"], job = "1", how: "well" | "badly" = "well"): JobNews => ({ kind, job, over: how });

  test("only what took a while, and went well", () => {
    const jobs = new LongJobs();
    expect(jobs.hear([going("app")], T0)).toBeNull();
    expect(jobs.hear([going("app")], T0 + 20_000)).toBeNull();
    expect(jobs.hear([over("app")], T0 + LONG_MS)).toBe("app");
    // Said twice, it is one party.
    expect(jobs.hear([over("app")], T0 + LONG_MS + 5)).toBeNull();
    jobs.hear([going("app", "2")], T0);
    expect(jobs.hear([over("app", "2")], T0 + LONG_MS - 1)).toBeNull();
    jobs.hear([going("app", "3")], T0);
    expect(jobs.hear([over("app", "3", "badly")], T0 + LONG_MS * 2)).toBeNull();
    // Two kinds with the same number are two jobs.
    jobs.hear([going("answer", "7"), going("transcript", "7")], T0);
    expect(jobs.hear([over("transcript", "7")], T0 + LONG_MS)).toBe("transcript");
    expect(jobs.hear([over("answer", "7")], T0 + LONG_MS)).toBe("answer");
  });

  test("what was over before anyone listened is no news, and a time from the future is not believed", () => {
    const jobs = new LongJobs();
    expect(jobs.hear([over("download", "old")], T0)).toBeNull();
    // Heard of late, but it says when it began.
    jobs.hear([going("download", "9", T0 - LONG_MS)], T0);
    expect(jobs.hear([over("download", "9")], T0 + 1)).toBe("download");
    jobs.hear([going("download", "10", T0 + 9 * LONG_MS)], T0);
    expect(jobs.hear([over("download", "10")], T0 + LONG_MS)).toBe("download");
  });

  test("jobs that never say they are over don't pile up", () => {
    const jobs = new LongJobs();
    for (let i = 0; i < 500; i++) jobs.hear([going("answer", String(i))], T0 + i);
    expect((jobs as unknown as { began: Map<string, number> }).began.size).toBeLessThanOrEqual(60);
    expect(jobs.hear([over("answer", "499")], T0 + 10 * LONG_MS)).toBe("answer");
    expect(jobs.hear([over("answer", "0")], T0 + 10 * LONG_MS)).toBeNull();
  });

  test("each event, as Lens Core sends it", () => {
    expect(jobNews(AI_EVENT.delta, { id: "a1", text: "Hel" })).toEqual([{ kind: "answer", job: "a1" }]);
    expect(jobNews(AI_EVENT.toolResult, { id: "a1", ok: true })).toEqual([{ kind: "answer", job: "a1" }]);
    expect(jobNews(AI_EVENT.done, { id: "a1", error: null })).toEqual([{ kind: "answer", job: "a1", over: "well" }]);
    expect(jobNews(AI_EVENT.done, { id: "a1", error: "Cancelled." })).toEqual([{ kind: "answer", job: "a1", over: "badly" }]);
    expect(jobNews("lens://transcribe/progress", { id: "t", pct: 12, stage: "listening" })).toEqual([{ kind: "transcript", job: "t" }]);
    expect(jobNews("lens://transcribe/done", { id: "t", text: "Hello" })).toEqual([{ kind: "transcript", job: "t", over: "well" }]);
    expect(jobNews("lens://transcribe/done", { id: "t", error: "No sound" })).toEqual([{ kind: "transcript", job: "t", over: "badly" }]);
    const app = (stage: string, op = "install") => jobNews("lens://apps/progress", { jobId: "j", appId: "x", op, stage, pct: 3, message: "m" });
    expect(app("downloading")).toEqual([{ kind: "app", job: "j" }]);
    expect(app("done")).toEqual([{ kind: "app", job: "j", over: "well" }]);
    expect(app("done", "upgrade")).toEqual([{ kind: "app", job: "j", over: "well" }]);
    expect(app("failed")).toEqual([{ kind: "app", job: "j", over: "badly" }]);
    // An app that is taken off this PC is no party.
    expect(app("done", "uninstall")).toEqual([]);
    const files = [{ id: 4, state: "downloading", startedMs: 77 }, { id: 5, state: "done", startedMs: 70 }, { id: 6, state: "failed", startedMs: 60 }];
    expect(jobNews("lens://browser/downloads", files)).toEqual([
      { kind: "download", job: "4", over: undefined, since: 77 }, { kind: "download", job: "5", over: "well", since: 70 }, { kind: "download", job: "6", over: "badly", since: 60 },
    ]);
    expect(jobNews("lens://cleaner/move-progress", { path: "D:\\film.mkv", done: 5, total: 10 })).toEqual([{ kind: "move", job: "D:\\film.mkv" }]);
    expect(jobNews("lens://cleaner/move-progress", { path: "D:\\film.mkv", done: 10, total: 10 })).toEqual([{ kind: "move", job: "D:\\film.mkv", over: "well" }]);
  });

  test("anything damaged, unknown or without a name says nothing", () => {
    for (const event of JOB_EVENTS) for (const junk of [null, undefined, 7, "x", {}, [], [null], [{}]]) expect(jobNews(event, junk)).toEqual([]);
    for (const event of ["lens://nothing", "constructor", "toString"]) expect(jobNews(event, { id: "a" })).toEqual([]);
  });

  test("they are events Lens Core really sends", () => {
    const rust = ["src-tauri/src/media/transcribe.rs", "src-tauri/src/commands/apps.rs", "src-tauri/src/browser/host.rs", "src-tauri/src/commands/cleaner.rs"].map(read).join("\n");
    const fromAi: string[] = Object.values(AI_EVENT);
    for (const event of JOB_EVENTS) if (!fromAi.includes(event)) expect(rust).toContain(`"${event}"`);
    expect(JOB_EVENTS).toEqual(expect.arrayContaining(fromAi));
    // How downloads and apps say they are done.
    expect(read("src-tauri/src/apps/progress.rs")).toMatch(/Stage::Done => "done"/);
    expect(read("src-tauri/src/apps/progress.rs")).toMatch(/Stage::Failed => "failed"/);
  });

  test("one plain line for each", () => {
    const lines = Object.values(DONE_LINE);
    expect(new Set(lines).size).toBe(lines.length);
    for (const line of lines) {
      expect(line).toMatch(/^[A-Z][^!—]*\.$/);
      expect(line.length).toBeLessThan(48);
      expect(line).not.toMatch(/\b(please|simply|just|oops|seamless|companion|assistant|helper|powerful|magical|smart)\b/i);
    }
  });
});

describe("a Focus session", () => {
  const round = (over: Partial<FocusTimer> = {}): FocusTimer => ({ id: 1, kind: "pomodoro", label: "Focus", phase: "focus", round: 0, endsAtMs: 9, paused: false, done: false, ...over });

  test("a round of one that runs, or a plain timer called that", () => {
    expect(focusing([])).toBe(false);
    expect(focusing([round()])).toBe(true);
    expect(focusing([round({ phase: "break" })])).toBe(false);
    expect(focusing([round({ paused: true })])).toBe(false);
    expect(focusing([round({ done: true })])).toBe(false);
    expect(focusing([round({ endsAtMs: null })])).toBe(false);
    expect(focusing([{ id: 2, kind: "timer", label: "Focus time", endsAtMs: 5 }])).toBe(true);
    expect(focusing([{ id: 2, kind: "timer", label: "pomodoro", endsAtMs: 5 }])).toBe(true);
    expect(focusing([{ id: 2, kind: "timer", label: "Focusrite", endsAtMs: 5 }])).toBe(false);
    expect(focusing([{ id: 2, kind: "timer", label: "Tea", endsAtMs: 5 }])).toBe(false);
    expect(focusing([{ id: 2, kind: "alarm", label: "Focus", endsAtMs: 5 }])).toBe(false);
  });

  test("each round that ends is noticed once, and not one that ended before", () => {
    const f = new FocusRounds();
    expect(f.hear([round({ round: 2 })])).toBe(false);
    expect(f.hear([round({ round: 2 })])).toBe(false);
    expect(f.hear([round({ round: 3, phase: "break" })])).toBe(true);
    expect(f.hear([round({ round: 3, phase: "break" })])).toBe(false);
    // Another one that is started is not one that ended.
    expect(f.hear([round({ round: 3 }), round({ id: 8, round: 1 })])).toBe(false);
    expect(f.hear([])).toBe(false);
  });
});

describe("turning it on, and off", () => {
  const ask = (say: string, now: BuddyStyle = bare, shown?: BuddyStyle) => dressAsked(say, now, undefined, new Date(2026, 5, 1), shown);

  test("an older note's empty head and hand follow Lens; what was picked stays, and so does Nothing from then on", () => {
    const old = (wear: Record<string, string>, edition = 3) =>
      readSettings(JSON.stringify({ edition, name: "Pip", style: { ...bare, wear }, saved: [{ id: "k", name: "Max", style: { ...bare, wear } }] }));
    const was = old({ ...noWear(), neck: "scarf" });
    expect(was.style.wear).toEqual({ ...noWear(), head: AUTO_WEAR, neck: "scarf", hand: AUTO_WEAR });
    expect(was.saved[0].style.wear).toEqual(was.style.wear);
    expect(old({ ...noWear(), head: "cap", hand: "mug" }).style.wear).toEqual({ ...noWear(), head: "cap", hand: "mug" });
    // Nothing, picked since, is what the person wants.
    expect(old(noWear(), SETTINGS_EDITION).style.wear).toEqual(noWear());
    expect(old(noWear(), SETTINGS_EDITION).saved[0].style.wear).toEqual(noWear());
    // Once brought forward it stays that way.
    expect(readSettings(writeSettings(was))).toEqual(was);
    expect(defaultSettings().style.wear).toEqual(startWear());
  });

  test("in words: stop following Lens, and follow Lens", () => {
    for (const say of ["stop following Lens", "don't follow Lens"]) expect(ask(say)?.to.style?.wear).toEqual(noWear());
    expect(ask("stop following Lens", { ...bare, wear: noWear() })?.to).toEqual({});
    // A cap that was picked is not what is meant.
    const cap = { ...bare, wear: { ...startWear(), head: "cap" } };
    expect(ask("stop following Lens", cap)?.to.style?.wear).toEqual({ ...noWear(), head: "cap" });
    for (const say of ["follow Lens", "follow along with Lens", "dress for what Lens is doing"]) expect(ask(say, { ...bare, wear: noWear() })?.to.style?.wear).toEqual(startWear());
    expect(ask("follow Lens")?.to).toEqual({});
    // Following something else is not about what it wears.
    for (const say of ["follow my mouse", "follow the leader", "stop following me"]) expect(ask(say)).toBeNull();
  });

  test("taking off what came by itself stops that place following, and it says how to have it back", () => {
    const music = wearNow(bare, doing({ music: true, focus: true }));
    const off = ask("take off the headphones", bare, music)!;
    expect(off.to.style!.wear).toEqual({ ...startWear(), head: NO_WEAR });
    expect(off.line).toBe('The headphones are off for good. Say "follow Lens" and they can come back.');
    const mug = ask("put away the mug", bare, music)!;
    expect(mug.to.style!.wear).toEqual({ ...startWear(), hand: NO_WEAR });
    expect(mug.line).toBe('The mug is away for good. Say "follow Lens" and it can come back.');
    // Also before it is there, or after it has gone.
    expect(ask("take off the party hat")?.to.style?.wear.head).toBe(NO_WEAR);
    // A thing it never puts on by itself is not on.
    expect(ask("take off the crown")).toEqual({ to: {}, line: "I'm not wearing one." });
    // One the person picked is only off.
    expect(ask("take off the cap", { ...bare, wear: { ...startWear(), head: "cap" } })?.line).toBe("The cap is off.");
  });

  test("it goes by what is on it now", () => {
    const now = wearNow(bare, doing({ music: true, focus: true }));
    expect(ask("what are you wearing", bare, now)?.line).toBe("I'm wearing headphones and a mug.");
    const red = ask("make your headphones red", bare, now)!;
    expect(red.to.style!.wearColour.head).toBe("red");
    // The colour is for what comes there. The place still follows Lens.
    expect(red.to.style!.wear).toEqual(startWear());
  });
});

describe("the Guide says it is open", () => {
  test("yes or no, and nothing about what is read", () => {
    const coach = read("src/guide/coach.ts"), drawer = read("src/guide/GuideDrawer.tsx");
    expect(coach).toMatch(/export async function sayReading\(on: boolean\): Promise<void> \{\s*await emit\(GUIDE_EVENTS\.reading, on\)/);
    // It says so when it closes, and when its window goes.
    expect(drawer).toContain("void sayReading(false)");
    for (const text of [coach, drawer]) expect(text).not.toMatch(/lens buddy/i);
  });
});
