// Lens Buddy studio: the words and the choices. Pure, so a test can read every label without a
// window. What is remembered between visits lives in src/buddy/store.ts.
import type { ClipAct, ClipBehind, ClipKind, ClipShape } from "../clip";
import type { Five } from "../five";
import { MATERIAL_COPY, PALETTE_COPY, lookFor } from "../looks";
import { MOVES, moveById, type MoveGroup } from "../moves";
import { outfitOn } from "../outfits";
import { skyLine } from "../outside";
import type { Drawing } from "../render/drawing";
import type { Seat } from "../seat";
import { BUDDY_FILE_EXT, buddyFileName } from "../share";
import { STICKERS, type StickerEdge, type StickerFor } from "../sticker";
import type { StudioTab } from "../store";
import type { Goal } from "../../types/generated";
import { STAY_HERE } from "../talk/going";
import type { Bubble, TalkState } from "../talk/machine";
import { TAUGHT_MAX, TAUGHT_SECONDS, type TaughtMove } from "../taught";
import type { TogetherKind } from "../together";
import {
  DEFAULT_RIG,
  type AttentionSource, type BuddyEyes, type BuddyHair, type BuddyLevel, type BuddyRig, type BuddyStyle, type BuddyTemper, type MagicState, type SignShows, type TalkPhase, type WearColour, type WearSlot,
} from "../types";
import type { Sky } from "../useOutside";
import { WHY_OFF } from "../sense";
import { aSign } from "../sign";
import type { MicStatus } from "../voice";
import { AUTO_WEAR, NO_WEAR, aThing, autoCopy, wearById, wearingWords } from "../wear";
import type { Sight } from "./useSight";

// ── The panels ─────────────────────────────────────────────────────────────────────────────────

export const TAB_COPY: Record<StudioTab, { label: string; line: string }> = {
  look: { label: "Look", line: "What it is made of, and its colours." },
  body: { label: "Body", line: "How it is built, from head to feet." },
  face: { label: "Face", line: "Its hair, eyes, lashes and mouth." },
  outfit: { label: "Outfit", line: "A whole outfit, or one thing in each place." },
  moves: { label: "Moves", line: "Its personality, and everything it can do." },
  voice: { label: "Voice", line: "Who answers, and how it sounds." },
};

// ── The look ───────────────────────────────────────────────────────────────────────────────────

export const EYES_COPY: Record<BuddyEyes, string> = { pill: "Pill", round: "Round", wide: "Wide", dot: "Dot" };

export const HAIR_COPY: Record<BuddyHair, string> = {
  none: "None", crop: "Crop", bob: "Bob", waves: "Waves", pony: "Ponytail", bun: "Bun", long: "Long",
};

/** What each colour is called on hair. */
export const HAIR_COLOUR_COPY: Record<WearColour, string> = {
  look: "Its look's colour", ink: "Black", silver: "Grey", snow: "White", brown: "Brown", red: "Red", orange: "Ginger", gold: "Blonde", green: "Green", blue: "Blue", violet: "Violet", pink: "Pink",
};

/** The places colours come from besides the sets, and what the panel says about them. */
export const OWN_COPY = {
  from: "Take the colours from",
  accent: { label: "Accent", name: "Your accent colour, from Settings. It changes when that does." },
  wallpaper: { label: "Wallpaper", name: "Six colours from your wallpaper" },
  picture: { label: "Picture", name: "Six colours from a picture you pick. The picture stays on this PC." },
  mix: { label: "Mix", name: "Mix six new colours that go together" },
  each: "Colour by colour",
  noPicture: "That file has no picture in it that can be read.",
  noWallpaper: "Your wallpaper couldn't be read. Pick a picture instead.",
} as const;

/** The name of a style's look: the ready-made one it matches, or its two halves. */
export function lookName(style: Pick<BuddyStyle, "material" | "palette">): string {
  return lookFor(style.material, style.palette)?.label ?? `${MATERIAL_COPY[style.material].label}, ${PALETTE_COPY[style.palette].label}`;
}

/** The line under the ready-made looks: the chosen one's own, or what a mix of the person's is made of. */
export function lookLine(style: Pick<BuddyStyle, "material" | "palette">): string {
  const made = lookFor(style.material, style.palette);
  if (style.palette === "own") return `Your own colours, in ${MATERIAL_COPY[style.material].label.toLowerCase()}.`;
  return made ? made.line : `Your own mix: ${MATERIAL_COPY[style.material].label.toLowerCase()} in ${PALETTE_COPY[style.palette].label}.`;
}

