import React, { Suspense, lazy } from "react";
import { CoachMarkLayer } from "./guide/CoachMarkLayer";
import { TourLayer } from "./guide/TourLayer";
import ReactDOM from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "./styles/tokens.css";
import "./styles/global.css";
// Raised buttons and pill inputs (DESIGN.md §4.2), shared by every window.
import "./styles/raised.css";
// Flyouts in the Dock's style (src/shell/flyoutFinish.ts): the finish tokens and the flyout rules, once
// per window. Imported here, not from flyoutFinish.ts, so the stylesheet is not repeated in every
// lazily loaded surface's CSS.
import "./dock/finishes.css";
import "./styles/flyoutFinish.css";
import { CrashProbe, QuietBoundary, SurfaceBoundary } from "./failsafe/SurfaceBoundary";
import { installGlobalHandlers } from "./failsafe/report";
import { FailsafeNotices } from "./failsafe/FailsafeNotices";
import { installPress } from "./ui/press";
import { installOriginBeacon } from "./ui/motion/origin";
import { installLeaving } from "./ui/motion/leaving";
import { installAutocorrect } from "./autocorrect/live";
import { installDropGuard } from "./shell/droppedFiles";
import { installAppMenu } from "./menu/appMenu";
import { installCloudFeel } from "./presence/cloudFeel";
import { toastBus } from "./ui/toastBus";
import { BrowserBoot } from "./browser/BrowserBoot";

