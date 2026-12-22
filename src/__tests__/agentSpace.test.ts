import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { INITIAL_RUN, type AiRunState } from "../ai/contract";
import type { AgentItem } from "../browser/agent";
import {
  elapsedLabel, fromBrowser, fromDesktop, fromSurface, narrate, presenceOf, progress, teachFor, undoableSteps, waitingStep, withUndone,
} from "../lensmagic/agent/harness";
import { PRESENCE_EVENT, samePresence } from "../lensmagic/agent/presence";

const SRC = join(import.meta.dir, "..");
const desk = (over: Partial<AiRunState>): AiRunState => ({ ...INITIAL_RUN, id: "r1", status: "running", ...over });

describe("Agent Space harness: desktop runs", () => {
  test("thinking before any step or text", () => {
    const r = fromDesktop("Tidy my windows", desk({}), { startedAt: 1 });
    expect(r.phase).toBe("thinking");
    expect(narrate(r)).toBe("Working out the steps");
    expect(presenceOf(r, 5)).toEqual({ state: "thinking", at: 5 });
  });

  test("a confirm step waits, and the presence says so with the step", () => {
    const r = fromDesktop("Close Spotify", desk({
      status: "waiting",
      steps: [{ call_id: "a", tool: "close_app", args: {}, summary: "Close Spotify", risk: "confirm", state: "awaiting" }],
    }), { startedAt: 1 });
    expect(r.phase).toBe("waiting");
    expect(waitingStep(r)?.label).toBe("Close Spotify");
    expect(waitingStep(r)?.asks).toBe(true);
    expect(narrate(r)).toBe("Needs your OK to go on");
    expect(presenceOf(r, 9)).toEqual({ state: "waiting", step: "Close Spotify", at: 9 });
  });

  test("steps count, undo only finished steps Lens can put back, teach lines come along", () => {
    const r = fromDesktop("Edge left, Code right", desk({
      steps: [
        { call_id: "a", tool: "snap_window", args: {}, summary: "Snap Edge to the left", risk: "low", state: "ok", undoId: "u1" },
        { call_id: "b", tool: "snap_window", args: {}, summary: "Snap Code to the right", risk: "low", state: "running" },
      ],
    }), { startedAt: 1 });
    expect(progress(r)).toEqual({ done: 1, total: 2 });
    expect(narrate(r)).toBe("Step 2 of 2: Snap Code to the right");
    expect(undoableSteps(r).map((s) => s.id)).toEqual(["a"]);
    expect(r.steps[0].teach).toContain("Win");
    expect(presenceOf(r, 0)).toMatchObject({ state: "acting", step: "Snap Code to the right" });
  });

  test("done, stopped, paused and errors read in plain words", () => {
    const steps = [{ call_id: "a", tool: "set_dnd", args: {}, summary: "Turn on Do not disturb", risk: "low" as const, state: "ok" as const }];
    expect(narrate(fromDesktop("g", desk({ status: "done", steps, provider: "Ollama", model: "llama3.2" }), { startedAt: 1 }))).toBe("Done in 1 step");
    expect(fromDesktop("g", desk({ status: "done", provider: "Ollama", model: "llama3.2" }), { startedAt: 1 }).by).toBe("Ollama · llama3.2");
    expect(narrate(fromDesktop("g", desk({ status: "cancelled", steps }), { startedAt: 1 }))).toBe("Stopped after 1 step");
    expect(fromDesktop("g", desk({ steps }), { startedAt: 1, paused: true }).phase).toBe("paused");
    expect(narrate(fromDesktop("g", desk({ status: "error", error: "Ollama isn't running." }), { startedAt: 1 }))).toBe("Ollama isn't running.");
  });
});

describe("Agent Space harness: Lens Browser runs", () => {
  const items: AgentItem[] = [
    { kind: "user", key: "u", text: "Find a table for two at 7", at: 100 },
    { kind: "group", key: "g", title: "Opened opentable.com", icon: "globe", host: "opentable.com", verbs: ["open", "search"], at: 101 },
    { kind: "blocked", key: "b", text: "Sign in", reason: "Lens never signs in for you", at: 102 },
  ];
  test("goal, steps and the waiting OK", () => {
    const r = fromBrowser(items, { busy: true, awaiting: "Complete reservation on opentable.com?" });
    expect(r.goal).toBe("Find a table for two at 7");
    expect(r.phase).toBe("waiting");
    expect(r.steps.map((s) => s.state)).toEqual(["ok", "skipped", "waiting"]);
    expect(r.startedAt).toBe(100);
  });
  test("finished run keeps the answer and who answered", () => {
    const r = fromBrowser([...items, { kind: "answer", key: "a", text: "Booked Nopa for 7pm.", provider: "Claude", at: 103 }], { busy: false });
    expect(r.phase).toBe("done");
    expect(r.answer).toBe("Booked Nopa for 7pm.");
    expect(r.by).toBe("Claude");
  });
});

