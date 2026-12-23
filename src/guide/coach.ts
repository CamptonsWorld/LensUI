// "Show me": open the right surface, then ask every mounted CoachMarkLayer to find and highlight
// the target. Finding works by stable `data-guide-id` anchors first and falls back to the visible
// label text, so settings work even before the anchors snippet is applied.
import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { logFail } from "../failsafe/calls";
import { screenPoint } from "../ui/screenPoint";
import type { GuideTarget } from "./types";

export const GUIDE_EVENTS = {
  /** Payload: HighlightRequest. Every surface with a CoachMarkLayer listens. */
  highlight: "lens://guide/highlight",
  /** Payload: string event name (e.g. "palette-opened"), used by lesson checks. */
  event: "lens://guide/event",
  /** Payload: GuideAsk. Opens the Guide panel. */
  open: "lens://guide/open",
  /** Payload: PlaceShown. The window with the ring says where on the screen it is. */
  shown: "lens://guide/shown",
} as const;

/** What the Guide is opened on. Empty: its first page. */
export interface GuideAsk {
  query?: string;
  lesson?: string;
}

/** The middle of what the ring is around, in physical px on the desktop. */
export interface PlaceShown {
  x: number;
  y: number;
}

export interface HighlightRequest {
  target: GuideTarget;
  /** Short tooltip text, e.g. the setting's description. */
  note?: string;
  title?: string;
  ts: number;
}

/** Tauri window labels for each surface. Settings is the Control Center window. */
const SURFACE_WINDOW: Record<string, string | undefined> = {
  settings: "settings",
  command: "command",
  mini: "command",
  palette: "palette",
  guide: "settings",
  dashboard: "dashboard",
};

const OPEN_EVERY_MS = 100;
const OPEN_LIMIT_MS = 6000;

/**
 * Opens a window and waits until it is up. One that is opened for the first time is built first, and
 * until it is up its page hears nothing: "Show me" opened Settings and drew no ring.
 */
async function openWindow(label: string): Promise<void> {
  try {
    await invoke("open_surface", { label });
    for (let t = 0; t < OPEN_LIMIT_MS; t += OPEN_EVERY_MS) {
      if ((await invoke<boolean>("is_surface_visible_cmd", { label })) !== false) return;
      await new Promise((r) => setTimeout(r, OPEN_EVERY_MS));
    }
  } catch {
    /* it may not exist in this build, or this is the harness: carry on without it */
  }
}

export async function showMe(target: GuideTarget, note?: string, title?: string): Promise<void> {
  const win = SURFACE_WINDOW[target.surface];
  if (win) await openWindow(win);
  if (target.surface === "settings" && target.tab) {
    // With its section, the page opens the fold (and Simple's More options) the control is in.
    await emit("lens://settings-tab", target.section ? `${target.tab}#${target.section}` : target.tab).catch(() => {});
  }
  const req: HighlightRequest = { target, note, title, ts: Date.now() };
  await emit(GUIDE_EVENTS.highlight, req).catch(() => {});
  // Same-window fallback (parity harness, or the Guide panel living inside Settings).
  window.dispatchEvent(new CustomEvent(GUIDE_EVENTS.highlight, { detail: req }));
}

/** Tell lesson checks that something happened ("palette-opened", "command-intent", …). */
export function guideEvent(name: string): void {
  void emit(GUIDE_EVENTS.event, name).catch(() => {});
  window.dispatchEvent(new CustomEvent(GUIDE_EVENTS.event, { detail: name }));
}

const LABEL_SELECTORS = [
  ".cc-label",
  ".sh-row-label",
  ".cc-section-title",
  ".tux-field-label",
  ".tux-slider-label",
  ".tux-block-head",
  ".tux-h2",
  ".tux-section-title",
  ".ai-card-title",
  ".cs-head",
  ".cc-nav-btn",
].join(",");

/** What the ring goes around: the control's own row where there is one, else its card or section. */
const CONTAINER = ".cc-row, .sh-row, .tux-row, .tux-field, .tux-slider, .cc-card, .tux-section, .tux-block, section, .cc-nav-btn";

const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** Open a collapsed Customise section so its contents exist in the DOM. Returns true if clicked. */
export function openSection(root: ParentNode, sectionId: string | undefined): boolean {
  if (!sectionId) return false;
  const head = root.querySelector<HTMLElement>(`[data-cc-section="${CSS.escape(sectionId)}"]`);
  if (head && head.getAttribute("aria-expanded") === "false") {
    head.click();
    return true;
  }
  return false;
}

/** Find the element to highlight for a target, or null if it isn't on this surface. */
export function findTarget(root: ParentNode, target: GuideTarget): HTMLElement | null {
  if (target.anchor) {
    const a = root.querySelector<HTMLElement>(`[data-guide-id="${CSS.escape(target.anchor)}"]`);
    // A window root as wide as the screen (the Dock's) marks the part people see.
    if (a) return a.querySelector<HTMLElement>("[data-guide-frame]") ?? a;
  }
  if (target.surface !== "settings") return null;
  if (target.label) {
    const want = norm(target.label);
    const labels = [...root.querySelectorAll<HTMLElement>(LABEL_SELECTORS)];
    const exact = labels.find((el) => norm(el.textContent) === want);
    const partial = exact ?? labels.find((el) => norm(el.textContent).includes(want));
    if (partial) {
      if (partial.matches(".cc-nav-btn")) return partial;
      return (partial.closest(CONTAINER) as HTMLElement | null) ?? partial;
    }
    const aria = root.querySelector<HTMLElement>(`[aria-label="${CSS.escape(target.label)}"]`);
    if (aria) return (aria.closest(CONTAINER) as HTMLElement | null) ?? aria;
  }
  if (target.tab) {
    const nav = root.querySelector<HTMLElement>(`[data-guide-id="settings.nav.${CSS.escape(target.tab)}"]`);
    if (nav) return nav;
  }
  return null;
}

/** Says where on the screen the ring is, for anything that points at it (Desk Buddy). */
export async function sayShown(el: HTMLElement): Promise<void> {
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const at: PlaceShown = await screenPoint(r.left + r.width / 2, r.top + r.height / 2);
  await emit(GUIDE_EVENTS.shown, at).catch(logFail("guide", "say where the ring is"));
}

/** Open the Guide (in the Settings window's drawer), optionally with a question or a lesson. */
export async function openGuide(payload: GuideAsk = {}): Promise<void> {
  await openWindow("settings");
  await emit(GUIDE_EVENTS.open, payload).catch(() => {});
  window.dispatchEvent(new CustomEvent(GUIDE_EVENTS.open, { detail: payload }));
}
