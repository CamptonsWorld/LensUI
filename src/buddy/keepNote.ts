// Lens Buddy: its choices, kept safely. Every Lens window reads and writes one note in the storage
// they share (store.ts). This also hands the note to Lens Core, which keeps it in buddy.json beside
// Lens's other settings, and brings it back when that storage has been cleared, or when the person
// has put a backup back. Used by Lens's own windows only: the website and the preview have no Lens Core.
import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { logFail } from "../failsafe/calls";
import { SAVED_EVENT, SETTINGS_KEY, loadSettings, readSettings, saveSettings, storedNote, writeSettings } from "./store";

/** Takes the note Lens Core has. `over`: also where this PC's window storage has one. */
async function take(over: boolean): Promise<void> {
  const kept = await invoke<string>("buddy_note").catch(logFail("Lens Buddy", "read its settings"));
  // The person may have changed something while that was on its way.
  if (!kept || (storedNote() && !over)) return;
  const was = readSettings(kept);
  saveSettings(was);
  // Heard here the way a change from another window is.
  window.dispatchEvent(new StorageEvent("storage", { key: SETTINGS_KEY, newValue: writeSettings(was) }));
}

/** Hands Lens Core the note as it is, if there is one. A note a backup put back since goes before it. */
async function hand(): Promise<void> {
  if (!storedNote()) return;
  const kept = await invoke<boolean>("buddy_note_set", { note: writeSettings(loadSettings()) }).catch(logFail("Lens Buddy", "keep its settings"));
  if (kept === false) await take(true);
}

/** Brings the note back from Lens Core when this PC's window storage has none, or an older one than a backup. */
export const restoreNote = (): Promise<void> => (storedNote() ? hand() : take(false));

/** Keeps Lens Core's copy the same as this window's for as long as it is open. */
export function useKeptNote(): void {
  useEffect(() => {
    void restoreNote();
    let timer = 0;
    // A drag along a slider writes the note many times; the last one is enough.
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(hand, 400);
    };
    window.addEventListener(SAVED_EVENT, soon);
    const off = listen("lens://buddy/note", () => void take(true));
    off.catch(logFail("Lens Buddy", "hear of a backup"));
    return () => {
      window.removeEventListener(SAVED_EVENT, soon);
      window.clearTimeout(timer);
      off.then((stop) => stop(), () => {});
      void hand();
    };
  }, []);
}
