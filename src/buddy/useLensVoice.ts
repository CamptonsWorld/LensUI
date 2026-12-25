// Lens Buddy: its mouth and Lens's voice. Whatever Lens says, in a talk or by itself, a Buddy that is
// seen speaking opens its mouth as far as the voice is loud (src/voice/loudness.ts).
import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { logFail, quiet } from "../failsafe/calls";
import { VOICE_EVENTS, type VoiceSpeechEvent } from "../voice/contract";
import type { BuddyEngine } from "./engine";

export function useLensVoice(engine: BuddyEngine): void {
  useEffect(() => {
    const heard = listen<VoiceSpeechEvent>(VOICE_EVENTS.speech, ({ payload }) => {
      if (payload.sound) engine.sound(payload.sound);
    });
    heard.catch(logFail("Lens Buddy", "follow Lens's voice"));
    return () => void heard.then((stop) => stop()).catch(quiet);
  }, [engine]);
}