// Each surface is its own window, so each window only downloads, parses and runs its own code.
// (The Dock no longer carries the Control Center, and so on.)
const surfaces: Record<string, React.LazyExoticComponent<React.ComponentType>> = {
  dock: lazy(() => import("./surfaces/DockSurface").then((m) => ({ default: m.DockSurface }))),
  topbar: lazy(() => import("./surfaces/TopBarSurface").then((m) => ({ default: m.TopBarSurface }))),
  setup: lazy(() => import("./setup/SetupSurface").then((m) => ({ default: m.SetupSurface }))),
  settings: lazy(() =>
    import("./surfaces/ControlCenterSurface").then((m) => ({ default: m.ControlCenterSurface }))
  ),
  palette: lazy(() =>
    import("./surfaces/CommandPaletteSurface").then((m) => ({ default: m.CommandPaletteSurface }))
  ),
  widgets: lazy(() =>
    import("./surfaces/WidgetDrawerSurface").then((m) => ({ default: m.WidgetDrawerSurface }))
  ),
  quicksettings: lazy(() =>
    import("./surfaces/QuickSettingsSurface").then((m) => ({ default: m.QuickSettingsSurface }))
  ),
  notifications: lazy(() =>
    import("./surfaces/NotificationOverlaySurface").then((m) => ({
      default: m.NotificationOverlaySurface,
    }))
  ),
  launcher: lazy(() =>
    import("./surfaces/LauncherSurface").then((m) => ({ default: m.LauncherSurface }))
  ),
  overview: lazy(() =>
    import("./surfaces/OverviewSurface").then((m) => ({ default: m.OverviewSurface }))
  ),
  wallpaper: lazy(() =>
    import("./surfaces/WallpaperSurface").then((m) => ({ default: m.WallpaperSurface }))
  ),
  desktopfolder: lazy(() =>
    import("./surfaces/DesktopFolderSurface").then((m) => ({ default: m.DesktopFolderSurface }))
  ),
  // Pointer effects overlay (click-through; docs/CURSORS.md).
  cursorfx: lazy(() =>
    import("./surfaces/CursorFxSurface").then((m) => ({ default: m.CursorFxSurface }))
  ),
  // Lens Command and Lens Mini, the Edge Shelf tab and the selection bubble (docs/COMMAND.md).
  command: lazy(() => import("./command/CommandSurface").then((m) => ({ default: m.CommandSurface }))),
  edgeshelf: lazy(() =>
    import("./command/mini/EdgeShelfSurface").then((m) => ({ default: m.EdgeShelfSurface }))
  ),
  // The Magic selection bar (formerly the selection bubble) and Magic Search (docs/plans/SELECTION_BAR.md).
  bubble: lazy(() => import("./magic/selection/SelectionBar").then((m) => ({ default: m.SelectionBar }))),
  magicsearch: lazy(() => import("./magic/search/MagicSearch").then((m) => ({ default: m.MagicSearch }))),
  // Hold to size: the flyout on the green dot (docs/plans/window-size-flyout.md).
  sizeflyout: lazy(() => import("./sizeflyout/SizeFlyout").then((m) => ({ default: m.SizeFlyout }))),
  // Lens Browser frame UI (docs/LENS_BROWSER.md).
  browser: lazy(() => import("./browser/BrowserSurface").then((m) => ({ default: m.BrowserSurface }))),
  // Lens Snip: selection overlay + studio, pins, recording frame (docs/SNIP.md).
  snip: lazy(() => import("./snip/SnipSurface").then((m) => ({ default: m.SnipSurface }))),
  // Magic right-click window at the pointer (docs/MAGIC.md).
  magic: lazy(() => import("./magic/MagicSurface").then((m) => ({ default: m.MagicSurface }))),
  // The Dashboard: the Top Bar's Lens orb opens it (docs/DASHBOARD.md).
  dashboard: lazy(() => import("./dashboard/DashboardWindow").then((m) => ({ default: m.DashboardWindow }))),
  // The Lens menu: right-click on the Top Bar's Lens orb (docs/plans/lens-menu.md).
  lensmenu: lazy(() => import("./lensmenu/LensMenu").then((m) => ({ default: m.LensMenu }))),
  // Desktop widgets host (only built while magicWaves.desktopWidgets is on; docs/features/desktop-widgets.md).
  deskwidgets: lazy(() => import("./deskwidgets/DeskWidgetsSurface").then((m) => ({ default: m.DeskWidgetsWindow }))),
  // Magic Start (wave M4; only opened while magicWaves.startButton is on).
  lensmagic: lazy(() => import("./lensmagic/LensMagicSurface").then((m) => ({ default: m.LensMagicSurface }))),
  // "Start Lens?" at sign-in, before Lens takes over the desktop (src-tauri/src/app/start_ask.rs).
  startask: lazy(() => import("./startask/StartAskSurface").then((m) => ({ default: m.StartAskSurface }))),
  magicstart: lazy(() => import("./magic/start/MagicStartWindow").then((m) => ({ default: m.MagicStartWindow }))),
  // Tester Hub: what's new, checklist, session log, redacted report (docs/TESTER_HUB.md).
  testerhub: lazy(() => import("./tester/TesterHubSurface").then((m) => ({ default: m.TesterHubSurface }))),
  // Full-size focus-dimming preview page (docs/WINDOW_STYLING.md).
  focusdim: lazy(() =>
    import("./surfaces/FocusDimSurface").then((m) => ({ default: m.FocusDimSurface }))
  ),
  // Standalone "Needs your OK" window for AI-app requests (docs/CLAUDE_CONTROL.md §1–2).
  approval: lazy(() => import("./approval/ApprovalSurface").then((m) => ({ default: m.ApprovalSurface }))),
  // Now Playing (docs/MUSIC.md §2).
  nowplaying: lazy(() => import("./music/NowPlayingSurface").then((m) => ({ default: m.NowPlayingSurface }))),
  // Lyrics on the desktop: one click-through line (opt-in; docs/MUSIC.md).
  lyricsline: lazy(() => import("./music/LyricsLineSurface").then((m) => ({ default: m.LyricsLineSurface }))),
  // The gesture card above the Dock while camera gestures are in use (src-tauri/src/gesture_hud.rs).
  gesturehud: lazy(() => import("./gestures/GestureHudSurface").then((m) => ({ default: m.GestureHudSurface }))),
  // Lens Pets: one click-through window per display the pet may visit (opt-in; docs/plans/pets.md).
  pet: lazy(() => import("./surfaces/PetSurface").then((m) => ({ default: m.PetSurface }))),
  // The full-screen Pet maker and the pet chat (docs/plans/pets.md §10).
  petmaker: lazy(() => import("./surfaces/PetMakerSurface").then((m) => ({ default: m.PetMakerSurface }))),
  petchat: lazy(() => import("./surfaces/PetChatSurface").then((m) => ({ default: m.PetChatSurface }))),
  petlab: lazy(() => import("./surfaces/PetLabSurface").then((m) => ({ default: m.PetLabSurface }))),
  // Lens Apps window (docs/LENS_APPS.md §2).
  apps: lazy(() => import("./apps/AppsSurface").then((m) => ({ default: m.AppsSurface }))),
  cleaner: lazy(() => import("./cleaner/CleanerSurface").then((m) => ({ default: m.CleanerSurface }))),
  coreapp: lazy(() => import("./coreapps/CoreAppSurface").then((m) => ({ default: m.CoreAppSurface }))),
  presence: lazy(() => import("./presence/PresenceSurface").then((m) => ({ default: m.PresenceSurface }))),
  presencebar: lazy(() => import("./presence/PresenceBar").then((m) => ({ default: m.PresenceBarSurface }))),
  voicehud: lazy(() => import("./surfaces/VoiceHudSurface").then((m) => ({ default: m.VoiceHudSurface }))),
  // Lens Mobile's Arcade and the hidden camera-gestures window (docs/MOBILE.md, docs/GESTURES.md).
  arcade: lazy(() => import("./arcade/ArcadeSurface").then((m) => ({ default: m.ArcadeSurface }))),
  gestures: lazy(() => import("./gestures/GesturesSurface").then((m) => ({ default: m.GesturesSurface }))),
  // Feature setups: full-screen slides for camera gestures and voice (docs/SETUP.md, "Feature setups").
  featuresetup: lazy(() => import("./setup/feature/FeatureSetupSurface").then((m) => ({ default: m.FeatureSetupSurface }))),
  // Lens Studio: Backdrop Lab (docs/BACKDROP_LAB.md).
  studio: lazy(() => import("./studio/StudioSurface").then((m) => ({ default: m.StudioSurface }))),
  conversation: lazy(() =>
    import("./surfaces/ConversationSurface").then((m) => ({ default: m.ConversationSurface }))
  ),
  // The full-screen tour window: desktop tours dim the whole display (docs/plans/guide-and-tutorial.md).
  tour: lazy(() => import("./guide/TourHostSurface").then((m) => ({ default: m.TourHostSurface }))),
  // Test-only: Lens's app-icon sheet for the visual suite (src/icons/lensApps.ts).
  iconsheet: lazy(() => import("./icons/IconSheetSurface").then((m) => ({ default: m.IconSheetSurface }))),
  // Test-only: the Lens orb at every size, for the visual suite (src/styles/lens-cloud.css).
  orbsheet: lazy(() => import("./presence/OrbSheetSurface").then((m) => ({ default: m.OrbSheetSurface }))),
  // Lens Mission Control (docs/MISSION_CONTROL.md): dev builds only. `__LENS_ADMIN__` is false in
  // every `vite build`, so this entry and its chunk are not in any release bundle.
  ...(typeof __LENS_ADMIN__ !== "undefined" && __LENS_ADMIN__
    ? {
        missioncontrol: lazy(() =>
          import("./missioncontrol/MissionControlSurface").then((m) => ({ default: m.MissionControlSurface }))
        ),
      }
    : {}),
  // Lens Buddy's studio (docs/plans/lens-buddy.md): only in a build or dev server started with
  // LENS_BUDDY=1. Otherwise `__LENS_BUDDY__` is false, and this entry and its chunk are left out.
  ...(typeof __LENS_BUDDY__ !== "undefined" && __LENS_BUDDY__
    ? {
        buddy: lazy(() => import("./surfaces/BuddySurface").then((m) => ({ default: m.BuddySurface }))),
        // The same Buddy, small, on the desktop: put out from the studio (src-tauri/src/buddy/desk.rs).
        deskbuddy: lazy(() => import("./surfaces/DeskBuddySurface").then((m) => ({ default: m.DeskBuddySurface }))),
      }
    : {}),
  // "Lens is watching" (docs/plans/buddy-watches-you.md): only in a build or dev server started with LENS_PC_CONTROL=1.
  ...(typeof __LENS_PC_CONTROL__ !== "undefined" && __LENS_PC_CONTROL__
    ? { watchbar: lazy(() => import("./presence/WatchBar").then((m) => ({ default: m.WatchBarSurface }))) }
    : {}),
};

