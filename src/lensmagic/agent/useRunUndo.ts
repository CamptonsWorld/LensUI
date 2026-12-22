// Undo for a run's steps (docs/plans/conduct-lens.md §4). Lens Core says which steps can be taken
// back (a step's `undoId`) and how it went; this only keeps the answer beside the step.
import { useCallback, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { withUndone, undoableSteps, type AgentRun, type UndoneSteps } from "./harness";

interface UndoneAll {
  undone: string[];
  text: string;
}

export function useRunUndo(run: AgentRun): { run: AgentRun; note: string; undo: (stepId: string) => void; undoAll: () => void } {
  const [undone, setUndone] = useState<UndoneSteps>({});
  // The line about the last "Undo all", until the next run (a run is its start time).
  const [said, setSaid] = useState<{ run: number; text: string }>({ run: 0, text: "" });
  const shown = withUndone(run, undone);

  const undo = useCallback(
    (stepId: string) => {
      const id = run.steps.find((s) => s.id === stepId)?.undoId;
      if (!id) return;
      setUndone((u) => ({ ...u, [id]: { state: "busy" } }));
      invoke<string>("control_undo", { id })
        // Lens kept part of it: its words say which part. A plain undo needs only "Undone".
        .then((text) => setUndone((u) => ({ ...u, [id]: { state: "undone", note: text.startsWith("Undid part") ? text : undefined } })))
        .catch((e) => setUndone((u) => ({ ...u, [id]: { state: "kept", note: String(e) } })));
    },
    [run],
  );

  const undoAll = useCallback(() => {
    const ids = undoableSteps(shown).map((s) => s.undoId!);
    setUndone((u) => ({ ...u, ...Object.fromEntries(ids.map((id) => [id, { state: "busy" as const }])) }));
    invoke<UndoneAll>("control_undo_all", { ids })
      .then((r) => {
        setUndone((u) => ({ ...u, ...Object.fromEntries(ids.map((id) => [id, { state: r.undone.includes(id) ? ("undone" as const) : ("kept" as const) }])) }));
        setSaid({ run: run.startedAt, text: r.text });
      })
      .catch((e) => {
        setUndone((u) => Object.fromEntries(Object.entries(u).filter(([id]) => !ids.includes(id))));
        setSaid({ run: run.startedAt, text: String(e) });
      });
  }, [shown, run.startedAt]);

  return { run: shown, note: said.run === run.startedAt ? said.text : "", undo, undoAll };
}
