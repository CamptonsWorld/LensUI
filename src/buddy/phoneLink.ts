// Lens Buddy: the same Buddy on the phone. Whenever the Buddy's look or name changes, the window
// that changed it hands Lens Core one line of text (share.ts `buddyCode`: a name and a look, and
// nothing else). Lens Mobile passes that line to a paired phone, which draws the same Buddy at the
// top of its Chat tab. Nothing leaves the PC except to a phone the person has paired.
import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { logFail } from "../failsafe/calls";
import { buddyCode } from "./share";
import { SAVED_EVENT, SETTINGS_KEY, loadSettings, nameNow, styleNow } from "./store";

/** Hands Lens Core the Buddy as it is now. */
export function shareWithPhone(): void {
  const s = loadSettings();
  invoke("buddy_share", { code: buddyCode(nameNow(s), styleNow(s)) }).catch(logFail("Lens Buddy", "share the Buddy with the phone"));
}

/** Keeps the phone's Buddy the same as this one for as long as the window is open. */
export function usePhoneLink(): void {
  useEffect(() => {
    shareWithPhone();
    const other = (e: StorageEvent) => {
      if (e.key === SETTINGS_KEY) shareWithPhone();
    };
    window.addEventListener(SAVED_EVENT, shareWithPhone);
    window.addEventListener("storage", other);
    return () => {
      window.removeEventListener(SAVED_EVENT, shareWithPhone);
      window.removeEventListener("storage", other);
    };
  }, []);
}
