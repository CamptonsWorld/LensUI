// "Pause agents" in a Lens window (docs/PRESENCE.md, src-tauri/src/presence/pause.rs). Lens Core
// holds the switch; a window only shows it and passes on the person's press.
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { quiet } from "../failsafe/calls";

export const EVT_PAUSED = "lens://presence/paused";

/** What the pause does, in the words every surface uses. */
export const PAUSED_TITLE = "Agents are paused";
export const PAUSED_NOTE = "They can't use Lens until you resume.";

export const agentsPaused = () => invoke<boolean>("agents_paused").then((v) => v === true);
/** Rejects with a plain sentence when the choice couldn't be saved; the switch has moved anyway. */
export const setAgentsPaused = (paused: boolean) => invoke<void>("agents_set_paused", { paused });

/** Whether agents are paused right now, live. */
export function useAgentsPaused(): boolean {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    let alive = true;
    // An event that arrives before the first answer is the newer of the two.
    let heard = false;
    const un = listen<{ paused?: boolean }>(EVT_PAUSED, (e) => {
      heard = true;
      if (alive) setPaused(e.payload?.paused === true);
    });
    un.then(agentsPaused)
      .then((v) => alive && !heard && setPaused(v))
      .catch(quiet);
    return () => {
      alive = false;
      un.then((f) => f()).catch(quiet);
    };
  }, []);
  return paused;
}
