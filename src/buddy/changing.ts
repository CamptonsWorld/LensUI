// Lens Buddy: one thing swapped for another, wherever it is worn. The old one shrinks away, then the
// new one grows in, a touch past its size, and settles. Things that follow Lens come and go by
// themselves (wear.ts, `wearNow`), and nothing should blink into being on a desktop.
import { clamp } from "./spring";
import { WEAR_SLOTS, type BuddyStyle, type WearSlot } from "./types";
import { wearById, wearNow, type Doing } from "./wear";

/** Seconds for the old thing to go, and for the new one to come. */
export const GO_S = 0.12;
export const COME_S = 0.34;

/** How big a thing is `t` seconds after it began to come: from nothing, a little past its size, and back. */
export function comeIn(t: number): number {
  const k = clamp(t / COME_S, 0, 1) - 1;
  return 1 + 2.4 * k * k * k + 1.4 * k * k;
}

/** One place, and what is in it. */
export class Changing {
  /** 0…1 and a touch over: how big what is there is drawn. 1 once it has settled. */
  size = 1;
  private t = COME_S;

  constructor(public id: string) {}

  /** `want` is what should be there. True when something else is there from now on. */
  step(want: string, dt: number, still = false): boolean {
    const was = this.id;
    if (still) {
      this.id = want;
      this.size = 1;
      this.t = COME_S;
      return was !== want;
    }
    if (want !== was) {
      // Nothing takes no time to go.
      this.size = wearById(was) ? Math.min(1, this.size) - dt / GO_S : 0;
      if (this.size > 0) return false;
      this.id = want;
      this.t = 0;
    } else if (this.t < COME_S) this.t += dt;
    this.size = this.t < COME_S ? comeIn(this.t) : 1;
    return was !== this.id;
  }
}

/** Everything it has on, on its way from what it was to what it should be. */
export class Wardrobe {
  readonly size: Record<WearSlot, number> = { head: 1, face: 1, neck: 1, back: 1, hand: 1 };
  private readonly places: Record<WearSlot, Changing>;
  private from: BuddyStyle;
  private version = -1;
  private want: BuddyStyle;
  /** The style to draw: the person's, with what is really on in each place. The same object until something changes. */
  shown: BuddyStyle;

  constructor(style: BuddyStyle, now: Doing) {
    this.from = style;
    this.shown = this.want = wearNow(style, now);
    const { head, face, neck, back, hand } = this.want.wear;
    this.places = { head: new Changing(head), face: new Changing(face), neck: new Changing(neck), back: new Changing(back), hand: new Changing(hand) };
  }

  /** One frame. `version` says when `now` has changed (engine.version). */
  step(style: BuddyStyle, now: Doing & { readonly version: number }, dt: number, still: boolean): void {
    let fresh = false;
    if (style !== this.from || now.version !== this.version) {
      this.want = wearNow(style, now);
      this.from = style;
      this.version = now.version;
      fresh = true;
    }
    for (const slot of WEAR_SLOTS) {
      if (this.places[slot].step(this.want.wear[slot], dt, still)) fresh = true;
      this.size[slot] = this.places[slot].size;
    }
    if (!fresh) return;
    const { head, face, neck, back, hand } = this.places;
    this.shown = { ...this.want, wear: { head: head.id, face: face.id, neck: neck.id, back: back.id, hand: hand.id } };
  }
}
