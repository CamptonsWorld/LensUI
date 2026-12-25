// Lens Buddy: shows on the Buddy what Lens is doing right now (lensLink.ts), and what else is going on
// around it: music, the Guide, a Focus session, something long that is done (around.ts). For the
// windows that have one: the studio and the desktop.
import { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { logFail, quiet } from "../failsafe/calls";
import { GUIDE_EVENTS } from "../guide/coach";
import { PC_CONTROL_ON } from "../features";
import { EVT_WATCH, isOver } from "../presence/watching";
import type { MediaNowPlaying, WatchNews } from "../types/generated";
import { FocusRounds, JOB_EVENTS, LongJobs, NextTimer, RANG_MS, focusing, jobNews, type FocusTimer, type JobKind } from "./around";
import type { BuddyEngine } from "./engine";
import { LENS_EVENTS, stateFromEvent } from "./lensLink";

/** The Guide says it is open every few minutes. Not heard for this long, its window has gone without a word. */
const READING_MS = 10 * 60_000;

/**
 * `onLong` hears when something long has just gone well, and what kind of thing it was. While `quiet`
 * says so it still puts its hat on, without a cheer.
 */
export function useLensDoing(engine: BuddyEngine, on: { onLong?: (kind: JobKind) => void; quiet?: () => boolean } = {}): void {
  const given = useRef(on);
  given.current = on;
  useEffect(() => {
    const jobs = new LongJobs(), rounds = new FocusRounds(), next = new NextTimer();
    let shut = 0, rung = 0;
    const party = (kind: JobKind | null) => {
      if (!kind) return;
      engine.celebrate(given.current.quiet?.());
      given.current.onLong?.(kind);
    };
    const media = (m: MediaNowPlaying | null) => engine.notice({ music: !!m?.isPlaying });
    const timers = (all: FocusTimer[] | null) => {
      const list = Array.isArray(all) ? all : [];
      const count = () => {
        window.clearTimeout(rung);
        engine.notice({ timer: next.hear(list, Date.now()) });
        if (next.rings) rung = window.setTimeout(count, RANG_MS + 100);
      };
      count();
      engine.notice({ focus: focusing(list) });
      party(rounds.hear(list) ? "focus" : null);
    };
    const reading = (on: boolean) => {
      window.clearTimeout(shut);
      engine.notice({ guide: on });
      if (on) shut = window.setTimeout(() => engine.notice({ guide: false }), READING_MS);
    };
    // Glasses on and a pencil out, for as long as Lens watches the person do something. A nod says that it has that.
    const watching = (news: WatchNews | null) => {
      engine.notice({ learns: !!news && !isOver(news) });
      if (news?.how === "noted") engine.react("nod");
    };
    // How things stand before the first event.
    const missed = logFail("Lens Buddy", "hear what is going on");
    invoke<MediaNowPlaying | null>("get_media_now_playing_cmd").then(media, missed);
    invoke<FocusTimer[] | null>("coreapp_timers").then(timers, missed);
    if (PC_CONTROL_ON) invoke<WatchNews | null>("pc_watch_now").then((news) => watching(news?.how === "noted" ? { ...news, how: "on" } : news), missed);
    const offs = [
      // Every event is heard, even one that repeats the state: hearing it again is what keeps a long
      // "thinking" from being taken for a stuck one.
      ...LENS_EVENTS.map((name) =>
        listen(name, (e) => {
          const state = stateFromEvent(name, e.payload, Date.now());
          if (state) engine.setMagic(state);
        }),
      ),
      ...JOB_EVENTS.map((name) => listen(name, (e) => party(jobs.hear(jobNews(name, e.payload), Date.now())))),
      listen<MediaNowPlaying | null>("lens://media-now", (e) => media(e.payload)),
      listen<FocusTimer[]>("lens://coreapp-timers", (e) => timers(e.payload)),
      listen<boolean>(GUIDE_EVENTS.reading, (e) => reading(e.payload === true)),
      ...(PC_CONTROL_ON ? [listen<WatchNews>(EVT_WATCH, (e) => watching(e.payload))] : []),
    ];
    for (const off of offs) off.catch(logFail("Lens Buddy", "listen for what Lens is doing"));
    return () => {
      window.clearTimeout(shut);
      window.clearTimeout(rung);
      // A listener that never attached has nothing to remove; that failure was logged above.
      for (const off of offs) void off.then((stop) => stop()).catch(quiet);
    };
  }, [engine]);
}
