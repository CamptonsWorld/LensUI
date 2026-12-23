// Lens Buddy: shows on the Buddy what Lens Magic is doing right now (lensLink.ts). For the windows
// that have one: the studio and the desktop.
import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { logFail, quiet } from "../failsafe/calls";
import type { BuddyEngine } from "./engine";
import { LENS_EVENTS, stateFromEvent } from "./lensLink";

export function useLensDoing(engine: BuddyEngine): void {
  useEffect(() => {
    // Every event is heard, even one that repeats the state: hearing it again is what keeps a long
    // "thinking" from being taken for a stuck one.
    const offs = LENS_EVENTS.map((name) =>
      listen(name, (e) => {
        const state = stateFromEvent(name, e.payload, Date.now());
        if (state) engine.setMagic(state);
      }),
    );
    for (const off of offs) off.catch(logFail("Lens Buddy", "listen for what Lens is doing"));
    return () => {
      // A listener that never attached has nothing to remove; that failure was logged above.
      for (const off of offs) void off.then((stop) => stop()).catch(quiet);
    };
  }, [engine]);
}
