// Lens setup (docs/SETUP.md): full-screen slides in their own window (src/setup/SetupSurface.tsx).
// Opens on the first launch and once after every new version. Nothing changes until Finish: every
// choice here is a draft, previews draw from it, and Finish writes only what was picked
// (src/setup/flow.ts). Skip leaves everything as it is.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useStartupBlock } from "../hooks/useStartupBlock";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Code2,
  Compass,
  FileText,
  Film,
  HelpCircle,
  KeyRound,
  Gamepad2,
  Image as ImageIcon,
  LayoutGrid,
  Monitor,
  MousePointer2,
  Music2,
  Palette,
  PanelBottom,
  Search,
  Settings2,
  Shield,
  ShieldCheck,
  Sparkles,
  Terminal,
  WandSparkles,
  X,
} from "lucide-react";
import { LensConfig, WindowsThemeInfo } from "../types/lens";
import { packById } from "../themes/packs";
import { FEATURED_LOOKS, lookPack } from "../themes/featured";
import { accentFromUrl } from "../themes/accentFromImage";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { PackCard } from "./ThemeGallery";
import { DockScenePreview, dockStyleLabel, dockStyleOf } from "../dock/styles";
import { glideIn, swapDirection, swapIn } from "../ui/motion";
import { CORE_APPS, iconUrl, pinEntry } from "../coreapps/registry";
import { desktopIconOn, firstRunSetupClosed, openLensApps, setDesktopIcon } from "../apps/desktopIcon";
import { lensAppIconUrl } from "../icons/lensApps";
import { toast } from "../ui/toastBus";
import { oops } from "../ui/oops";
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
  describeChoices,
  compareVersions,
  extrasFor,
  looksFor,
  NO_CHOICES,
  pagesFor,
  STORE_PIN,
  withWallpaperScene,
  type SetupPage,
  suggestFromDesktop,
  whatsNewSince,
  type ColourScheme,
  type ExtraId,
  type SetupChoices,
  type SetupReason,
} from "../setup/flow";
import { Cosmos, RainbowOrb, TryAI, TryBrowser, TryMagicMouse, TryMusic, TryTopBar } from "../setup/Tour";
import { WhatsNewPage } from "../setup/WhatsNewPage";
import { DesktopStudio } from "../setup/DesktopStudio";
import type { WallpaperState } from "../surfaces/wallpaperTypes";
// The setup window loads on its own (main.tsx lazy surface), so it brings the shared .wiz / .cc-*
// / .tux-* styles itself instead of relying on Control Center having loaded them.
import "../surfaces/ControlCenterSurface.css";
import "../setup/setup.css";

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
  colour: "Colours",
  desktop: "Your desktop",
  topbar: "Top Bar",
  store: "Lens Apps",
  browser: "Browser",
  magic: "Magic Mouse",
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
const SWATCHES = ["#3b82f6", "#8b5cf6", "#ec4899", "#f97316", "#22c55e", "#14b8a6"];
/** The kinds of free tools in Lens Apps, for the Lens Apps slide's floating tiles. */
const STORE_KINDS = [
  { Icon: ImageIcon, label: "Photos" },
  { Icon: Music2, label: "Music" },
  { Icon: Code2, label: "Code" },
  { Icon: Film, label: "Video" },
  { Icon: Shield, label: "Privacy" },
  { Icon: Terminal, label: "Terminal" },
  { Icon: FileText, label: "Notes" },
  { Icon: Gamepad2, label: "Games" },
];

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
  // First setup: Lens Apps goes on the Dock and widgets go on the desktop unless the person turns
  // them off here; both live inside Lens and are one switch to undo in Settings.
  const [choices, setChoices] = useState<SetupChoices>(() => ({
    ...NO_CHOICES,
    pinStore: firstEver && !storeAlreadyPinned ? true : undefined,
    widgets: firstEver && !widgetsAlreadyOn ? true : undefined,
    // The desktop row is suggested on a first setup too: no file moves, and one switch turns it off.
    desktopRow: firstEver && !rowAlreadyOn ? true : undefined,
  }));
  const [scheme, setScheme] = useState<ColourScheme>("dark");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  // First run starts from the person's own desktop colours (see suggestFromDesktop): a draft only,
  // every option stays on offer, Finish writes it, Skip leaves nothing behind.
  const [fromDesktop, setFromDesktop] = useState(false);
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
      setChoices((c) => ({ ...c, look: c.look ?? (sug.look === baseRef.current.theme.preset ? undefined : sug.look), accent: c.accent ?? sug.accent, scheme: c.scheme ?? sug.scheme }));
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

  // The full tour by default; "Quick setup" on Welcome keeps only the pages that make choices.
  const [tour, setTour] = useState(true);
  const pages: Page[] = useMemo(
    () => pagesFor(isUpdate ? "update" : "first", { tour, notes: notes.length, extras: extras.length, features: offered.length }),
    [isUpdate, tour, notes.length, extras.length, offered.length],
  );
  const [index, setIndex] = useState(0);
  const page = pages[Math.min(index, pages.length - 1)];
  const last = pages.length - 1;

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
  const previewDock = dockStyleOf(preview);
  const previewPack = packById(preview.theme.preset);
  const previewAccent = preview.theme.accentMode === "custom" ? preview.theme.customAccent : preview.theme.accentMode === "windows" ? winTheme.accentHex : (previewPack?.accent ?? winTheme.accentHex);
  // The setup wears the accent being picked (from the desktop at first), so it looks like the
  // person's own desktop from the first slide.
  const wizRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    wizRef.current?.style.setProperty("--lens-accent", previewAccent);
  }, [previewAccent]);

  // Lens Apps opens when the very first setup closes (the free tools are the first thing people
  // see), unless they turn that off. The desktop icon is opt-in.
  const [openApps, setOpenApps] = useState(firstEver);
  // The desktop tour is offered once here, off until the person turns it on (tours never start by themselves).
  const [desktopTour, setDesktopTour] = useState(false);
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

  /** Leaves setup without changing anything but the "seen" markers. */
  const skipAll = () => {
    onUpdateConfig({ ...config, onboardingCompleted: true, setupSeenVersion: version || config.setupSeenVersion || "" });
    onFinish();
    afterClose();
  };

  /** Writes the choices (only those) and closes. */
  const finish = () => {
    onUpdateConfig({ ...applyChoices(config, choices, version || config.setupSeenVersion || "") });
    // The live wallpaper goes to Lens's wallpaper settings (the Windows wallpaper is never changed).
    if (choices.wallpaper) {
      const scene = choices.wallpaper;
      invoke<WallpaperState>("get_wallpaper_state_cmd")
        .then((st) => invoke("set_wallpaper_settings_cmd", { settings: withWallpaperScene(st.settings, scene) }))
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

  const next = () => (index < last ? setIndex(index + 1) : finish());
  const back = () => index > 0 && setIndex(index - 1);

  /** "Skip this step" forgets what was picked on this slide and moves on. */
  const skipStep = () => {
    setChoices((c) => {
      if (page === "desktop")
        return {
          ...c,
          layout: undefined,
          dockStyle: undefined,
          dockEdge: undefined,
          dockFinish: undefined,
          dockRim: undefined,
          monitor: undefined,
          topBar: undefined,
          wallpaper: undefined,
          widgets: undefined,
        };
      if (page === "colour") return { ...c, look: undefined, accent: undefined, scheme: undefined };
      if (page === "features") return { ...c, extras: {}, features: {} };
      if (page === "apps") return { ...c, pins: undefined };
      if (page === "store") return { ...c, pinStore: undefined };
      return c;
    });
    if (page === "store") {
      setDesktopIconChoice(false);
      setOpenApps(false);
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
  const pickScheme = (s: ColourScheme) => {
    setScheme(s);
    setChoices((c) => ({ ...c, scheme: c.look ? s : c.scheme }));
  };
  const summary = [
    ...describeChoices(
      choices,
      (id) => packById(id)?.label ?? id,
      (id) => dockStyleLabel(id),
    ),
    ...(desktopIcon && !iconAlreadyOn ? ["Lens Apps icon on the desktop: on"] : []),
  ];
  const nextLabel = page === "welcome" ? (tour ? "Start the tour" : "Let's go") : index === last ? "Finish" : "Next";
  const heading = (text: string, big = false) => (
    <h1 id="wiz-heading" ref={headingRef} tabIndex={-1} className={big ? "wiz-h1" : "wiz-h2"}>
      {text}
    </h1>
  );
  const eyebrow = (text: string) => <div className="wiz-eyebrow">{text}</div>;
  const stepOf = `Step ${index + 1} of ${pages.length}`;
  const storeOnDock = storeAlreadyPinned || !!choices.pinStore;
  const laterCount = laterSteps(choices.features ?? {}).length;
  const widgetsOn = choices.widgets ?? widgetsAlreadyOn;
  const rowOn = choices.desktopRow ?? rowAlreadyOn;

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
          <div className="wiz-slide wiz-hello tour-hello">
            <RainbowOrb />
            <div className="tour-installed">
              <Check size={13} strokeWidth={3} aria-hidden /> Lens {version ? `${version} ` : ""}is installed
            </div>
            {heading("Welcome to Lens", true)}
            <p className="wiz-lead">
              Let's make Windows yours. See how Lens works, pick your colours, build your desktop on a live preview, try what Lens can do, then choose the rest. Skip anything. Nothing changes until
              you press Finish.
            </p>
            <div className="tour-path" role="radiogroup" aria-label="How much to see">
              <button data-weight="medium" type="button" role="radio" aria-checked={tour} className={`tour-path-btn ${tour ? "is-on" : ""}`} onClick={() => setTour(true)}>
                <span className="tour-path-title">
                  <Sparkles size={15} aria-hidden /> The full tour
                </span>
                <span className="tour-path-desc">Set up, try the Top Bar, Browser, Magic Mouse, Music and AI, then choose the rest. About 4 minutes.</span>
              </button>
              <button data-weight="medium" type="button" role="radio" aria-checked={!tour} className={`tour-path-btn ${!tour ? "is-on" : ""}`} onClick={() => setTour(false)}>
                <span className="tour-path-title">
                  <ArrowRight size={15} aria-hidden /> Quick setup
                </span>
                <span className="tour-path-desc">Only the choices: colours, your desktop, apps and features. About 90 seconds.</span>
              </button>
            </div>
            <ul className="wiz-chips" aria-label="What's next">
              {[
                { Icon: PanelBottom, t: "Dock" },
                { Icon: Palette, t: "Themes" },
                { Icon: ImageIcon, t: "Live wallpapers" },
                { Icon: Monitor, t: "Top Bar & Search" },
                { Icon: LayoutGrid, t: "Lens Apps" },
                { Icon: Sparkles, t: "Widgets" },
                { Icon: Compass, t: "Lens Browser" },
                { Icon: MousePointer2, t: "Magic Mouse" },
                { Icon: Music2, t: "Lens Music" },
                { Icon: WandSparkles, t: "AI, if you want it" },
                { Icon: KeyRound, t: "Gestures, voice and more" },
              ]
                .filter((_, i) => tour || [0, 1, 2, 4, 5, 10].includes(i))
                .map(({ Icon, t }, i) => (
                  <li key={t} className="wiz-chip" data-i={i}>
                    <Icon size={16} aria-hidden />
                    {t}
                  </li>
                ))}
            </ul>
            <p className="wiz-fine">Esc skips setup. Alt+← and Alt+→ change slide. Everything here is in Settings later.</p>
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

        {page === "colour" && (
          <div className="wiz-slide wiz-slide-wide">
            <div>
              {eyebrow(stepOf)}
              {heading("Pick your colours")}
              <p className="wiz-sub">A look sets colours, font and glass. Your Dock stays as you picked it.</p>
              {fromDesktop && <p className="wiz-sub wiz-from-desktop">Picked to match your desktop. Choose anything else below.</p>}
            </div>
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
            <div className="wiz-pack-grid" role="radiogroup" aria-label="Featured looks">
              {looksFor(scheme).map((l) => (
                <PackCard
                  key={l.id}
                  pack={lookPack(l)}
                  meta={false}
                  size="small"
                  describe
                  active={preview.theme.preset === l.id}
                  accent={previewAccent}
                  onApply={(id) => setChoices((c) => ({ ...c, look: id === base.theme.preset && scheme !== "auto" ? undefined : id, scheme }))}
                />
              ))}
            </div>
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
            <div className="wiz-preview" aria-hidden>
              <DockScenePreview styleId={previewDock} accent={previewAccent} height={84} />
            </div>
          </div>
        )}

        {page === "desktop" && (
          <div className="wiz-slide wiz-slide-wide wiz-studio">
            <div>
              {eyebrow(`${stepOf} · Make your desktop`)}
              {heading("Make your desktop")}
              <p className="wiz-sub">Build your Dock and desktop one piece at a time and watch it change. Skip anything you like; it all stays in Settings.</p>
            </div>
            <DesktopStudio
              preview={preview}
              base={base}
              choices={choices}
              setChoices={setChoices}
              widgetsOn={widgetsOn}
              onWidgets={(on) => setChoices((c) => ({ ...c, widgets: on === widgetsAlreadyOn ? undefined : on }))}
              rowOn={rowOn}
              onRow={(on) => setChoices((c) => ({ ...c, desktopRow: on === rowAlreadyOn ? undefined : on }))}
            />
          </div>
        )}

        {page === "topbar" && (
          <div className="wiz-slide wiz-split tour-split">
            <div className="wiz-split-text">
              {eyebrow(`${stepOf} · Top Bar`)}
              {heading("Everything at the top")}
              <p className="wiz-lead">Search, Quick Settings, power, the calendar and your desktop's files, one click away. Click anything on the bar to try it.</p>
              <ul className="wiz-points wiz-points-big">
                <li>Search finds apps, settings and files, and does sums.</li>
                <li>Sleep, Restart and Shut down are in Search and Quick Settings.</li>
                <li>The Desktop tab keeps your desktop's files a click away.</li>
              </ul>
            </div>
            <TryTopBar />
          </div>
        )}

        {page === "browser" && (
          <div className="wiz-slide wiz-split tour-split">
            <div className="wiz-split-text">
              {eyebrow(`${stepOf} · Lens Browser`)}
              {heading("A browser in your colours")}
              <p className="wiz-lead">Spaces and vertical tabs, a reader view, video transcripts, trackers blocked, and an agent that helps when AI is on. Click the tabs.</p>
              <p className="wiz-sub">Your sign-ins come along: Sign in with Google works here, and your saved passwords come over from Chrome or Edge in two clicks. Lens Browser › Settings › Passwords.</p>
              <button data-weight="medium" type="button" className="cc-btn tour-open" onClick={() => invoke("browser_open", { url: null, source: "setup" }).catch(oops("open Lens Browser"))}>
                <img src={lensAppIconUrl("browser")} alt="" aria-hidden /> Open Lens Browser now
              </button>
            </div>
            <TryBrowser />
          </div>
        )}

        {page === "magic" && (
          <div className="wiz-slide wiz-split tour-split">
            <div className="wiz-split-text">
              {eyebrow(`${stepOf} · Magic Mouse`)}
              {heading("Your mouse, with a little magic")}
              <p className="wiz-lead">Hold the left button for a moment and Lens is ready: let go for the Magic menu, or drag to grab anything on screen. A normal click is always just a click.</p>
              <p className="wiz-sub">It steps aside in games and full-screen apps. Settings › Help &amp; Feedback › Magic.</p>
              {offers("magicMouse") && (
                <div className="cc-card wiz-switches">
                  <SwitchRow
                    icon={<Tag tag="optional" />}
                    label="Turn on Magic Mouse"
                    desc="On when you finish. One switch in Settings turns it off."
                    on={ticked("magicMouse")}
                    onChange={(v) => tick("magicMouse", v)}
                  />
                </div>
              )}
            </div>
            <TryMagicMouse />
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
            <TryMusic />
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
            <TryAI />
          </div>
        )}

        {page === "store" && (
          <div className="wiz-slide wiz-split">
            <div className="wiz-split-text">
              {eyebrow(`${stepOf} · Free apps`)}
              {heading("Lens Apps: free tools, one click each")}
              <p className="wiz-lead">Photo editors, music players, coding tools and more, all free and open source, with screenshots and a one-click Get. Nothing installs without your click.</p>
              <div className="wiz-where-title">Where you'll find it</div>
              <div className="cc-card wiz-switches">
                <SwitchRow
                  icon={<PanelBottom size={18} />}
                  label="On your Dock"
                  desc={storeAlreadyPinned ? "It's already on your Dock." : "A Lens Apps button next to your apps."}
                  on={storeOnDock}
                  disabled={storeAlreadyPinned}
                  onChange={(on) => setChoices((c) => ({ ...c, pinStore: on || undefined }))}
                />
                <SwitchRow
                  icon={<Monitor size={18} />}
                  label="On your desktop"
                  desc={iconAlreadyOn ? "It's already on your desktop." : "A Lens Apps icon. Remove all Lens changes takes it away too."}
                  on={desktopIcon || iconAlreadyOn}
                  disabled={iconAlreadyOn}
                  onChange={setDesktopIconChoice}
                />
                <SwitchRow icon={<Sparkles size={18} />} label="Open it when I finish" desc="Lens Apps opens right after setup so you can look around." on={openApps} onChange={setOpenApps} />
                <div className="wiz-switch">
                  <span className="wiz-switch-icon" aria-hidden>
                    <Settings2 size={18} />
                  </span>
                  <div className="tux-row-text">
                    <div className="cc-label">Always in Settings</div>
                    <div className="cc-desc">Settings › Lens Apps, or type /apps in Command.</div>
                  </div>
                </div>
              </div>
            </div>
            <div className="wiz-split-art wiz-store-art" aria-hidden>
              <img className="wiz-store-hero" src={lensAppIconUrl("apps")} alt="" />
              {STORE_KINDS.map(({ Icon, label }, i) => (
                <span key={label} className={`wiz-float wiz-float-${i}`}>
                  <Icon size={22} />
                  <span>{label}</span>
                </span>
              ))}
              <span className="wiz-get-pill">Get</span>
            </div>
          </div>
        )}

        {page === "apps" && (
          <div className="wiz-slide wiz-slide-wide">
            <div>
              {eyebrow(stepOf)}
              {heading("Lens's own apps")}
              <p className="wiz-sub">They're already here, free. Tick the ones you want on your Dock.</p>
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
            <div>
              {heading(summary.length ? "You're all set" : openApps ? "You're all set" : "Nothing to change")}
              <p className="wiz-sub">
                {summary.length
                  ? "Finish applies these. Everything can be changed later in Settings."
                  : "Lens keeps what it has. Finish just closes setup; it won't open again until the next version."}
                {openApps ? " Then Lens Apps opens so you can get free tools." : ""}
              </p>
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
                onChange={setDesktopTour}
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
                <button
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
              Skip this step
            </button>
          )}
        </div>
        <button data-weight="medium" type="button" className="tour-nav tour-next" data-wiz-next onClick={next}>
          {nextLabel} {index < last && <ArrowRight size={16} aria-hidden />}
        </button>
      </footer>
    </div>
  );
};
