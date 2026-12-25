// Lens Buddy: what is kept. One small note holds every choice about the Buddy: what it is called and
// how it looks, how lively it is, how it talks, and what the person asked it to remember. The studio
// window and the Lens Buddy page in Settings both read and write this note, so they can
// never disagree, and a change in one shows in the other at once (windows of Lens share storage,
// the way Lens Chat's do).
//
// Two things are never kept: the talk itself, and whether the microphone or the camera is on (they start
// off every time, and only the person turns them on, CAMPTON_PHILOSOPHY §7.4). About the person it keeps only the lines they told
// it to (talk/remember.ts); each is on show in its Voice panel, where it can be taken out.
import { BODY_COPY, BUDDY_NAME, styleFor, readStyle } from "./style";
import { AUTO_WEAR, NO_WEAR } from "./wear";
import type { BuddyBrain, ClaudeWhich } from "./talk/brains";
import { BUDDY_BRAINS, CLAUDE_WHICH } from "./talk/brains";
import { readMemory } from "./talk/remember";
import { BUDDY_PITCHES, BUDDY_SPEEDS, type BuddyPitch, type BuddySound, type BuddySpeed } from "./sounds";
import { readTaught, type TaughtMove } from "./taught";
import {
  BUDDY_LEVELS, BUDDY_SHOTS, BUDDY_TEMPERS, BUDDY_WHO,
  type BuddyLevel, type BuddyShot, type BuddyStyle, type BuddyTemper,
} from "./types";

/** The studio's panels, one job each. Look first: its colours are the first thing a person changes. */
export type StudioTab = "look" | "body" | "face" | "outfit" | "moves" | "voice";
export const STUDIO_TABS: readonly StudioTab[] = ["look", "body", "face", "outfit", "moves", "voice"];
/** Where the studio's older panels went, so a person comes back to the same place. */
const OLD_TABS: Record<string, StudioTab> = { colour: "look", shape: "body", wear: "outfit", talk: "voice", share: "look", more: "look" };

/**
 * A Buddy the person made and kept: its name and how it looks, and with them the voice it had, which
 * AI answered for it, and its temper. It stays on this PC. Only the name and the look ever go to
 * someone else (share.ts).
 */
export interface SavedBuddy {
  id: string;
  name: string;
  style: BuddyStyle;
  /** "" is the default voice. Not there on one kept before voices were: it speaks in the voice in use. */
  voice?: string;
  speed?: BuddySpeed;
  pitch?: BuddyPitch;
  /** Not there on one kept before they were: it answers, and is, the way the last one did. */
  brain?: BuddyBrain;
  temper?: BuddyTemper;
}
/** No more than this many are kept. */
export const SAVED_MAX = 12;

export interface BuddySettings {
  /** What the person calls their Buddy. "Buddy" until they say otherwise. */
  name: string;
  /** How it looks. */
  style: BuddyStyle;
  level: BuddyLevel;
  /** How it carries itself, and the manner it answers in (temper.ts). */
  temper: BuddyTemper;
  shot: BuddyShot;
  /** Looks at the pointer while it is over the stage. */
  follow: boolean;
  /** Keeps its look where Windows has a contrast theme on. Off, it is drawn in that theme's colours. */
  ownColours: boolean;
  /** The panel the studio last had open. */
  tab: StudioTab;
  /** Which AI answers when the person talks to it. */
  brain: BuddyBrain;
  /** Which Claude answers when that is Claude on the person's Claude plan. */
  claude: ClaudeWhich;
  /** Says its answers aloud as well as showing them. */
  speak: boolean;
  /** The voice it speaks in, where there is a choice (sounds.ts). "" is the default voice. */
  voice: string;
  /** How quickly it speaks, and how high. */
  speed: BuddySpeed;
  pitch: BuddyPitch;
  /** After it answers something you said aloud, it listens once more, so a talk needs one press. */
  followUp: boolean;
  /** Does what the person asks on this PC, through Lens Magic's tools and cards. Off, it only talks. */
  acts: boolean;
  /** What the person asked it to remember, in their own words (talk/remember.ts). */
  memory: readonly string[];
  /** Stands in the panel while the person talks with Lens out loud (SpokenTalk.tsx). */
  spoken: boolean;
  /** Dresses for the weather, which means looking it up every half hour (useOutside.ts). Off until the person turns it on. */
  weather: boolean;
  /** The day of its last "Happy birthday" or "Happy New Year", so one window says it, once ("2027-03-05", or ""). */
  wished: string;
  /** Buddies the person made and kept, newest first. */
  saved: SavedBuddy[];
  /** Moves they taught it (taught.ts), newest first. Every Buddy of theirs knows them. */
  taught: readonly TaughtMove[];
}