/** How many things the person has put on it. A place that follows Lens has none of its own. */
export const wornCount = (style: Pick<BuddyStyle, "wear">): number => Object.values(style.wear).filter((id) => wearById(id) !== null).length;

/** The line under one place's choices: what the chosen thing is. */
export function wearLine(id: string, auto: string): string {
  if (id === NO_WEAR) return "";
  return wearById(id)?.line ?? auto;
}

/** What is on the sign it holds up (sign.ts), under the pictures of what goes in a hand. */
export const SIGN_COPY = {
  on: "What is on the sign",
  shows: { words: "Your words", time: "The time", timer: "Your timer" } satisfies Record<SignShows, string>,
  words: "Words on the sign",
  lines: { time: "A clock, set by your PC.", timer: "It counts down your next timer in Lens, and it's up for as long as one runs." } satisfies Record<Exclude<SignShows, "words">, string>,
} as const;

/** What the Outfit panel shows one of at a time: whole outfits, or everything there is for one place. */
export type OutfitPlace = "outfits" | WearSlot;

/** The word under each place's picture. */
export const PLACE_COPY: Record<OutfitPlace, string> = { outfits: "Outfits", head: "Head", face: "Face", neck: "Neck", back: "Back", hand: "Hand" };

/** The Outfit panel's headings. */
export const OUTFIT_COPY = { places: "Outfits, or one place at a time", now: "For this time of year", rest: "For any day", own: "Your own mix." } as const;

/** The switch over the outfits. */
export const SKY_COPY = {
  title: "Dress for the weather",
  line: "An umbrella in the rain, a scarf in the cold. It looks at your Dashboard's Weather widget every half hour.",
  waits: "Looking it up. It wears what fits once it knows.",
  none: "There's no Weather widget on your Dashboard yet. Add one with your place, and it goes by that.",
  show: "Show me",
} as const;

/** The line under it: what it does, and once it is on, what the weather is. */
export const skyWords = (on: boolean, sky: Sky): string => (!on ? SKY_COPY.line : sky === "none" ? SKY_COPY.none : sky === null ? SKY_COPY.waits : skyLine("sky", sky));

/** What a screen reader says for a place: its word, and what is on there now ("Head. Wearing a cap."). */
export function placeName(place: OutfitPlace, style: Pick<BuddyStyle, "wear">): string {
  const word = PLACE_COPY[place];
  if (place === "outfits") {
    const on = outfitOn(style);
    return on ? `${word}. ${on.label} is on.` : word;
  }
  const id = style.wear[place];
  if (id === AUTO_WEAR) return `${word}. ${autoCopy(place)?.label ?? ""}.`;
  const item = wearById(id);
  return item ? `${word}. Wearing ${aThing(item)}.` : `${word}. Nothing on.`;
}

// ── How lively ─────────────────────────────────────────────────────────────────────────────────

/** The ladder's steps, in the words Lens already uses for them, and what each means for the Buddy. */
export const LEVEL_COPY: Record<BuddyLevel, { label: string; line: string }> = {
  resting: { label: "Resting", line: "Keeps still. Blinks now and then, and waits to be called." },
  passive: { label: "Passive", line: "Breathes, blinks and follows your pointer." },
  lively: { label: "Lively", line: "Also looks around, tilts its head and stretches by itself." },
  showtime: { label: "Showtime", line: "The most life: it waves, smiles and dances by itself too." },
};

/** Its tempers (temper.ts). On screen the choice is called its personality. */
export const TEMPER_COPY: Record<BuddyTemper, { label: string; line: string }> = {
  calm: { label: "Calm", line: "Steady and quiet. This is how it comes." },
  curious: { label: "Curious", line: "Its eyes are everywhere, and now and then it asks you something back." },
  sleepy: { label: "Sleepy", line: "Heavy lids, slow moves and short answers." },
  playful: { label: "Playful", line: "Quick, smiling, and fond of a small joke." },
};

// ── The moves ──────────────────────────────────────────────────────────────────────────────────

/** What it does its moves with, one shown at a time. "Lens" is where the Buddy shows what Lens is doing. */
export type MovePart = "body" | "dances" | "hands" | "face" | "head" | "lens";
export const MOVE_PARTS: readonly { id: MovePart; label: string; groups: readonly MoveGroup[]; across: 3 | 4; line?: string }[] = [
  { id: "body", label: "Body", groups: ["body"], across: 3 },
  { id: "dances", label: "Dances", groups: ["dances"], across: 3 },
  { id: "hands", label: "Hands", groups: ["hands"], across: 4 },
  { id: "face", label: "Face", groups: ["face", "eyes"], across: 4 },
  { id: "head", label: "Head", groups: ["head", "rest"], across: 4 },
  { id: "lens", label: "Lens", groups: [], across: 3, line: "What it shows while Lens works." },
];
export const MOVES_COPY = {
  all: "Everything it can do",
  parts: "Its moves, one part of it at a time",
  row: "One after the other",
  rowLine: "Say several in a row, and how often or how long. \"Stand still\" ends them.",
} as const;

