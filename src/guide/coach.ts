// "Show me": open the right surface, then ask every mounted CoachMarkLayer to find and highlight
// the target. Finding works by stable `data-guide-id` anchors first and falls back to the visible
// label text, so settings work even before the anchors snippet is applied.
import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { logFail } from "../failsafe/calls";
import { tx } from "../i18n";
import { screenPoint } from "../ui/screenPoint";
import { leadOf } from "./lead";
import type { GuideEntry, GuideTarget } from "./types";

export const GUIDE_EVENTS = {
  /** Payload: HighlightRequest. Every surface with a CoachMarkLayer listens. */
  highlight: "lens://guide/highlight",
  /** Payload: string event name (e.g. "palette-opened"), used by lesson checks. */
  event: "lens://guide/event",
  /** Payload: GuideAsk. Opens the Guide panel. */
  open: "lens://guide/open",
  /** Payload: PlaceShown. The window with the ring says where on the screen it is. */
  shown: "lens://guide/shown",
  /** Payload: WalkKeyed. A key beside the ring was pressed, for whoever is taking someone through a lesson. */
  walk: "lens://guide/walk",
  /** Payload: boolean. The Guide is open in front of someone, or has been closed. Said again every few minutes while it is open. */
  reading: "lens://guide/reading",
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

/** A step of something someone is being taken through: the ring stays until the next one. */
export interface WalkMark {
  /** Whose walk it is, said back with each key. */
  id: string;
  at: number;
  of: number;
  /** What the way out is called ("Skip tour"), with Back and Next beside it. Left out, the keys are somewhere else in sight. */
  out?: string;
}

export type WalkKey = "next" | "back" | "end";
export interface WalkKeyed {
  id: string;
  key: WalkKey;
}

export interface HighlightRequest {
  target: GuideTarget;
  /** Short tooltip text, e.g. the setting's description. */
  note?: string;
  title?: string;
  walk?: WalkMark;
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

/** Sends a highlight to every window, or takes the one there is away. */
async function mark(req: HighlightRequest | null): Promise<void> {
  await emit(GUIDE_EVENTS.highlight, req).catch(() => {});
  // Same-window fallback (parity harness, or the Guide panel living inside Settings).
  window.dispatchEvent(new CustomEvent(GUIDE_EVENTS.highlight, { detail: req }));
}

/** Takes the ring away, wherever it is. */
export const unmark = (): Promise<void> => mark(null);

export async function showMe(target: GuideTarget, note?: string, title?: string, walk?: WalkMark): Promise<void> {
  const win = SURFACE_WINDOW[target.surface];
  if (win) await openWindow(win);
  if (target.surface === "settings" && target.tab) {
    // With its section, the page opens the fold (and Simple's More options) the control is in.
    await emit("lens://settings-tab", target.section ? `${target.tab}#${target.section}` : target.tab).catch(() => {});
  }
  await mark({ target, note, title, ...(walk ? { walk } : {}), ts: Date.now() });
}

/** "Show me" for one of the Guide's own entries, with what it says first beside the ring. */
export async function showEntry(entry: GuideEntry): Promise<void> {
  if (entry.target) await showMe(entry.target, leadOf(entry, 140), entry.title);
}

/** Tell lesson checks that something happened ("palette-opened", "command-intent", …). */
export function guideEvent(name: string): void {
  void emit(GUIDE_EVENTS.event, name).catch(() => {});
  window.dispatchEvent(new CustomEvent(GUIDE_EVENTS.event, { detail: name }));
}

/** Where Settings writes the name of a control, a card or a section. */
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
  ".ss-card-title",
  ".cs-head",
  ".sh-hero-label",
  ".sh-fill-label",
  ".sh-mix-head > span",
  ".sh-winlink",
].join(",");

/** What the ring goes around: the control's own row where there is one, else its card or section. */
const CONTAINER =
  ".sh-winlink, .sh-hero-tile, .sh-fill, .sh-mix-block, .cc-row, .sh-row, .tux-row, .tux-field, .tux-slider, .cs-fx-row, .lens-pill-bar, .lens-dial, .cc-card, .tux-section, .tux-block, section, .cc-nav-btn";

const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

function press(button: HTMLElement | null, state: "aria-expanded" | "aria-selected"): boolean {
  if (button?.getAttribute(state) !== "false") return false;
  button.click();
  return true;
}

/** Open a collapsed section so its contents exist in the DOM. Returns true if clicked. */
export function openSection(root: ParentNode, sectionId: string | undefined): boolean {
  return !!sectionId && press(root.querySelector<HTMLElement>(`[data-cc-section="${CSS.escape(sectionId)}"]`), "aria-expanded");
}

/** Open the page's More options, where Simple keeps the rest of its controls. Returns true if clicked. */
export function openMore(root: ParentNode): boolean {
  return press(root.querySelector<HTMLElement>('[aria-controls="ss-more-body"]'), "aria-expanded");
}

/** Choose the card's own tab the control is on ("Look", "Behaviour", "Effects"). Returns true if clicked. */
export function openInner(root: ParentNode, inner: string | undefined): boolean {
  return !!inner && press(root.querySelector<HTMLElement>(`[data-cc-tab="${CSS.escape(inner)}"]`), "aria-selected");
}

/** Open every fold a control sits in, the kind that keeps its rows on the page while it is closed. */
export function unfold(el: HTMLElement): void {
  for (let fold = el.closest("details"); fold; fold = fold.parentElement?.closest("details") ?? null) fold.open = true;
}

/** All of it is in the window, or the top of it where it is taller than that. */
export function onScreen(el: HTMLElement): boolean {
  const { top, bottom } = el.getBoundingClientRect();
  return top >= 0 && (bottom <= window.innerHeight || top < window.innerHeight / 2);
}

/** Settings has drawn the page it was last sent to. Until then the page before is still up, or a skeleton is. */
export function pageDrawn(root: ParentNode): boolean {
  return !root.querySelector('.cc-content[aria-busy="true"], .cc-content .sh-page-loading');
}

/** The part of the page a section is: all of it, or only the heading it starts with. */
function sectionOf(root: ParentNode, sectionId: string | undefined): HTMLElement | null {
  if (!sectionId) return null;
  const id = CSS.escape(sectionId);
  return root.querySelector<HTMLElement>(`#sec-${id}`) ?? root.querySelector<HTMLElement>(`[data-cc-section="${id}"]`)?.closest<HTMLElement>(".tux-section") ?? null;
}

/** The one in the section, else the first one after its heading: "Auto-hide" is the Dock's and the Top Bar's. */
function inSection(all: HTMLElement[], section: HTMLElement | null): HTMLElement | undefined {
  if (!section || all.length < 2) return all[0];
  return all.find((el) => section.contains(el)) ?? all.find((el) => section.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) ?? all[0];
}

/** The words of a label without what is set beside them: "Accent tint", not "Accent tint on surfaces". */
const ownWords = (el: HTMLElement) => norm([...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join(""));
/** The most of the window a ring may take. */
const ROOM = 0.7;

/** What the ring goes around for a label. Of a card taller than the window, the part of it that fits. */
function boxOf(el: HTMLElement, box = el.closest<HTMLElement>(CONTAINER) ?? el): HTMLElement {
  const room = (el.ownerDocument?.documentElement.clientHeight ?? Infinity) * ROOM;
  if (!(box.offsetHeight > room)) return box;
  let part = el;
  while (part.parentElement && part.parentElement !== box && part.parentElement.offsetHeight <= room) part = part.parentElement;
  return part;
}

/** The very control a target names, or null while it isn't there. */
export function findControl(root: ParentNode, target: GuideTarget): HTMLElement | null {
  if (target.anchor) {
    const a = root.querySelector<HTMLElement>(`[data-guide-id="${CSS.escape(target.anchor)}"]`);
    // A window root as wide as the screen (the Dock's) marks the part people see.
    if (a) return a.querySelector<HTMLElement>("[data-guide-frame]") ?? a;
  }
  if (target.surface !== "settings" || !target.label) return null;
  // Settings is translated and the Guide isn't: either wording is the control.
  const names = [...new Set([target.label, tx(target.label)])];
  const want = names.map(norm);
  // What is folding away is still on the page for a moment, and inert.
  const there = (selectors: string) => [...root.querySelectorAll<HTMLElement>(selectors)].filter((el) => !el.closest("[inert]"));
  const labels = there(LABEL_SELECTORS).filter((el) => want.includes(norm(el.textContent)) || want.includes(ownWords(el)));
  const all = labels.length ? labels : there(names.map((n) => `[aria-label="${CSS.escape(n)}"]`).join(","));
  const one = inSection(all, sectionOf(root, target.section));
  return one ? boxOf(one) : null;
}

/** What to mark for a target: the control, else the nearest thing to it. Null if it isn't on this surface. */
export function findTarget(root: ParentNode, target: GuideTarget): HTMLElement | null {
  const control = findControl(root, target);
  if (control || target.surface !== "settings") return control;
  if (target.label) {
    const want = norm(target.label);
    const near = [...root.querySelectorAll<HTMLElement>(LABEL_SELECTORS)].find((el) => norm(el.textContent).includes(want));
    if (near) return boxOf(near);
  }
  const section = sectionOf(root, target.section);
  if (section) return boxOf(section.querySelector<HTMLElement>("[data-cc-section]") ?? section, section);
  return target.tab ? root.querySelector<HTMLElement>(`[data-guide-id="settings.nav.${CSS.escape(target.tab)}"]`) : null;
}

/** Says where on the screen the ring is, for anything that points at it (Desk Buddy). */
export async function sayShown(el: HTMLElement): Promise<void> {
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const at: PlaceShown = await screenPoint(r.left + r.width / 2, r.top + r.height / 2);
  await emit(GUIDE_EVENTS.shown, at).catch(logFail("guide", "say where the ring is"));
}

/** Says that the Guide is open in front of someone, or no longer is, for anything in Lens that shows it. */
export async function sayReading(on: boolean): Promise<void> {
  await emit(GUIDE_EVENTS.reading, on).catch(logFail("guide", "say the Guide is open"));
}

/** Open the Guide (in the Settings window's drawer), optionally with a question or a lesson. */
export async function openGuide(payload: GuideAsk = {}): Promise<void> {
  await openWindow("settings");
  await emit(GUIDE_EVENTS.open, payload).catch(() => {});
  window.dispatchEvent(new CustomEvent(GUIDE_EVENTS.open, { detail: payload }));
}
