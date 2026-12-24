// What a lesson's `event:` checks wait for (guide/*.md). A few things say so themselves
// (`guideEvent`). The search box and Lens Voice tell every window what they do already, so a lesson
// listens to that. Until 0.7.7 nobody said four of these, and those steps never ticked themselves off.
import { listen } from "@tauri-apps/api/event";
import { quiet } from "../failsafe/calls";
import { VOICE_EVENTS, type VoiceApplyEvent, type VoiceResultEvent } from "../voice/contract";
import { GUIDE_EVENTS } from "./coach";

/** Every event a lesson can wait for. */
export const LESSON_EVENTS = ["palette-opened", "command-intent", "voice-intent", "voice-ask", "phone-paired", "arcade-played"] as const;

/** Calls `add` with the name of each one as it happens. Returns how to stop. */
export function followLesson(add: (name: string) => void): () => void {
  const opened = ({ payload }: { payload: boolean }) => payload === true && add("palette-opened");
  const offs = [
    listen<string>(GUIDE_EVENTS.event, ({ payload }) => add(String(payload))),
    // Alt+Space opens the box the person chose: the Dock's, the Top Bar's or a window of its own.
    listen<boolean>("lens://dock-search-open", opened),
    listen<boolean>("lens://topbar-search-open", opened),
    listen<VoiceResultEvent>(VOICE_EVENTS.result, ({ payload }) => payload.status === "done" && add("voice-intent")),
    listen<VoiceApplyEvent>(VOICE_EVENTS.apply, ({ payload }) => payload.action === "ask" && add("voice-ask")),
  ];
  return () => {
    for (const off of offs) off.then((stop) => stop(), quiet);
  };
}