export interface LensStateButton {
  id: Exclude<MagicState, "idle">;
  label: string;
  key: string;
  /** Stays until pressed again. The others play once. */
  holds: boolean;
}

/** One button for each thing Lens can be doing. The labels are the ones the pet's bubble uses. */
export const LENS_STATES: readonly LensStateButton[] = [
  { id: "thinking", label: "Thinking", key: "1", holds: true },
  { id: "acting", label: "Working on it", key: "2", holds: true },
  { id: "waiting", label: "Needs your OK", key: "3", holds: true },
  { id: "done", label: "Done", key: "4", holds: false },
  { id: "error", label: "Hit a snag", key: "5", holds: false },
];

export const lensStateForKey = (key: string): LensStateButton | null => LENS_STATES.find((s) => s.key === key) ?? null;

/** The key that plays or stops the reel. */
export const REEL_KEY = "0";
/** The key that jumps to the box you talk to it in, as it jumps to the search box elsewhere in Lens. */
export const TALK_KEY = "/";

// ── Moves of the person's own ──────────────────────────────────────────────────────────────────

/** Copying the person, and being taught a move (CopyMe.tsx, LessonCard.tsx). */
export const SIGHT_COPY = {
  title: "Your moves",
  copy: "Copy me",
  teach: "Teach it a move",
  line: "It does what you do with your head, face and arms. The camera's picture stays on this PC and isn't kept.",
  full: `It knows ${TAUGHT_MAX} moves of yours, and no more fit. Take one away to teach it another.`,
  chip: "Camera on",
  chipLabel: "Camera on. Press to turn it off.",
  starting: "Opening the camera.",
  looking: "Looking for you. Sit where the camera can see your face.",
  waits: "Looking for you. The count starts once the camera can see you.",
  copying: "Copying you. Press Esc to stop.",
  ready: "Get ready",
  show: "Show it now",
  name: "What do you call it?",
  watch: "Watch it again",
  keep: "Keep it",
  again: "Do it over",
  drop: "Don't keep it",
  replaces: "This takes the place of the one you gave that name before.",
  ours: "It has a move by that name. Say it, and it does yours.",
  kept: (name: string): string => `Kept. Press ${name} in Moves, or say "do ${name.toLowerCase()}".`,
} as const;

/** The line at the foot of the stage about the camera, or "". While a move is counted in or named, the card says it. */
export function sightLine({ phase, lesson }: Pick<Sight, "phase" | "lesson">): string {
  if (phase === "off" || (lesson && lesson.at !== "wait")) return "";
  if (phase === "starting") return SIGHT_COPY.starting;
  return lesson ? SIGHT_COPY.waits : phase === "looking" ? SIGHT_COPY.looking : SIGHT_COPY.copying;
}

