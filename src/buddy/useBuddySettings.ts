// Lens Buddy: the remembered choices as React state (src/buddy/store.ts). Every window that shows
// the Buddy uses this one hook, so a change in Settings shows in the studio at once, and the other
// way round.
import { useCallback, useEffect, useRef, useState } from "react";
import { loadSettings, saveSettings, watchSettings, withStyle, writeSettings, type BuddySettings } from "./store";
import type { BuddyStyle } from "./types";

export interface BuddySettingsHandle {
  settings: BuddySettings;
  /** Changes some choices. */
  patch: (p: Partial<BuddySettings>) => void;
  /** Restyles the Buddy that is out. */
  restyle: (p: Partial<BuddyStyle>) => void;
}

export function useBuddySettings(): BuddySettingsHandle {
  const [settings, setSettings] = useState<BuddySettings>(loadSettings);
  // What this window last wrote or was told, so a note from another window is never written back.
  const known = useRef(writeSettings(settings));

  useEffect(() => {
    const text = writeSettings(settings);
    if (text === known.current) return;
    known.current = text;
    saveSettings(settings);
  }, [settings]);

  useEffect(
    () =>
      watchSettings((next) => {
        known.current = writeSettings(next);
        setSettings(next);
      }),
    [],
  );

  const patch = useCallback((p: Partial<BuddySettings>) => setSettings((s) => ({ ...s, ...p })), []);
  const restyle = useCallback((p: Partial<BuddyStyle>) => setSettings((s) => withStyle(s, { ...s.style, ...p })), []);
  return { settings, patch, restyle };
}
