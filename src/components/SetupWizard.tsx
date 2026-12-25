// Lens setup (docs/SETUP.md): full-screen slides in their own window (src/setup/SetupSurface.tsx).
// Opens on the first launch and once after every new version. Nothing changes until Finish: every
// choice here is a draft, previews draw from it, and Finish writes only what was picked
// (src/setup/flow.ts). Skip leaves everything as it is: after a first setup that includes other
// apps' windows, which keep Windows' own frames and buttons.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useStartupBlock } from "../hooks/useStartupBlock";
import { applyThemeToDocument } from "../hooks/useLensState";
import { browserState, DEFAULT_SIDEBAR, importDetect, importRun, settingsPatch, type ImportSource } from "../browser/api";
import { applyDraft, initialDraft, SEARCH_ENGINES } from "../browser/setupFlow";
import { diffSettings } from "../browser/settingsSave";
import { GOOGLE_SIGN_IN } from "../browser/googleApps";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Compass,
  FileText,
  HelpCircle,
  Monitor,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  WandSparkles,
  X,
} from "lucide-react";
import { LensConfig, WindowsThemeInfo } from "../types/lens";
import { packById } from "../themes/packs";
import { FEATURED_LOOKS, lookPack } from "../themes/featured";
import { accentFromUrl } from "../themes/accentFromImage";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { dockStyleLabel } from "../dock/styles";
import { glideIn, swapDirection, swapIn } from "../ui/motion";
import { CORE_APPS, iconUrl, pinEntry } from "../coreapps/registry";
import { desktopIconOn, firstRunSetupClosed, openLensApps, setDesktopIcon } from "../apps/desktopIcon";
import { lensAppIconUrl } from "../icons/lensApps";
import { toast } from "../ui/toastBus";
import { oops, quiet } from "../ui/oops";
import { snipSetSettings, snipStatus } from "../snip/api";
import { logFail } from "../failsafe/calls";
import { music } from "../music/api";
import { voiceStatus } from "../voice/contract";
import { FIND_LATER, GROUPS, LENS_MAP, LENS_PROMISES, TAG_LABEL, featuresFor, laterSteps, startingTicks, type ChoiceTag, type FeatureId } from "../setup/catalogue";
import { startLater } from "../setup/queue";
import "../snip/snip.css";

/** One-key snip choices offered with "Use Lens Snip for screenshots" (src-tauri/src/snip/onekey.rs). */
const SNIP_KEYS: [string, string][] = [
  ["", "Off"],
  ["Home", "Home"],
  ["End", "End"],
  ["Insert", "Insert"],
  ["Pause", "Pause"],
];
import {
  applyChoices,
  BACKDROP_SCENE,
  describeChoices,
  describeWindows,
  compareVersions,
  extrasFor,
  startingExtras,
  looksFor,
  SETUP_COLOURWAYS,
  isLightLook,
  DEFAULT_LIGHT_LOOK,
  DEFAULT_DARK_LOOK,
  NO_CHOICES,
  pagesFor,
  skipped,
  STORE_PIN,
  withWallpaperLab,
  withWallpaperScene,
  type SetupPage,
  suggestFromDesktop,
  whatsNewSince,
  type ColourScheme,
  type ExtraId,
  type SetupChoices,
  type SetupReason,
} from "../setup/flow";
import { Cosmos, RainbowOrb, WallpaperStage } from "../setup/Tour";
import { BarColourPicker } from "../setup/BarColourPicker";
import { useSetupTier } from "../setup/perfTier";
import { TabPlaceCards, type SidebarSide, type TabRowPlace } from "../setup/TabPlaceCards";
import { useWelcomeTilt } from "../setup/useWelcomeTilt";
import { sceneReacts } from "../playground/registry";
import { LiveFrame } from "../setup/LiveFrame";
import { SetupLabFlow, SetupLabPanel, useSetupLab } from "../setup/SetupLab";
import { WhatsNewPage } from "../setup/WhatsNewPage";
import { BUDDY_ON } from "../features";
import type { SetupBuddyHandle } from "../buddy/SetupBuddy";
import { DesktopStudio, STUDIO_STEPS, type StudioStep } from "../setup/DesktopStudio";
import type { WallpaperState } from "../surfaces/wallpaperTypes";
// The setup window loads on its own (main.tsx lazy surface), so it brings the shared .wiz / .cc-*
// / .tux-* styles itself instead of relying on Control Center having loaded them.
import "../surfaces/ControlCenterSurface.css";
import "../setup/setup.css";

/** The person's Lens Buddy, who waves on the last page. Only in a build that has one. */
const SetupBuddy = BUDDY_ON ? React.lazy(() => import("../buddy/SetupBuddy")) : null;

interface SetupWizardProps {
  config: LensConfig;
  winTheme: WindowsThemeInfo;
  /** Why it opened: first launch (or "Run setup again"), a new version, or the launcher asked. */
  reason?: SetupReason;
  /** The running Lens version ("" when unknown). */
  version?: string;
  /** The version whose setup was seen last ("" = none). */
  seenVersion?: string;
  onUpdateConfig: (next: LensConfig) => void;
  /** Kept for compatibility with older callers. */
  onApplyMasterTheme?: (id: "obsidian" | "windows-mesh" | "stealth" | "midnight-neon") => void;
  onFinish: () => void;
}

type Page = SetupPage;

const PAGE_LABEL: Record<Page, string> = {
  welcome: "Welcome",
  basics: "How Lens works",
  whatsnew: "What's new",
  desktop: "Dock and colours",
  wallpaper: "Backdrop Lab",
  browser: "Browser",
  music: "Music",
  ai: "AI",
  apps: "Your apps",
  features: "Choose",
  done: "Done",
};

const SCHEMES: { id: ColourScheme; label: string }[] = [
  { id: "dark", label: "Dark" },
  { id: "light", label: "Light" },
  { id: "auto", label: "Day & night" },
];
/** Where Lens Browser's tabs go, as setup's browser page asks it: the sidebar is always there, on
 *  the left or the right, and the tab row sits above or below the address bar (src/browser/tabModes.ts
 *  geometry; Settings › Appearance › Tab row). Every combination is allowed. */
function browserLook(side: SidebarSide, row: TabRowPlace): Record<string, unknown> {
  return { tabsLayout: "vertical", tabRow: true, tabRowAbove: row === "above", sidebar: { ...DEFAULT_SIDEBAR, side } };
}
/** The browser demo loads once (with ?follow=1 it takes each choice live, src/browser/layoutGlide.ts). */
const browserDemoSrc = "browser.html?scene=newtab&follow=1";

/** True while the page before Lens Browser's has been up for a moment: the browser demo starts
 *  loading then (out of sight), so it isn't blank when its page comes. */
export function browserWarmPage(pages: readonly string[]): string | undefined {
  const at = pages.indexOf("browser");
  return at > 0 ? pages[at - 1] : undefined;
}
function useBrowserWarm(pages: readonly string[], page: string): boolean {
  const before = browserWarmPage(pages);
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    if (page !== before) {
      setWarm(false);
      return;
    }
    const t = window.setTimeout(() => setWarm(true), 1200);
    return () => window.clearTimeout(t);
  }, [page, before]);
  return warm && page === before;
}

const SWATCHES = ["#3b82f6", "#8b5cf6", "#ec4899", "#f97316", "#22c55e", "#14b8a6"];