/** What a screen reader is told about it, a line for each time something changes and none for each second. */
export function sightNews({ phase, why, lesson }: Pick<Sight, "phase" | "why" | "lesson">): string {
  if (lesson?.at === "count") return `${SIGHT_COPY.ready}.`;
  if (lesson?.at === "show") return `${SIGHT_COPY.show}. You have ${TAUGHT_SECONDS} seconds.`;
  if (lesson?.at === "name") return SIGHT_COPY.name;
  return sightLine({ phase, lesson }) || why;
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** Whether one of `others` has that name. One of its own moves can: said by that name, the one it was taught is played. */
export const moveNameTaken = (name: string, others: readonly TaughtMove[]): boolean => others.some((m) => same(m.name, name));

/** What a move is called when the person gives it no name: "My move", "My move 2". */
export function freeMoveName(taught: readonly TaughtMove[]): string {
  const name = (n: number): string => (n === 1 ? "My move" : `My move ${n}`);
  let n = 1;
  while (taught.some((m) => same(m.name, name(n)))) n++;
  return name(n);
}

// ── What it is doing ───────────────────────────────────────────────────────────────────────────

/** The short line in the header: the one thing the Buddy is doing now. */
export function statusOf(s: {
  asleep: boolean; magic: MagicState; attention: AttentionSource; level: BuddyLevel; reel: boolean; talk: TalkPhase;
  /** It is copying the person. */
  copying?: boolean;
  /** What it is doing together with them. */
  together?: TogetherKind | null;
  /** The hand it holds up for theirs, and what it sits on. */
  offers?: Five | null; seated?: Seat | null;
  /** It walks over the desktop. */
  walks?: boolean;
  /** A ring is up round something in one of their apps. */
  shows?: boolean;
  /** The step the answer is on, if it is doing something. */
  doing?: string; waits?: boolean;
}): string {
  if (s.reel) return "Playing the reel";
  if (s.talk === "listening") return "Listening";
  if (s.talk === "thinking") return s.waits ? "Needs your OK" : s.doing ? "Working on it" : "Thinking of an answer";
  if (s.talk === "speaking") return "Speaking";
  if (s.shows) return "Showing you";
  if (s.together) return TOGETHER_COPY.status[s.together];
  if (s.offers) return FIVE_COPY[s.offers].status;
  if (s.walks) return "On its way";
  if (s.asleep) return "Asleep";
  switch (s.magic) {
    case "thinking": return "Thinking";
    case "acting": return "Working on it";
    case "waiting": return "Needs your OK";
    case "done": return "Done";
    case "error": return "Hit a snag";
    case "idle": break;
  }
  if (s.copying) return "Copying you";
  if (s.attention === "pad") return "Following the look pad";
  if (s.attention === "pointer") return "Looking at your pointer";
  return s.seated ? "Sitting" : s.level === "resting" ? "Resting" : "Awake";
}

/** While it holds up a hand: what it is doing, and what the person can do about it. */
const FIVE_COPY: Record<Five, { status: string; hint: string }> = {
  highFive: { status: "Holding up a hand for yours", hint: "Click it to high five." },
  fistBump: { status: "Holding out a fist for yours", hint: "Click it to bump fists." },
  downLow: { status: "Holding out a hand for yours", hint: "Click it, if you're quick enough." },
};

/** How long the stage says why the Buddy moves in fewer steps here, before the line goes back to what a person can do with it. */
export const PROCESSOR_NOTE_MS = 14_000;

/**
 * The one line at the foot of the stage: what the person can do with the Buddy right now. `slow` is for
 * the first moments on a PC whose graphics card can't draw it.
 */
export function hintFor(s: { reel: boolean; asleep: boolean; level: BuddyLevel; follow: boolean; talk: TalkPhase; slow?: boolean; together?: boolean; offers?: Five | null }): string {
  if (s.reel) return `Showing what it can do. Press ${REEL_KEY} to stop.`;
  if (s.talk === "listening") return "Listening. Let go to send, or tap the microphone again.";
  if (s.talk !== "idle" || s.together) return "";
  if (s.offers) return FIVE_COPY[s.offers].hint;
  if (s.asleep) return "Asleep. Click it, or press Z, to wake it.";
  if (s.slow) return "Drawn without the graphics card, so it moves less smoothly. A driver update usually fixes that.";
  if (s.level === "resting") return "Resting. It keeps still until you call it. Click its head, or press a key.";
  if (s.follow) return "It follows your pointer. Drag to turn it, or stroke its head.";
  return "Drag to turn it, or stroke its head.";
}

/** What a screen reader hears for the picture itself. */
export function pictureLabel(name: string, style: BuddyStyle, status: string): string {
  const worn = wearingWords(style, aSign(style));
  return `${name}, a Lens Buddy: a soft figure with two bright eyes, in the ${lookName(style)} look${worn ? `, wearing ${worn}` : ""}. ${status}.`;
}

// ── The talk ───────────────────────────────────────────────────────────────────────────────────

/** What the box under the Buddy says before anything is typed. */
export const sayPlaceholder = (name: string): string => `Say something to ${name}`;

/** What the speech bubble says while there are no words to show yet. */
export const BUBBLE_WAIT: Record<"heard" | "thinking", string> = { heard: "Listening", thinking: "Thinking" };

/** What the bubble's keys for an answer are called. */
export const ANSWER_KEYS = { show: "Show me", offer: "Do it for me", stop: "Stop", next: "Next" } as const;

/** What it does together with the person (TogetherNow.tsx, and the Moves panel). */
export const TOGETHER_COPY = {
  title: "Together",
  line: "It goes along with you, and ends by itself.",
  status: { breathe: "Breathing with you", stretch: "Stretching with you", eyes: "Looking away with you" } satisfies Record<TogetherKind, string>,
  of: (at: number, of: number): string => `${at} of ${of}`,
  left: " left",
  aloud: "Say it aloud",
  start: "Start",
  stop: "Stop",
  pause: "Pause",
  go: "Go on",
  next: "Next",
} as const;

/** Time left, as on a timer: "1:20". */
export const clockLeft = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/**
 * What a screen reader is told about the talk, one whole line at a time. Nothing while the microphone is
 * open, because it would hear it. Nothing of an answer still being written. And nothing of one its own
 * voice says (`aloud`), or of what they do together where that is said aloud.
 */
export function newsOf(bubble: Bubble | null, s: Pick<TalkState, "doing" | "show" | "offer" | "choices" | "known" | "walk" | "together" | "ring" | "trouble" | "learned">, aloud: boolean): string {
  if (!bubble || bubble.kind === "heard" || (bubble.kind === "reply" && aloud)) return "";
  const { together, ring } = s;
  if (bubble.kind === "step") {
    const keys = [ANSWER_KEYS.stop, ring?.never ? "" : ANSWER_KEYS.offer, ANSWER_KEYS.next].filter(Boolean);
    return [s.trouble ?? "", ring?.aloud ? "" : bubble.text, ring?.known ? "" : `Keys: ${keys.join(", ")}.`].filter(Boolean).join(" ");
  }
  if (bubble.kind === "together") return !together || (together.aloud && !together.paused) ? "" : together.kind === "breathe" && !together.paused ? `${together.say}.` : `${together.say}. ${together.how}`;
  if (bubble.kind === "thinking") return s.doing ? bubble.text : BUBBLE_WAIT.thinking;
  if (bubble.kind === "trouble") return bubble.text;
  const step = s.walk?.here ? s.walk : null;
  // The keys under it, which are the next thing before the talk box. In a lesson and in a game they stay
  // the same, so they are named the first time.
  const opens = together && together.at < 0;
  const keys = [step && step.at === 0 ? step.out : "", opens ? TOGETHER_COPY.stop : "", opens ? TOGETHER_COPY.start : "", s.show ? ANSWER_KEYS.show : "", s.offer ? (s.offer.label ?? ANSWER_KEYS.offer) : "", ...(s.known ? [] : s.choices), step && step.at === 0 ? "Next" : ""].filter(Boolean);
  const steps = s.learned?.steps.length ? `${s.learned.steps.map((line, i) => `${i + 1}, ${line}`).join(". ")}.` : "";
  return [step ? `${step.at + 1} of ${step.of}.` : "", bubble.text, steps, keys.length ? `Keys: ${keys.join(", ")}.` : ""].filter(Boolean).join(" ");
}

/** The lines under the talk panel's headings. */
export const TALK_COPY = {
  brain: "Who answers when you talk to it. Plain commands run at once, whichever you pick.",
  acts: "Do things on this PC",
  actsLine: "It opens apps, presses buttons, types and changes Lens for you. Sending, deleting and installing wait for your OK.",
  tryLine: "Try one. It goes in the box, and you press Send.",
  aloud: "Say answers aloud",
  aloudLine: "It speaks its answers as well as showing them.",
  followUp: "Keep listening after it answers",
  followUpLine: "Speak once, then carry on talking. It stops when you say nothing, or say \"that's all\".",
  noVoice: "There is no voice here, so answers are shown, not spoken.",
  name: "Name",
  nameLine: "What it answers to. You can change it whenever you like.",
  kept: "This talk isn't kept. It is gone when you close the window, unless you copy it or save it first.",
  copy: "Copy",
  copied: "Copied.",
  notCopied: "Lens couldn't reach the clipboard. Save it as text instead.",
  save: "Save as text",
  saved: "Saved as text.",
  empty: "Nothing has been said yet.",
  forget: "Forget this talk",
  learn: "Learn Lens",
  learnLine: "One step at a time. It points at each place, and waits while you try it.",
  play: "Play",
  playLine: "Short games and lucky picks. It plays them by itself, so they work offline.",
  memory: "What it remembers",
  memoryLine: "Only what you tell it to. Say \"remember that I like tea\" or \"call me Sam\", and \"forget that\" to take it back.",
  memoryKept: "Kept on this PC. When an AI brain answers, it gets these lines too. A Buddy you share never carries them.",
  memoryClear: "Forget everything",
} as const;

/** How it sounds (SoundPick.tsx). */
export const SOUND_COPY = {
  own: "Lens Voice",
  speed: "Speed",
  pitch: "Pitch",
  speeds: { slower: "Slower", usual: "Usual", quicker: "Quicker" },
  pitches: { lower: "Lower", usual: "Usual", higher: "Higher" },
  /** Said in the voice that was just picked. */
  sample: (name: string): string => `I'm ${name}, and this is how I sound.`,
  more: (n: number): string => `Show all ${n} voices`,
  box: "The ones marked Voicebox are yours, made in Voicebox and running on this PC.",
  boxHow: "Run Voicebox on this PC and the voices you made in it show here too.",
  boxAway: "Voicebox isn't running, so Lens Voice speaks until it is.",
  boxOwn: "A Voicebox voice has its own speed and pitch.",
  gone: (name: string): string => `${name} isn't on this PC any more, so Lens Voice speaks.`,
} as const;

/** How much it remembers, for the closed section's one line. */
export const memoryCount = (n: number): string => (n ? `${n} ${n === 1 ? "thing" : "things"}` : "Nothing yet");

/** Asked in the Look panel while Windows has a contrast theme on. */
export const CONTRAST_COPY = {
  title: "Match your contrast theme",
  line: "Windows has a contrast theme on, so it's drawn in that theme's colours. Turn this off to see the look you picked.",
} as const;

/** The switch that puts it on the desktop: in the studio's settings and on its Settings page. */
export const DESK_COPY = {
  title: "On the desktop",
  out: "Stand on my desktop",
  line: "Click it to talk, and drag it to move it. On the Dock it sits, behind the Dock it peeks out. It hides for games and full screen.",
  goesLine: "It comes out for these. You can say them to it too.",
  /** The keys that send it there, and what the longest of them says to it in full (talk/going.ts). */
  places: { pointer: "Come here", follow: "Follow me", dock: "On the Dock", walk: "Go for a walk" } satisfies Partial<Record<Goal, string>>,
  dockSay: "Sit on the Dock",
  size: "Size",
  /** It answers to its name in the whole of Lens (src-tauri/src/buddy/called.rs). */
  call: (name: string): string => `Type "${name}, dance" in Lens search, or say it to Lens Voice, and it answers there.`,
  film: "Show it in recordings",
  filmLine: "In screenshots and screen sharing too. Off, only you can see it.",
} as const;

/** It stands in Lens Voice's conversation (SpokenTalk.tsx). */
export const SPOKEN_COPY = {
  label: "Stand in spoken talks",
  line: "Talk with Lens out loud and your Buddy is in the panel: it listens, thinks and speaks along.",
  /** The key in the corner of the panel itself. */
  key: (name: string, there: boolean): string => `${there ? "Hide" : "Show"} ${name}`,
} as const;

export type DeskMenuId = "studio" | "sign" | "stay" | "peek" | "size" | "film" | "hour" | "away";
/** How it is on the desktop: it shows in recordings, peeks out from an edge of the screen, holds a sign, comes along with the pointer. */
export interface DeskIs {
  filmed: boolean;
  peeks?: boolean;
  signed?: boolean;
  follows?: boolean;
}
/** A right click on it there. A plain one opens its talk box. Size has two keys of its own. */
export const deskMenu = ({ filmed, peeks, signed, follows }: DeskIs): readonly { id: DeskMenuId; label: string; line?: string }[] => [
  { id: "studio", label: "Open the studio" },
  ...(signed ? [{ id: "sign" as const, label: "Put the sign down" }] : []),
  follows ? { id: "stay", label: STAY_HERE.label! } : { id: "peek", label: peeks ? "Stand in the open" : "Peek over the Dock" },
  { id: "size", label: "Size" },
  { id: "film", label: filmed ? "Leave out of recordings" : "Show in recordings" },
  { id: "hour", label: "Hide for an hour" },
  { id: "away", label: "Put away", line: "Bring it back in Settings › Lens Buddy." },
];

/** Things to say, for a first try. Lens answers all of them itself, so they work with any brain. */
export const TRY_SAYING: readonly string[] = [
  "open Notepad", "type hello in Notepad", "read this window to me", "show me how to hide the Dock", "what's using my memory", "hide the Dock and mute Spotify", "tell me when the download is done",
  "what did I miss", "what's my day like",
  "remember that as morning", "dress up as a wizard", "turn blue and pink", "hold a sign that says back in five", "I'll be back in ten minutes",
];

/** For a tour or a lesson. The Guide's own steps answer these, so they press nothing and need no switch. */
export const TRY_LEARNING: readonly string[] = ["show me around", "teach me voice control", "what can you teach me"];

/** For a break. It plays all of these by itself, with any brain. */
export const TRY_PLAYING: readonly string[] = ["rock paper scissors", "Simon says", "guess the number", "flip a coin", "roll two dice", "pick between tea and coffee"];

/** Moves in a row (talk/moving.ts), which no key can play. Offered in the Moves panel. */
export const TRY_MOVING: readonly string[] = ["do a backflip, then take a bow", "do ten jumping jacks", "dance for a minute", "hug me for ten seconds", "sit down and give me a high five"];
/** Where there is a desktop to stand on. */
export const TRY_GOING: readonly string[] = ["go for a walk", "sit on the Dock and wave"];

/** Words that got no answer go back in the talk box, unless the person has typed something new there. */
export const backInBox = (typed: string, unanswered: string): string => (typed.trim() ? typed : unanswered);

// ── A clip to post ─────────────────────────────────────────────────────────────────────────────

/** The words on the panel that makes one (ClipMaker.tsx). */
export const CLIP_COPY = {
  make: { clip: "Make a clip", picture: "Make a picture", sticker: "Make a sticker" } satisfies Record<ClipKind, string>,
  group: "Group picture",
  back: "Back to sharing",
  kind: "What to make",
  kinds: { clip: "Clip", picture: "Picture", sticker: "Sticker" } satisfies Record<ClipKind, string>,
  who: "Who is in it",
  everyone: "Everyone",
  only: (name: string): string => `Only ${name}`,
  act: (many: boolean): string => (many ? "What they do" : "What it does"),
  more: "More",
  fewer: "Fewer",
  behind: (many: boolean): string => (many ? "Behind them" : "Behind it"),
  grounds: { colour: "Colour", dark: "Dark", light: "Light", wallpaper: "Wallpaper", none: "Nothing" } satisfies Record<ClipBehind, string>,
  shape: "Shape",
  shapes: { square: "Square", tall: "Tall", wide: "Wide" } satisfies Record<ClipShape, string>,
  goes: "Where it goes",
  places: { chat: "A chat", discord: "Discord sticker", emoji: "Emoji" } satisfies Record<StickerFor, string>,
  edge: "Edge",
  edges: { white: "White", black: "Black", none: "None" } satisfies Record<StickerEdge, string>,
  words: "Words",
  wordsAt: "Where the words go",
  wordsOver: (sticker: boolean): string => (sticker ? "On it" : "Over it"),
  wordsSign: "On a sign",
  wordsLike: "Happy birthday, Sam",
  save: "Save",
  copy: "Copy",
  making: "Making it",
  stop: "Stop",
  stopped: "Stopped. Nothing was saved.",
  saved: (file: string): string => `Saved as ${file}.`,
  /** Where to add it once it is saved, in the app's own words. */
  addIt: { chat: "", discord: " Add it in Discord under Server Settings › Stickers.", emoji: " Add it where your chat app keeps its emoji." } satisfies Record<StickerFor, string>,
  copied: { clip: "Copied. Paste it in a chat.", picture: "Copied. Paste it anywhere.", sticker: "Copied. Paste it in a chat, and it moves." } satisfies Record<ClipKind, string>,
  notCopied: "Lens couldn't put it on the clipboard. Save it instead.",
  failed: {
    clip: "The clip couldn't be made this time. Try again, or save a picture instead.",
    picture: "The picture couldn't be made this time. Try again.",
    sticker: "The sticker couldn't be made this time. Try again.",
  } satisfies Record<ClipKind, string>,
  tooLarge: "It comes out larger than that app takes. Pick a shorter move, or fewer of them in it.",
  noEncoder: "This browser can't make an MP4. Save a picture instead.",
  noWallpaper: "Your wallpaper couldn't be opened. Pick another one.",
  notDrawn: "The Buddy can't be drawn here, so there is nothing to save.",
} as const;

/** What it does in a clip, on its key. In a picture, once round to show itself from every side is standing and looking at you. */
export const actLabel = (act: ClipAct, picture = false): string => (act === "round" ? (picture ? "Stand still" : "Turn round") : moveById(act).label);

/** What the file is: "3.6 seconds, 1080 × 1080, no sound. It goes round without a jump." */
export const clipLine = (seconds: number, [w, h]: readonly [number, number]): string =>
  `${seconds.toFixed(1)} seconds, ${w} × ${h}, no sound. It goes round without a jump.`;

/** "2160 × 2160, at the best moment of the move." */
export const pictureLine = ([w, h]: readonly [number, number], act: ClipAct): string =>
  `${w} × ${h}${act === "round" ? "." : ", at the best moment of the move."}`;

/** "3.5 seconds, 320 × 320, 1.2 MB. A GIF, so it moves wherever you paste it." Its size once it is made. */
export function stickerLine(goes: StickerFor, seconds: number, bytes: number | null): string {
  const { size } = STICKERS[goes];
  const what = {
    chat: "A GIF, so it moves wherever you paste it.",
    discord: "Inside the 512 KB Discord takes.",
    emoji: "Inside what Slack, Teams and Discord take.",
  }[goes];
  return `${seconds.toFixed(1)} seconds, ${size} × ${size}${bytes === null ? "" : `, ${bytes < 1e6 ? `${Math.round(bytes / 1000)} KB` : `${(bytes / 1e6).toFixed(1)} MB`}`}. ${what}`;
}

/** "pip-wave-hello.mp4", "pip-and-friends-cheer.png", "pip-clap.gif" */
export const clipFileName = (name: string, act: ClipAct, { kind = "clip", goes = "chat", others = false }: { kind?: ClipKind; goes?: StickerFor; others?: boolean } = {}): string =>
  buddyFileName(name).replace(
    BUDDY_FILE_EXT,
    `${others ? "-and-friends" : ""}-${actLabel(act, kind === "picture").toLowerCase().replace(/ /g, "-")}.${kind === "clip" ? "mp4" : kind === "picture" ? "png" : STICKERS[goes].file}`,
  );

/** Who is in it, and what they do, for anyone who can't see it: "Pip and Nova: Wave hello". */
export const clipName = (names: readonly string[], act: ClipAct, picture = false): string =>
  `${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]}: ${actLabel(act, picture)}`;

// ── How it is drawn ───────────────────────────────────────────────────────────────────────────

/** "Drawn by NVIDIA GeForce RTX 3070 in 0.8 ms, about 60 times a second." */
export function drawnLine({ card, byProcessor, ms, fps, sharp }: Pick<Drawing, "card" | "byProcessor" | "ms" | "fps" | "sharp">): string {
  const by = byProcessor ? "your processor" : card || "your graphics card";
  const took = ms === null ? "" : ` in ${ms < 9.95 ? ms.toFixed(1) : Math.round(ms)} ms`;
  // To the nearest five, so the line holds still while it is read.
  const often = fps > 12 ? `about ${Math.round(fps / 5) * 5}` : `${Math.max(1, Math.round(fps))}`;
  return `Drawn by ${by}${took}, ${often} times a second.${sharp < 1 ? " A little less fine than your screen, so it keeps up." : ""}`;
}

// ── The microphone that only measures loudness ─────────────────────────────────────────────────

/** What the row says under its switch. */
export function micLine(status: MicStatus): string {
  switch (status) {
    case "listening": return "Listening for how loud you are. Nothing is recorded or sent.";
    case "starting": return "Asking Windows for the microphone.";
    case "denied": return "Windows didn't allow the microphone. Allow it in Windows Settings › Privacy › Microphone, then try again.";
    case "unavailable": return "No microphone was found.";
    case "off": return "It leans in when you speak and nods when you finish. Only loudness is measured.";
    default: return WHY_OFF[status];
  }
}

// ── The tuning panel ───────────────────────────────────────────────────────────────────────────

export interface RigBar {
  key: "leftEye" | "rightEye" | "smile" | "glow" | "glowWidth";
  label: string;
}

/** Fill bars, 0 to 100. */
export const RIG_BARS: readonly RigBar[] = [
  { key: "leftEye", label: "Left eye" },
  { key: "rightEye", label: "Right eye" },
  { key: "smile", label: "Smile" },
  { key: "glow", label: "Glow" },
  { key: "glowWidth", label: "Glow reach" },
];

export interface RigKnob {
  key: "size" | "lens" | "shading";
  label: string;
  line: string;
  /** The knob's own range, and how it maps onto the rig's value. */
  min: number;
  max: number;
  toRig: (knob: number) => number;
  fromRig: (rig: number) => number;
}

const pct = { toRig: (v: number) => v / 100, fromRig: (v: number) => Math.round(v * 100) };

export const RIG_KNOBS: readonly RigKnob[] = [
  // Each line is the knob's two ends, short enough to sit under it on one line.
  { key: "size", label: "Head size", line: "Small to large", min: 80, max: 120, ...pct },
  { key: "lens", label: "Lens", line: "Flat to wide", min: 0, max: 100, ...pct },
  { key: "shading", label: "Shading", line: "Flat to soft", min: 0, max: 100, ...pct },
];

/** True when nothing in the tuning panel has been moved. */
export const rigIsDefault = (rig: BuddyRig): boolean =>
  (Object.keys(DEFAULT_RIG) as (keyof BuddyRig)[]).every((k) => Math.abs(rig[k] - DEFAULT_RIG[k]) < 0.005);

/** Where the look pad points, in words. `x` and `y` are −1…1, +y up. */
export function padWords(x: number, y: number): string {
  const h = x > 0.33 ? "right" : x < -0.33 ? "left" : "";
  const v = y > 0.33 ? "up" : y < -0.33 ? "down" : "";
  if (!h && !v) return "Straight ahead";
  return `Looking ${[v, h].filter(Boolean).join(" and ")}`;
}
