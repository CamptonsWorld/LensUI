// Lens Buddy: what it is like outside, for the places that follow Lens (wear.ts, `wearNow`): an umbrella
// in the rain, a scarf in the cold, shades on a hot day. And what it says when it is asked. The weather
// is the Dashboard's Weather widget (src/widgets/weather.ts): now, today's high and today's low, and
// nothing about later. Pure.
import { weatherMood } from "../browser/newTabPrefs";
import type { WeatherNow } from "../deskwidgets/model";
import { weatherWords } from "../widgets/gallery";
import type { NoWeather, PlaceWeather } from "../widgets/weather";
import type { ShowPlace } from "./talk/guide";
import type { Around } from "./types";

/** At or under this it is cold, and at or over that it is hot, in °C. A coat is wanted sooner than a scarf. */
export const COLD_C = 6;
export const HOT_C = 28;
const COAT_C = 13;

export const celsius = (temp: number, unit: WeatherNow["unit"]): number => (unit === "°F" ? ((temp - 32) * 5) / 9 : temp);

/** What falls from the sky for a weather code. */
export function fallingNow(code: number): Around["falling"] {
  const mood = weatherMood(code, 12);
  return mood === "snow" ? "snow" : mood === "rain" || mood === "storm" ? "rain" : null;
}

/** The weather as it goes by it. */
export function outsideFrom(w: WeatherNow | null, now: Date): Pick<Around, "falling" | "air"> {
  if (!w) return { falling: null, air: null };
  const c = celsius(w.temp, w.unit);
  // Shades are for a clear, hot day, not for a warm night.
  const clear = weatherMood(w.code, now.getHours()) === "sun";
  return { falling: fallingNow(w.code), air: c <= COLD_C ? "cold" : c >= HOT_C && clear ? "hot" : null };
}

/** Where a Weather widget is added, for "Show me". */
export const WIDGETS_PLACE: ShowPlace = {
  target: { surface: "dashboard", anchor: "dashboard.widgets" }, title: "Widgets", note: "Weather is under Add widgets. Give it your place, and Buddy knows the weather too.",
};

/** What can be asked about it: how it is, whether something falls, whether it is cold, whether it is hot. */
export type SkyAsk = "sky" | "wet" | "cold" | "hot";

const deg = (n: number): string => `${Math.round(n)}°`;
/** The widget says "Rain". A sentence says "it's raining". */
const DOING: Record<string, string> = {
  Fog: "foggy", Drizzle: "drizzling", Rain: "raining", Showers: "raining on and off", Snow: "snowing", "Snow showers": "snowing on and off", Thunderstorm: "stormy",
};
/** "12° and drizzling in Oslo". */
const nowWords = (w: PlaceWeather): string => {
  const sky = w.code >= 0 ? weatherWords(w.code) : "";
  return `${deg(w.temp)}${sky ? ` and ${DOING[sky] ?? sky.toLowerCase()}` : ""}${w.place ? ` in ${w.place}` : ""}`;
};

/** The answer, from what the widget has. */
export function skyLine(ask: SkyAsk, w: PlaceWeather | NoWeather | null): string {
  if (w === "none") return "I get the weather from the Dashboard's Weather widget, and there isn't one yet. Add it with your place, and ask me again.";
  if (w === "off") return "Fetching for widgets is off, so I don't know. It's under Sources, in the Dashboard's Widgets.";
  if (!w) return "The weather didn't come through just now. Ask me again in a while.";
  const c = celsius(w.temp, w.unit), falling = fallingNow(w.code), now = nowWords(w);
  const low = w.lo === null ? "" : `, down to ${deg(w.lo)} today`;
  const high = w.hi === null ? "" : `, up to ${deg(w.hi)} today`;
  if (ask === "wet") return falling ? `Yes, ${falling === "snow" ? "wrap up" : "take an umbrella"}. It's ${now}.` : `Not right now. It's ${now}. I can't see what comes later.`;
  if (ask === "cold") return c <= COAT_C ? `Yes, wrap up. It's ${now}${low}.` : `Not really. It's ${now}${low}.`;
  if (ask === "hot") return c >= HOT_C ? `Yes. It's ${now}${high}.` : `Not really. It's ${now}${high}.`;
  const range = w.hi !== null && w.lo !== null ? ` Between ${deg(w.lo)} and ${deg(w.hi)} today.` : "";
  return `It's ${now}.${range}`;
}
