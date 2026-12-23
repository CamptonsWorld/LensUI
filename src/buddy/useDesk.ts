// Lens Buddy: whether it stands on the desktop (src-tauri/src/buddy/desk.rs). The studio, its
// Settings page and the Buddy on the desktop itself all change this one switch.
import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { logFail, quiet } from "../failsafe/calls";
import { oops } from "../ui/oops";

export interface DeskSwitch {
  on: boolean;
  set: (on: boolean) => void;
  /** Hides it for an hour. It comes back by itself. */
  rest: () => void;
}

/** The switch, or null until Lens Core has said, and where there is no desktop to stand on. */
export function useDesk(): DeskSwitch | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    const heard = (next: boolean | null) => alive && typeof next === "boolean" && setOn(next);
    invoke<boolean | null>("buddy_desk").then(heard, logFail("Lens Buddy", "read the desktop switch"));
    const off = listen<boolean>("lens://buddy/desk", (e) => heard(e.payload));
    off.catch(logFail("Lens Buddy", "follow the desktop switch"));
    return () => {
      alive = false;
      void off.then((stop) => stop()).catch(quiet);
    };
  }, []);
  const set = useCallback((next: boolean) => {
    setOn(next);
    invoke("buddy_desk_set", { on: next }).catch((e: unknown) => {
      setOn(!next);
      oops(next ? "put it on the desktop" : "put it away")(e);
    });
  }, []);
  const rest = useCallback(() => void invoke("buddy_desk_rest").catch(oops("hide it for an hour")), []);
  return on === null ? null : { on, set, rest };
}
