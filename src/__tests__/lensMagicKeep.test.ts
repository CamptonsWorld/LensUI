import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { KEEP_RUN_MS, stillFresh } from "../lensmagic/model";
import { handedCards, handOver } from "../command/handover";
import type { AgentRun } from "../lensmagic/agent/harness";

const read = (p: string) => readFileSync(join(import.meta.dir, "../..", p), "utf8").replace(/\r\n/g, "\n");

const run = (over: Partial<AgentRun> = {}): AgentRun => ({
  source: "desktop",
  goal: "open Notes and snap it left",
  phase: "done",
  steps: [
    { id: "1", label: "Open Notes", state: "ok", undoId: undefined },
    { id: "2", label: "Snap Notes to the left", state: "failed", detail: "That didn't work." },
  ],
  answer: "Notes is open.",
  by: "local · qwen3:4b",
  startedAt: 1,
  endedAt: 2,
  ...over,
});

describe("Lens Magic keeps what it just did", () => {
  test("a finished run shows on the next open for a while; one still going always does", () => {
    expect(stillFresh(1_000, 1_000 + KEEP_RUN_MS - 1)).toBe(true);
    expect(stillFresh(1_000, 1_000 + KEEP_RUN_MS)).toBe(false);
    expect(stillFresh(undefined, 9e12)).toBe(true);
    const s = read("src/lensmagic/LensMagicSurface.tsx");
    expect(s).toContain("askLiveRef.current || stillFresh(a?.endedAt, Date.now()) ? a : null");
    // A routine still running keeps its steps and its Stop button.
    expect(s).toMatch(/if \(!routineLiveRef\.current && !stillFresh\(routineEndedAt\.current, Date\.now\(\)\)\) \{\n\s+setRunningRoutine\(null\);/);
  });

  test("Open in Command shows the run as it was and asks nothing again", () => {
    const cards = handedCards(handOver(run()), 5);
    expect(cards.map((c) => c.kind)).toEqual(["user", "action", "action", "answer"]);
    expect(cards[0]).toMatchObject({ text: "open Notes and snap it left" });
    expect(cards[2]).toMatchObject({ title: "Snap Notes to the left", ok: false });
    expect(cards[3]).toMatchObject({ text: "Notes is open.", status: "done", provider: "local", model: "qwen3:4b", reqId: null });
    expect(handedCards(handOver(run({ phase: "error", error: "No connection.", answer: "", steps: [] })), 5)[1]).toMatchObject({ status: "error", error: "No connection." });
    expect(handedCards(handOver(run({ phase: "stopped", answer: "" })), 5).at(-1)).toMatchObject({ status: "cancelled" });
    // Only its own question goes over, never `run`.
    const s = read("src/lensmagic/LensMagicSurface.tsx");
    const open = s.slice(s.indexOf("async function openInCommand"), s.indexOf("const QUICK_ICON"));
    expect(open).not.toContain("run: true");
    expect(s).toContain("openInCommand(askUndo.run)");
  });
});
