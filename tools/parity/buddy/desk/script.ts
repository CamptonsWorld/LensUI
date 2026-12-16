// Lens Buddy on the desktop: a mock-up of the Buddy as Lens's own body, living on a Lens desktop (the
// Top Bar, the Dock, the wallpaper) and showing what Lens is doing across it. Scripted like the show
// (../show/script.ts) so it can be recorded, and pure data so it is testable without a canvas.
//
// Each scene stands for a suggested feature in docs/plans/lens-buddy.md ("Suggested features", by
// number), none of which Lens does yet: this is how they would look. The talk's words are Lens's own
// sample lines (src/buddy/talk/samples.ts), never a written answer passed off as a live AI's.
import type { MoveId } from "../../../../src/buddy/moves";
import { stockReply } from "../../../../src/buddy/talk/samples";
import type { MagicState, Vec2, WearSlot } from "../../../../src/buddy/types";
import type { ShowTalk } from "../show/script";

/** What the desktop around the Buddy shows. Each is on from its cue until a cue turns it off. */
export type DeskThing = "music" | "toast" | "ask" | "approval" | "voice" | "focus" | "game" | "night";
export const DESK_THINGS: readonly DeskThing[] = ["music", "toast", "ask", "approval", "voice", "focus", "game", "night"];

export interface DeskCue {
  at: number;
  /** The plan's suggested-feature numbers this scene shows. */
  features?: readonly number[];
  /** The line in the corner, or "" to clear it. */
  caption?: string;
  /** Desktop things to show (true) or put away (false). */
  show?: Partial<Record<DeskThing, boolean>>;
  presence?: "leave" | "enter";
  move?: MoveId;
  magic?: MagicState;
  /** Things to put on by id, or "-slot" to take that place off. */
  on?: readonly string[];
  /** Somewhere to look (−1…1 round its head, +y up), or null to look back. */
  look?: Vec2 | null;
  talk?: ShowTalk;
  /** What the Ask Lens bar has typed in it. */
  ask?: string;
}

export const DESK: readonly DeskCue[] = [
  { at: 0, presence: "leave", magic: "idle", on: ["-head", "-face", "-neck", "-back", "-hand"], show: { music: false, toast: false, ask: false, approval: false, voice: false, focus: false, game: false, night: false }, caption: "" },
  { at: 0.4, presence: "enter", features: [24], caption: "Lens is set up. Your Buddy says hello." },
  { at: 1.8, move: "hello" },
  { at: 5.5, features: [17, 18], caption: "It lives on your desktop, on the Dock's rim. Move the pointer: it watches." },
  { at: 10.5, features: [19, 34], show: { music: true }, on: ["headphones"], caption: "Lens Music is playing, so the headphones go on." },
  { at: 11.6, move: "nod" },
  { at: 13, move: "dance" },
  { at: 17.6, show: { music: false }, on: ["-head"] },
  { at: 18, features: [20], show: { toast: true }, caption: "A download finished. It glances, then looks back." },
  { at: 18.4, look: { x: 1.1, y: 1.1 } },
  { at: 20.6, look: null },
  { at: 21.4, show: { toast: false } },
  { at: 22, features: [22], show: { ask: true }, ask: "", caption: "Ask Lens to dress it." },
  { at: 22.4, ask: "Put the top hat on my Buddy" },
  { at: 24.2, magic: "thinking", on: ["auto"] },
  { at: 25.6, magic: "acting" },
  { at: 26.8, on: ["tophat"], magic: "done", move: "cheer" },
  { at: 28.6, show: { ask: false }, magic: "idle", on: ["-hand"] },
  { at: 29.4, features: [20], show: { approval: true }, magic: "waiting", caption: "Lens needs your OK. It turns to the card and waits with you." },
  { at: 29.8, look: { x: 0.9, y: 0.35 } },
  { at: 33.6, show: { approval: false }, magic: "done", look: null },
  { at: 34.6, magic: "idle" },
  { at: 35, features: [4, 15], show: { voice: true }, caption: "\"Hey Lens.\" It's the face of Lens Voice.", talk: { heard: "What can you do?", reply: stockReply("What can you do?", "Buddy") } },
  { at: 47, show: { voice: false } },
  { at: 47.6, features: [19, 25], show: { focus: true }, on: ["mug"], caption: "A mug through a Focus session." },
  { at: 52.6, show: { focus: false }, on: ["-hand"] },
  { at: 53, features: [21], show: { game: true }, presence: "leave", caption: "A game goes full screen. It steps aside." },
  { at: 57.6, show: { game: false }, presence: "enter" },
  { at: 58.8, features: [19], show: { night: true }, on: ["lantern"], caption: "Night Mode: a little light to see by." },
  { at: 63.6, features: [19], on: ["-hand", "-head"], move: "sleep", caption: "You've stepped away. It naps until you're back." },
  { at: 69.4, show: { night: false } },
];

export const DESK_SECONDS = 70;

export function deskCuesBetween(from: number, to: number, cues: readonly DeskCue[] = DESK): DeskCue[] {
  return cues.filter((c) => c.at > from && c.at <= to);
}

/** What the desktop shows at `t`: every thing's last on or off up to then. */
export function deskShownAt(t: number, cues: readonly DeskCue[] = DESK): Record<DeskThing, boolean> {
  const out = Object.fromEntries(DESK_THINGS.map((k) => [k, false])) as Record<DeskThing, boolean>;
  for (const c of cues) if (c.at <= t && c.show) for (const k of DESK_THINGS) if (c.show[k] !== undefined) out[k] = c.show[k]!;
  return out;
}

/** What it wears at `t`, by place, as the cues so far have dressed it. */
export function deskWearAt(t: number, slotOf: (id: string) => WearSlot | null, cues: readonly DeskCue[] = DESK): Partial<Record<WearSlot, string>> {
  const out: Partial<Record<WearSlot, string>> = {};
  for (const c of cues) {
    if (c.at > t || !c.on) continue;
    for (const id of c.on) {
      if (id.startsWith("-")) out[id.slice(1) as WearSlot] = "none";
      else if (id === "auto") out.hand = "auto";
      else {
        const slot = slotOf(id);
        if (slot) out[slot] = id;
      }
    }
  }
  return out;
}