/** A name is short enough for a header and a speech bubble. */
export const NAME_MAX = 20;

export function defaultSettings(): BuddySettings {
  return {
    name: BUDDY_NAME,
    style: styleFor("ray"),
    level: "passive",
    temper: "calm",
    shot: "full",
    follow: true,
    ownColours: false,
    tab: "look",
    brain: "lens",
    claude: "balanced",
    speak: true,
    voice: "",
    speed: "usual",
    pitch: "usual",
    followUp: false,
    acts: true,
    memory: [],
    spoken: false,
    weather: false,
    wished: "",
    saved: [],
    taught: [],
  };
}

/** Where the note is kept, and where wave 1 kept its smaller one. */
export const SETTINGS_KEY = "lens.buddy.v2";
export const OLD_SETTINGS_KEY = "lens.buddy.v1";

/**
 * Which set of starting looks a note was written against. A note says how each Buddy looks in full,
 * so it cannot say whether a look was chosen or was only how that Buddy started out. When a
 * starting look changes, this number goes up, and an older note that still holds the old starting
 * look is taken to mean "as she comes" and gets the new one. Anything else in it is left alone.
 *
 *   1  There were two Buddies, Ray and Iris; Iris started with a bob.
 *   2  Iris started with Waves.
 *   3  One Buddy, named by the person. A note of two Buddies keeps the one that was out, with its
 *      look and its name; the other, where it had been changed from how it came, is kept among the
 *      kept Buddies, so nothing is lost.
 *   4  The head and the hand follow Lens (wear.ts, `wearNow`) until the person puts something there,
 *      or picks Nothing. A place that still holds the old start, nothing, follows it too: before
 *      this, nothing on the head was what put headphones on with music.
 */
export const SETTINGS_EDITION = 4;

const oneOf = <T extends string>(all: readonly T[], v: unknown, otherwise: T): T =>
  typeof v === "string" && (all as readonly string[]).includes(v) ? (v as T) : otherwise;

function parse(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    // Damaged text is the same as none: the defaults stand in.
    return null;
  }
}

/** A name as the person typed it, tidied: one line, no longer than a header can hold. Empty gives the default back. */
export function tidyName(value: unknown): string {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim() : "";
  return text || BUDDY_NAME;
}

/** The names the two Buddies came with, before there was one Buddy the person names. */
const FIRST_NAMES: Record<string, string> = { ray: "Ray", iris: "Iris" };

/** A name from a note of two Buddies: the name it came with is the default now, anything else is the person's. */
function oldName(value: unknown, who: string): string {
  const name = tidyName(value);
  return name === FIRST_NAMES[who] ? BUDDY_NAME : name;
}

/** A look from before the head and the hand followed Lens (edition 4). */
function following(style: BuddyStyle): BuddyStyle {
  const { head, hand } = style.wear;
  return { ...style, wear: { ...style.wear, head: head === NO_WEAR ? AUTO_WEAR : head, hand: hand === NO_WEAR ? AUTO_WEAR : hand } };
}

/** Whether a look is still exactly how that body came. */
function asItCame(style: BuddyStyle): boolean {
  return JSON.stringify(style) === JSON.stringify(styleFor(style.who));
}

/**
 * Stored text back to settings. Anything missing, old or damaged falls back to the default for that
 * one choice. `old` is wave 1's note: when there is no newer one, its look, liveliness and shot carry
 * over.
 */
