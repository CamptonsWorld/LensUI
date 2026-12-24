// Lens Buddy: the talk of a window the Buddy is in. Its choices (store.ts) go in, and what is said can
// change them: dressed or named by saying so, or told something to remember. The studio and Desk Buddy
// both talk through this.
import type { ClipPick } from "./clip";
import type { BuddyEngine } from "./engine";
import { nameNow, styleNow, tidyName } from "./store";
import type { Dressing } from "./talk/dress";
import type { TalkPorts } from "./talk/ports";
import { TEMPER_HELLO } from "./temper";
import { useTalk, type Talk } from "./talk/useTalk";
import type { BuddySettingsHandle } from "./useBuddySettings";
import { wearNow } from "./wear";
import type { DeskSwitch } from "./useDesk";

/**
 * `onKept` gets words that were not answered. `onDress` is called just before its look changes. With
 * `desk`, it stands on the desktop or goes from it by saying so. With `clip`, asking for a clip of it
 * opens the panel that makes one.
 */
export function useBuddyTalk(
  engine: BuddyEngine,
  ports: TalkPorts,
  { settings, patch }: Pick<BuddySettingsHandle, "settings" | "patch">,
  onKept: (text: string) => void,
  { desk, onDress, clip }: { desk?: DeskSwitch | null; onDress?: () => void; clip?: (act: ClipPick | null) => void } = {},
): Talk {
  const { brain, speak, voice, acts, followUp, temper, level } = settings;
  const dress = ({ name, ...to }: Dressing) => {
    if (to.style) onDress?.();
    patch({ ...to, ...(name ? { name: tidyName(name) } : {}) });
    // Another Buddy says hello, a new manner shows itself, and a new look gets a smile.
    if (to.style) engine.perform(name ? "hello" : "smile");
    else if (to.temper) engine.perform(TEMPER_HELLO[to.temper]);
  };
  return useTalk(engine, ports, {
    name: nameNow(settings), brain, speak, voice, acts, followUp, temper, onKept, desk, clip,
    dress: { now: styleNow(settings), saved: settings.saved, level, shown: () => wearNow(styleNow(settings), engine), change: dress },
    memory: { now: settings.memory, change: (memory) => patch({ memory }) },
  });
}
