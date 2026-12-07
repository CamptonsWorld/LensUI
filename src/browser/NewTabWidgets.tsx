// Lens Browser's own new-tab widgets: Clock and Note (Make it yours › New tab). Plan:
// docs/plans/browser-layouts.md. The Dashboard's widgets show on the same page in their own section.
import React, { useEffect, useState } from "react";
import { clockSuffix, clockText, greeting, handAngles, weatherEmoji, type NewTabPrefs } from "./newTabPrefs";
import { widgetsApi } from "../widgets/api";
import { quiet } from "./oops";
import { galleryDef, weatherWords } from "../widgets/gallery";
import { weatherFrom, type WeatherNow } from "../deskwidgets/model";

/** The weather shown by the clock: the Dashboard's own Weather widget (its place, its approved
 *  site, Open-Meteo), never a request of the new tab's own. Nothing until it's added there. */
export interface TabWeather extends WeatherNow {
  place: string;
}

export function useTabWeather(on: boolean, seed?: TabWeather | null): TabWeather | null {
  const [w, setW] = useState<TabWeather | null>(seed ?? null);
  useEffect(() => {
    if (!on || seed !== undefined) return;
    let gone = false;
    const load = async () => {
      const store = await widgetsApi.state();
      const inst = store.widgets.find((x) => x.galleryId === "weather");
      const def = galleryDef("weather");
      const url = inst && def ? def.url(inst.params) : null;
      if (!inst || !def || !url || store.fetchOff) return setW(null);
      const f = await widgetsApi.fetch(inst.id, url, def.refreshMinutes ?? 30);
      const v = weatherFrom(f.body, inst.params.units);
      if (!gone) setW(v ? { ...v, place: inst.params.place || "" } : null);
    };
    // The weather is a nicety: if the site can't be reached the clock just shows no weather.
    void load().catch(quiet);
    const id = window.setInterval(() => void load().catch(quiet), 30 * 60_000);
    return () => {
      gone = true;
      window.clearInterval(id);
    };
  }, [on, seed]);
  return on ? w : null;
}

/** A small, plain clock face: hour and minute hands, a second hand only with seconds on. */
function ClockFace({ t, seconds }: { t: Date; seconds: boolean }) {
  const a = handAngles(t);
  return (
    <svg className="lb-nt-face" viewBox="0 0 48 48" aria-hidden>
      <circle className="lb-nt-face-rim" cx="24" cy="24" r="22" />
      {[0, 90, 180, 270].map((d) => (
        <line key={d} className="lb-nt-face-tick" x1="24" y1="5" x2="24" y2="8.5" transform={`rotate(${d} 24 24)`} />
      ))}
      <line className="lb-nt-face-h" x1="24" y1="24" x2="24" y2="13" transform={`rotate(${a.h} 24 24)`} />
      <line className="lb-nt-face-m" x1="24" y1="24" x2="24" y2="8" transform={`rotate(${a.m} 24 24)`} />
      {seconds ? <line className="lb-nt-face-s" x1="24" y1="27" x2="24" y2="7" transform={`rotate(${a.s} 24 24)`} /> : null}
      <circle className="lb-nt-face-pin" cx="24" cy="24" r="1.8" />
    </svg>
  );
}

/** The time, the date and a greeting. Ticks once a second only while seconds show, else each minute. */
export function ClockWidget({ prefs, now, weather: seedWeather }: { prefs: NewTabPrefs; now?: number; weather?: TabWeather | null }) {
  const [t, setT] = useState(() => new Date(now ?? Date.now()));
  useEffect(() => {
    if (now !== undefined) return; // A fixed time (screenshots, tests).
    let id = 0;
    const tick = () => {
      const d = new Date();
      setT(d);
      // Wake on the next second or minute boundary, never more often.
      const wait = prefs.clockSeconds ? 1000 - d.getMilliseconds() : 60000 - d.getSeconds() * 1000 - d.getMilliseconds();
      id = window.setTimeout(tick, wait + 5);
    };
    tick();
    return () => window.clearTimeout(id);
  }, [now, prefs.clockSeconds]);
  const date = t.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const suffix = clockSuffix(t, prefs.clock24);
  // The page reads the weather once and hands it in; on its own the clock reads it itself.
  const own = useTabWeather(prefs.clockWeather && seedWeather === undefined, seedWeather);
  const w = seedWeather !== undefined ? (prefs.clockWeather ? seedWeather : null) : own;
  return (
    <section className={`lb-nt-clock is-${prefs.clockSize}`} aria-label="Clock">
      {prefs.clockFace ? <ClockFace t={t} seconds={prefs.clockSeconds} /> : null}
      <time className="lb-nt-time" dateTime={t.toISOString()}>
        {clockText(t, prefs.clock24, prefs.clockSeconds)}
        {suffix ? <span className="lb-nt-suffix">{suffix}</span> : null}
      </time>
      {prefs.clockDate || prefs.clockGreeting || w ? (
        <div className="lb-nt-date">
          {prefs.clockGreeting ? <span className="lb-nt-hello">{greeting(t.getHours())}</span> : null}
          {prefs.clockDate ? <span className="lb-nt-day">{date}</span> : null}
          {w ? (
            <span className="lb-nt-weather">
              <span className="lb-nt-wx" aria-hidden>{weatherEmoji(w.code, t.getHours())}</span>
              <span className="lb-nt-temp">{Math.round(w.temp)}°</span>
              <span>{weatherWords(w.code)}{w.place ? ` in ${w.place}` : ""}</span>
              <small className="lb-nt-src">Open-Meteo</small>
            </span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

const NOTE_KEY = "lens.browser.newtab.note";

function readNote(): string {
  try {
    return window.localStorage.getItem(NOTE_KEY) ?? "";
  } catch {
    return ""; // Storage off (private profile): an empty note.
  }
}

/** A sticky note that stays on this PC (browser storage), saved as you type. */
export function NoteWidget({ prefs, seed }: { prefs: NewTabPrefs; seed?: string }) {
  const [text, setText] = useState(() => seed ?? readNote());
  // Another Lens window changed the note: show its words here too.
  useEffect(() => {
    if (seed !== undefined) return;
    const onStore = (e: StorageEvent) => {
      if (e.key === NOTE_KEY) setText(e.newValue ?? "");
    };
    window.addEventListener("storage", onStore);
    return () => window.removeEventListener("storage", onStore);
  }, [seed]);
  // Saved on every keystroke (a short note is cheap to write), so leaving the page never drops words.
  const change = (v: string) => {
    setText(v);
    if (seed !== undefined) return;
    try {
      window.localStorage.setItem(NOTE_KEY, v);
    } catch {
      // Storage off: the note lasts for this page only.
    }
  };
  return (
    <section className={`lb-nt-note t-${prefs.noteTint}`} aria-label="Note">
      <textarea
        className="lb-nt-note-area"
        value={text}
        placeholder="Jot something down. It stays on this PC."
        aria-label="Note"
        spellCheck
        onChange={(e) => change(e.target.value)}
      />
    </section>
  );
}
