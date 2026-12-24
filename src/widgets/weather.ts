// The Dashboard's Weather widget, read by the other places that show the weather: the new tab's clock and
// Lens Buddy. Its place, and the site the person said yes to when they added it (Open-Meteo): nothing here
// is a request of its own, Lens Core answers from what it has for half an hour, and there is nothing to
// read until the widget is there.
import { weatherFrom, type WeatherNow } from "../deskwidgets/model";
import { widgetsApi } from "./api";
import { galleryDef } from "./gallery";

export interface PlaceWeather extends WeatherNow {
  /** What the person called the place, or "". */
  place: string;
}

/** Why there is no weather: no Weather widget on the Dashboard, or Lens fetches nothing for widgets. */
export type NoWeather = "none" | "off";

/** The weather at the widget's place. Null when the site's answer had none in it. Rejects when it can't be reached. */
export async function dashboardWeather(): Promise<PlaceWeather | NoWeather | null> {
  const store = await widgetsApi.state();
  const inst = store.widgets.find((x) => x.galleryId === "weather");
  const def = galleryDef("weather");
  const url = inst && def ? def.url(inst.params) : null;
  if (!inst || !def || !url) return "none";
  if (store.fetchOff) return "off";
  const got = await widgetsApi.fetch(inst.id, url, def.refreshMinutes ?? 30);
  const now = weatherFrom(got.body, inst.params.units);
  return now ? { ...now, place: inst.params.place || "" } : null;
}
