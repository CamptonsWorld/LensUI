// Lens Buddy: whether it stands on the desktop, and in recordings (src-tauri/src/buddy/desk.rs).
// The studio, its Settings page and the Buddy on the desktop itself all change these same switches.
import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { logFail, quiet } from "../failsafe/calls";
import type { DeskNow } from "../types/generated";
import { oops } from "../ui/oops";

export interface DeskSwitch extends DeskNow {
  set: (on: boolean) => void;
  /** Hides it for an hour. It comes back by itself. */
  rest: () => void;
  /** Shows it in screenshots, recordings and screen sharing, or keeps it out of them. */
  film: (filmed: boolean) => void;
}

/** The switch, or null until Lens Core has said, and where there is no desktop to stand on. */
export function useDesk(): DeskSwitch | null {
  const [now, setNow] = useState<DeskNow | null>(null);
  useEffect(() => {
    let alive = true;
    const heard = (next: DeskNow | null) => alive && next && setNow(next);
    invoke<DeskNow | null>("buddy_desk").then(heard, logFail("Lens Buddy", "read the desktop switch"));
    const off = listen<DeskNow>("lens://buddy/desk", (e) => heard(e.payload));
    off.catch(logFail("Lens Buddy", "follow the desktop switch"));
    return () => {
      alive = false;
      void off.then((stop) => stop()).catch(quiet);
    };
  }, []);
  // Shown at once, and put back if Lens Core couldn't.
  const change = useCallback((next: Partial<DeskNow>, asked: Promise<unknown>, what: string) => {
    let was: DeskNow | null = null;
    setNow((now) => ((was = now), now && { ...now, ...next }));
    asked.catch((e: unknown) => {
      setNow(was);
      oops(what)(e);
    });
  }, []);
  const set = useCallback((on: boolean) => change({ on }, invoke("buddy_desk_set", { on }), on ? "put it on the desktop" : "put it away"), [change]);
  const film = useCallback((filmed: boolean) => change({ filmed }, invoke("buddy_desk_film", { on: filmed }), "change what recordings show"), [change]);
  const rest = useCallback(() => void invoke("buddy_desk_rest").catch(oops("hide it for an hour")), []);
  return now && { ...now, set, rest, film };
}
