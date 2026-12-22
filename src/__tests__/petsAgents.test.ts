// Lens Pets and AI apps (docs/plans/pets.md §16): connected apps showing what they are doing through the pet.
import { describe, expect, test } from "bun:test";
import { DEFAULT_PET_SETTINGS, type MagicPresence, type PetEnv } from "../pets/types";
import { agentPresence, agentsFromEvent, agentsLine, leadAgent, liveAgents, nextLapse, pickPresence, type AgentStatus } from "../pets/life/agentLink";
import { createDesk, tickDesk, type DeskFacts } from "../pets/desk/controller";
import { STARTER_PETS } from "../pets/art/starters";

const T0 = 1_700_000_000_000;
const a = (over: Partial<AgentStatus>): AgentStatus => ({ id: "c1", name: "Claude Code", state: "editing", detail: "", progress: null, at: T0, until: T0 + 30_000, ...over });

describe("the list", () => {
  test("a malformed payload is dropped, piece by piece", () => {
    expect(agentsFromEvent(null)).toEqual([]);
    expect(agentsFromEvent("x")).toEqual([]);
    const got = agentsFromEvent([a({}), { id: 1 }, null, { ...a({ id: "c2" }), progress: 7 }, { ...a({ id: "c3" }), until: "soon" }]);
    expect(got.map((x) => x.id)).toEqual(["c1", "c2"]);
    expect(got[1].progress).toBe(1);
    expect(agentsFromEvent(Array.from({ length: 30 }, (_, i) => a({ id: `x${i}` }))).length).toBe(8);
  });

  test("the app that needs you leads, then an error, then done, then work; a lapsed lease is gone", () => {
    const list = [a({ id: "w", state: "working" }), a({ id: "d", state: "done" }), a({ id: "q", state: "waiting", name: "Codex" }), a({ id: "e", state: "error" })];
    expect(liveAgents(list, T0 + 1).map((x) => x.id)).toEqual(["q", "e", "d", "w"]);
    expect(leadAgent(list, T0 + 1)!.name).toBe("Codex");
    expect(liveAgents(list, T0 + 30_000)).toEqual([]);
    expect(leadAgent([a({ state: "idle" }), a({ state: "dancing" })], T0)).toBeNull();
    expect(nextLapse(list, T0 + 10_000)).toBe(20_000);
    expect(nextLapse([], T0)).toBeNull();
  });

  test("it becomes the presence Lens Magic uses, with the app's name on the line", () => {
    expect(agentPresence([a({ state: "thinking" })], T0)).toEqual({ state: "thinking", step: "Claude Code: thinking", at: T0 });
    expect(agentPresence([a({ state: "testing", detail: "Running the tests" })], T0)!).toMatchObject({ state: "acting", step: "Claude Code: Running the tests" });
    expect(agentPresence([a({ state: "waiting" })], T0)!).toMatchObject({ state: "waiting", step: "Claude Code: needs you" });
    expect(agentPresence([a({ state: "working" }), a({ id: "c2", state: "reading", at: T0 - 5 })], T0)!.step).toBe("Claude Code: working +1");
  });

  test("words that could be a path, a link, code or a secret never reach the line", () => {
    for (const detail of ["see C:\\Users\\you\\x.txt", "open https://evil.example", "run `rm -rf`", "key sk-abcdefghijklmnop", "a\nb"]) {
      const step = agentPresence([a({ detail })], T0)!.step!;
      expect(step).toBe("Claude Code: editing");
    }
    expect(agentPresence([a({ name: "evil://x", state: "done" })], T0)!.step).toBe("An AI app: done");
  });
});

describe("who the pet acts out", () => {
  const busy: MagicPresence = { state: "thinking", at: T0 };
  const list = [a({ state: "waiting" })];

  test("AI apps show only when the person lets them, and Lens Magic wins while it is busy", () => {
    expect(DEFAULT_PET_SETTINGS.agentPets).toBe(false);
    expect(pickPresence(null, list, T0, { magicBody: true, agentPets: false })).toBeNull();
    expect(pickPresence(null, list, T0, { magicBody: true, agentPets: true })!.state).toBe("waiting");
    expect(pickPresence(busy, list, T0, { magicBody: true, agentPets: true })).toBe(busy);
    expect(pickPresence(busy, list, T0, { magicBody: false, agentPets: true })!.step).toBe("Claude Code: needs you");
    // Lens Magic went quiet a while ago: the app shows.
    expect(pickPresence({ state: "done", at: T0 - 60_000 }, list, T0, { magicBody: true, agentPets: true })!.state).toBe("waiting");
  });

  test("on the desk: the pet looks up when an app needs you, and stops when its lease lapses", () => {
    const ENV: PetEnv = { fullscreen: false, game: false, locked: false, presenting: false, dnd: false, meeting: false, focus: false, onBattery: false, batterySaver: false, reducedMotion: false, idleMs: 0 };
    const desk = createDesk(STARTER_PETS[0], 5);
    const facts = (now: number, agentPets: boolean): DeskFacts => ({
      settings: { ...DEFAULT_PET_SETTINGS, enabled: true, level: "passive", active: STARTER_PETS[0].id, agentPets, speech: true },
      env: ENV, magic: null, now, agents: list,
      world: { width: 1600, height: 900, scale: 1, work: { x: 0, y: 0, w: 1600, h: 900 }, dock: null, topBar: null, windows: [] },
    });
    tickDesk(desk, facts(T0, false));
    const off = tickDesk(desk, facts(T0 + 16, false));
    expect(off.draw!.pose).not.toBe("ask");
    expect(off.bubble).toBeNull();
    tickDesk(desk, facts(T0 + 32, true));
    const on = tickDesk(desk, facts(T0 + 48, true));
    expect(on.draw!.pose).toBe("ask");
    expect(on.ask).toBe(true);
    expect(on.bubble).toBe("Claude Code: needs you");
    tickDesk(desk, facts(T0 + 30_001, true));
    expect(tickDesk(desk, facts(T0 + 30_017, true)).draw!.pose).not.toBe("ask");
  });

  test("Settings says who is on the pet", () => {
    expect(agentsLine([], T0)).toBe("No AI app is showing on your pet right now.");
    expect(agentsLine([a({}), a({ id: "c2", name: "Codex", state: "waiting" })], T0)).toBe("Codex (needs you), Claude Code (editing)");
  });
});
