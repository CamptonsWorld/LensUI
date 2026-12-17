// Do not disturb as Lens Core keeps it (win_notifications): the only place it lives. Settings,
// Lens, a Focus timer, a backup restore and the bell all change that one switch, so every surface
// reads it from there and follows `lens://dnd-changed` (continuity audit C1). Nothing is kept in
// the page's own storage: a copy there went stale and opening the bell switched Do not disturb
// back off.
import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { DndStatus } from "../types/generated";
import { quiet } from "../ui/oops";

export const DND_CHANGED = "lens://dnd-changed";

/** The old page-side copy. Never read: it is only removed, once, so it cannot mislead anyone. */
const OLD_KEY = "lens_dnd";

const OFF: DndStatus = { active: false, manual: false, scheduled: false, fullscreen: false, reason: "", untilMin: null };

/** Pure: what Lens Core will say once the switch is flipped (`combine_dnd`), shown straight away. */
export function withManual(s: DndStatus | null, on: boolean): DndStatus {
  const b = s ?? OFF;
  // Lens Core only counts a full-screen app while the switch is off and no quiet hours apply.
  const fullscreen = !on && !b.scheduled && b.fullscreen;
  const reason = on ? "manual" : b.scheduled ? "schedule" : fullscreen ? "fullscreen" : "";
  return { ...b, manual: on, fullscreen, active: on || b.scheduled || fullscreen, reason };
}

export interface Dnd {
  /** Lens Core's answer; null until it has answered once. */
  status: DndStatus | null;
  /** The switch itself (quiet hours and full-screen apps are in `status`). */
  manual: boolean;
  /** Flips the switch in Lens Core. Shown at once; put back and rethrown if Lens Core refuses. */
  set: (on: boolean) => Promise<void>;
  /** Asks Lens Core again. */
  reload: () => void;
  /**
   * Takes a status that came with another answer (the bell's own refresh, quiet hours saved), if
   * nothing changed the switch since `stamp()` was read before that call went out.
   */
  adopt: (s: DndStatus, stamp: number) => void;
  stamp: () => number;
}

export function useDnd(): Dnd {
  const [status, setStatus] = useState<DndStatus | null>(null);
  // Bumped by every flip: an answer to a question asked before the flip is stale and is dropped.
  const gen = useRef(0);
  const alive = useRef(true);

  const adopt = useCallback((s: DndStatus, stamp: number) => {
    if (alive.current && s && stamp === gen.current) setStatus(s);
  }, []);
  const stamp = useCallback(() => gen.current, []);

  const reload = useCallback(() => {
    const asked = gen.current;
    // Background read: the next event, focus or refresh asks again.
    invoke<DndStatus>("get_dnd_status_cmd")
      .then((s) => adopt(s, asked))
      .catch(quiet);
  }, [adopt]);

  useEffect(() => {
    alive.current = true;
    try {
      localStorage.removeItem(OLD_KEY);
    } catch {
      /* storage unavailable: nothing to tidy */
    }
    reload();
    // The event's payload is not always the switch (quiet hours send whether Lens is quiet), so
    // it only says "ask again".
    let off: (() => void) | undefined;
    let live = true;
    listen(DND_CHANGED, () => reload())
      .then((u) => (live ? (off = u) : u()))
      .catch(quiet);
    // Quick settings sleeps while hidden and may miss the event: ask again when shown.
    const onShow = () => {
      if (!document.hidden) reload();
    };
    window.addEventListener("focus", onShow);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      alive.current = false;
      live = false;
      off?.();
      window.removeEventListener("focus", onShow);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [reload]);

  const set = useCallback(
    async (on: boolean) => {
      gen.current += 1;
      setStatus((s) => withManual(s, on));
      try {
        await invoke("set_dnd_cmd", { enabled: on });
      } catch (e) {
        gen.current += 1;
        reload();
        throw e;
      }
    },
    [reload]
  );

  return { status, manual: !!status?.manual, set, reload, adopt, stamp };
}
