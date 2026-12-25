// "Show me" for something a sentence changed: the ring goes around the control itself where the Guide
// knows it (settingPlaces.ts), and Settings opens at its page where it doesn't. The Guide's index is
// large, so it is loaded when somebody asks.
import { quiet } from "../failsafe/calls";
import { openSettingsAt } from "../update/useLensUpdate";
import { showEntry } from "./coach";

export async function showSetting({ target, place }: { target: string; place?: string }): Promise<void> {
  const guide = place ? await import("./indexData").catch(quiet) : undefined;
  const entry = guide?.GUIDE_INDEX.entries.find((e) => e.id === place);
  return entry?.target ? showEntry(entry) : openSettingsAt(target);
}
