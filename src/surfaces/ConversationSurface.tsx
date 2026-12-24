// The "conversation" window: conversation mode as a large panel or full screen.
// Window config and show/hide wiring: docs/VOICE.md › Conversation mode.

import React, { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { BUDDY_ON } from "../features";
import { useLensState } from "../hooks/useLensState";
import { Conversation, type ConversationProps } from "../voice/Conversation";
import { useConversation } from "../voice/useConversation";

/** The panel with a Lens Buddy in it, in a build that has one. */
const SpokenTalk = BUDDY_ON ? React.lazy(() => import("../buddy/SpokenTalk")) : null;

export function ConversationSurface() {
  useLensState(); // theme tokens
  const c = useConversation(() => {
    getCurrentWindow()
      .hide()
      .catch(() => {});
  });
  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
  }, []);
  if (!c.state.open) return null;
  const talk: ConversationProps = {
    state: c.state,
    view: c.view,
    levels: c.levels,
    elapsedMs: c.elapsedMs,
    reducedMotion: c.reducedMotion,
    onMute: c.toggleMute,
    onStop: c.stop,
    onClose: c.close,
  };
  const plain = <Conversation {...talk} />;
  if (!SpokenTalk) return plain;
  return (
    <React.Suspense fallback={plain}>
      <SpokenTalk {...talk} />
    </React.Suspense>
  );
}
