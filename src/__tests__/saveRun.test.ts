// Save this run (docs/plans/conduct-lens.md §5): which steps are offered, the name it starts with,
// where saved routines show, and that only the person can save one.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CONSENT_TOOL } from "../ai/contract";
import type { AiRequestState, AiToolCard } from "../ai/surfaceApi";
import { fromSurface, withUndone } from "../lensmagic/agent/harness";
import { nameFrom, stepsToSave } from "../lensmagic/agent/stepsToSave";
import { EMPTY_STORE, matchRoutine, runnable } from "../lensmagic/magicApi";

const read = (f: string) => readFileSync(join(import.meta.dir, "..", "..", f), "utf8");
const card = (id: string, tool: string, ok: boolean | null, extra: Partial<AiToolCard> = {}): AiToolCard => ({
  id: "a", call_id: id, tool, args: { n: id }, summary: tool, risk: "low",
  ...(ok === null ? {} : { result: { id: "a", call_id: id, ok, message: "", undo_id: `u-${id}` } }),
  ...extra,
});
const state = (tools: AiToolCard[]): AiRequestState => ({ id: "a", phase: "done", text: "", provider: "local", model: "", tools });

describe("Save as routine", () => {
  test("offers only steps that worked and still stand, with their exact details", () => {
    const tools = [
      card("1", CONSENT_TOOL, true),
      card("2", "set_volume", true),
      card("3", "launch_app", false),
      card("4", "snap_window", true),
      card("5", "close_app", null, { decision: "denied", risk: "medium" }),
      card("6", "set_dnd", true),
    ];
    const run = withUndone(fromSurface("x", state(tools), { startedAt: 1 }), { "u-4": { state: "undone" }, "u-6": { state: "kept" } });
    expect(stepsToSave(tools, run)).toEqual([
      { tool: "set_volume", args: { n: "2" } },
      { tool: "set_dnd", args: { n: "6" } },
    ]);
  });

  test("starts from the ask as a name", () => {
    expect(nameFrom("set up my desk for writing.")).toBe("Set up my desk for writing");
    expect(nameFrom("Movie night\n\nAlso: dim it")).toBe("Movie night");
    const long = nameFrom("open Spotify and Notepad side by side then quiet everything for an hour");
    expect(long).toBe("Open Spotify and Notepad side by side");
  });

  test("saved routines run by name, newest first, and hide with the flag", () => {
    const store = {
      ...EMPTY_STORE,
      routines: [{ id: "r-1", name: "Focus", steps: ["volume 20"] }],
      saved_runs: [{ id: "run-1", name: "Old", steps: [] }, { id: "run-2", name: "Movie night", steps: [] }],
    };
    expect(runnable(store, true).map((r) => r.id)).toEqual(["run-2", "run-1", "r-1"]);
    expect(runnable(store, false).map((r) => r.id)).toEqual(["r-1"]);
    expect(matchRoutine("run movie night", runnable(store, true))?.id).toBe("run-2");
    expect(runnable(null, true)).toEqual([]);
  });

  test("no agent tool can save a routine", () => {
    for (const f of ["src-tauri/src/ai/tools.rs", "src-tauri/src/control/tools.rs"]) expect(read(f)).not.toMatch(/save_run|add_run/);
  });

  test("builds hide it until it has been tried on a real PC; Lens Live shows it", () => {
    expect(read("vite.config.ts")).toContain('__LENS_SAVE_RUN__: JSON.stringify(command === "serve" || process.env.LENS_SAVE_RUN === "1")');
  });
});
