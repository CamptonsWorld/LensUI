/**
 * Which Dock Settings belongs to, and which Dock may close it when it hides.
 *
 * Settings opens on the display it was invoked from (DESIGN.md, "Many displays") and belongs to
 * that display's Dock: the main Dock (window label "dock") or another display's own Dock
 * (dock-<x>_<y>). Lens says which with `lens://settings-host`. Every Dock page also hears that
 * Settings is open (`lens://settings-open` is global), so each page asks these rules instead of
 * acting on the bare event:
 *
 * - Only the host Dock lights its gear, joins Settings to its pill and treats Settings as its own
 *   pop-out. The other Docks carry on as if Settings were shut.
 * - Only the host Dock, going from shown to hidden, takes Settings with it. The watcher re-sends
 *   every hidden extra Dock "dock-visible: false" every ~2 s; those pages used to close Settings
 *   on that re-send, so Settings shut a moment after it opened (PR 228).
 */
export const MAIN_DOCK_LABEL = "dock";

/**
 * The main Dock's page. Every display's Dock runs the same page and hears the same global events,
 * so the jobs that must happen once belong to this one: the theme schedule, the MCP and Lens Magic
 * bridges (an action asked for once ran once per display) and telling voice the Dock shows it.
 */
export function isMainDock(label: string): boolean {
  return label === MAIN_DOCK_LABEL;
}

/** Settings is open and belongs to this Dock. */
export function settingsHostedBy(label: string, host: string, settingsOpen: boolean): boolean {
  return settingsOpen && label === (host || MAIN_DOCK_LABEL);
}

/**
 * `docked`: Settings still sits on the Dock as a pop-out. Dragged off, it is a window of its own
 * and a hiding Dock leaves it be.
 */
export function hidingDockClosesSettings(label: string, host: string, wasVisible: boolean, nowVisible: boolean, settingsOpen: boolean, docked = true): boolean {
  return settingsHostedBy(label, host, settingsOpen) && docked && wasVisible && !nowVisible;
}

/** How long the gear stays lit after a press asked Settings to open, while its window is still on its way. */
export const SETTINGS_OPENING_GRACE_MS = 8000;

/**
 * What the slow visibility check may do to the gear (`setSettingsOpen(vis)`), or null to leave it.
 * Settings is built the first time it is used: the press lights the gear at once, but for a few
 * seconds the window doesn't exist yet. The 3 s check used to see "not visible", put the gear out,
 * then Settings arrived and lit it again: the gear flashed on every first open (ORION, 2026-12-12).
 * `askedAgoMs`: since the press that asked for Settings (Infinity: none pending).
 */
export function reconcileSettingsOpen(shownNow: boolean, pageThinksOpen: boolean, askedAgoMs: number): boolean | null {
  if (shownNow === pageThinksOpen) return null;
  if (!shownNow && pageThinksOpen && askedAgoMs < SETTINGS_OPENING_GRACE_MS) return null;
  return shownNow;
}
