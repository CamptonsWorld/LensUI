import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { logFail, quiet } from "../failsafe/calls";
import type { CatchUpAsk } from "../utils/catchUp";
import { catchUpLine } from "../utils/catchUpFacts";

/**
 * Answers Lens Core when somebody asks "what did I miss" or "what's my day like" by voice, in search or in
 * Lens Magic (src-tauri/src/catch_up.rs). Mounted once, in the notification window, which is never suspended.
 */
export function useCatchUp() {
  useEffect(() => {
    const off = listen<{ id: number; what: CatchUpAsk }>("lens://catch-up", async ({ payload: { id, what } }) => {
      const line = await catchUpLine(what).catch(logFail("Catch up", "look that up"));
      invoke("catch_up_said", { id, line: line ?? "" }).catch(logFail("Catch up", "say it"));
    });
    off.catch(logFail("Catch up", "listen for the question"));
    return () => void off.then((stop) => stop()).catch(quiet);
  }, []);
}
