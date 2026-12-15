// Lens Buddy: the Claude plan brain's setup, inside Lens. Lens Core says whether the person's own
// Claude Code is on this PC and signed in (`claude_plan_status` runs `claude auth status`), and
// opens Claude Code's own sign-in in a window of its own (`claude_plan_sign_in`). Lens never sees
// the sign-in. The same two commands are behind Lens chat's setup (src/browser/ChatPage.tsx).
import { invoke } from "@tauri-apps/api/core";
import { readPlan, type PlanPort } from "./plan";

/** The Claude plan port for a Lens window. */
export function lensPlanPort(): PlanPort {
  return {
    status: () => invoke<unknown>("claude_plan_status").then(readPlan),
    signIn: () => invoke<void>("claude_plan_sign_in").then(() => undefined),
    // Asked inside a promise: a window with no clipboard (a page that isn't secure has none)
    // refuses the way a denied write does, and the person is told to copy the command by hand.
    copy: async (text) => {
      await navigator.clipboard.writeText(text);
    },
  };
}