export function readSettings(raw: string | null | undefined, old?: string | null): BuddySettings {
  const d = defaultSettings();
  const got = parse(raw);
  if (!got) {
    const was = parse(old);
    if (!was) return d;
    return {
      ...d,
      style: readStyle({ who: "ray", look: was.look }, "ray"),
      level: oneOf(BUDDY_LEVELS, was.level, d.level),
      // Wave 1 called the furthest shot "wide". It showed the head and shoulders, which is "bust" now.
      shot: was.shot === "wide" ? "bust" : oneOf(BUDDY_SHOTS, was.shot, d.shot),
      follow: typeof was.follow === "boolean" ? was.follow : d.follow,
    };
  }
  const edition = typeof got.edition === "number" ? got.edition : 1;
  const forward = (s: BuddyStyle): BuddyStyle => (edition < 4 ? following(s) : s);
  let name: string, style: BuddyStyle;
  let saved = readSaved(got.saved).map((b) => ({ ...b, style: forward(b.style) }));
  if (edition < 3 || (got.styles && typeof got.styles === "object" && !got.style)) {
    // A note of two Buddies: the one that was out stays, the other is kept if it was changed.
    const styles = (got.styles && typeof got.styles === "object" ? got.styles : {}) as Record<string, unknown>;
    const names = (got.names && typeof got.names === "object" ? got.names : {}) as Record<string, unknown>;
    const old = (who: "ray" | "iris"): BuddyStyle => {
      const s = forward({ ...readStyle({ ...(styles[who] as object | undefined), who }, who), who });
      // A note from before Waves: the bob Iris started with becomes the hair she started with after.
      if (who === "iris" && edition < 2 && s.hair === "bob") s.hair = styleFor("iris").hair;
      return s;
    };
    const out = oneOf(BUDDY_WHO, got.who, "ray");
    const other = out === "ray" ? "iris" : "ray";
    name = oldName(names[out], out);
    style = old(out);
    const left = old(other), leftName = oldName(names[other], other);
    if ((!asItCame(left) || leftName !== BUDDY_NAME) && saved.length < SAVED_MAX) {
      const id = `was${other}`;
      if (!saved.some((b) => b.id === id)) saved = [...saved, { id, name: leftName === BUDDY_NAME ? `${BODY_COPY[other].name} ${BUDDY_NAME}` : leftName, style: left }];
    }
  } else {
    name = tidyName(got.name);
    style = forward(readStyle(got.style));
  }
  return {
    name,
    style,
    level: oneOf(BUDDY_LEVELS, got.level, d.level),
    temper: oneOf(BUDDY_TEMPERS, got.temper, d.temper),
    shot: oneOf(BUDDY_SHOTS, got.shot, d.shot),
    follow: typeof got.follow === "boolean" ? got.follow : d.follow,
    ownColours: typeof got.ownColours === "boolean" ? got.ownColours : d.ownColours,
    tab: oneOf(STUDIO_TABS, typeof got.tab === "string" ? (OLD_TABS[got.tab] ?? got.tab) : got.tab, d.tab),
    brain: oneOf(BUDDY_BRAINS, got.brain, d.brain),
    claude: oneOf(CLAUDE_WHICH, got.claude, d.claude),
    speak: typeof got.speak === "boolean" ? got.speak : d.speak,
    voice: readVoice(got.voice) ?? d.voice,
    speed: oneOf(BUDDY_SPEEDS, got.speed, d.speed),
    pitch: oneOf(BUDDY_PITCHES, got.pitch, d.pitch),
    followUp: typeof got.followUp === "boolean" ? got.followUp : d.followUp,
    acts: typeof got.acts === "boolean" ? got.acts : d.acts,
    memory: readMemory(got.memory),
    spoken: typeof got.spoken === "boolean" ? got.spoken : d.spoken,
    weather: typeof got.weather === "boolean" ? got.weather : d.weather,
    wished: typeof got.wished === "string" && /^\d{4}-\d{2}-\d{2}$/.test(got.wished) ? got.wished : d.wished,
    saved,
    taught: readTaught(got.taught),
  };
}

const readVoice = (value: unknown): string | undefined => (typeof value === "string" ? value.slice(0, 80) : undefined);

function readSaved(value: unknown): SavedBuddy[] {
  if (!Array.isArray(value)) return [];
  const out: SavedBuddy[] = [];
  for (const one of value.slice(0, SAVED_MAX)) {
    if (!one || typeof one !== "object") continue;
    const v = one as Record<string, unknown>;
    const style = readStyle(v.style);
    const id = typeof v.id === "string" && /^[a-z0-9]{1,24}$/.test(v.id) ? v.id : "";
    if (!id || out.some((b) => b.id === id)) continue;
    const voice = readVoice(v.voice);
    const brain = BUDDY_BRAINS.find((b) => b === v.brain);
    const temper = BUDDY_TEMPERS.find((t) => t === v.temper);
    const speed = BUDDY_SPEEDS.find((t) => t === v.speed);
    const pitch = BUDDY_PITCHES.find((t) => t === v.pitch);
    out.push({ id, name: tidyName(v.name), style, ...(voice === undefined ? {} : { voice }), ...(speed ? { speed } : {}), ...(pitch ? { pitch } : {}), ...(brain ? { brain } : {}), ...(temper ? { temper } : {}) });
  }
  return out;
}

