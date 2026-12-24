// Lens Buddy: the talk of a window the Buddy is in. Its choices (store.ts) go in, and what is said can
// change them: dressed or named by saying so, or told something to remember. The studio and Desk Buddy
// both talk through this.
import type { BuddyEngine } from "./engine";
import { nameNow, styleNow, tidyName } from "./store";
import type { Dressing } from "./talk/dress";
import type { TalkPorts } from "./talk/ports";
import { useTalk, type Talk } from "./talk/useTalk";
import type { BuddySettingsHandle } from "./useBuddySettings";
import type { DeskSwitch } from "./useDesk";

/**
 * `onKept` gets words that were not answered. `onDress` is called just before its look changes. With
 * `desk`, it stands on the desktop or goes from it by saying so.
 */
export function useBuddyTalk(
  engine: BuddyEngine,
  ports: TalkPorts,
  { settings, patch }: Pick<BuddySettingsHandle, "settings" | "patch">,
  onKept: (text: string) => void,
  { desk, onDress }: { desk?: DeskSwitch | null; onDress?: () => void } = {},
): Talk {
  const { brain, speak, voice, acts, followUp } = settings;
  const dress = ({ name, ...to }: Dressing) => {
    if (to.style) onDress?.();
    patch({ ...to, ...(name ? { name: tidyName(name) } : {}) });
    if (to.style) engine.perform("smile");
  };
  return useTalk(engine, ports, {
    name: nameNow(settings), brain, speak, voice, acts, followUp, onKept, desk,
    dress: { now: styleNow(settings), saved: settings.saved, change: dress },
    memory: { now: settings.memory, change: (memory) => patch({ memory }) },
  });
}
