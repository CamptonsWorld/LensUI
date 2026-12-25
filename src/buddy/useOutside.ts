// Lens Buddy: the weather and the day, for the windows that have one: the studio and the desktop.
//
// Dressing for the weather is off until the person turns it on, because it looks things up while no
// widget is on show. Then it reads the Dashboard's Weather widget (src/widgets/weather.ts), its place
// and the site approved for it, every half hour while the Buddy can be seen. Asked about the weather,
// it looks whatever this switch says (talk/lensTell.ts). The day needs nothing but the clock.
import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { logFail, quiet } from "../failsafe/calls";
import { WIDGETS_CHANGED } from "../widgets/api";
import { dashboardWeather, type NoWeather, type PlaceWeather } from "../widgets/weather";
import { dayNow } from "./days";
import type { BuddyEngine } from "./engine";
import { outsideFrom } from "./outside";
import { SAVED_EVENT, loadSettings, watchSettings } from "./store";
import { birthdayFrom } from "./talk/remember";

/** What it knows of the weather. Null while it has not looked, or could not reach it. */
export type Sky = PlaceWeather | NoWeather | null;

const LOOK_EVERY_MS = 30 * 60_000;
/** The clock is looked at this often: a day starts, and the sun goes down. */
const TICK_MS = 60_000;
/** Weather older than this is no weather any more. */
const STALE_MS = 3 * 60 * 60_000;

const known = (sky: Sky): PlaceWeather | null => (sky && typeof sky === "object" ? sky : null);

/** Tells the Buddy what it is like outside and what day it is. Gives back what it knows of the weather. */
export function useOutside(engine: BuddyEngine): Sky {
  const [sky, setSky] = useState<Sky>(null);
  useEffect(() => {
    let held: Sky = null, heldAt = 0, lookedAt = -Infinity, turn = 0;
    const show = (next: Sky) => {
      held = next;
      setSky(next);
      engine.notice(outsideFrom(known(next), new Date()));
    };
    const tick = () => {
      const { weather, memory } = loadSettings();
      const now = Date.now();
      engine.notice({ day: dayNow(birthdayFrom(memory)?.at ?? null, new Date(now)) });
      if (!weather) {
        turn++;
        lookedAt = -Infinity;
        if (held) show(null);
        return;
      }
      // By night a clear sky is no reason for shades.
      if (held) show(known(held) && now - heldAt > STALE_MS ? null : held);
      if (document.hidden || now - lookedAt < LOOK_EVERY_MS) return;
      lookedAt = now;
      const mine = ++turn;
      dashboardWeather().then((next) => {
        if (mine !== turn || next === null) return;
        heldAt = Date.now();
        show(next);
      }, logFail("Lens Buddy", "read the weather"));
    };
    const afresh = () => {
      lookedAt = -Infinity;
      tick();
    };
    tick();
    const timer = window.setInterval(tick, TICK_MS);
    const unwatch = watchSettings(tick);
    window.addEventListener(SAVED_EVENT, tick);
    document.addEventListener("visibilitychange", tick);
    const off = listen(WIDGETS_CHANGED, afresh);
    off.catch(logFail("Lens Buddy", "follow the Weather widget"));
    return () => {
      turn = -1;
      window.clearInterval(timer);
      unwatch();
      window.removeEventListener(SAVED_EVENT, tick);
      document.removeEventListener("visibilitychange", tick);
      void off.then((stop) => stop()).catch(quiet);
    };
  }, [engine]);
  return sky;
}