/** Settings with the Buddy that is out kept under its name. A Buddy already kept under that name is replaced. */
export function withSaved(s: BuddySettings, id: string): BuddySettings {
  const name = nameNow(s);
  const now = styleNow(s);
  const style: BuddyStyle = { ...now, wear: { ...now.wear }, wearColour: { ...now.wearColour }, shape: { ...now.shape } };
  const rest = s.saved.filter((b) => b.name.toLowerCase() !== name.toLowerCase() && b.id !== id);
  return { ...s, saved: [{ id, name, style, voice: s.voice, speed: s.speed, pitch: s.pitch, brain: s.brain, temper: s.temper }, ...rest].slice(0, SAVED_MAX) };
}

/** Settings without one kept Buddy. */
export function withoutSaved(s: BuddySettings, id: string): BuddySettings {
  return { ...s, saved: s.saved.filter((b) => b.id !== id) };
}

/** Settings with a kept or shared Buddy brought out, in place of the one that was out. */
export function withBuddy(s: BuddySettings, name: string, style: BuddyStyle): BuddySettings {
  return { ...s, name: tidyName(name), style: { ...style, wear: { ...style.wear }, wearColour: { ...style.wearColour }, shape: { ...style.shape } } };
}

/** How a kept Buddy sounds: its own voice as it was, or, where it was kept without one, the one in use. */
export const soundOf = (b: Partial<BuddySound>, now: BuddySound): BuddySound =>
  b.voice === undefined ? { voice: now.voice, speed: now.speed, pitch: now.pitch } : { voice: b.voice, speed: b.speed ?? "usual", pitch: b.pitch ?? "usual" };

/** Settings with a kept Buddy brought out: its voice, its AI and its temper come with it. */
export function withKept(s: BuddySettings, b: SavedBuddy): BuddySettings {
  return { ...withBuddy(s, b.name, b.style), ...soundOf(b, s), brain: b.brain ?? s.brain, temper: b.temper ?? s.temper };
}

export const writeSettings = (s: BuddySettings): string => JSON.stringify({ ...s, edition: SETTINGS_EDITION });

/** How the Buddy looks. */
export const styleNow = (s: BuddySettings): BuddyStyle => s.style;
/** What the Buddy is called. */
export const nameNow = (s: BuddySettings): string => s.name;

/** Settings with the Buddy restyled. */
export function withStyle(s: BuddySettings, style: BuddyStyle): BuddySettings {
  return { ...s, style };
}

// ── The note itself ────────────────────────────────────────────────────────────────────────────

/** Reads the note. Storage can be switched off for a window; the defaults stand in then. */
export function loadSettings(): BuddySettings {
  try {
    return readSettings(window.localStorage.getItem(SETTINGS_KEY), window.localStorage.getItem(OLD_SETTINGS_KEY));
  } catch {
    return defaultSettings();
  }
}

/** The note as it is stored, or null when this PC's window storage has none. */
export function storedNote(): string | null {
  try {
    return window.localStorage.getItem(SETTINGS_KEY) ?? window.localStorage.getItem(OLD_SETTINGS_KEY);
  } catch {
    return null;
  }
}

/** Heard in the window that saved the note. Other windows hear the browser's own "storage" event. */
export const SAVED_EVENT = "lens-buddy-saved";

/** Writes the note. With storage off or full the choices last for this visit, and that is all that is lost. */
export function saveSettings(s: BuddySettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, writeSettings(s));
    window.dispatchEvent(new Event(SAVED_EVENT));
  } catch {
    return;
  }
}

/** Calls back when another window of Lens changes the note. Returns how to stop. */
export function watchSettings(onChange: (s: BuddySettings) => void): () => void {
  const heard = (e: StorageEvent) => {
    if (e.key === SETTINGS_KEY) onChange(readSettings(e.newValue));
  };
  window.addEventListener("storage", heard);
  return () => window.removeEventListener("storage", heard);
}
