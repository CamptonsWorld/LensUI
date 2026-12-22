// Lens Pets and Lens apps (docs/plans/pets.md §15): the cue a busy Lens app gives the pet, and the pet acting on it.
import { describe, expect, test } from "bun:test";
import { DEFAULT_PET_APPS, DEFAULT_PET_SETTINGS, type PetApps, type PetEnv, type PetPersonality } from "../pets/types";
import { appCue, cueLine, GROOVE_MS, musicSignal, ONCE_FRESH_MS, TIMER_WATCH_MS, timerSignal, type AppSignals } from "../pets/life/apps";
import { newPetState, petRng, step, type PetState, type StepInputs } from "../pets/life/behaviour";
import { worldFrom } from "../pets/life/world";
import { createDesk, tickDesk, type DeskFacts } from "../pets/desk/controller";
import { STARTER_PETS } from "../pets/art/starters";

const ON: PetApps = { ...DEFAULT_PET_APPS, enabled: true };
const DOCK = { x: 500, y: 830, w: 600, h: 60 };
const T0 = 1_700_000_000_000;
const playing = (since = T0): AppSignals => ({ music: { playing: true, track: "a", since, spot: { centre: 0.9, width: 0.15 } } });

describe("the cue", () => {
  test("nothing at all until Pets join in with Lens apps is switched on, and each app has its own switch", () => {
    expect(DEFAULT_PET_SETTINGS.apps.enabled).toBe(false);
    expect(appCue(DEFAULT_PET_APPS, playing(), T0 + 1000, DOCK)).toBeNull();
    expect(appCue(undefined, playing(), T0 + 1000, DOCK)).toBeNull();
    expect(appCue({ ...ON, music: false }, playing(), T0 + 1000, DOCK)).toBeNull();
    expect(appCue({ ...ON, voice: false }, { listening: true }, T0, DOCK)).toBeNull();
    expect(appCue({ ...ON, timer: false }, { timerEndsAt: T0 + 5000, timerRangAt: T0 }, T0, DOCK)).toBeNull();
    expect(appCue({ ...ON, browser: false }, { downloadAt: T0 }, T0, DOCK)).toBeNull();
  });

  test("music: it goes to the mini player on the Dock, grooves for a while, then sits and listens", () => {
    const first = appCue(ON, playing(), T0 + 1000, DOCK)!;
    expect(first).toMatchObject({ app: "music", floor: "dock", pose: "groove", note: true });
    expect(first.x).toBeCloseTo(DOCK.x + DOCK.w * 0.9, 5);
    const later = appCue(ON, playing(), T0 + GROOVE_MS + 1, DOCK)!;
    expect(later).toMatchObject({ pose: "sit", note: true, floor: "dock" });
  });

  test("music: no mini player on the Dock (or no Dock), it joins in where it stands", () => {
    const sig = playing();
    sig.music!.spot = null;
    expect(appCue(ON, sig, T0 + 1000, DOCK)).toMatchObject({ pose: "groove" });
    expect(appCue(ON, sig, T0 + 1000, DOCK)!.x).toBeUndefined();
    expect(appCue(ON, playing(), T0 + 1000, null)!.floor).toBeUndefined();
  });

  test("music: paused, it sits a little while, then goes back to its own business; a new song starts a new groove", () => {
    let m = musicSignal(null, { status: "playing", trackKey: "a" }, T0);
    expect(m).toMatchObject({ playing: true, since: T0 });
    m = musicSignal(m, { status: "playing", trackKey: "a" }, T0 + 5000);
    expect(m!.since).toBe(T0);
    m = musicSignal(m, { status: "playing", trackKey: "b" }, T0 + 60_000);
    expect(m!.since).toBe(T0 + 60_000);
    m = musicSignal(m, { status: "paused", trackKey: "b" }, T0 + 70_000);
    expect(appCue(ON, { music: m }, T0 + 71_000, DOCK)).toMatchObject({ pose: "sit", note: false });
    expect(appCue(ON, { music: m }, T0 + 70_000 + GROOVE_MS + 1, DOCK)).toBeNull();
    expect(musicSignal(null, { status: "paused", trackKey: "" }, T0)).toBeNull();
  });

  test("timers: it watches the last minute and is pleased once when one rings; labels are never part of it", () => {
    const ends = timerSignal([
      { endsAtMs: T0 + 90_000, paused: false, done: false },
      { endsAtMs: T0 + 30_000, paused: false, done: false },
      { endsAtMs: T0 + 1000, paused: true, done: false },
      { endsAtMs: null, paused: false, done: true },
    ]);
    expect(ends).toBe(T0 + 30_000);
    expect(appCue(ON, { timerEndsAt: T0 + TIMER_WATCH_MS + 5000 }, T0, DOCK)).toBeNull();
    expect(appCue(ON, { timerEndsAt: ends }, T0, DOCK)).toMatchObject({ app: "timer", pose: "lookUp" });
    expect(appCue(ON, { timerRangAt: T0 }, T0 + 100, DOCK)!.once).toMatchObject({ pose: "happy", at: T0 });
    expect(appCue(ON, { timerRangAt: T0 }, T0 + ONCE_FRESH_MS + 1, DOCK)).toBeNull();
  });

  test("a download finishing and Lens listening each have their cue, and every cue has a plain line", () => {
    expect(appCue(ON, { downloadAt: T0 }, T0 + 10, DOCK)).toMatchObject({ app: "browser" });
    expect(appCue(ON, { listening: true }, T0, DOCK)).toMatchObject({ app: "voice", pose: "lookUp" });
    for (const sig of [playing(), { timerEndsAt: T0 + 2000 }, { timerRangAt: T0 }, { downloadAt: T0 }, { listening: true }] as AppSignals[]) {
      const line = cueLine(appCue(ON, sig, T0 + 50, DOCK));
      expect(line).toBeTruthy();
      expect(line).not.toMatch(/[—]/);
    }
    expect(cueLine(null)).toBeNull();
  });
});

