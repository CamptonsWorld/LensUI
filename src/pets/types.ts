// Lens Pets: the shared contract between the art engine (src/pets/art), the behaviour model (src/pets/life),
// the pet surface (src/surfaces/PetSurface.tsx), the Rust side (src-tauri/src/pets) and MCP/AI makers.
// Plan and study log: docs/plans/pets.md. Keep this file small and stable; every module imports from here.

/** The presence ladder, shared with Lens Magic (CAMPTON_PHILOSOPHY.md §7.3). Ordered from quietest. */
export type PetLevel = "off" | "resting" | "passive" | "lively" | "showtime";
export const PET_LEVELS: readonly PetLevel[] = ["off", "resting", "passive", "lively", "showtime"];

/** Body plans the generator knows. Each is built from rounded primitives, never noise. */
export type BodyPlan =
  | "blob" | "cat" | "fox" | "bunny" | "bird" | "dragon" | "robot" | "ghost"
  | "slime" | "axolotl" | "moth" | "frog" | "owl" | "pup";

export type PetSize = 32 | 48;

/** Parts are optional; the generator ignores parts a body plan can't wear. */
export type EarKind = "none" | "pointy" | "round" | "floppy" | "long" | "tuft";
export type TailKind = "none" | "thin" | "fluffy" | "curl" | "flame" | "leaf" | "spade";
export type HeadExtra = "none" | "horns" | "antennae" | "sprout" | "crest" | "halo";
export type BackExtra = "none" | "wings" | "fins" | "shell" | "cape";
export type Marking = "none" | "spots" | "stripes" | "belly" | "mask" | "socks" | "freckles";
export type EyeKind = "round" | "sleepy" | "sparkle" | "dot" | "visor";
export type Accessory = "none" | "scarf" | "bow" | "hat" | "glasses" | "bell" | "headphones" | "leaf";

export interface PetPersonality {
  /** Each 0..1. Weights what the pet picks next; see src/pets/life/behaviour.ts. */
  energy: number;
  curiosity: number;
  shyness: number;
  playfulness: number;
  sleepiness: number;
}

/** A pet is this small JSON object. AI and MCP makers fill it in; the generator turns it into every pose. */
export interface PetSpec {
  /** Format version, for .lenspet files. */
  v: 1;
  id: string;
  name: string;
  body: BodyPlan;
  size: PetSize;
  /** Base colours as #rrggbb. Ramps (shadow..highlight, hue-shifted) are derived from these. */
  colors: { body: string; accent: string; belly?: string; eye?: string; accessory?: string };
  ears: EarKind;
  tail: TailKind;
  head: HeadExtra;
  back: BackExtra;
  marking: Marking;
  eyes: EyeKind;
  accessory: Accessory;
  /** 0.8..1.2 body chubbiness; 0.8..1.2 height. */
  shape?: { round: number; tall: number };
  personality: PetPersonality;
  /** Seed for the small variations (exact spot positions, blink timing). */
  seed: number;
  /** Optional hand-painted sheet (advanced makers): a data:image/png URL plus its grid. Never a web address. */
  sheet?: {
    png: string;
    /** Cell width in px (and height, unless frameH is set). */
    frame: number;
    rows: Partial<Record<PetPose, number>>;
    frames: Partial<Record<PetPose, number>>;
    /** Optional cell height when cells are not square (Codex pets: 192×208). Added by the art engine. */
    frameH?: number;
  };
  /** Free text for people (what the maker was asked for). Never shown as instructions. */
  about?: string;
}

/** Every pose the art engine draws. Each is a short loop of frames. */
export type PetPose =
  | "idle" | "blink" | "look" | "lookUp" | "walk" | "run" | "sit" | "sleep" | "jump" | "fall" | "land"
  | "drag" | "climb" | "think" | "work" | "ask" | "happy" | "oops" | "wave" | "petted";

export const PET_POSES: readonly PetPose[] = [
  "idle", "blink", "look", "lookUp", "walk", "run", "sit", "sleep", "jump", "fall", "land",
  "drag", "climb", "think", "work", "ask", "happy", "oops", "wave", "petted",
];

/** What Lens Magic is doing, from the Agent Space harness ("lens-magic:presence"). Mirror of
 *  src/lensmagic/agent/presence.ts; switch to importing it once that lands on main. */
export type MagicState = "idle" | "thinking" | "acting" | "waiting" | "done" | "error";
export interface MagicPresence { state: MagicState; step?: string; at: number }

/** Surfaces the pet can stand on or climb, in logical px of the pet window (one display). */
export interface Rect { x: number; y: number; w: number; h: number }
export interface PetWorld {
  width: number;
  height: number;
  /** Floors: horizontal tops it can stand on (the Dock's rim, the Top Bar, window tops). y is the top edge. */
  floors: { x: number; y: number; w: number; kind: "dock" | "topbar" | "window" | "ground" }[];
  /** Walls: vertical edges it can climb (window sides, display edges). */
  walls: { x: number; y: number; h: number; side: "left" | "right" }[];
  /** Where it goes home to at Resting and Passive. */
  home: { x: number; y: number };
}

/** Why the level was lowered, for the "why is my pet asleep?" line in Settings. */
export type CalmReason =
  | "fullscreen" | "game" | "locked" | "presenting" | "dnd" | "meeting" | "focus"
  | "battery" | "reducedMotion" | "away";

