// The weather in a sentence, for whoever says it: Lens Buddy (buddy/outside.ts) and "what's my day like"
// (utils/catchUp.ts). Pure.
import { weatherWords } from "./gallery";
import type { PlaceWeather } from "./weather";

export const deg = (n: number): string => `${Math.round(n)}°`;
/** The widget says "Rain". A sentence says "it's raining". */
const DOING: Record<string, string> = {
  Fog: "foggy", Drizzle: "drizzling", Rain: "raining", Showers: "raining on and off", Snow: "snowing", "Snow showers": "snowing on and off", Thunderstorm: "stormy",
};
/** "12° and drizzling in Oslo". */
export const nowWords = (w: PlaceWeather): string => {
  const sky = w.code >= 0 ? weatherWords(w.code) : "";
  return `${deg(w.temp)}${sky ? ` and ${DOING[sky] ?? sky.toLowerCase()}` : ""}${w.place ? ` in ${w.place}` : ""}`;
};
/** "It's 12° and drizzling in Oslo. Between 8° and 14° today." */
export const skyToday = (w: PlaceWeather): string =>
  `It's ${nowWords(w)}.${w.hi !== null && w.lo !== null ? ` Between ${deg(w.lo)} and ${deg(w.hi)} today.` : ""}`;
