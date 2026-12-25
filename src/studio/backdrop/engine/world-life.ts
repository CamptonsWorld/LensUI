/**
 * What happens in a world by itself (docs/plans/splat-worlds.md, "Across your screens"): now and then
 * one of the things a touch does. It is worked out from the time alone, so every screen that shows the
 * world, or another place in the same row, comes to the same answer without asking.
 */
import { crosses, type WorldHeader, type WorldSpot } from "./world-file";
import { rowOf, stride } from "./world-look";

/** Seconds from one happening to the next: on a line, where something passes, and elsewhere. */
const EVERY_S = { passing: 45, else: 150 };

/** Things that stay the way a touch leaves them are a person's to change. */
const stays = ({ acts }: WorldSpot) => acts.some((a) => a.do === "flip" || a.do === "show" || a.do === "lamps");

/** The thing that begins between `before` and `now`, and when it begins (all in seconds since 1970). */
export function byItself(header: WorldHeader, now: number, before: number): { name: string; at: number } | null {
  const { id, spots } = header;
  const passing = rowOf(id) ? spots.filter(({ acts }) => acts.some((a) => crosses(a, header))) : [];
  const every = passing.length ? EVERY_S.passing : EVERY_S.else;
  const turn = Math.floor(now / every);
  if (turn === Math.floor(before / every)) return null;
  const list = passing.length ? passing : spots.filter((s) => !stays(s));
  if (!list.length) return null;
  // Everything gets its turn before one is back, but not in the order of the list.
  return { name: list[(turn * stride(list.length, 0.618)) % list.length].name, at: turn * every };
}
