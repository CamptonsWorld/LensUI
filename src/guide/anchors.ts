// Stable `data-guide-id` anchors that "Show me" and lessons can point at outside Settings. The
// snippet in docs/GUIDE.md adds each one to its component; until then, Settings targets still work
// through label matching and these targets simply don't highlight.
export const GUIDE_ANCHORS: Record<string, string> = {
  dock: "The dock (DockSurface root)",
  "dock.search": "Dock search / Ask field",
  topbar: "The top bar (TopBarSurface root)",
  "topbar.orb": "The Lens orb at the far left of the top bar: click for Lens Browser (or Home, if you picked it in Control Center), right-click for the Lens menu (Settings, Lens Store, Sleep, Restart, Shut down, Lock)",
  palette: "Command palette input",
  command: "Lens Command input",
  mini: "Lens Mini root",
  wallpaper: "The wallpaper / Playground surface",
  browser: "Browser frame (Lens Browser window, or the extension side panel)",
  guide: "The Guide drawer",
  "settings.help": "The Control Center's ? button that opens the Guide",
  "settings.report": "The bug button beside it that opens Help & Feedback › Report a problem",
  "topbar.quick": "The Top Bar's right side: notifications, Wi-Fi, volume and the Quick settings gear",
  "dock.settings": "The Settings gear on the Dock",
  "dashboard.ask": "Ask Lens on the Dashboard's Home",
  "dashboard.widgets": "The Dashboard's Widgets section",
  "dashboard.apps": "The Dashboard's Apps section",
  "dashboard.rail": "The Dashboard's left rail: Home, Apps, Widgets, Lens Store",
  "dashboard.foot": "Lens Browser and Settings at the foot of the Dashboard's rail",
};

/** `settings.nav.<tab>` anchors on each Control Center nav button (one snippet attribute). */
export const settingsNavAnchor = (tab: string) => `settings.nav.${tab}`;