const params = new URLSearchParams(window.location.search);

// Uncaught errors and unhandled rejections go to the same reporter as surface crashes
// (docs/FAILSAFE.md §1): the session log and lens.log on this PC, rate-limited, never uploaded.
installGlobalHandlers();
const surfaceName = params.get("surface") || "dock";
const Surface = surfaces[surfaceName] ?? surfaces.dock;
// This window's own label. Usually the surface name, but another screen's copy of a page has its
// own: "dock-<x>_<y>", "topbar-N", "wallpaper-<x>_<y>". The ready signal, the heartbeat and the
// crash boundary speak for this window only, so the Dock on another screen can never keep a dead
// main Dock "alive", and a crashed second-screen wallpaper hides itself, not the main one.
const windowLabel = (() => {
  try {
    return getCurrentWindow().label || surfaceName;
  } catch {
    return surfaceName; // not in a Lens window (test harnesses)
  }
})();
// What a window shows while its own code loads. Most show nothing (they are hidden until ready, or
// see-through); Lens Browser's window is on screen at once, so it shows its frame's shape in its
// own colour and a loading bar instead of an empty white window (docs/plans/smooth-first-open.md).
const BOOT_PLACEHOLDERS: Record<string, React.ReactNode> = { browser: <BrowserBoot /> };
const bootPlaceholder = BOOT_PLACEHOLDERS[surfaceName] ?? null;
// The feel (DESIGN.md §5): weighted presses for every control that declares a weight, and pop-outs
// that grow from the control that opened them. A window that still draws its own presses (:active
// rules) would list itself here and keep "own" press mode, so the two never stack (DESIGN.md §5.5,
// "Adopting the feel"). None does now: the Dock adopted the shared press in the Settings and themes
// pass, and Lens Browser in the accent-tokens pass (its :active rules are gone, every control
// declares a weight).
const OWN_PRESS_SURFACES: readonly string[] = [];
const ownPress = OWN_PRESS_SURFACES.includes(surfaceName);
if (ownPress) document.documentElement.dataset.pressMode = "own";
else installPress();
installOriginBeacon();
// Quit: every window fades out together before Lens hides it (src/ui/motion/leaving.ts).
installLeaving(surfaceName);
// Every Lens orb leans toward the pointer and billows faster on hover, eased so it never jumps.
installCloudFeel();
// Autocorrect like Word's in every text box Lens draws (docs/plans/qa-languages-autocorrect.md §3).
installAutocorrect();
installDropGuard();
// The right-click menu in text fields and on selected text; nothing where nothing fits
// (docs/plans/context-menu.md). The dev server (port 1420) keeps WebView2's menu there, for Inspect.
installAppMenu({ nativeElsewhere: window.location.port === "1420" });
// Errors you can see (gaps-0.6 G2): windows without their own toast area (Top Bar, Command,
// overlays) hand a failure to Lens notifications instead of dropping it.
toastBus.setOrphanHandler((text) => {
  invoke("push_notification_cmd", { title: "Lens", body: text, appName: "Lens", category: "system" }).catch((e) => console.warn("[lens] couldn't show an error notice", e));
});
// Smoothness probe (docs/SMOOTHNESS.md): idle until Tester Hub starts a check.
import("./smooth/probe").then((m) => m.installSmoothProbe(surfaceName)).catch(() => {});
// "Lens at work" in-app twin (docs/PRESENCE.md): not on the overlay windows themselves.
const PresenceTwin = lazy(() => import("./presence/PresenceTwin").then((m) => ({ default: m.PresenceTwin })));
const withTwin = !["presence", "presencebar", "watchbar", "lyricsline", "gesturehud", "deskwidgets", "pet", "deskbuddy", "tour"].includes(surfaceName);

