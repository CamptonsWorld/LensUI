/** Putting a world in front of a look, keeping it there when the look changes, and whose turn it is. */
import { defaultWorld, normaliseState, type BackdropState, type WorldState } from "./state";
import { WORLDS, worldNow, type World } from "./world-file";

/** The light and the weather somebody asked for with a world. */
export type WorldAs = Partial<Pick<WorldState, "light" | "weather">>;

/** The worlds of the row that `id` is a place in, in their order, or null when it stands alone. */
export function rowOf(id: string | undefined): string[] | null {
  const row = WORLDS.find((w) => w.id === id)?.row;
  return row ? WORLDS.filter((w) => w.row === row).map((w) => w.id) : null;
}

/** The world `beside` places to the right of `id` in its row, below 0 to the left. A world that stands
 *  alone is the same on every screen. */
export function besideWorld(id: string, beside: number): string {
  const row = rowOf(id) ?? [id];
  return row[(((row.indexOf(id) + beside) % row.length) + row.length) % row.length];
}

/** `s` with a world in front, before the sky it was made for or the look on show. It stands where the
 *  last world stood, is drawn the same way, and goes on doing as the light and the weather outside do. */
export function withWorld(s: BackdropState, { header }: World, ownSky: boolean, as: WorldAs = {}): BackdropState {
  const sky = ownSky ? header.sky : null;
  const world: WorldState = { ...defaultWorld(header.id), light: sky ? header.light : "auto" };
  if (s.world) {
    const { x, y, size, pixels, ink, dither, steps, camera, touch, alive } = s.world;
    Object.assign(world, { x, y, size, pixels, ink, dither, steps, camera, touch, alive });
    if (s.world.light === "outside") world.light = "outside";
    if (s.world.weather === "outside") world.weather = "outside";
  }
  return normaliseState({ ...(sky ?? s), world: { ...world, ...as }, name: header.name });
}

/** `next` with the world of `s` still in front of it. The light a world came with belongs to its own
 *  sky, so behind another one the sky decides again. */
export function behindWorld(s: BackdropState, next: BackdropState): BackdropState {
  if (!s.world) return next;
  const { light } = s.world;
  return { ...next, world: { ...s.world, light: light === worldNow(s.world.id)?.header.light ? "auto" : light } };
}

/** `s` without its world: the look alone. */
export function withoutWorld(s: BackdropState): BackdropState {
  const { world, name, ...look } = s;
  // A look that was named after its world has no name of its own.
  return world && name !== worldNow(world.id)?.header.name ? { ...look, name } : look;
}

// ── a new world every day or hour, and another one on every screen ───────────────

export type WorldTurn = "hour" | "day";

/** The number of a day or an hour, counted in the time of this PC. */
export function turnNumber(now: Date, every: WorldTurn): number {
  return Math.floor((now.getTime() / 60_000 - now.getTimezoneOffset()) / (every === "day" ? 24 * 60 : 60));
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** The step nearest to `share` of a list of `n` that visits all of it before it is back at the first. */
export function stride(n: number, share: number): number {
  let step = Math.max(1, Math.round(n * share));
  while (gcd(step, n) > 1) step++;
  return step;
}
/** From turn to turn, and from screen to screen, the kind of world changes: the list goes by kind. */
const PER_TURN = stride(WORLDS.length, 0.618);
const PER_SCREEN = stride(WORLDS.length, 1 / 3);

/** The world whose turn it is, `turns` after `first`. All others come before one is back. Screens
 *  that count from 0 for the main one never show the same world at the same time. */
export function worldAt(turns: number, first?: string, screen = 0): string {
  const n = WORLDS.length;
  const start = Math.max(0, WORLDS.findIndex((w) => w.id === first));
  return WORLDS[(((start + turns * PER_TURN + screen * PER_SCREEN) % n) + n) % n].id;
}
