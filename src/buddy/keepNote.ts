// Lens Buddy: its choices, kept safely. Every Lens window reads and writes one note in the storage
// they share (store.ts). This also hands the note to Lens Core, which keeps it in buddy.json beside
// Lens's other settings, and brings it back when that storage has been cleared. Used by Lens's own
// windows only: the website and the preview have no Lens Core.
import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { logFail } from "../failsafe/calls";
import { SAVED_EVENT, SETTINGS_KEY, loadSettings, readSettings, saveSettings, storedNote, writeSettings } from "./store";

/** Hands Lens Core the note as it is, if there is one. */
function hand(): void {
  if (storedNote()) invoke("buddy_note_set", { note: writeSettings(loadSettings()) }).catch(logFail("Lens Buddy", "keep its settings"));
}

/** Brings the note back from Lens Core when this PC's window storage has none. */
export async function restoreNote(): Promise<void> {
  if (storedNote()) {
    hand();
    return;
  }
  const kept = await invoke<string>("buddy_note").catch(logFail("Lens Buddy", "read its settings"));
  // The person may have changed something while that was on its way.
  if (!kept || storedNote()) return;
  const was = readSettings(kept);
  saveSettings(was);
  // Heard here the way a change from another window is.
  window.dispatchEvent(new StorageEvent("storage", { key: SETTINGS_KEY, newValue: writeSettings(was) }));
}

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
    return () => {
      window.removeEventListener(SAVED_EVENT, soon);
      window.clearTimeout(timer);
      hand();
    };
  }, []);
}