// Rendered after <Surface/>, so its effect runs after the surface's own effects have issued their
// listen() calls. Windows built on first use wait for this before their opening command is replayed.
function ReadySignal() {
  React.useEffect(() => {
    const t = window.setTimeout(() => {
      invoke("surface_ready_cmd", { label: windowLabel }).catch(() => {});
    }, 50);
    return () => window.clearTimeout(t);
  }, []);
  return null;
}

// The always-on windows tell the backend they are still running. If the WebView behind one of
// them dies, the heartbeat stops and the backend reloads that window (docs/FAILSAFE.md §1). Each
// beats under its own window label; another screen's Dock or Top Bar never beats for the main one.
const HEARTBEAT_SURFACES = ["dock", "topbar", "desktopfolder"];
if (HEARTBEAT_SURFACES.includes(surfaceName)) {
  window.setInterval(() => {
    invoke("surface_alive_cmd", { label: windowLabel }).catch(() => {});
  }, 5000);
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {/* One boundary for every surface: a crash shows "This part of Lens hit a problem · Reload"
        (nothing at all for overlays), is reported, reloads once, and stops after three in a row. */}
    <SurfaceBoundary surface={surfaceName} label={windowLabel}>
      <Suspense fallback={bootPlaceholder}>
        <Surface />
        <CrashProbe />
        {/* Inside the same Suspense, after the surface: see ReadySignal. */}
        <ReadySignal />
      </Suspense>
    </SurfaceBoundary>
    {/* Helpers beside the surface fail on their own; they never take the surface with them. */}
    <QuietBoundary name={`${surfaceName}-coach`}>
      <Suspense fallback={null}>
        {/* Guide "Show me" highlights work on every surface (docs/GUIDE.md §3). */}
        <CoachMarkLayer />
        {/* Tours: dim, one lit area, a card (docs/plans/guide-and-tutorial.md). */}
        <TourLayer surface={surfaceName} />
      </Suspense>
    </QuietBoundary>
    {withTwin ? (
      <QuietBoundary name={`${surfaceName}-twin`}>
        <Suspense fallback={null}>
          <PresenceTwin />
        </Suspense>
      </QuietBoundary>
    ) : null}
    {/* The main Dock only (not another screen's copy), so each notice is shown by one window. */}
    {windowLabel === "dock" ? <FailsafeNotices /> : null}
  </React.StrictMode>
);