describe("the pet acts on it", () => {
  const MID: PetPersonality = { energy: 0.5, curiosity: 0.5, shyness: 0.5, playfulness: 0.5, sleepiness: 0.5 };
  const world = worldFrom({ width: 1600, height: 900, dock: DOCK, windows: [], walkOn: { dock: true, topbar: false, windows: false } });
  const inp = (extra: Partial<StepInputs>): StepInputs =>
    ({ dt: 16, level: "passive", world, pointer: null, pointerNearMs: 0, magic: null, personality: MID, idleMs: 0, petted: false, ...extra });

  test("from the ground it walks under the Dock, hops up, walks to the player and stays there", () => {
    const rng = petRng(11);
    let s: PetState = { ...newPetState(world), x: 100, y: 900, onFloor: true };
    const cue = { x: DOCK.x + DOCK.w * 0.9, floor: "dock" as const, pose: "groove" as const };
    let t = 0;
    for (; t < 60_000 && !s.perched; t += 16) s = step(s, inp({ cue, now: T0 + t }), rng);
    expect(s.perched).toBe(true);
    expect(s.y).toBe(DOCK.y);
    expect(Math.abs(s.x - cue.x)).toBeLessThan(2);
    // It stays, and the groove is a pleased hop and a beat standing.
    const poses = new Set<string>();
    for (let i = 0; i < 400; i++, t += 16) { s = step(s, inp({ cue, now: T0 + t }), rng); poses.add(s.pose); expect(Math.abs(s.x - cue.x)).toBeLessThan(2); }
    expect([...poses].sort()).toEqual(["happy", "idle"]);
    // The song ends: it is free again.
    s = step(s, inp({ cue: null, now: T0 + t }), rng);
    expect(s.perched).toBe(false);
  });

  test("at Resting it never walks to the player; no Dock, it holds the pose where it stands", () => {
    const rng = petRng(11);
    let s: PetState = { ...newPetState(world), x: 100, y: 900, onFloor: true };
    for (let t = 0; t < 5000; t += 16) s = step(s, inp({ level: "resting", cue: { x: 1000, floor: "dock", pose: "sit" }, now: T0 + t }), rng);
    expect(s.x).toBe(100);
    const bare = worldFrom({ width: 1600, height: 900, windows: [], walkOn: { dock: true, topbar: false, windows: false } });
    let b: PetState = { ...newPetState(bare), x: 300 };
    for (let t = 0; t < 2000; t += 16) b = step(b, { ...inp({ cue: { x: 1000, floor: "dock", pose: "sit" }, now: T0 + t }), world: bare }, rng);
    expect(b.x).toBe(300);
    expect(b.pose).toBe("sit");
  });

  test("the desk: a one-off plays once per event, and the note shows only on the player while it plays", () => {
    const ENV: PetEnv = { fullscreen: false, game: false, locked: false, presenting: false, dnd: false, meeting: false, focus: false, onBattery: false, batterySaver: false, reducedMotion: false, idleMs: 0 };
    const desk = createDesk(STARTER_PETS[0], 5);
    const facts = (now: number, cue: DeskFacts["cue"]): DeskFacts => ({
      settings: { ...DEFAULT_PET_SETTINGS, enabled: true, level: "passive", active: STARTER_PETS[0].id, apps: ON },
      env: ENV, magic: null, now, cue,
      world: { width: 1600, height: 900, scale: 1, work: { x: 0, y: 0, w: 1600, h: 900 }, dock: DOCK, topBar: null, windows: [] },
    });
    tickDesk(desk, facts(T0, null));
    const once = { app: "timer" as const, once: { pose: "happy" as const, ms: 1400, at: T0 } };
    expect(tickDesk(desk, facts(T0 + 16, once)).draw!.pose).toBe("happy");
    for (let t = 32; t < 3000; t += 16) tickDesk(desk, facts(T0 + t, once));
    expect(tickDesk(desk, facts(T0 + 3000, once)).draw!.pose).not.toBe("happy");
    // The pet's home is the right end of the Dock; a cue there perches it at once.
    const home = desk.state!.x;
    let f = tickDesk(desk, facts(T0 + 3016, { app: "music", x: home, floor: "dock", pose: "sit", note: true }));
    for (let t = 3032; t < 5000 && !f.note; t += 16) f = tickDesk(desk, facts(T0 + t, { app: "music", x: home, floor: "dock", pose: "sit", note: true }));
    expect(f.note).toBe(true);
    expect(tickDesk(desk, facts(T0 + 5016, null)).note).toBe(false);
  });
});
