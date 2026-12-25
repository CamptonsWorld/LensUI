// Lens Buddy: the talk of a window the Buddy is in. Its choices (store.ts) go in, and what is said can
// change them: dressed or named by saying so, or told something to remember. The studio and Desk Buddy
// both talk through this.
import type { ClipWish } from "./clip";
import { dateKey, dayNow } from "./days";
import type { BuddyEngine } from "./engine";
import { entrance } from "./outfits";
import { nameNow, styleNow, tidyName } from "./store";
import type { Dressing } from "./talk/dress";
import type { TalkPorts } from "./talk/ports";
import { birthdayFrom } from "./talk/remember";
import { TEMPER_HELLO } from "./temper";
import type { CopyPort } from "./talk/copying";
import type { TalkDesk } from "./talk/runner";
import { useTalk, type Talk } from "./talk/useTalk";
import type { BuddySettingsHandle } from "./useBuddySettings";
import { wearNow } from "./wear";

const birthdayIsToday = (memory: readonly string[]): boolean => dayNow(birthdayFrom(memory)?.at ?? null, new Date()) === "birthday";

/**
 * `onKept` gets words that were not answered. `onDress` is called just before its look changes. With
 * `desk`, it stands on the desktop or goes from it by saying so. With `clip`, asking for a clip or a
 * sticker of it opens the panel that makes one. With `copying`, "copy me" does.
 */
export function useBuddyTalk(
  engine: BuddyEngine,
  ports: TalkPorts,
  { settings, patch }: Pick<BuddySettingsHandle, "settings" | "patch">,
  onKept: (text: string, heard?: boolean) => void,
  { desk, onDress, clip, copying }: { desk?: TalkDesk | null; onDress?: () => void; clip?: (wish: ClipWish) => void; copying?: CopyPort } = {},
): Talk {
  const { brain, claude, speak, voice, speed, pitch, acts, followUp, temper, level } = settings;
  const dress = ({ name, ...to }: Dressing) => {
    if (to.style) onDress?.();
    patch({ ...to, ...(name ? { name: tidyName(name) } : {}) });
    // Another Buddy says hello, a new manner shows itself, an outfit makes an entrance, and a new look gets a smile.
    if (to.style) engine.react(name ? "hello" : entrance(styleNow(settings), to.style));
    else if (to.temper) engine.react(TEMPER_HELLO[to.temper]);
  };
  return useTalk(engine, ports, {
    name: nameNow(settings), brain, claude, speak, voice, speed, pitch, acts, followUp, temper, onKept, desk, clip, copying,
    taught: { now: settings.taught, change: (taught) => patch({ taught }) },
    dress: { now: styleNow(settings), saved: settings.saved, level, weather: settings.weather, shown: () => wearNow(styleNow(settings), engine), change: dress },
    // Told today that it is their birthday, it has just said so: it doesn't say it again by itself.
    memory: { now: settings.memory, change: (memory) => patch({ memory, ...(birthdayIsToday(memory) && !birthdayIsToday(settings.memory) ? { wished: dateKey(new Date()) } : {}) }) },
  });
}
