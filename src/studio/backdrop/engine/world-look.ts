/** Putting a world in front of a look, keeping it there when the look changes, and whose turn it is. */
import { defaultWorld, normaliseState, type BackdropState, type WorldState } from "./state";
import { WORLDS, worldNow, type World } from "./world-file";

/** The light and the weather somebody asked for with a world. */
export type WorldAs = Partial<Pick<WorldState, "light" | "weather">>;

/** `s` with a world in front, before the sky it was made for or the look on show. It stands where the
 *  last world stood, is drawn the same way, and goes on doing as the light and the weather outside do. */
export function withWorld(s: BackdropState, { header }: World, ownSky: boolean, as: WorldAs = {}): BackdropState {
  const sky = ownSky ? header.sky : null;
  const world: WorldState = { ...defaultWorld(header.id), light: sky ? header.light : "auto" };
  if (s.world) {
    const { x, y, size, pixels, ink, dither, steps, camera, touch } = s.world;
    Object.assign(world, { x, y, size, pixels, ink, dither, steps, camera, touch });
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

// ── a new world every day or hour ────────────────────────────────────────────────

export type WorldTurn = "hour" | "day";

/** The number of a day or an hour, counted in the time of this PC. */
export function turnNumber(now: Date, every: WorldTurn): number {
  return Math.floor((now.getTime() / 60_000 - now.getTimezoneOffset()) / (every === "day" ? 24 * 60 : 60));
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** Every world once, in an order that jumps from one kind to another. */
const order = (() => {
  const n = WORLDS.length;
  let step = Math.round(n * 0.618);
  while (gcd(step, n) > 1) step++;
  return WORLDS.map((_, i) => WORLDS[(i * step) % n].id);
})();

/** The world whose turn it is, `turns` after `first`. All others come before one is back. */
export function worldAt(turns: number, first?: string): string {
  const n = order.length;
  return order[(((Math.max(0, order.indexOf(first ?? "")) + turns) % n) + n) % n];
}