/** A switch row: label, a line on what it does, and the switch. */
/** Starts the desktop tour once setup has closed and the desktop is back in view. */
function startDesktopTourSoon(): void {
  window.setTimeout(() => {
    void Promise.all([import("../guide/indexData"), import("../guide/tour")])
      .then(([data, tour]) => {
        const lesson = data.GUIDE_INDEX.lessons.find((l) => l.id === "desktop-tour");
        return lesson ? tour.startTour(lesson) : undefined;
      })
      .catch(logFail("Setup", "start the desktop tour"));
    // On a first run Lens takes over the desktop only after Finish (app/first_setup.rs): give the
    // Dock and Top Bar a moment to come on screen before the tour points at them.
  }, 1500);
}

const SwitchRow: React.FC<{ label: string; desc: React.ReactNode; on: boolean; disabled?: boolean; onChange: (on: boolean) => void; icon?: React.ReactNode }> = ({
  label,
  desc,
  on,
  disabled,
  onChange,
  icon,
}) => (
  <div className={`wiz-switch ${disabled ? "wiz-unavailable" : ""}`}>
    {icon && (
      <span className="wiz-switch-icon" aria-hidden>
        {icon}
      </span>
    )}
    <div className="tux-row-text">
      <div className="cc-label">{label}</div>
      <div className="cc-desc">{desc}</div>
    </div>
    <button
      data-weight="light"
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={`cc-toggle ${on ? "on" : ""}`}
      onClick={() => !disabled && onChange(!on)}
    />
  </div>
);

/** The tag every setup choice wears (docs/SETUP_PATTERN.md). */
const Tag: React.FC<{ tag: ChoiceTag }> = ({ tag }) => <span className={`wiz-tag wiz-tag-${tag}`}>{TAG_LABEL[tag]}</span>;

/** Which extras sit in which group on the Choose page. */
const EXTRA_TAG: Record<ExtraId, ChoiceTag> = { runOnStartup: "windows", hideNativeTaskbar: "windows", snipTool: "windows", livePreviews: "optional", tester: "optional" };

const MAP_ICON: Record<string, React.ReactNode> = {
  orb: <Sparkles size={18} aria-hidden />,
  settings: <Settings2 size={18} aria-hidden />,
  guide: <HelpCircle size={18} aria-hidden />,
  search: <Search size={18} aria-hidden />,
  help: <FileText size={18} aria-hidden />,
  setup: <Compass size={18} aria-hidden />,
};
const PROMISE_ICON = [<Check key="c" size={15} aria-hidden />, <Monitor key="m" size={15} aria-hidden />, <ShieldCheck key="s" size={15} aria-hidden />];

