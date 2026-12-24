// Lens Buddy: one line in Lens's own log on this PC that says how it is drawn here, once a window has had
// one on show for a few seconds. Nobody else is told.
import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { quiet } from "../failsafe/calls";
import { drawing, drawingLog } from "./render/drawing";

/** By then its shaders are there, the round body too on most PCs, and it has been timed. */
const SETTLED_MS = 12_000;

export function useDrawingLog(where: string): void {
  useEffect(() => {
    let since = 0;
    const stop = drawing.subscribe(() => {
      const d = drawing.now(), now = performance.now();
      if (!since || !d) since = d ? now : 0;
      if (!d || now - since < SETTLED_MS) return;
      stop();
      invoke("tester_log_push", { level: "info", area: "buddy", message: drawingLog(where, d) }).catch(quiet);
    });
    return stop;
  }, [where]);
}
