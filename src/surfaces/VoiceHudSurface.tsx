// The "voicehud" window: a transparent, always-on-top strip above the Dock (or under the Top
// Bar) that hosts the voice HUD. Lens shows it while no Dock can show voice (src-tauri/src/voice/
// view.rs, docs/VOICE.md); clicks beside the card go to the app underneath.

import { useEffect, useRef } from "react";
import { useLensState } from "../hooks/useLensState";
import { VoiceHud } from "../voice/VoiceHud";
import { useVoiceHud } from "../voice/useVoiceHud";
import { useNoticeArea } from "./noticeWindow";

export function VoiceHudSurface() {
  useLensState(); // theme tokens
  const { state, commands, onButton, closeHelp } = useVoiceHud();
  const root = useRef<HTMLDivElement>(null);
  useNoticeArea("voicehud", root, ".lv-card, .lv-help");
  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeHelp();
        onButton("cancel");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={root}>
      <VoiceHud state={state} commands={commands} onButton={onButton} onCloseHelp={closeHelp} />
    </div>
  );
}
