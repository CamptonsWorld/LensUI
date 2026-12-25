// The "voicehud" window: Lens Voice's panel, above the Dock or under the Top Bar. It is see-through
// and larger than what it draws; Lens Core shows it while something is drawn and lets clicks through
// everywhere else (src-tauri/src/app/notices.rs; docs/VOICE.md › The voice panel).

import { useEffect, useRef } from "react";
import { useLensState } from "../hooks/useLensState";
import { openSettingsAt } from "../update/useLensUpdate";
import { hudView, readAloud } from "../voice/hudState";
import { VoiceHud } from "../voice/VoiceHud";
import { useVoiceHud } from "../voice/useVoiceHud";
import { useNoticeArea } from "./noticeWindow";

export function VoiceHudSurface() {
  useLensState(); // theme tokens
  const { state, commands, config, onButton, closeHelp } = useVoiceHud();
  const root = useRef<HTMLDivElement>(null);
  useNoticeArea("voicehud", root, ".lv-card:not([data-leaving]), .lv-help:not([data-leaving])");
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
  const allCommands = () => {
    closeHelp();
    void openSettingsAt("handsfree#voice-commands");
  };
  return (
    <div className="lv-window" ref={root}>
      <VoiceHud state={state} commands={commands} config={config} onButton={onButton} onCloseHelp={closeHelp} onAllCommands={allCommands} />
      <div className="lv-said" role="status">
        {readAloud(hudView(state))}
      </div>
    </div>
  );
}
