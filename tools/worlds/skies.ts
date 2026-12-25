/** The look a scene belongs in front of: one of the Lab's own, with a few settings changed. */
import { presetById, toJSON } from "../../src/studio/backdrop/engine";

export function skyLike(preset: string, change: Record<string, unknown> = {}): Record<string, unknown> {
  const found = presetById(preset);
  if (!found) throw new Error(`No look is called "${preset}".`);
  const { name: _name, ...look } = JSON.parse(toJSON(found.state)) as Record<string, unknown>;
  return darkSky({ ...look, ...change });
}

/** A look's brightness works on everything in the picture, so a dark sky gets darker colours instead. */
function darkSky({ brightness = 1, ...look }: Record<string, unknown>): Record<string, unknown> {
  const stops = look.stops as (string | { color: string })[];
  const shade = (hex: string) => "#" + [1, 3, 5].map((at) => Math.min(255, Math.round(parseInt(hex.slice(at, at + 2), 16) * (brightness as number))).toString(16).padStart(2, "0")).join("").toUpperCase();
  return { ...look, stops: stops.map((s) => (typeof s === "string" ? shade(s) : { ...s, color: shade(s.color) })) };
}
