// Lens Browser's own new-tab widgets: Clock and Note (Make it yours › New tab). Plan:
// docs/plans/browser-layouts.md. The Dashboard's widgets show on the same page in their own section.
import React, { useEffect, useState } from "react";
import { clockSuffix, clockText, greeting, type NewTabPrefs } from "./newTabPrefs";

/** The time, the date and a greeting. Ticks once a second only while seconds show, else each minute. */
export function ClockWidget({ prefs, now }: { prefs: NewTabPrefs; now?: number }) {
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
  return (
    <section className={`lb-nt-clock is-${prefs.clockSize}`} aria-label="Clock">
      <time className="lb-nt-time" dateTime={t.toISOString()}>
        {clockText(t, prefs.clock24, prefs.clockSeconds)}
        {suffix ? <span className="lb-nt-suffix">{suffix}</span> : null}
      </time>
      {prefs.clockDate || prefs.clockGreeting ? (
        <p className="lb-nt-date">
          {prefs.clockGreeting ? <span>{greeting(t.getHours())}</span> : null}
          {prefs.clockGreeting && prefs.clockDate ? <span aria-hidden> · </span> : null}
          {prefs.clockDate ? <span>{date}</span> : null}
        </p>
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
