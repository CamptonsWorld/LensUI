// Lens Buddy: "Happy birthday, Sam." and "Happy New Year.", each said once that day. The studio and the
// desktop both have a Buddy, so the day it was said is kept with its other choices (store.ts).
import { useEffect, useRef, useState } from "react";
import { dateKey, wishFor } from "./days";
import type { BuddyEngine } from "./engine";
import { calledFrom } from "./talk/remember";
import type { BuddySettingsHandle } from "./useBuddySettings";

/** At midnight it is another day. */
const TICK_MS = 60_000;

/** `ready`: this window is one the person is looking at, and nothing else is being said in it. */
export function useWish(engine: BuddyEngine, { settings, patch }: Pick<BuddySettingsHandle, "settings" | "patch">, ready: boolean, say: (line: string) => void): void {
  const { day } = engine.around;
  const { memory, wished } = settings;
  const [today, setToday] = useState(() => dateKey(new Date()));
  useEffect(() => {
    const timer = window.setInterval(() => setToday(dateKey(new Date())), TICK_MS);
    return () => window.clearInterval(timer);
  }, []);
  const sayNow = useRef(say);
  sayNow.current = say;
  const line = ready && wished !== today ? wishFor(day, calledFrom(memory), new Date()) : null;
  useEffect(() => {
    if (!line) return;
    patch({ wished: today });
    engine.celebrate();
    sayNow.current(line);
  }, [engine, patch, line, today]);
}
