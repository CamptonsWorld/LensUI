// The "conversation" window: conversation mode as a large panel or full screen. Lens shows it when
// a conversation starts and hides it when it ends (docs/VOICE.md › Conversation mode).

import { useEffect } from "react";
import { useLensState } from "../hooks/useLensState";
import { Conversation } from "../voice/Conversation";
import { useConversation } from "../voice/useConversation";

export function ConversationSurface() {
  useLensState(); // theme tokens
  const c = useConversation();
  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
  }, []);
  if (!c.state.open) return null;
  return (
    <Conversation
      state={c.state}
      view={c.view}
      levels={c.levels}
      elapsedMs={c.elapsedMs}
      reducedMotion={c.reducedMotion}
      onMute={c.toggleMute}
      onStop={c.stop}
      onClose={c.close}
    />
  );
}
