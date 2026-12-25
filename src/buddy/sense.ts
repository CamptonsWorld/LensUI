// Lens Buddy: what the studio may sense, the camera and the microphone, and who says so. In Lens it
// asks Lens Core first (lensSense.ts), which says yes to nothing else and ends both by itself when
// nobody can see the studio, a call begins, a game comes up, the PC is locked or Battery saver comes
// on (src-tauri/src/buddy/sense.rs, CAMPTON_PHILOSOPHY §7.4). In a browser, the browser itself asks.

export type Sense = "camera" | "microphone";

/** Why one isn't on. The words are for its own row, right under its name. */
export const WHY_OFF = {
  hidden: "It turned itself off because this window was out of sight.",
  locked: "It turned itself off because the PC was locked.",
  call: "It turned itself off because a call began. Turn it on again to use it anyway.",
  busy: "It stays off while a game or something full screen is up.",
  saver: "It stays off while Battery saver is on.",
  late: "Lens wasn't ready for it yet. Turn it on again.",
} as const;
export type WhyOff = keyof typeof WHY_OFF;
/** Why the camera couldn't be opened, or was closed by the studio itself. */
export const NO_SIGHT = {
  none: "No camera found. Plug one in, then try again.",
  blocked: "Windows blocked the camera for Lens. Turn it on in Windows Settings › Privacy & security › Camera.",
  taken: "Couldn't open the camera. Close any app using it, then try again.",
  model: "Lens is missing its face model, so it can't copy you. Try again in a minute.",
  blind: "Lens couldn't make out the camera's picture on this PC, so it can't copy you.",
  gone: "The camera went away. Plug it in, then try again.",
  alone: "The camera turned itself off because nobody was in view.",
  asleep: "The camera turned itself off because your Buddy fell asleep.",
} as const;
export type NoSight = keyof typeof NO_SIGHT;
export class SightError extends Error {
  constructor(readonly why: NoSight) {
    super(why);
  }
}
export const isWhyOff = (code: unknown): code is WhyOff => typeof code === "string" && Object.hasOwn(WHY_OFF, code);

export interface SensePort {
  /** From now on a yes when the page opens it. Rejects with a `SenseError` when it can't be on now. */
  on(what: Sense): Promise<void>;
  off(what: Sense): void;
  /** Hears when Lens ends both. Whatever is open has to be closed at once. */
  ended(heard: (why: WhyOff) => void): () => void;
}

export class SenseError extends Error {
  constructor(readonly why: WhyOff | null) {
    super(why ?? "unavailable");
  }
}
