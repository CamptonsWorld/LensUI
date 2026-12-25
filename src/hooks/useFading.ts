// Something that fades out has to be drawn a moment longer than it is there.
import { useEffect, useRef, useState } from "react";

/** What to draw: `now`, or for `ms` after it went what it was last. The second value: it is going. */
export function useFading<T>(now: T | null, ms: number): [T | null, boolean] {
  const last = useRef<T | null>(null);
  if (now !== null) last.current = now;
  const [gone, setGone] = useState(true);
  const here = now !== null;
  useEffect(() => {
    if (here) {
      setGone(false);
      return;
    }
    const timer = window.setTimeout(() => setGone(true), ms);
    return () => window.clearTimeout(timer);
  }, [here, ms]);
  return [now ?? (gone ? null : last.current), !here];
}