describe("Agent Space harness: helpers and contracts", () => {
  test("elapsed time is short and tabular", () => {
    expect(elapsedLabel(12_400)).toBe("12s");
    expect(elapsedLabel(65_000)).toBe("1m 05s");
  });
  test("Undo shows only for a step Lens sent an undo id for", () => {
    const tool = (call_id: string, undo_id?: string) => ({ id: "r", call_id, tool: "set_volume", args: {}, summary: call_id, risk: "low", result: { id: "r", call_id, ok: true, message: "ok", undo_id } });
    const s = { id: "r", phase: "done", text: "", tools: [tool("a", "undo-1"), tool("b"), tool("c", "undo-3")] } as never;
    const r = fromSurface("Quieter", s, { startedAt: 1 });
    expect(undoableSteps(r).map((x) => x.id)).toEqual(["a", "c"]);
    // Undone once, it isn't offered again, and a later change that was kept says so.
    const after = withUndone(r, { "undo-1": { state: "undone" }, "undo-3": { state: "kept", note: "Volume changed again after that, so Lens left it alone." } });
    expect(undoableSteps(after)).toEqual([]);
    expect(after.steps.map((x) => x.detail)).toEqual(["Undone", undefined, "Volume changed again after that, so Lens left it alone."]);
    expect(withUndone(r, {})).toBe(r);
    expect(teachFor("nope")).toBeUndefined();
  });
  test("Pause agents shows on a run with steps, never on a plain answer", () => {
    const live = { id: "r", phase: "streaming", text: "", tools: [] };
    const step = { id: "r", call_id: "a", tool: "set_volume", args: {}, summary: "a", risk: "low" };
    expect(fromSurface("Why?", live as never, { startedAt: 1, paused: true }).phase).toBe("thinking");
    expect(fromSurface("Tidy", { ...live, tools: [step] } as never, { startedAt: 1, paused: true }).phase).toBe("paused");
  });
  test("presence event name and shape stay the pets' contract", () => {
    expect(PRESENCE_EVENT).toBe("lens-magic:presence");
    expect(samePresence({ state: "acting", step: "a", at: 1 }, { state: "acting", step: "a", at: 2 })).toBe(true);
    expect(samePresence({ state: "acting", step: "a", at: 1 }, { state: "acting", step: "b", at: 1 })).toBe(false);
  });
  test("the panel stays on Lens's materials: no blur, no glow, no gradients, tokens for motion", () => {
    const css = readFileSync(join(SRC, "lensmagic/agent/agentSpace.css"), "utf8");
    expect(css).not.toMatch(/backdrop-filter|box-shadow|gradient\(/);
    expect(css).toMatch(/as-panel-in var\(--lens-dur-open\) var\(--lens-ease-open\)/);
    expect(css).toMatch(/prefers-reduced-motion/);
  });
  test("the harness never approves: no confirm or invoke in it", () => {
    const src = readFileSync(join(SRC, "lensmagic/agent/harness.ts"), "utf8");
    expect(src).not.toMatch(/invoke\(|aiConfirmTool|confirm\(/);
  });
});

describe("Workroom: the pet takes the seat", () => {
  test("a pet sits in only with the Workroom look, pets on and a pet chosen", async () => {
    const { wantsPet } = await import("../lensmagic/agent/workroomPet");
    expect(wantsPet("workroom", { enabled: true, active: "pip" })).toBe(true);
    expect(wantsPet("matte", { enabled: true, active: "pip" })).toBe(false);
    expect(wantsPet("workroom", { enabled: false, active: "pip" })).toBe(false);
    expect(wantsPet("workroom", { enabled: true, active: null })).toBe(false);
  });
  test("every presence has a pet pose the pets know", async () => {
    const { PET_POSE_FOR } = await import("../lensmagic/agent/workroom");
    const { PET_POSES } = await import("../pets/types");
    for (const st of ["idle", "thinking", "acting", "waiting", "done", "error"] as const) expect(PET_POSES).toContain(PET_POSE_FOR[st]);
  });
  test("the look defaults to Matte everywhere", async () => {
    const { DEFAULT_AI_CONFIG } = await import("../ai/contract");
    expect(DEFAULT_AI_CONFIG.agent_skin).toBe("matte");
    const mod = readFileSync(join(SRC, "..", "src-tauri/src/ai/mod.rs"), "utf8");
    expect(mod).toContain('agent_skin: "matte".into(),');
  });
});

describe("Keep this in mind?", () => {
  test("offers one tidy line from a preference, and nothing from a plain ask", async () => {
    const { noteFrom } = await import("../lensmagic/agent/notesSuggest");
    expect(noteFrom("Call me Sam and tidy my windows")).toBe("Call me Sam.");
    expect(noteFrom("I prefer dark themes. Switch to Obsidian")).toBe("I prefer dark themes.");
    expect(noteFrom("remember that my work lives in D:\\Projects")).toBe("My work lives in D:\\Projects.");
    expect(noteFrom("Snap Edge to the left")).toBeNull();
    expect(noteFrom("open spotify")).toBeNull();
  });
  test("adds on its own line and never twice", async () => {
    const { alreadyNoted, appendNote } = await import("../lensmagic/agent/notesSuggest");
    expect(appendNote("", "Call me Sam.")).toBe("Call me Sam.");
    expect(appendNote("Keep answers short.\n\n", "Call me Sam.")).toBe("Keep answers short.\nCall me Sam.");
    expect(alreadyNoted("call me sam", "Call me Sam.")).toBe(true);
  });
  test("the flyout offers it only after a finished ask with living notes on, and saves only on Add", () => {
    const flyout = readFileSync(join(SRC, "lensmagic/LensMagicSurface.tsx"), "utf8");
    expect(flyout).toMatch(/askRun\.state\.phase === "done" && config\?\.ai\?\.living_context \? noteFrom/);
    const card = readFileSync(join(SRC, "lensmagic/agent/KeepInMind.tsx"), "utf8");
    expect(card.indexOf("livingSet(")).toBeGreaterThan(card.indexOf("const add = async"));
  });
  test("asks run in the Agent Space; Claude's own app and Magic switched off still go to Command", () => {
    const flyout = readFileSync(join(SRC, "lensmagic/LensMagicSurface.tsx"), "utf8");
    expect(flyout).toMatch(/if \(!config\?\.ai\?\.enabled \|\| viaClaudeApp\) \{\s*runInCommand\(t\)/);
    expect(flyout).toContain("handoff: true");
    expect(flyout).toContain("Open in Command");
  });
});
