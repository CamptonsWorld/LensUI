/**
 * "Like outside" for a world (docs/plans/splat-worlds.md, Weather and seasons): the light of the Sun
 * where this PC is, and the weather there.
 *
 * The Sun is worked out on this PC, for the place that Living Themes uses. The weather is what the
 * Dashboard's Weather widget says, once somebody has added it; nothing else is asked. While there is no
 * such widget the season decides.
 */
import { useEffect, useState } from "react";
import { sunPosition } from "../../playground/living/astro";
import { previewTime, readLiving, resolveLocation } from "../../playground/living/settings";
import { kindFromWmo } from "../../playground/living/weather";
import { dashboardWeather } from "../../widgets/weather";
import type { BackdropState, Daylight, Weather } from "./engine";

export interface Outside {
  light: Daylight;
  weather: Weather;
  /** The weather is what the Weather widget says, and no guess from the season. */
  told: boolean;
}

/** The widget is asked again after this long. Lens Core keeps its answers for half an hour, too. */
const LOOK_EVERY_MS = 30 * 60_000;
/** Or after this long when it couldn't be reached. */
const RETRY_MS = 5 * 60_000;
/** Weather older than this says nothing about now. */
const STALE_MS = 3 * 60 * 60_000;
/** How often what is on show in the Lab is compared with the clock. */
const TICK_MS = 60_000;

/** The weather code the widget gave last. */
let told: { code: number; at: number } | null = null;
let askedAt = -Infinity;
const listeners = new Set<() => void>();

function ask(now: number): void {
  if (now - askedAt < LOOK_EVERY_MS) return;
  askedAt = now;
  dashboardWeather().then(
    (got) => {
      const known = got && typeof got === "object" && got.code >= 0;
      if (!known && got !== null) told = null; // The widget is gone, or Lens fetches nothing any more.
      if (known) told = { code: got.code, at: now };
      listeners.forEach((l) => l());
    },
    () => {
      // What is known stays until it is stale.
      askedAt = now - LOOK_EVERY_MS + RETRY_MS;
    }
  );
}

/** Day while the Sun is well up, dusk while it is close to the horizon. `altitude` is in degrees. */
export const lightOfSun = (altitude: number): Daylight => (altitude > 7 ? "day" : altitude > -7 ? "dusk" : "night");

type Season = "spring" | "summer" | "autumn" | "winter";

/** The season of a month at a latitude, or null in the tropics, which have none of these four. */
export function seasonOf(month: number, latitude: number): Season | null {
  if (Math.abs(latitude) < 23.5) return null;
  const quarter = Math.floor((((month + 1) % 12) + (latitude < 0 ? 6 : 0)) / 3) % 4;
  return (["winter", "spring", "summer", "autumn"] as const)[quarter];
}

/** What a world shows when it is like this outside. `code` is a WMO weather code, or null when nobody knows. */
export function weatherOutside(code: number | null, season: Season | null, light: Daylight, latitude: number): Weather {
  const kind = code === null ? null : kindFromWmo(code);
  if (kind === "rain" || kind === "storm") return "rain";
  if (kind === "snow") return "snow";
  if (kind === "fog") return "mist";
  // Nothing falls, so the season shows. Nearer the equator than this a winter rarely has snow.
  if (season === "spring") return "blossom";
  if (season === "autumn") return "autumn";
  if (season === "summer") return light === "day" ? "own" : "fireflies";
  return season === "winter" && kind === null && Math.abs(latitude) > 36 ? "snow" : "own";
}

/** What it is like outside now. Asks the Weather widget when it is time to. */
export function outsideNow(): Outside {
  const now = Date.now();
  ask(now);
  const when = previewTime() ?? new Date(now);
  const { latitude, longitude } = resolveLocation(readLiving(), when);
  const light = lightOfSun(sunPosition(when, latitude, longitude).altitude);
  const code = told && now - told.at < STALE_MS ? told.code : null;
  return { light, weather: weatherOutside(code, seasonOf(when.getMonth(), latitude), light, latitude), told: code !== null };
}

/** Whether a world changes with the light or the weather outside. */
export const goesOutside = (s: BackdropState): boolean => s.world?.light === "outside" || s.world?.weather === "outside";

/** `s` as it looks now: "Like outside" turned into the light and the weather there are. */
export function likeOutside(s: BackdropState, now: () => Pick<Outside, "light" | "weather"> = outsideNow): BackdropState {
  const { world } = s;
  if (!world || !goesOutside(s)) return s;
  const { light, weather } = now();
  return { ...s, world: { ...world, light: world.light === "outside" ? light : world.light, weather: world.weather === "outside" ? weather : world.weather } };
}

/** What it is like outside, kept up to date while `on`. Null while nothing asks. */
export function useOutside(on: boolean): Outside | null {
  const [is, setIs] = useState<Outside | null>(null);
  useEffect(() => {
    if (!on) return setIs(null);
    const look = () =>
      setIs((was) => {
        const next = outsideNow();
        return was?.light === next.light && was.weather === next.weather && was.told === next.told ? was : next;
      });
    look();
    const timer = window.setInterval(look, TICK_MS);
    listeners.add(look);
    return () => {
      window.clearInterval(timer);
      listeners.delete(look);
    };
  }, [on]);
  return is;
}
