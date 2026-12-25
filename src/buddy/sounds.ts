// Lens Buddy: how it sounds. Each Buddy has a voice, a speed and a pitch of its own; they are kept with
// it (store.ts) and never go out with one that is shared (share.ts). The voices are Windows' own, said by
// Lens Voice, and the ones made in Voicebox, when that runs on this PC (talk/voicebox.ts).
import type { VoiceManner } from "../voice/contract";
import { VOICEBOX_PREFIX } from "./talk/voicebox";

export const BUDDY_SPEEDS = ["slower", "usual", "quicker"] as const;
export type BuddySpeed = (typeof BUDDY_SPEEDS)[number];
export const BUDDY_PITCHES = ["lower", "usual", "higher"] as const;
export type BuddyPitch = (typeof BUDDY_PITCHES)[number];

/** How a Buddy sounds. */
export interface BuddySound {
  /** "" is the voice of Lens Voice, chosen in Settings. */
  voice: string;
  speed: BuddySpeed;
  pitch: BuddyPitch;
}

/** Against the speed Lens speaks at, and against the voice's own pitch. */
const SPEED: Record<BuddySpeed, number> = { slower: 0.82, usual: 1, quicker: 1.22 };
const PITCH: Record<BuddyPitch, number> = { lower: 0.7, usual: 1, higher: 1.35 };

/** How a Windows voice is written in the Buddy's settings: this, then the voice's name. */
export const WINDOWS_PREFIX = "windows:";
export const windowsId = (name: string): string => `${WINDOWS_PREFIX}${name}`;
/** The Windows voice a setting names, or null when it names another kind of voice. */
export const windowsName = (voice: string): string | null => (voice.startsWith(WINDOWS_PREFIX) && voice.length > WINDOWS_PREFIX.length ? voice.slice(WINDOWS_PREFIX.length) : null);

/** How Lens Voice is told to say a line. Only what differs from Settings is named, so nothing is where nothing does. */
export function mannerOf({ voice, speed = "usual", pitch = "usual" }: Partial<BuddySound> & Pick<BuddySound, "voice">): VoiceManner | undefined {
  const name = windowsName(voice);
  const how: VoiceManner = {
    ...(name ? { voice: name } : {}),
    ...(speed === "usual" ? {} : { speed: SPEED[speed] }),
    ...(pitch === "usual" ? {} : { pitch: PITCH[pitch] }),
  };
  return Object.keys(how).length ? how : undefined;
}

/** What a voice is called, wherever it comes from, when nobody has a better word for it. */
export const soundName = (voice: string): string => (voice.startsWith(VOICEBOX_PREFIX) ? voice.slice(VOICEBOX_PREFIX.length) : windowsName(voice) ?? "Lens Voice");