export interface PetEnv {
  fullscreen: boolean;
  game: boolean;
  locked: boolean;
  presenting: boolean;
  dnd: boolean;
  meeting: boolean;
  focus: boolean;
  onBattery: boolean;
  batterySaver: boolean;
  reducedMotion: boolean;
  idleMs: number;
}

/** Saved settings (mirrors PetConfig in src-tauri/src/config.rs). */
export interface PetSettings {
  enabled: boolean;
  level: PetLevel;
  /** The adopted pet's id in the pet shelf. */
  active: string | null;
  /** Show Lens Magic's state through the pet. */
  magicBody: boolean;
  pauseOnBattery: boolean;
  /** Where it may walk. */
  walkOn: { dock: boolean; topbar: boolean; windows: boolean };
  /** 1..4 (integer zoom on top of display scale); 0 = automatic. */
  zoom: number;
  sounds: boolean;
  /** Displays it may visit at Showtime; "home" keeps it on the main display. */
  displays: "home" | "all";
  /** A one-line bubble with Lens Magic's state (src/pets/life/magicLink.ts bubbleText). Off by default. */
  speech: boolean;
  /** Where it sits among windows (docs/plans/pets.md §11.2): in front of apps and free to tuck behind the Dock,
   *  always in front, or over everything (Lens's pop-outs and other overlays too). */
  layer: "free" | "front" | "top";
  /** Who roams: the adopted pet, or the Lens orb (§11.4). */
  roamer: "pet" | "orb";
  /** Where it roams on its own (§12.1): the Dock, the bottom of the desktop, or everywhere. */
  reach: "dock" | "bottom" | "everywhere";
  /** What it tells you with a bubble (§12.3): nothing, Lens's own notifications, or everything. */
  notify: "off" | "lens" | "all";
  // ---- The Advanced controls (docs/plans/pets.md §14). Each default leaves the pet as it was before.
  /** How solid it is drawn, 30..100 percent. */
  opacity: number;
  /** Fades while the pointer rests on it. */
  hideOnHover: boolean;
  /** Percent: 0 always drops straight down, 100 is the hand's speed, up to 200. */
  throwStrength: number;
  /** Percent: 40 floaty .. 200 heavy. */
  gravity: number;
  /** Stays on a window top while the window moves. */
  rideWindows: boolean;
  /** Naps more and wanders less at night. */
  dayNight: boolean;
  /** Head pats and body pokes are different. Off: every touch is a pat. */
  touchZones: boolean;
  /** Frames a second at most (5..30); 0 = the level decides. */
  fpsCap: number;
  /** Behaviours switched off (PET_BEHAVIOURS). */
  off: string[];
  /** Bubbles an hour at most (1..60); 0 = no limit beyond the gap. */
  bubblesPerHour: number;
  /** How long a bubble stays, 3..20 s. */
  bubbleSeconds: number;
  /** Which Lens apps it joins in with (§15). Nothing until `enabled`. */
  apps: PetApps;
  /** AI apps may bring a pet of their own (§16). */
  agentPets: boolean;
  agentShow: "one" | "each";
}

export interface PetApps {
  enabled: boolean;
  music: boolean;
  timer: boolean;
  snip: boolean;
  browser: boolean;
  calendar: boolean;
  voice: boolean;
  quick: boolean;
}
export const DEFAULT_PET_APPS: PetApps = { enabled: false, music: true, timer: true, snip: true, browser: true, calendar: true, voice: true, quick: true };

/** Behaviours that can be switched off one by one, in the order Settings lists them (mirrors config.rs). */
export const PET_BEHAVIOURS = ["sit", "sleep", "look", "shuffle", "walk", "perch", "jumpDown", "follow", "run", "chase", "climb", "hop", "tuck"] as const;
export type PetBehaviour = (typeof PET_BEHAVIOURS)[number];
export const BEHAVIOUR_LABEL: Record<PetBehaviour, string> = {
  sit: "Sit", sleep: "Nap", look: "Look around", shuffle: "Shuffle", walk: "Walk", perch: "Sit on window edges",
  jumpDown: "Jump down", follow: "Follow a drag", run: "Run", chase: "Chase the pointer", climb: "Climb", hop: "Hop up", tuck: "Go behind the Dock",
};

/** Fills in settings a saved file or an older Lens doesn't have, so every reader sees the whole shape. */
export function withPetDefaults(s: Partial<PetSettings> | null | undefined): PetSettings {
  const v = { ...DEFAULT_PET_SETTINGS, ...(s ?? {}) };
  return { ...v, walkOn: { ...DEFAULT_PET_SETTINGS.walkOn, ...(v.walkOn ?? {}) }, apps: { ...DEFAULT_PET_APPS, ...(v.apps ?? {}) }, off: Array.isArray(v.off) ? v.off : [] };
}

export const DEFAULT_PET_SETTINGS: PetSettings = {
  enabled: false,
  level: "passive",
  active: null,
  magicBody: true,
  pauseOnBattery: true,
  walkOn: { dock: true, topbar: true, windows: true },
  zoom: 0,
  sounds: false,
  displays: "home",
  speech: false,
  layer: "free",
  roamer: "pet",
  reach: "dock",
  notify: "lens",
  opacity: 100,
  hideOnHover: false,
  throwStrength: 100,
  gravity: 100,
  rideWindows: true,
  dayNight: true,
  touchZones: true,
  fpsCap: 0,
  off: [],
  bubblesPerHour: 12,
  bubbleSeconds: 7,
  apps: DEFAULT_PET_APPS,
  agentPets: false,
  agentShow: "one",
};
