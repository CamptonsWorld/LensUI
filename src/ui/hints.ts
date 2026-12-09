// First-time hints (docs/LENS_MAGIC.md "Help along the way"). A hint shows once, where the thing it
// explains is, until the person closes it or uses the thing; then it never comes back. One switch
// turns every hint off. Kept in the Guide's local progress file (src/guide/progress.ts) as
// "hint:<id>" entries in dismissedTips, so nothing new is stored and nothing leaves this PC.
import { emit, listen } from "@tauri-apps/api/event";
import { updateProgress } from "../guide/progress";
import { quiet } from "../failsafe/calls";
import type { GuideProgress } from "../guide/types";

export const HINTS_OFF = "hint:off";
export const hintKey = (id: string) => `hint:${id}`;

/** Whether a hint should show, given the saved progress. Pure (tested). */
export function hintVisible(p: Pick<GuideProgress, "dismissedTips">, id: string): boolean {
  return !p.dismissedTips.includes(HINTS_OFF) && !p.dismissedTips.includes(hintKey(id));
}

/** Whether hints are on at all. */
export function hintsOn(p: Pick<GuideProgress, "dismissedTips">): boolean {
  return !p.dismissedTips.includes(HINTS_OFF);
}

/** The progress with one more entry in dismissedTips (or one removed). Pure (tested). */
export function withTip(p: GuideProgress, key: string, on: boolean): GuideProgress {
  const rest = p.dismissedTips.filter((k) => k !== key);
  return { ...p, dismissedTips: on ? [...rest, key] : rest };
}

/** Closed in this window since it opened. A closed hint stays closed even if the save fails. */
const closedHere = new Set<string>();
/** Hints closed in this window, and whether "Hide all tips" was pressed here (hint:off). */
export const closedThisSession = (id: string) => closedHere.has(hintKey(id)) || closedHere.has(HINTS_OFF);

/** Every window hears a change, so "Hide all tips" in Settings also clears Command and Lens Magic. */
export const HINTS_EVENT = "lens://hints/changed";

/** Listeners in this window, so every hint updates when one is closed or hints are turned off. */
const listeners = new Set<() => void>();
let crossWindow: Promise<() => void> | null = null;
export function onHintsChanged(fn: () => void): () => void {
  listeners.add(fn);
  if (!crossWindow) {
    crossWindow = listen(HINTS_EVENT, () => listeners.forEach((f) => f())).catch(() => () => {});
  }
  return () => listeners.delete(fn);
}

async function update(key: string, on: boolean): Promise<void> {
  if (on) closedHere.add(key);
  else closedHere.delete(key);
  // Tell this window straight away; the file write follows.
  listeners.forEach((f) => f());
  try {
    await updateProgress((p) => withTip(p, key, on));
  } finally {
    listeners.forEach((f) => f());
    // Other windows also look again when focused (Hint.tsx), so a lost broadcast heals itself.
    await emit(HINTS_EVENT, null).catch(quiet);
  }
}

export const dismissHint = (id: string) => update(hintKey(id), true);
export const setHintsOn = (on: boolean) => update(HINTS_OFF, !on);

/** How many tips and hints were closed one by one ("Hide all tips" is the switch, not counted). */
export function hiddenTipCount(p: Pick<GuideProgress, "dismissedTips" | "completed">): number {
  return p.dismissedTips.filter((k) => !keepClosed(p, k)).length;
}

/** Stays closed when tips come back: the "Hide all tips" switch, and the offer of a tour already taken. */
const keepClosed = (p: Pick<GuideProgress, "completed">, k: string) => k === HINTS_OFF || (k.startsWith("hint:") && p.completed.includes(k.slice(5)));

/** The progress with every closed tip and hint back; the "Hide all tips" switch stays as set. Pure (tested). */
export function withTipsShown(p: GuideProgress): GuideProgress {
  return { ...p, dismissedTips: p.dismissedTips.filter((k) => keepClosed(p, k)) };
}

/** The way back for tips closed one by one (Lens Magic and Settings › Guide). Every window hears it. */
export async function showHiddenTips(): Promise<void> {
  for (const k of [...closedHere]) if (k !== HINTS_OFF) closedHere.delete(k);
  listeners.forEach((f) => f());
  try {
    await updateProgress(withTipsShown);
  } finally {
    listeners.forEach((f) => f());
    await emit(HINTS_EVENT, null).catch(quiet);
  }
}
