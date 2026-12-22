// "Set up after this" (docs/SETUP_PATTERN.md): features with a setup of their own that Lens setup
// queued. Finish opens the first; each feature setup, when it closes (Finish or Skip), opens the
// next. A step is a feature setup window flow, or a Settings page for features whose setup lives
// there. The queue sits in localStorage, which every Lens window shares, and is dropped after an
// hour so a setup left half way never pops up days later.
import { invoke } from "@tauri-apps/api/core";
import { openSettingsAt } from "../update/useLensUpdate";
import { logFail } from "../failsafe/calls";

export type LaterStep = { kind: "flow"; flow: "gestures" | "voice" | "social" | "mobile" } | { kind: "settings"; target: string } | { kind: "buddy" };

const KEY = "lens.setupLater.v1";
const MAX_AGE_MS = 60 * 60 * 1000;

interface Stored {
  at: number;
  steps: LaterStep[];
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const storage = (): Store | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

/** Reads the steps still to run (none when the queue is stale or unreadable). */
export function readQueue(now = Date.now(), store: Store | null = storage()): LaterStep[] {
  try {
    const raw = store?.getItem(KEY);
    if (!raw) return [];
    const s = JSON.parse(raw) as Stored;
    if (!Array.isArray(s.steps) || typeof s.at !== "number" || now - s.at > MAX_AGE_MS) return [];
    return s.steps.filter(isStep);
  } catch {
    return [];
  }
}

export function writeQueue(steps: LaterStep[], now = Date.now(), store: Store | null = storage()): void {
  try {
    if (!steps.length) store?.removeItem(KEY);
    else store?.setItem(KEY, JSON.stringify({ at: now, steps } satisfies Stored));
  } catch {
    /* private mode or full: the steps just don't chain */
  }
}

function isStep(x: unknown): x is LaterStep {
  const s = x as LaterStep;
  return !!s && ((s.kind === "flow" && (s.flow === "gestures" || s.flow === "voice" || s.flow === "social" || s.flow === "mobile")) || (s.kind === "settings" && typeof s.target === "string") || s.kind === "buddy");
}

/** Takes the next step off the queue, or null. */
export function shiftQueue(now = Date.now(), store: Store | null = storage()): LaterStep | null {
  const steps = readQueue(now, store);
  const next = steps.shift() ?? null;
  writeQueue(steps, now, store);
  return next;
}

/** Opens one step. */
export function openStep(step: LaterStep): Promise<void> {
  if (step.kind === "flow") return invoke<void>("open_feature_setup", { flow: step.flow });
  // The Lens Buddy studio is its own window: meeting the Buddy and dressing it is its setup.
  if (step.kind === "buddy") return invoke<void>("open_surface", { label: "buddy" });
  return openSettingsAt(step.target);
}

/** Queues the steps and opens the first. Feature setups go first; at most one Settings page opens,
 *  last, since Settings is one window. */
export function startLater(steps: LaterStep[]): void {
  const flows = steps.filter((s) => s.kind === "flow");
  const page = steps.find((s) => s.kind === "settings");
  const buddy = steps.find((s) => s.kind === "buddy");
  writeQueue([...flows, ...(page ? [page] : []), ...(buddy ? [buddy] : [])]);
  continueLater();
}

/** Opens the next queued step, if any. Feature setups call this when they close. */
export function continueLater(): void {
  const next = shiftQueue();
  if (!next) return;
  openStep(next).catch(logFail("Setup", "open the next setup"));
  // A feature setup says when it has closed. Settings and the Lens Buddy studio are windows that
  // stay open, so whatever is queued after one of them opens straight away beside it.
  if (next.kind !== "flow") continueLater();
}
