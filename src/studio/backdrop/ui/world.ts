/** Worlds in the Lab: putting one in front of a look, and keeping it there when the look changes. */
import { useEffect, useState } from "react";
import { defaultWorld, loadWorld, normaliseState, worldNow, type BackdropState, type World } from "../engine";
import { loadWorldCards, type WorldCards } from "./world-search";

/** The world a look shows: undefined while its file is on its way, null when there is none to show. */
export function useWorld(id: string | undefined): World | null | undefined {
  const [, arrived] = useState(0);
  useEffect(() => {
    if (!id) return;
    let gone = false;
    void loadWorld(id).then(() => {
      if (!gone) arrived((n) => n + 1);
    });
    return () => {
      gone = true;
    };
  }, [id]);
  return id ? worldNow(id) : null;
}

/** What is known about every world: null until it has arrived. */
export function useWorldCards(): WorldCards | null {
  const [cards, setCards] = useState<WorldCards | null>(null);
  useEffect(() => {
    let gone = false;
    void loadWorldCards().then((c) => {
      if (!gone) setCards(c);
    });
    return () => {
      gone = true;
    };
  }, []);
  return cards;
}

/** `s` with a world in front, before the sky it was made for or the look on show. It stands where the
 *  last world stood and is drawn the same way. */
export function withWorld(s: BackdropState, { header }: World, ownSky: boolean): BackdropState {
  const sky = ownSky ? header.sky : null;
  const world = { ...defaultWorld(header.id), light: sky ? header.light : ("auto" as const) };
  if (s.world) {
    const { x, y, size, pixels, ink, dither, steps, camera, touch } = s.world;
    Object.assign(world, { x, y, size, pixels, ink, dither, steps, camera, touch });
  }
  return normaliseState({ ...(sky ?? s), world, name: header.name });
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
