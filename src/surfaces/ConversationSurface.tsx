// The "conversation" window: conversation mode as a large panel or full screen. Lens Core shows,
// places and hides it (src-tauri/src/app/conversation.rs; docs/VOICE.md › Conversation mode).

import React, { useEffect } from "react";
import { BUDDY_ON } from "../features";
import { useFading } from "../hooks/useFading";
import { useLensState, useSurfaceGlide } from "../hooks/useLensState";
import { Conversation } from "../voice/Conversation";
import { useConversation } from "../voice/useConversation";

/** The panel with a Lens Buddy in it, in a build that has one. */
const SpokenTalk = BUDDY_ON ? React.lazy(() => import("../buddy/SpokenTalk")) : null;

/** The window fades out in less than this, whatever the page or Lens Core is busy with. */
const FADED_MS = 600;

export function ConversationSurface() {
  useLensState(); // theme tokens
  const glide = useSurfaceGlide("conversation");
  const c = useConversation();
  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
  }, []);
  const [talk] = useFading(
    c.state.open && !c.state.unseen
      ? {
          state: c.state,
          view: c.view,
          levels: c.levels,
          voiceNow: c.voiceNow,
          elapsedMs: c.elapsedMs,
          reducedMotion: c.reducedMotion,
          onMute: c.toggleMute,
          onStop: c.stop,
          onClose: c.close,
        }
      : null,
    FADED_MS,
  );
  if (!talk) return null;
  const plain = <Conversation {...talk} glide={glide} />;
  if (!SpokenTalk) return plain;
  return (
    <React.Suspense fallback={plain}>
      <SpokenTalk {...talk} glide={glide} />
    </React.Suspense>
  );
}
