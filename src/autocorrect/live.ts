/**
 * Autocorrect in this Lens window: reads config.typing as it changes (applyThemeToDocument calls
 * setTypingConfig) and starts the page listener once (src/main.tsx calls installAutocorrect).
 */
import { invoke } from "@tauri-apps/api/core";
import { oops } from "../ui/oops";
import { attachAutocorrect } from "./attach";
import { readTyping, typingPatch, type TypingSettings } from "./settings";

let current: TypingSettings | null = null;
let installed = false;

export function setTypingConfig(raw: unknown): void {
  current = readTyping(raw);
}

export function installAutocorrect(): void {
  if (installed || typeof document === "undefined") return;
  installed = true;
  attachAutocorrect(
    () => current,
    (keep) => {
      if (!current) return;
      current = { ...current, keep };
      invoke("save_config_patch_cmd", { patch: typingPatch(current) }).catch(oops("Couldn't save the word Lens should leave alone"));
    }
  );
}