export const SetupWizard: React.FC<SetupWizardProps> = ({ config, winTheme, reason = "first", version = "", seenVersion = "", onUpdateConfig, onFinish }) => {
  const startupBlock = useStartupBlock();
  // The config as it was when setup opened: Finish applies the choices to it, Skip keeps it.
  const baseRef = useRef<LensConfig>(config);
  const firstEver = reason === "first" && !baseRef.current.onboardingCompleted;
  const pinnedPaths = new Set((baseRef.current.dock.pinnedApps ?? []).map((p) => p.path));
  const storeAlreadyPinned = pinnedPaths.has(STORE_PIN.path);
  const widgetsAlreadyOn = baseRef.current.magicWaves?.desktopWidgets === true;
  const rowAlreadyOn = baseRef.current.func?.desktopRow === true;
  // First setup: only Lens Apps goes on the Dock by default (it lives inside Lens and is one switch
  // to undo in Settings). Widgets start off: the person turns them on here if they want them.
  const [choices, setChoices] = useState<SetupChoices>(() => ({
    ...NO_CHOICES,
    // Hide the Windows taskbar is Lens's default: a first setup shows it ticked (flow.ts ON_BY_DEFAULT).
    extras: startingExtras(reason, baseRef.current),
    pinStore: firstEver && !storeAlreadyPinned ? true : undefined,
    // The desktop row starts off (ORION, Dec 10): the preview shows what it would tidy if you turn it on.
  }));
  const [scheme, setScheme] = useState<ColourScheme>(() => (isLightLook(config.theme.preset) ? "light" : "dark"));
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  // First run starts from the person's own desktop colours (see suggestFromDesktop): a draft only,
  // every option stays on offer, Finish writes it, Skip leaves nothing behind.
  const [fromDesktop, setFromDesktop] = useState(false);
  // The accent setup suggested from the desktop. It is only a starting point: picking a look gives
  // that look's own accent, as Settings does, unless the person picked an accent themselves.
  const suggestedAccent = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (reason !== "first") return;
    let alive = true;
    (async () => {
      let wallpaperAccent: string | null = null;
      try {
        const path = await invoke<string | null>("snapshot_windows_wallpaper_cmd");
        if (path) wallpaperAccent = (await accentFromUrl(convertFileSrc(path)))?.accent ?? null;
      } catch {
        /* no wallpaper to read: Windows' accent alone */
      }
      if (!alive) return;
      const sug = suggestFromDesktop(
        { windowsAccent: winTheme.accentHex, wallpaperAccent, lightApps: !!winTheme.appsUseLightTheme },
        FEATURED_LOOKS.map((l) => ({ id: l.id, accent: packById(l.id)?.accent ?? "#888888" })),
      );
      setScheme(sug.scheme);
      // Only fill what the person hasn't picked yet.
      setChoices((c) => {
        if (!c.accent) suggestedAccent.current = sug.accent;
        return { ...c, look: c.look ?? (sug.look === baseRef.current.theme.preset ? undefined : sug.look), accent: c.accent ?? sug.accent, scheme: c.scheme ?? sug.scheme };
      });
      setFromDesktop(true);
    })();
    return () => {
      alive = false;
    };
    // Read once when setup opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isUpdate = reason !== "first";
  const notes = useMemo(() => (isUpdate ? whatsNewSince(reason === "forced" ? "" : seenVersion, version || "999") : []), [isUpdate, reason, seenVersion, version]);
  // Lens Snip keeps its own settings: once it already owns Print Screen, don't offer it again.
  const [snipOwnsKey, setSnipOwnsKey] = useState(false);
  useEffect(() => {
    snipStatus()
      .then((st) => setSnipOwnsKey(st.settings.enabled && st.settings.printScreen))
      .catch(() => setSnipOwnsKey(false));
  }, []);
  const extras = useMemo(() => extrasFor(reason, seenVersion, baseRef.current).filter((x) => !(x.id === "snipTool" && snipOwnsKey)), [reason, seenVersion, snipOwnsKey]);
  // Everything else Lens offers (src/setup/catalogue.ts). Music and voice keep their own settings,
  // so ask whether they're already on before offering them; Recommended ones start ticked on the
  // very first setup only.
  const [alsoOn, setAlsoOn] = useState<FeatureId[] | null>(null);
  useEffect(() => {
    Promise.all([
      music
        .config()
        .then((c) => !!c?.enabled)
        .catch(() => false),
      voiceStatus()
        .then((v) => !!v?.config?.enabled)
        .catch(() => false),
    ]).then(([m, v]) => setAlsoOn([...(m ? (["music"] as FeatureId[]) : []), ...(v ? (["voice"] as FeatureId[]) : [])]));
  }, []);
  const offered = useMemo(() => featuresFor(reason, seenVersion, baseRef.current, alsoOn ?? [], compareVersions), [reason, seenVersion, alsoOn]);
  useEffect(() => {
    if (alsoOn === null) return;
    setChoices((c) => (c.features ? c : { ...c, features: startingTicks(offered, firstEver) }));
    // Once, when we know what's on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alsoOn]);
  const ticked = (id: FeatureId) => !!choices.features?.[id];
  const tick = (id: FeatureId, on: boolean) => setChoices((c) => ({ ...c, features: { ...c.features, [id]: on } }));
  const offers = (id: FeatureId) => offered.some((f) => f.id === id);

  const pages: Page[] = useMemo(
    () => pagesFor(isUpdate ? "update" : "first", { notes: notes.length, extras: extras.length, features: offered.length }),
    [isUpdate, notes.length, extras.length, offered.length],
  );
  const [index, setIndex] = useState(0);
  const page = pages[Math.min(index, pages.length - 1)];
  const last = pages.length - 1;
  // Lens Browser's demo takes seconds to start on a slow PC (about 5 s on the clean test PC, where
  // it stood blank). It starts out of sight a moment into the page before it, so it is up when
  // you get there; the same frame then shows (src/setup/setup.css .wiz-slide-warming).
  const browserWarm = useBrowserWarm(pages, page);

  // Slides swap in the direction of travel (DESIGN.md §5.3): forward from the right, back from the
  // left; the first one just arrives. Interrupting (fast Alt+→) restarts from the new content.
  const prevIndex = useRef(-1);
  useEffect(() => {
    headingRef.current?.focus();
    const dir = swapDirection(prevIndex.current, index);
    prevIndex.current = index;
    if (dir === "none") glideIn(stageRef.current, { y: 12, opacity: 0 });
    else swapIn(stageRef.current, dir);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const base = baseRef.current;
  const preview = useMemo(() => applyChoices(base, choices, version), [base, choices, version]);
  const previewPack = packById(preview.theme.preset);
  const previewAccent = preview.theme.accentMode === "custom" ? preview.theme.customAccent : preview.theme.accentMode === "windows" ? winTheme.accentHex : (previewPack?.accent ?? winTheme.accentHex);
  // The setup wears the accent being picked (from the desktop at first), so it looks like the
  // person's own desktop from the first slide.
  const wizRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    wizRef.current?.style.setProperty("--lens-accent", previewAccent);
  }, [previewAccent]);
  // The whole setup wears the look being picked, so every demo in it (the desktop preview, the
  // browser, music) changes colour the moment a look or accent is clicked. Only this window's
  // page: leaving setup puts back the saved look (Skip) or the one Finish just saved.
  const savedTheme = useRef({ config, winTheme });
  savedTheme.current = { config, winTheme };
  useLayoutEffect(() => {
    applyThemeToDocument(preview, winTheme);
  }, [preview, winTheme]);
  useLayoutEffect(() => () => applyThemeToDocument(savedTheme.current.config, savedTheme.current.winTheme), []);

  // Lens Browser's first choices (src/browser/setupFlow.ts): where tabs go, the search engine,
  // what to bring from another browser and a Google sign-in. A draft too; Finish writes it, and
  // Lens Browser then skips the same questions in its own setup.
  // Picked from the browser's own settings when setup opens; Finish writes them only once changed.
  const [sideAt, setSideAt] = useState<SidebarSide>("left");
  const [rowAt, setRowAt] = useState<TabRowPlace>("below");
  const [tabsTouched, setTabsTouched] = useState(false);
  const [searchUrl, setSearchUrl] = useState<string | null>(null);
  const [currentSearch, setCurrentSearch] = useState("");
  const [sources, setSources] = useState<ImportSource[]>([]);
  const [bringFrom, setBringFrom] = useState<string | null>(null);
  const [googleSignIn, setGoogleSignIn] = useState(false);
  useEffect(() => {
    if (isUpdate) return;
    importDetect()
      .then(setSources)
      .catch(quiet); // nothing to bring over: the row just doesn't show
    browserState()
      .then((v) => {
        const a = v.state.settings.appearance;
        setSideAt(a?.sidebar?.side === "right" ? "right" : "left");
        setRowAt(a?.tabsLayout !== "horizontal" && a?.tabRow !== false && a?.tabRowAbove ? "above" : "below");
        setCurrentSearch(v.state.settings.searchUrl);
      })
      .catch(quiet);
    // Read once when setup opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const source = sources.find((x) => x.browser === bringFrom) ?? null;
  const writeBrowserChoices = () =>
    browserState()
      .then((v) => {
        const s0 = v.state.settings;
        const d0 = initialDraft(s0);
        const draft = { ...initialDraft(s0), searchUrl: searchUrl ?? s0.searchUrl };
        const next = applyDraft(s0, draft);
        // The picked card's look, exactly as the demo showed it (nothing picked: tabs stay as they are).
        if (tabsTouched && next.appearance) {
          const look = browserLook(sideAt, rowAt);
          next.appearance = { ...next.appearance, ...look, sidebar: { ...next.appearance.sidebar!, side: sideAt } } as typeof next.appearance;
        }
        const delta = diffSettings(s0, next);
        return delta ? settingsPatch(delta as Record<string, unknown>) : undefined;
      })
      .then(() => {
        const p = source?.profiles[0];
        if (source && p) return importRun(source.browser, p.id, { bookmarks: true, history: true, tabs: true, spaces: true }).then(() => toast.success(`Brought your bookmarks, history and tabs over from ${source.label}.`));
      })
      .then(() => {
        if (googleSignIn) return invoke("browser_open", { url: GOOGLE_SIGN_IN, source: "setup" });
      })
      .catch((e) => (logFail("Setup", "save the Lens Browser choices")(e), toast.error("Couldn't save your browser choices. Try again in Lens Browser › Settings.")));

  // Lens Apps opens when the very first setup closes (the free tools are the first thing people
  // see), unless they turn that off. The desktop icon is opt-in.
  const [openApps, setOpenApps] = useState(firstEver);
  // The desktop tour is offered once here, off until the person turns it on (tours never start by themselves).
  const [desktopTour, setDesktopTour] = useState(false);
  const buddy = useRef<SetupBuddyHandle>(null);
  const [desktopIcon, setDesktopIconChoice] = useState(false);
  const [iconAlreadyOn, setIconAlreadyOn] = useState(false);
  useEffect(() => {
    desktopIconOn().then(setIconAlreadyOn);
  }, []);
  const togglePin = (id: string) => {
    const app = CORE_APPS.find((a) => a.id === id);
    if (!app) return;
    const entry = pinEntry(app);
    setChoices((c) => {
      const pins = c.pins ?? [];
      return { ...c, pins: pins.some((p) => p.path === entry.path) ? pins.filter((p) => p.path !== entry.path) : [...pins, entry] };
    });
  };
  const afterClose = () => {
    if (firstEver) firstRunSetupClosed(openApps);
    if (openApps) openLensApps().catch(oops("open Lens Apps"));
  };

  /** Leaves setup with nothing picked. */
  const skipAll = () => {
    onUpdateConfig(skipped(config, version || config.setupSeenVersion || ""));
    onFinish();
    afterClose();
  };

  /** Writes the choices (only those) and closes. */
  const finish = () => {
    onUpdateConfig({ ...applyChoices(config, choices, version || config.setupSeenVersion || "") });
    if (pages.includes("browser")) void writeBrowserChoices();
    // The live wallpaper goes to Lens's wallpaper settings (the Windows wallpaper is never changed).
    if (choices.wallpaper || choices.wallpaperLab) {
      const scene = choices.wallpaper;
      const lab = choices.wallpaperLab;
      invoke<WallpaperState>("get_wallpaper_state_cmd")
        .then((st) => invoke("set_wallpaper_settings_cmd", { settings: lab ? withWallpaperLab(st.settings, lab, sceneReacts(BACKDROP_SCENE, lab)) : withWallpaperScene(st.settings, scene!) }))
        .catch((e) => toast.error(`Couldn't turn on the live wallpaper. ${String(e)}`));
    }
    if (choices.extras.snipTool) {
      // Lens Snip has its own settings file: on, Print Screen, and the one key if picked.
      snipStatus()
        .then((st) => snipSetSettings({ ...st.settings, enabled: true, printScreen: true, oneKey: choices.snipKey ?? st.settings.oneKey }))
        .catch((e) => (logFail("Setup", "turn on Lens Snip")(e), toast.error("Couldn't turn on Lens Snip. Try again in Settings › Lens Magic › Lens Snip.")));
    }
    if (desktopIcon && !iconAlreadyOn) setDesktopIcon(true).catch((e) => toast.error(`Couldn't put Lens Apps on the desktop. ${String(e)}`));
    if (choices.features?.music) {
      // Lens Music keeps its own settings file.
      music
        .config()
        .then((c) => music.setConfig({ ...c, enabled: true }))
        .catch((e) => (logFail("Setup", "turn on Lens Music")(e), toast.error("Couldn't turn on Lens Music. Try again in Settings › Music.")));
    }
    onFinish();
    afterClose();
    // Features with a setup of their own open one at a time, full screen, over whatever opened
    // above. The desktop tour needs the desktop in view, so it isn't started behind them.
    const later = laterSteps(choices.features ?? {});
    if (later.length) window.setTimeout(() => startLater(later), 600);
    else if (desktopTour) startDesktopTourSoon();
  };

  // Build your Dock walks its own steps (Dock, Material, Colours, ...) before the next page, so Next
  // always goes one step on and Back one step back.
  const [studioStep, setStudioStep] = useState<StudioStep>("dock");
  const studioAt = STUDIO_STEPS.findIndex((s) => s.id === studioStep);
  const studioNext = page === "desktop" ? STUDIO_STEPS[studioAt + 1] : undefined;
  // Backdrop Lab inside the wallpaper page: leaving it any way keeps what you made.
  const lab = useSetupLab(choices, setChoices);
  const next = () => {
    if (page === "wallpaper" && lab.open) lab.closeLab("keep");
    if (studioNext) setStudioStep(studioNext.id);
    else if (index < last) setIndex(index + 1);
    else finish();
  };
  const back = () => {
    if (page === "wallpaper" && lab.open) return lab.closeLab("keep");
    if (page === "desktop" && studioAt > 0) setStudioStep(STUDIO_STEPS[studioAt - 1].id);
    else if (index > 0) {
      // Back into Build your Dock lands on its last step, where Next left it.
      if (pages[index - 1] === "desktop") setStudioStep(STUDIO_STEPS[STUDIO_STEPS.length - 1].id);
      setIndex(index - 1);
    }
  };

  /** "Skip this step" forgets what was picked on this slide and moves on. */
  const skipStep = () => {
    if (page === "wallpaper" && lab.open) lab.closeLab("discard");
    setChoices((c) => {
      if (page === "desktop")
        return {
          ...c,
          layout: undefined,
          dockStyle: undefined,
          dockEdge: undefined,
          dockFinish: undefined,
          dockColor: undefined,
          dockOpacity: undefined,
          barColor: undefined,
          barOpacity: undefined,
          dockRim: undefined,
          monitor: undefined,
          topBar: undefined,
          widgets: undefined,
          look: undefined,
          accent: undefined,
          scheme: undefined,
        };
      if (page === "wallpaper") return { ...c, wallpaper: undefined, wallpaperLab: undefined };
      if (page === "features") return { ...c, extras: {}, features: {} };
      if (page === "apps") return { ...c, pins: undefined, pinStore: undefined };
      return c;
    });
    if (page === "apps") setDesktopIconChoice(false);
    if (page === "browser") {
      setSearchUrl(null);
      setBringFrom(null);
      setGoogleSignIn(false);
    }
    next();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    // Esc in a text box (the tour's demo search and Ask boxes) is not "leave setup".
    if (e.key === "Escape" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
      e.preventDefault();
      skipAll();
    }
    if (e.altKey && e.key === "ArrowRight") {
      e.preventDefault();
      next();
    }
    if (e.altKey && e.key === "ArrowLeft") {
      e.preventDefault();
      back();
    }
  };

  const setExtra = (id: ExtraId, on: boolean) => setChoices((c) => ({ ...c, extras: { ...c.extras, [id]: on } }));
  // Light or dark changes the look at once (everything in setup follows), not only the list.
  const pickScheme = (s: ColourScheme) => {
    setScheme(s);
    // Worked out here, not in the updater: strict mode runs updaters twice, and the ref changes below.
    const cur = choices.look ?? base.theme.preset;
    const fits = s === "auto" || isLightLook(cur) === (s === "light");
    const look = fits ? cur : s === "light" ? DEFAULT_LIGHT_LOOK : DEFAULT_DARK_LOOK;
    const dropAccent = !fits && (choices.accent === undefined || choices.accent === suggestedAccent.current);
    if (!fits) suggestedAccent.current = undefined;
    setChoices((c) => ({ ...c, look, scheme: s, accent: dropAccent ? undefined : c.accent }));
  };
  // A picked colourway brings its own accent; only an accent the person chose stays. The suggestion
  // is read here, not in the updater: React may run an updater twice. The Dock's and Top Bar's own
  // colours and material are never touched by it.
  const pickColourway = (id: string) => {
    const suggested = suggestedAccent.current;
    suggestedAccent.current = undefined;
    setChoices((c) => {
      const keep = c.accent !== undefined && c.accent !== suggested;
      return { ...c, look: id === base.theme.preset && scheme !== "auto" ? undefined : id, scheme, accent: keep ? c.accent : undefined };
    });
  };
  const summary = [
    ...describeChoices(
      choices,
      (id) => packById(id)?.label ?? id,
      (id) => dockStyleLabel(id),
    ),
    ...(firstEver ? describeWindows(preview, choices, winTheme.osFeatures?.frameColors !== false) : []),
    ...(desktopIcon && !iconAlreadyOn ? ["Lens Apps icon on the desktop: on"] : []),
    ...(tabsTouched ? [`Lens Browser: sidebar on the ${sideAt}, tabs ${rowAt} the address bar`] : []),
    ...(searchUrl && searchUrl !== currentSearch ? [`Search with: ${SEARCH_ENGINES.find((e) => e.url === searchUrl)?.name ?? searchUrl}`] : []),
    ...(source && bringFrom ? [`Bring over from ${source.label}: bookmarks, history and open tabs`] : []),
    ...(googleSignIn ? ["Sign in to Google when Lens Browser opens"] : []),
  ];
  // How hard setup works this machine: same look and motion, lighter where it can't keep up.
  useSetupTier(wizRef, `${page}:${studioStep}`);
  const helloRef = useRef<HTMLDivElement>(null);
  useWelcomeTilt(helloRef, page === "welcome");
  const nextLabel = page === "welcome" ? "Get started" : studioNext ? `Next: ${studioNext.label}` : index === last ? "Finish" : "Next";
  // `away`: a page loading out of sight (useBrowserWarm) keeps the page's heading id and focus.
  const heading = (text: string, big = false, away = false) => (
    <h1 id={away ? undefined : "wiz-heading"} ref={away ? undefined : headingRef} tabIndex={-1} className={big ? "wiz-h1" : "wiz-h2"}>
      {text}
    </h1>
  );
  const eyebrow = (text: string) => <div className="wiz-eyebrow">{text}</div>;
  const stepOf = `Step ${index + 1} of ${pages.length}`;
  const storeOnDock = storeAlreadyPinned || !!choices.pinStore;
  const laterCount = laterSteps(choices.features ?? {}).length;
  const widgetsOn = choices.widgets ?? widgetsAlreadyOn;
  const rowOn = choices.desktopRow ?? rowAlreadyOn;

  const ownBars = !!(preview.dock.plateColor || preview.topBar.barColor || preview.topBar.finish);
  const colourLabel = packById(preview.theme.preset)?.label ?? preview.theme.preset;
  const coloursValue = colourLabel;
  const colours = (
    <>
      {fromDesktop && <p className="wiz-sub wiz-from-desktop">Picked to match your desktop. Choose anything else.</p>}
        <div className="wiz-seg" role="radiogroup" aria-label="Light or dark">
          {SCHEMES.map((s) => (
            <button
              data-weight="medium"
              key={s.id}
              type="button"
              role="radio"
              aria-checked={scheme === s.id}
              className={`wiz-seg-btn ${scheme === s.id ? "on" : ""}`}
              onClick={() => pickScheme(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
        {scheme === "auto" && <p className="wiz-sub">Light from 7:00, dark from 19:00. Change the times in Settings › Appearance › Schedule.</p>}
        <p className="wiz-sub wiz-colour-note">
          Your Dock and Top Bar keep the colours you set here. A colourway only changes the rest of Lens.
          {ownBars && (
            <>
              {" "}
              <button data-weight="light" type="button" className="wiz-link" onClick={() => setChoices((c) => ({ ...c, dockColor: "", dockOpacity: 100, barColor: "", barOpacity: 100, barFinish: "" }))}>
                Reset to the look's colours
              </button>
            </>
          )}
        </p>
        {/* Your Dock and Top Bar, set directly. A colourway below never changes these. */}
        <BarColourPicker
          label="Dock"
          followLabel="From the material"
          color={preview.dock.plateColor ?? ""}
          opacity={preview.dock.plateOpacity ?? 100}
          onChange={({ color, opacity }) => setChoices((c) => ({ ...c, ...(color !== undefined && { dockColor: color }), ...(opacity !== undefined && { dockOpacity: opacity }) }))}
        />
        <BarColourPicker
          label="Top Bar"
          followLabel="Same as the Dock"
          color={preview.topBar.barColor ?? ""}
          opacity={preview.topBar.barOpacity ?? 100}
          onChange={({ color, opacity }) => setChoices((c) => ({ ...c, ...(color !== undefined && { barColor: color }), ...(opacity !== undefined && { barOpacity: opacity }) }))}
          material={{ value: preview.topBar.finish ?? "", onChange: (finish) => setChoices((c) => ({ ...c, barFinish: finish })) }}
        />
        <div className="wiz-seg" role="radiogroup" aria-label="Accent colour">
          <span className="wiz-seg-label">Accent</span>
          <button
            data-weight="medium"
            type="button"
            role="radio"
            aria-checked={!choices.accent}
            className={`wiz-seg-btn ${!choices.accent ? "on" : ""}`}
            onClick={() => setChoices((c) => ({ ...c, accent: undefined }))}
          >
            Theme's own
          </button>
          <button
            data-weight="medium"
            type="button"
            role="radio"
            aria-checked={choices.accent === "windows"}
            className={`wiz-seg-btn ${choices.accent === "windows" ? "on" : ""}`}
            onClick={() => setChoices((c) => ({ ...c, accent: "windows" }))}
          >
            Windows
          </button>
          {SWATCHES.map((hex, i) => (
            <button
              data-weight="light"
              key={hex}
              type="button"
              role="radio"
              aria-checked={choices.accent === hex}
              aria-label={`Accent ${hex}`}
              className={`wiz-swatch wiz-swatch-${i} ${choices.accent === hex ? "on" : ""}`}
              onClick={() => setChoices((c) => ({ ...c, accent: hex }))}
            />
          ))}
        </div>
        <div className="wiz-colourways" role="radiogroup" aria-label="Colourways">
          <span className="wiz-seg-label">Or start from a colourway</span>
          {looksFor(scheme)
            .filter((l) => SETUP_COLOURWAYS.includes(l.id) || l.id === preview.theme.preset)
            .map((l) => (
              <button
                data-weight="medium"
                key={l.id}
                type="button"
                role="radio"
                aria-checked={preview.theme.preset === l.id}
                className={`wiz-colourway ${preview.theme.preset === l.id ? "on" : ""}`}
                onClick={() => pickColourway(l.id)}
              >
                <span className="wiz-colourway-dot" ref={(el) => el?.style.setProperty("--cw", lookPack(l).base ?? "#09090b")} />
                {lookPack(l).label}
              </button>
            ))}
        </div>
    </>
  );

  return (
    <div className="wiz wiz-full" role="dialog" aria-modal="true" aria-labelledby="wiz-heading" onKeyDown={onKeyDown} data-setup-page={page} ref={wizRef}>
      <Cosmos />
      <div className="wiz-aurora" aria-hidden />
      <header className="wiz-top tour-top">
        <button data-weight="light" type="button" className="tour-skip-all" onClick={skipAll} data-setup-skip aria-label="Skip setup">
          Skip setup <X size={13} aria-hidden />
        </button>
      </header>

      <div className="wiz-stage" ref={stageRef}>
        {page === "welcome" && (
          // One welcome: the Lens orb, the hello and one button in. The orb and the words lean toward
          // the pointer a little (useWelcomeTilt), the orb more than the words.
          <div className="wiz-slide wiz-hello tour-hello" ref={helloRef}>
            <div className="tour-hello-orb">
              <RainbowOrb />
            </div>
            <div className="tour-hello-head">
              <div className="tour-installed">
                <Check size={13} strokeWidth={3} aria-hidden /> Lens {version ? `${version} ` : ""}is installed
                <span className="wiz-beta">Beta</span>
              </div>
              {heading("Welcome to Lens", true)}
              <p className="wiz-lead">The everything open-source desktop. Pick the parts you want and skip the rest. Nothing changes until you press Finish.</p>
            </div>
            <button data-weight="medium" type="button" className="tour-nav tour-next tour-hello-go" data-wiz-next onClick={next}>
              Get started <ArrowRight size={16} aria-hidden />
            </button>
          </div>
        )}

        {page === "basics" && (
          <div className="wiz-slide wiz-slide-wide wiz-basics">
            <div>
              {eyebrow(`${stepOf} · How Lens works`)}
              {heading("How Lens works")}
              <p className="wiz-sub">Lens sits on top of Windows. A few places lead to everything else.</p>
            </div>
            <div className="wiz-map wiz-map-six" role="list" aria-label="Where things are">
              {LENS_MAP.map((m) => (
                <div key={m.id} className="wiz-map-card" role="listitem" data-map={m.id}>
                  <span className="wiz-map-glyph" aria-hidden>
                    {MAP_ICON[m.id]}
                  </span>
                  <span className="cc-label">{m.label}</span>
                  <span className="wiz-where-path">{m.where}</span>
                  <span className="cc-desc">{m.line}</span>
                </div>
              ))}
            </div>
            <ul className="wiz-promises" aria-label="What you can count on">
              {LENS_PROMISES.map((p, i) => (
                <li key={p.title} className="wiz-promise">
                  <span className="wiz-promise-icon" aria-hidden>
                    {PROMISE_ICON[i]}
                  </span>
                  <span>
                    <strong>{p.title}.</strong> {p.line}
                  </span>
                </li>
              ))}
            </ul>
            <p className="wiz-fine">Every choice in this setup is tagged Recommended, Optional, Changes Windows or Its own setup, and says where it lives later.</p>
          </div>
        )}

        {page === "whatsnew" && <WhatsNewPage version={version} seenVersion={reason === "forced" ? "" : seenVersion} notes={notes} heading={(t) => heading(t)} />}

        {page === "desktop" && (
          <div className="wiz-slide wiz-slide-wide wiz-studio">
            <div>
              {eyebrow(`${stepOf} · Dock and colours · ${studioAt + 1} of ${STUDIO_STEPS.length}: ${STUDIO_STEPS[studioAt]?.label ?? ""}`)}
              {heading("Build your Dock")}
              <p className="wiz-sub">Pick a Dock, what it's made of and your colours, then the rest of your desktop. Everything changes as you click; nothing is saved until Finish.</p>
            </div>
            <DesktopStudio
              step={studioStep}
              onStep={setStudioStep}
              preview={preview}
              base={base}
              choices={choices}
              setChoices={setChoices}
              widgetsOn={widgetsOn}
              onWidgets={(on) => setChoices((c) => ({ ...c, widgets: on === widgetsAlreadyOn ? undefined : on }))}
              rowOn={rowOn}
              onRow={(on) => setChoices((c) => ({ ...c, desktopRow: on === rowAlreadyOn ? undefined : on }))}
              colours={colours}
              coloursValue={coloursValue}
              onNext={next}
              nextLabel={studioNext ? `Next: ${studioNext.label}` : `Next: ${PAGE_LABEL[pages[index + 1]] ?? "Next"}`}
            />
          </div>
        )}

        {page === "wallpaper" && (
          <div className={`wiz-slide wiz-split tour-split wiz-wall ${lab.open ? "is-lab" : ""}`}>
            <div className="wiz-split-text">
              {eyebrow(`${stepOf} · Backdrop Lab`)}
              {heading(lab.open ? "Make it yours" : "A wallpaper that moves")}
              {lab.open ? (
                <SetupLabFlow lab={lab} made={!!choices.wallpaperLab} />
              ) : (
                <>
                  <p className="wiz-lead">Backdrop Lab looks play slowly behind your icons. Point at one to see it run; click to pick it.</p>
                  <ul className="wiz-points">
                    <li>It pauses for games, full-screen apps and on battery.</li>
                    <li>Your Windows wallpaper is never changed: turn Backdrop Lab off and yours is back.</li>
                    <li>More looks, and every setting, in Settings › Appearance › Wallpaper.</li>
                  </ul>
                  <p className="wiz-sub">Keep my wallpaper is fine too, or Skip this step.</p>
                  <button type="button" data-weight="medium" className="tour-nav wiz-lab-open" onClick={lab.openLab} data-setup-backdrop-lab>
                    <WandSparkles size={15} aria-hidden /> {choices.wallpaperLab ? "Keep shaping it in Backdrop Lab" : "Shape this look in Backdrop Lab"}
                  </button>
                  {choices.wallpaperLab && <p className="wiz-sub wiz-lab-made"><Check size={13} strokeWidth={3} aria-hidden /> Your own Backdrop Lab look plays when you press Finish.</p>}
                </>
              )}
            </div>
            <div className="wiz-wall-host">
              <WallpaperStage value={choices.wallpaperLab ? undefined : choices.wallpaper} custom={!!choices.wallpaperLab} customLook={choices.wallpaperLab} onPick={(id) => setChoices((c) => ({ ...c, wallpaper: id, wallpaperLab: undefined }))} />
              <SetupLabPanel lab={lab} config={preview} />
            </div>
          </div>
        )}

        {(page === "browser" || browserWarm) && (
          <div className={`wiz-slide wiz-split tour-split ${page === "browser" ? "" : "wiz-slide-warming"}`} aria-hidden={page !== "browser" || undefined}>
            <div className="wiz-split-text">
              {eyebrow(`${stepOf} · Lens Browser`)}
              {heading("Set up your browser", false, page !== "browser")}
              <p className="wiz-lead">Lens's own browser, in your colours. Pick where tabs go; the browser on the right changes as you pick.</p>
              <div className="cc-card wiz-switches wiz-browser-picks">
                <div className="wiz-switch wiz-pick-row">
                  <div className="tux-row-text">
                    <div className="cc-label">Where tabs go</div>
                  </div>
                  <TabPlaceCards
                    side={sideAt}
                    row={rowAt}
                    onSide={(v) => {
                      setSideAt(v);
                      setTabsTouched(true);
                    }}
                    onRow={(v) => {
                      setRowAt(v);
                      setTabsTouched(true);
                    }}
                  />
                  <div className="cc-desc">Tabs without a sidebar, and more: Lens Browser › Settings › Appearance.</div>
                </div>
                <div className="wiz-switch wiz-pick-row">
                  <div className="tux-row-text">
                    <div className="cc-label">Search with</div>
                  </div>
                  <div className="wiz-seg wiz-seg-wrap" role="radiogroup" aria-label="Search engine">
                    {SEARCH_ENGINES.map((e) => {
                      const on = (searchUrl ?? currentSearch) === e.url;
                      return (
                        <button key={e.id} data-weight="medium" type="button" role="radio" aria-checked={on} className={`wiz-seg-btn ${on ? "on" : ""}`} onClick={() => setSearchUrl(e.url === currentSearch ? null : e.url)}>
                          {e.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {sources.length > 0 && (
                  <div className="wiz-switch wiz-pick-row">
                    <div className="tux-row-text">
                      <div className="cc-label">Bring over</div>
                      <div className="cc-desc">Bookmarks, history and open tabs. You can remove them again, or bring your passwords over, in Lens Browser › Settings › Import.</div>
                    </div>
                    <div className="wiz-seg wiz-seg-wrap" role="radiogroup" aria-label="Bring over from">
                      <button data-weight="medium" type="button" role="radio" aria-checked={!bringFrom} className={`wiz-seg-btn ${!bringFrom ? "on" : ""}`} onClick={() => setBringFrom(null)}>
                        Nothing
                      </button>
                      {sources.map((x) => (
                        <button key={x.browser} data-weight="medium" type="button" role="radio" aria-checked={bringFrom === x.browser} className={`wiz-seg-btn ${bringFrom === x.browser ? "on" : ""}`} onClick={() => setBringFrom(x.browser)}>
                          {x.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <SwitchRow
                  label="Sign in to Google when I finish"
                  desc="Lens Browser opens at Google's sign-in, so Gmail, YouTube and Sign in with Google work everywhere in it."
                  on={googleSignIn}
                  onChange={setGoogleSignIn}
                />
              </div>
            </div>
            {/* The real Lens Browser (the pretend backend's sample tabs). It loads once; each choice
                here is sent into it, and a new tab place glides in (src/browser/layoutGlide.ts). */}
            <LiveFrame
              className="wiz-live"
              src={browserDemoSrc}
              live={{ lens: "browser", appearance: tabsTouched ? browserLook(sideAt, rowAt) : undefined, searchUrl: searchUrl ?? (currentSearch || undefined) }}
              title="Lens Browser"
              config={preview}
              width={1280}
              height={800}
              interactive
            />
          </div>
        )}

        {page === "music" && (
          <div className="wiz-slide wiz-split tour-split">
            <div className="wiz-split-text">
              {eyebrow(`${stepOf} · Lens Music`)}
              {heading("Music, beautifully")}
              <p className="wiz-lead">What's playing in Spotify, your browser or any player, with synced lyrics, a full-screen mode and a Dock card. Press play.</p>
              <p className="wiz-sub">Lyrics and Spotify are separate switches in Settings › Music.</p>
              {offers("music") && (
                <div className="cc-card wiz-switches">
                  <SwitchRow
                    icon={<Tag tag="recommended" />}
                    label="Turn on Lens Music"
                    desc="On when you finish. One switch in Settings turns it off."
                    on={ticked("music")}
                    onChange={(v) => tick("music", v)}
                  />
                </div>
              )}
            </div>
            <LiveFrame className="wiz-live" src="music.html" title="Lens Music" config={preview} width={1280} height={800} interactive />
          </div>
        )}

        {page === "ai" && (
          <div className="wiz-slide wiz-split tour-split">
            <div className="wiz-split-text">
              {eyebrow(`${stepOf} · Optional`)}
              {heading("AI, only if you want it")}
              <p className="wiz-lead">
                Ask Lens to change things in plain words. Every step shows first, and anything bigger asks you. It's off, and nothing touches the network until you turn it on.
              </p>
              <p className="wiz-sub">Local by default. Settings › Lens Magic.</p>
              {offers("ai") && (
                <div className="cc-card wiz-switches">
                  <SwitchRow
                    icon={<Tag tag="own-setup" />}
                    label="Set up AI when I finish"
                    desc="Settings opens at AI engine: pick a model on this PC or add your own key."
                    on={ticked("ai")}
                    onChange={(v) => tick("ai", v)}
                  />
                </div>
              )}
            </div>
            <LiveFrame className="wiz-live wiz-live-command" src="command.html?scene=thread" title="Lens Command" config={preview} width={1000} height={700} interactive />
          </div>
        )}

        {page === "apps" && (
          <div className="wiz-slide wiz-slide-wide">
            <div>
              {eyebrow(`${stepOf} · Lens Apps`)}
              {heading("Lens's own apps")}
              <p className="wiz-sub">They're already here, free. Tick the ones you want on your Dock.</p>
            </div>
            <div className="cc-card wiz-switches wiz-store-row">
              <SwitchRow
                icon={<img className="wiz-store-icon" src={lensAppIconUrl("apps")} alt="" />}
                label="Lens Apps on your Dock"
                desc={storeAlreadyPinned ? "It's already on your Dock. Free tools (photo editors, music players, coding tools), one click each; nothing installs without your click." : "Free tools (photo editors, music players, coding tools), one click each. Nothing installs without your click."}
                on={storeOnDock}
                disabled={storeAlreadyPinned}
                onChange={(on) => setChoices((c) => ({ ...c, pinStore: on || undefined }))}
              />
              <SwitchRow
                icon={<Monitor size={18} />}
                label="Lens Apps on your desktop"
                desc={iconAlreadyOn ? "It's already on your desktop." : "An icon. Remove all Lens changes takes it away too."}
                on={desktopIcon || iconAlreadyOn}
                disabled={iconAlreadyOn}
                onChange={setDesktopIconChoice}
              />
            </div>
            <div className="wiz-apps-grid" role="group" aria-label="Pin Lens apps to the Dock">
              {CORE_APPS.map((a, i) => {
                const path = pinEntry(a).path;
                const already = pinnedPaths.has(path);
                const on = already || !!choices.pins?.some((p) => p.path === path);
                return (
                  <button
                    data-weight="medium"
                    key={a.id}
                    type="button"
                    role="checkbox"
                    data-i={i}
                    aria-checked={on}
                    aria-disabled={already || undefined}
                    aria-label={`${a.title}. ${a.blurb} ${already ? "Already on your Dock." : "Pin to the Dock."}`}
                    className={`wiz-app ${on ? "on" : ""} ${already ? "already" : ""}`}
                    onClick={() => !already && togglePin(a.id)}
                  >
                    <img className="wiz-app-icon" src={iconUrl(a)} alt="" aria-hidden />
                    <span className="wiz-app-text">
                      <span className="wiz-app-name">{a.short}</span>
                      <span className="wiz-app-blurb">{a.blurb}</span>
                    </span>
                    <span className="wiz-app-pin" aria-hidden>
                      {on && <Check size={11} strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="wiz-sub">All of them are in the Launcher too, and in Command: type /timer, /notes or /monitor.</p>
          </div>
        )}

        {page === "features" && (
          <div className="wiz-slide wiz-slide-wide wiz-choose">
            <div>
              {eyebrow(isUpdate ? "New" : `${stepOf} · Choose`)}
              {heading(isUpdate ? "New things you can turn on" : "Choose what Lens does")}
              <p className="wiz-sub">{isUpdate ? "Added since your last setup. All off; each says where it lives." : "The rest of Lens, in four groups. Change any of it later in Settings."}</p>
            </div>
            <div className="wiz-groups">
              {[GROUPS.slice(0, 2), GROUPS.slice(2)].map((col, ci) => (
                <div key={ci} className="wiz-group-col">
                  {col.map((g) => {
                    const feats = offered.filter((f) => f.tag === g.tag);
                    const xs = extras.filter((x) => EXTRA_TAG[x.id] === g.tag);
                    if (!feats.length && !xs.length) return null;
                    return (
                      <section key={g.tag} className="cc-card wiz-group" data-group={g.tag} aria-label={g.title}>
                        <div className="wiz-group-head">
                          <Tag tag={g.tag} />
                          <span className="cc-desc">{g.line}</span>
                        </div>
                        {feats.map((f) => (
                          <SwitchRow
                            key={f.id}
                            label={f.label}
                            desc={
                              <>
                                {f.desc}
                                {f.windows ? ` ${f.windows}` : ""} <span className="wiz-where-path">{f.where}</span>
                              </>
                            }
                            on={ticked(f.id)}
                            onChange={(v) => tick(f.id, v)}
                          />
                        ))}
                        {xs.map((x) => {
                          const on = !!choices.extras[x.id];
                          const blocked = x.id === "runOnStartup" && !!startupBlock;
                          return (
                            <React.Fragment key={x.id}>
                              <SwitchRow
                                label={x.label}
                                desc={
                                  <>
                                    {blocked ? startupBlock : x.desc}
                                    {x.windows && !blocked ? ` ${x.windows}` : ""} <span className="wiz-where-path">{x.where}</span>
                                  </>
                                }
                                on={on}
                                disabled={blocked}
                                onChange={(v) => setExtra(x.id, v)}
                              />
                              {x.id === "snipTool" && on ? (
                                <div className="cc-row wiz-snip-key" role="radiogroup" aria-label="Also snip with one key">
                                  <div className="cc-desc">Also snip with one key</div>
                                  <div className="wiz-snip-keys">
                                    {SNIP_KEYS.map(([k, l]) => (
                                      <button
                                        key={k}
                                        type="button"
                                        role="radio"
                                        data-weight="light"
                                        aria-checked={(choices.snipKey ?? "") === k}
                                        className={`snip-btn ${(choices.snipKey ?? "") === k ? "on" : ""}`}
                                        onClick={() => setChoices((c) => ({ ...c, snipKey: k }))}
                                      >
                                        {l}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              ) : null}
                            </React.Fragment>
                          );
                        })}
                      </section>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        {page === "done" && (
          <div className="wiz-slide wiz-slide-wide wiz-done">
            <div className="wiz-burst" aria-hidden>
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} className={`wiz-spark wiz-spark-${i}`} />
              ))}
              <span className="wiz-done-mark">
                <Check size={30} strokeWidth={3} />
              </span>
            </div>
            <div className="wiz-done-words">
              {heading(summary.length ? "You're all set" : openApps ? "You're all set" : "Nothing to change")}
              <p className="wiz-sub">
                {summary.length
                  ? "Finish applies these. Everything can be changed later in Settings."
                  : "Lens keeps what it has. Finish just closes setup; it won't open again until the next version."}
                {openApps ? " Then Lens Apps opens so you can get free tools." : ""}
              </p>
              {SetupBuddy ? (
                <React.Suspense fallback={null}>
                  <SetupBuddy ref={buddy} className="wiz-buddy" copies={false} />
                </React.Suspense>
              ) : null}
            </div>
            {summary.length > 0 && (
              <div className={`cc-card wiz-summary ${summary.length > 5 ? "wiz-summary-two" : ""}`}>
                {summary.map((line) => {
                  const [label, ...rest] = line.split(": ");
                  return (
                    <div key={line} className="wiz-summary-row">
                      <span>{label}</span>
                      <span className="tux-value">{rest.join(": ")}</span>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="cc-card wiz-summary">
              {firstEver && (
                <SwitchRow
                  icon={<Sparkles size={18} />}
                  label="Open Lens Apps when I finish"
                  desc="Free tools to look around in, right after setup. Settings › Lens Apps any time."
                  on={openApps}
                  onChange={setOpenApps}
                />
              )}
              <SwitchRow
                icon={<Compass size={18} />}
                label="A 1-minute tour of your desktop"
                desc={
                  laterCount
                    ? "Your other setups come first. Start the tour any time from the Guide in Settings."
                    : "After setup, Lens lights up the orb, Quick settings, the Dock and Settings, one at a time. Skip whenever you like."
                }
                on={desktopTour && !laterCount}
                disabled={!!laterCount}
                onChange={(on) => {
                  setDesktopTour(on);
                  if (on) buddy.current?.play("nod");
                }}
              />
            </div>
            <div className="wiz-where-title">Where everything lives</div>
            <div className="wiz-map">
              <button data-weight="medium" type="button" className="wiz-map-card" onClick={() => openLensApps().catch(oops("open Lens Apps"))}>
                <img src={lensAppIconUrl("apps")} alt="" aria-hidden />
                <span className="cc-label">Lens Apps</span>
                <span className="cc-desc">{storeOnDock ? "On your Dock and in" : "In"} Settings › Lens Apps.</span>
                <span className="wiz-map-go">
                  Open <ArrowRight size={13} aria-hidden />
                </span>
              </button>
              <button data-weight="medium" type="button" className="wiz-map-card" onClick={() => invoke("browser_open", { url: null, source: "setup" }).catch(oops("open Lens Browser"))}>
                <img src={lensAppIconUrl("browser")} alt="" aria-hidden />
                <span className="cc-label">Lens Browser</span>
                <span className="cc-desc">Lens's own web browser, with your Lens colours.</span>
                <span className="wiz-map-go">
                  Open <ArrowRight size={13} aria-hidden />
                </span>
              </button>
              <div className="wiz-map-card">
                <span className="wiz-map-glyph" aria-hidden>
                  <Sparkles size={22} />
                </span>
                <span className="cc-label">Widgets</span>
                <span className="cc-desc">{widgetsOn ? "On your desktop. Right-click one, or type /widgets." : "Off. Turn them on in Settings › Help & Feedback › Magic."}</span>
              </div>
              <div className="wiz-map-card">
                <span className="wiz-map-glyph" aria-hidden>
                  <Compass size={22} />
                </span>
                <span className="cc-label">Settings &amp; Command</span>
                <span className="cc-desc">Settings has everything. Type “setup” in Command to see these slides again.</span>
              </div>
            </div>
            {!isUpdate && (
              <div className="wiz-also">
                <div className="wiz-where-title">Also in Lens, nothing to set up</div>
                <ul className="wiz-also-list">
                  {FIND_LATER.map((f) => (
                    <li key={f.guide} className="wiz-also-item">
                      <span className="cc-label">{f.label}</span>
                      <span className="wiz-where-path">{f.where}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      <footer className="wiz-foot tour-foot">
        <button data-weight="light" type="button" className="tour-nav tour-back" onClick={back} disabled={index === 0}>
          <ChevronLeft size={16} aria-hidden /> Back
        </button>
        <div className="tour-tabs-wrap">
          <ol className="tour-tabs" aria-label={`Setup steps, ${stepOf}`}>
            {pages.map((p, i) => (
              <li key={p} className="tour-tab-item">
                {/* Each bar fills like a progress bar: done ones are full, the current one fills to how
                    far you are on it (Build your Dock a step at a time, in eighths), later ones are empty. */}
                <button
                  data-fill={i < index ? 8 : i > index ? 0 : p === "desktop" ? Math.round(((studioAt + 1) / STUDIO_STEPS.length) * 8) : 8}
                  data-weight="light"
                  type="button"
                  className={`tour-tab ${i === index ? "is-now" : i < index ? "is-done" : ""}`}
                  aria-current={i === index ? "step" : undefined}
                  aria-label={`Step ${i + 1}: ${PAGE_LABEL[p]}`}
                  onClick={() => setIndex(i)}
                >
                  <span className="tour-tab-bar" aria-hidden />
                  <span className="tour-tab-label" aria-hidden>
                    {PAGE_LABEL[p]}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {page !== "welcome" && page !== "whatsnew" && page !== "basics" && index < last && (
            <button data-weight="light" type="button" className="tour-skip-step" onClick={skipStep}>
              {page === "desktop" ? "Skip Build your Dock" : "Skip this step"}
            </button>
          )}
        </div>
        <button data-weight="medium" type="button" className={`tour-nav tour-next ${page === "desktop" ? "is-in-page" : ""} ${page === "welcome" ? "is-hidden-here" : ""}`} data-wiz-next={page !== "welcome" || undefined} onClick={next} aria-hidden={page === "welcome" || undefined} tabIndex={page === "welcome" ? -1 : undefined}>
          {nextLabel} {index < last && <ArrowRight size={16} aria-hidden />}
        </button>
      </footer>
    </div>
  );
};
