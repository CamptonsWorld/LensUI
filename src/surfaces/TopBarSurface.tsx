import { LensOrbButton } from "../topbar/LensOrbButton";
import { searchStep, isExpanded, type SearchPhase, type SearchEvent } from "../topbar/searchMachine";
import { MiniPlayer } from "../music/MiniPlayer";
import { useMiniPlacement } from "../music/useMiniPlacement";
import { UpdatePill } from "../update/UpdatePill";
import { PendingPill, useApprovalHotkey, usePendingApprovals } from "../approval";
import React, { useEffect, useLayoutEffect, useState } from "react";
import { captureFlip, type FlipCapture } from "../ui/motion";
import { invoke } from "@tauri-apps/api/core";
import { logFail, quiet, retryOnce } from "../failsafe/calls";
import { useMinuteClock } from "../hooks/useMinuteClock";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  LayoutGrid,
  Bell,
  Plus,
  Search,
  Layers,
  Network,
  Wifi,
  Volume2,
  Settings,
  SkipBack,
  Play,
  Pause,
  SkipForward,
  Music,
} from "lucide-react";
import { useLensState } from "../hooks/useLensState";
import type { MediaNowPlaying } from "../types/lens";
import { TrayStrip } from "../components/TrayStrip";
import { LowSpacePill } from "../cleaner/LowSpacePill";
import { PluginSlot } from "../components/PluginSlot";
import { WorkspaceStrip, readWorkspaces } from "../components/WorkspacesCard";
import { BatteryTopBarModule } from "../components/BatteryModule";
import { KeyboardTopBarModule } from "../components/KeyboardLayoutModule";
import { resolveSystemArea } from "../dock/styles";
import { TesterBadge } from "../tester/TesterHub";
import { RemotePill } from "../music/RemotePill";
import { MobilePill } from "../mobile/MobilePill";
import "./TopBarSurface.css";
import { haloAllowed, useTopbarClickThrough } from "../topbar/clickThrough";
import { MEDIA_SAFETY_ASK_MS, sameTopMedia } from "../topbar/media";
import { hoverOpenHandlers } from "../topbar/hoverOpen";
import { oops } from "../ui/oops";
import { dockEdgeClasses } from "../dock/finishes";
import { barColourVars, finishClassesWith, topBarColourOf, topBarFinishOf } from "../dock/barColour";
import "../dock/finishes.css";
import { clockText, controlSize, haloVars, itemShown } from "../topbar/items";

export const TopBarSurface: React.FC = () => {
  const { config, winTheme } = useLensState();
  // Taskbar / Studio / Split (or systemArea "dock") show the clock and system icons in the Dock.
  const systemInDock = !!config && resolveSystemArea(config.dock, config.topBar) === "dock";
  const approvals = usePendingApprovals();
  // The global hotkey for the approval window, once Lens has registered one (B-14).
  const approvalKey = useApprovalHotkey();
  const musicMini = useMiniPlacement();
  const [visible, setVisible] = useState(true);
  // The clock shows hours and minutes: it wakes on the minute, and not while the bar is hidden.
  const now = useMinuteClock(visible);
  // Phase-driven (src/topbar/searchMachine.ts): searchOpen is derived, so the bubble can't flicker.
  const [searchPhase, setSearchPhase] = useState<SearchPhase>("closed");
  const searchOpen = isExpanded(searchPhase);
  const searchPhaseRef = React.useRef<SearchPhase>("closed");
  // Search opens and closes by FLIP (docs/SMOOTHNESS.md, G-11): the right-hand group takes its
  // new layout in one frame, then each item glides from where it was and the search field is
  // revealed by a clip. Nothing animates width, max-width or padding, and the window never moves.
  const barRef = React.useRef<HTMLElement>(null);
  // Click-through: empty parts of the bar pass clicks to the app behind; the halo shows where.
  const halo = useTopbarClickThrough(barRef);
  // Volume and Quick settings also open when the pointer rests on them (DESIGN.md §5.0.3).
  const volumeHover = React.useMemo(() => hoverOpenHandlers("audio", "audio"), []);
  const quickHover = React.useMemo(() => hoverOpenHandlers("quick", "quick"), []);
  useEffect(() => () => { volumeHover.dispose(); quickHover.dispose(); }, [volumeHover, quickHover]);
  const haloOk = haloAllowed(config?.topBar, winTheme);
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const on = halo.on && haloOk;
    bar.dataset.halo = on ? "on" : "off";
    if (on) {
      bar.style.setProperty("--tb-hx", `${halo.x}px`);
      bar.style.setProperty("--tb-hy", `${halo.y}px`);
    }
  }, [halo, haloOk]);
  const searchFlip = React.useRef<FlipCapture | null>(null);
  const searchDo = (ev: SearchEvent, query = "") => {
    const r = searchStep(searchPhaseRef.current, ev);
    if (isExpanded(r.phase) !== isExpanded(searchPhaseRef.current)) {
      // Opening: the field is revealed from its small box. Closing: it is simply small again
      // (a clip cannot show more than the small box), and only its neighbours glide back.
      const items = isExpanded(r.phase) ? ".topbar-right > *" : ".topbar-right > *:not(.topbar-search-well)";
      searchFlip.current = captureFlip(barRef.current?.querySelectorAll(items));
    }
    searchPhaseRef.current = r.phase;
    setSearchPhase(r.phase);
    // Keeps the bar and Search in step: retried once, so a refused call can't leave Search open.
    if (r.effect === "sync-open") void retryOnce(() => invoke("sync_topbar_search_cmd", { query, open: true }), "Top Bar", "open Search");
    if (r.effect === "sync-close") void retryOnce(() => invoke("sync_topbar_search_cmd", { query: "", open: false }), "Top Bar", "close Search");
    if (r.phase === "opening") window.setTimeout(() => searchDo("opened"), 220);
    if (r.phase === "closing") window.setTimeout(() => searchDo("closed"), 220);
  };
  const [searchQuery, setSearchQuery] = useState("");
  const [media, setMedia] = useState<MediaNowPlaying | null>(null);
  const topSearchInputRef = React.useRef<HTMLInputElement>(null);
  const searchOpenRef = React.useRef(false);
  searchOpenRef.current = searchOpen;
  useLayoutEffect(() => {
    const flip = searchFlip.current;
    searchFlip.current = null;
    flip?.play({ mode: (el) => (el.classList.contains("topbar-search-well") ? "clip" : "move") });
  }, [searchOpen]);

  // With Lens Music on, its mini player replaces the older media controls (docs/MUSIC.md §3).
  const showTopSearch = config?.topBar?.showSearch === true;
  const showTopMedia = (config?.topBar?.showMediaControls ?? true) && musicMini === "hidden";

  // The media thread pushes each change (lens://media-now); a slow ask is only the safety net.
  useEffect(() => {
    if (!showTopMedia) {
      setMedia(null);
      return;
    }
    let alive = true;
    const take = (m: MediaNowPlaying | null | undefined) => {
      if (!alive || !m) return;
      const next = m.hasSession ? m : null;
      setMedia((cur) => (sameTopMedia(cur, next) ? cur : next));
    };
    const ask = () => {
      if (document.hidden) return;
      invoke<MediaNowPlaying>("get_media_now_playing_cmd")
        .then(take)
        // The next push or ask tries again.
        .catch(quiet);
    };
    const unlistenMedia = listen<MediaNowPlaying>("lens://media-now", (e) => take(e.payload));
    ask();
    const mt = window.setInterval(ask, MEDIA_SAFETY_ASK_MS);
    document.addEventListener("visibilitychange", ask);
    return () => {
      alive = false;
      window.clearInterval(mt);
      document.removeEventListener("visibilitychange", ask);
      unlistenMedia.then((fn) => fn()).catch(quiet);
    };
  }, [showTopMedia]);

  useEffect(() => {
    invoke<boolean>("get_topbar_visible_cmd")
      .then((v) => setVisible(v))
      // Stays "shown" until the watcher's next lens://topbar-visible says otherwise.
      .catch(quiet);
    // Per window: each Top Bar (Top Bar on every monitor) has its own auto-hide state.
    const unlisten = getCurrentWindow().listen<boolean>("lens://topbar-visible", (e) => {
      setVisible(e.payload);
    });
    const unlistenSearch = listen<boolean>("lens://topbar-search-open", (e) => {
      searchDo(e.payload ? "backend-open" : "backend-close");
      if (!e.payload) {
        setSearchQuery("");
      }
    });
    // Focus moving into the search palette is normal, so the bar doesn't close itself on blur;
    // the watcher closes it on a click outside the bar and palette, or when neither has focus.
    return () => {
      unlisten.then((fn) => fn());
      unlistenSearch.then((fn) => fn());
    };
  }, []);

  // A PC with no Wi-Fi (a wired desktop) gets a network key, not a Wi-Fi one (0.7.3 clean-PC
  // check). Asked once: an adapter doesn't come and go while Lens runs. Above the early return
  // below, as every hook must be.
  const [wired, setWired] = useState(false);
  useEffect(() => {
    // A read that timed out has no reason, and keeps the Wi-Fi key.
    invoke<{ available?: boolean; reason?: string }>("get_wifi_cmd").then((w) => setWired(w?.available === false && !!w.reason)).catch(quiet);
  }, []);

  if (!config) return null;

  const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const dateStr = now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  const barHeight = config.topBar?.height ?? 34;
  const isFloating = config.topBar?.floating ?? false;
  const tb = config.topBar;
  const shows = (id: Parameters<typeof itemShown>[1]) => itemShown(tb, id);
  const clockShown = !systemInDock && shows("clock");
  const clockCentred = clockShown && tb?.clockPosition === "center";
  const clock = clockShown ? (
    <button
      type="button"
      data-opens="quicksettings"
      className={`topbar-clock ${clockCentred ? "is-centred" : ""}`}
      onClick={() => invoke("open_quicksettings_tab_cmd", { tab: "calendar", section: "calendar" }).catch(oops("open the calendar"))}
      aria-label={`${dateStr} · ${timeStr}, open calendar and clock`}
    >
      {clockText(now, tb)}
    </button>
  ) : null;

  return (
    <div className={`topbar-wrapper ${!visible ? "is-hidden" : ""} ${isFloating ? "is-floating" : ""}`}>
      <header ref={barRef} data-guide-id="topbar" className={`topbar ${searchOpen ? "is-search-expanded" : ""} ${finishClassesWith(topBarFinishOf(config), topBarColourOf(config))} ${dockEdgeClasses(tb?.edge || config.dock?.edge)}`} style={{ height: barHeight, ["--tb-ctl" as string]: `${controlSize(barHeight)}px`, ...haloVars(tb), ...barColourVars(topBarColourOf(config)) }}>
      <div className="topbar-left">
        {/* The Lens orb: click for Lens Browser (or Home), right-click for the Lens menu (docs/plans/lens-menu.md). */}
        <LensOrbButton />
        {shows("launcher") && (
        <button
          type="button"
          className="topbar-icon-btn"
          style={{ height: "var(--tb-ctl, 22px)", padding: "0 6px" }}
          onClick={() => invoke("toggle_surface", { label: "launcher" }).catch(logFail("Top Bar", "open the Launcher"))}
          aria-label="Open Launcher"
        >
          <LayoutGrid size={14} strokeWidth={2.5} />
        </button>
        )}
        {shows("overview") && (
        <button
          type="button"
          className="topbar-icon-btn"
          style={{ height: "var(--tb-ctl, 22px)", padding: "0 6px" }}
          onClick={() => invoke("toggle_surface", { label: "overview" }).catch(logFail("Top Bar", "show all windows"))}
          aria-label="Show all windows"
        >
          <Layers size={14} strokeWidth={2.5} />
        </button>
        )}
        {!shows("desktops") ? null : config && readWorkspaces(config).enabled ? (
          <WorkspaceStrip />
        ) : (
          <div className="session-strip">
    <button
      type="button"
      className="topbar-icon-btn"
      style={{ height: "var(--tb-ctl, 22px)", padding: "0 5px" }}
      onClick={() => invoke("switch_virtual_desktop_cmd", { direction: "left" }).catch(logFail("Top Bar", "switch desktop"))}
      aria-label="Previous desktop"
    >
      <ChevronLeft size={14} strokeWidth={2.3} />
    </button>

    <button
      type="button"
      className="topbar-icon-btn"
      style={{ height: "var(--tb-ctl, 22px)", padding: "0 8px", fontSize: 11.5, fontWeight: 500 }}
      onClick={() => invoke("switch_virtual_desktop_cmd", { direction: "overview" }).catch(logFail("Top Bar", "show the desktops"))}
      aria-label="Desktops overview"
    >
      <Layers size={13} strokeWidth={2.2} />
      <span>Desktops</span>
    </button>

    <button
      type="button"
      className="topbar-icon-btn"
      style={{ height: "var(--tb-ctl, 22px)", padding: "0 5px" }}
      onClick={() => invoke("switch_virtual_desktop_cmd", { direction: "right" }).catch(logFail("Top Bar", "switch desktop"))}
      aria-label="Next desktop"
    >
      <ChevronRight size={14} strokeWidth={2.3} />
    </button>

    <button
      type="button"
      className="topbar-icon-btn"
      style={{ height: "var(--tb-ctl, 22px)", padding: "0 5px" }}
      onClick={() => invoke("switch_virtual_desktop_cmd", { direction: "new" }).catch(logFail("Top Bar", "add a desktop"))}
      aria-label="New desktop"
    >
      <Plus size={14} strokeWidth={2.3} />
    </button>
  </div>
        )}
        <PluginSlot slot="topbar-left" />
      </div>

      <div className="topbar-center">
        {clockCentred && clock}
        {showTopMedia && media && !searchOpen && !clockCentred && (
          <div className="topbar-media-pill">
            {media.thumbnailDataUrl ? (
              <img src={media.thumbnailDataUrl} alt="" className="topbar-media-art" />
            ) : (
              <span className="topbar-media-art-fallback">
                <Music size={11} color="#1DB954" />
              </span>
            )}
            <span className="topbar-media-title">
              {media.title}
              {media.artist ? ` · ${media.artist}` : ""}
            </span>
            <div className="topbar-media-controls">
              <button
                type="button"
                className="topbar-media-btn"
                aria-label="Previous track"
                onClick={() => {
                  invoke("media_control_cmd", { action: "prev" }).catch(logFail("Top Bar", "go to the previous track"));
                  window.setTimeout(() => {
                    invoke<MediaNowPlaying>("get_media_now_playing_cmd")
                      .then((m) => setMedia(m.hasSession ? m : null))
                      .catch(quiet);
                  }, 250);
                }}
              >
                <SkipBack size={12} fill="currentColor" strokeWidth={2} />
              </button>
              <button
                type="button"
                className="topbar-media-btn play"
                aria-label={media.isPlaying ? "Pause" : "Play"}
                onClick={() => {
                  setMedia((prev) => (prev ? { ...prev, isPlaying: !prev.isPlaying } : prev));
                  invoke("media_control_cmd", { action: "play_pause" }).catch(logFail("Top Bar", "play or pause"));
                  // The push brings the real state; this ask covers a player that ignored the press.
                  window.setTimeout(() => {
                    invoke<MediaNowPlaying>("get_media_now_playing_cmd")
                      .then((m) => setMedia(m.hasSession ? m : null))
                      .catch(quiet);
                  }, 1200);
                }}
              >
                {media.isPlaying ? (
                  <Pause size={12} fill="currentColor" strokeWidth={2} />
                ) : (
                  <Play size={12} fill="currentColor" strokeWidth={2} />
                )}
              </button>
              <button
                type="button"
                className="topbar-media-btn"
                aria-label="Next track"
                onClick={() => {
                  invoke("media_control_cmd", { action: "next" }).catch(logFail("Top Bar", "go to the next track"));
                  window.setTimeout(() => {
                    invoke<MediaNowPlaying>("get_media_now_playing_cmd")
                      .then((m) => setMedia(m.hasSession ? m : null))
                      .catch(quiet);
                  }, 250);
                }}
              >
                <SkipForward size={12} fill="currentColor" strokeWidth={2} />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="topbar-right">
        {/* Music mini player (shows only while something plays; docs/MUSIC.md §3). */}
        {musicMini === "topbar" && <MiniPlayer variant="topbar" onOpen={() => invoke("open_surface", { label: "nowplaying" }).catch(logFail("Top Bar", "open Now Playing"))} />}
        {/* "Approve N actions" (shows only when an AI app is waiting; docs/CLAUDE_CONTROL.md §3). */}
        {approvals.requests.length > 0 && (
          <PendingPill count={approvals.requests.length} shortcut={approvalKey} onOpen={() => invoke("open_surface", { label: "approval" }).catch(logFail("Top Bar", "open the approval card"))} />
        )}
        {/* "C: · 9.6 GB left" (only with Lens Cleaner's low-space alert on; docs/CLEANER.md). */}
        <LowSpacePill />
        {/* "Restart to update" (only while a Lens update is available or ready; docs/RELEASING.md). */}
        <UpdatePill />
        {/* The search pill; Settings › Dock & Bar › Top Bar › Search can leave it off (Alt+Space still searches). */}
        {showTopSearch && (
        <div
          className={`topbar-search-well ${searchOpen ? "is-open" : ""}`}
          data-opens="palette"
          onClick={() => {
            if (!searchOpen) {
              setSearchQuery("");
              searchDo("request-open");
              window.setTimeout(() => topSearchInputRef.current?.focus(), 20);
            } else {
              topSearchInputRef.current?.focus();
            }
          }}
        >
          <Search size={13.5} strokeWidth={2.6} className="topbar-search-icon" />
          <input
            ref={topSearchInputRef}
            className="topbar-search-glide-input"
            value={searchQuery}
            placeholder={searchOpen ? "Search apps, files, folders..." : ""}
            aria-label="Search apps, files, folders"
            onFocus={() => {
              if (!searchOpen) searchDo("request-open", searchQuery);
            }}
            onChange={(e) => {
              const v = e.target.value;
              setSearchQuery(v);
              invoke("sync_topbar_search_cmd", { query: v, open: true }).catch(logFail("Top Bar", "search for that"));
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                setSearchQuery("");
                searchDo("request-close");
                topSearchInputRef.current?.blur();
              } else if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter") {
                e.preventDefault();
                invoke("dock_search_nav_cmd", { key: e.key }).catch(logFail("Top Bar", "move through the results"));
                if (e.key === "Enter") {
                  searchPhaseRef.current = "closing";
                  setSearchPhase("closing");
                  window.setTimeout(() => searchDo("closed"), 220);
                  setSearchQuery("");
                  topSearchInputRef.current?.blur();
                }
              }
            }}
          />
          {searchOpen && (
            <button
              type="button"
              className="topbar-search-esc"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setSearchQuery("");
                searchDo("request-close");
                topSearchInputRef.current?.blur();
              }}
            >
              ESC
            </button>
          )}
        </div>
        )}

        {config?.tester?.enabled && (
          <TesterBadge onClick={() => invoke("toggle_surface", { label: "testerhub" }).catch(oops("open Tester Hub"))} />
        )}
        {config?.tester?.enabled && <RemotePill />}
        {(config?.mobile?.enabled || config?.gestures?.enabled) && <MobilePill gestures={config?.gestures} />}
        {!systemInDock && (
          <>
          <div className="topbar-utility-group" data-guide-id="topbar.quick">
            <PluginSlot slot="topbar-right" />
            <TrayStrip enabled={config?.func.trayHost ?? false} />
            {!(config?.func.trayHost ?? false) && config?.topBar?.showTrayKey === true && (
              <button
                type="button"
                className="topbar-util-icon"
                onClick={() => invoke("peek_native_taskbar_cmd", { seconds: 8 }).catch(logFail("Top Bar", "show the system tray"))}
                aria-label="Show system tray for a few seconds"
              >
                <ChevronUp size={16} strokeWidth={2.6} />
              </button>
            )}

            {shows("notifications") && (
            <button
              type="button"
              data-opens="quicksettings"
              className="topbar-util-icon"
              onClick={() =>
                invoke("open_quicksettings_tab_cmd", { tab: "notifications", section: "notifications" }).catch(oops("open your notifications"))
              }
              aria-label="Notifications"
            >
              <Bell size={16} strokeWidth={2.6} />
            </button>
            )}

            {shows("keyboard") && <KeyboardTopBarModule />}
            {shows("battery") && (
            <BatteryTopBarModule
              onClick={() => invoke("open_quicksettings_tab_cmd", { tab: "quick", section: "quick" }).catch(logFail("Top Bar", "open Quick settings"))}
            />
            )}

            {shows("network") && (
            <button
              type="button"
              data-opens="quicksettings"
              className="topbar-util-icon"
              onClick={() =>
                invoke("open_quicksettings_tab_cmd", { tab: "network", section: "network" }).catch(oops("open Wi-Fi and network"))
              }
              aria-label="Wi-Fi and network"
            >
              {wired ? <Network size={16} strokeWidth={2.6} /> : <Wifi size={16} strokeWidth={2.6} />}
            </button>
            )}

            {shows("volume") && (
            <button
              type="button"
              data-opens="quicksettings"
              className="topbar-util-icon"
              onClick={() =>
                invoke("open_quicksettings_tab_cmd", { tab: "audio", section: "audio" }).catch(oops("open sound"))
              }
              {...volumeHover.props}
              aria-label="Volume and audio mixer"
            >
              <Volume2 size={16} strokeWidth={2.6} />
            </button>
            )}

            <button
              type="button"
              data-opens="quicksettings"
              className="topbar-util-icon"
              onClick={() =>
                invoke("open_quicksettings_tab_cmd", { tab: "quick", section: "quick" }).catch(oops("open Quick Settings"))
              }
              {...quickHover.props}
              aria-label="Quick settings"
            >
              <Settings size={15.5} strokeWidth={2.55} />
            </button>
          </div>

          {!clockCentred && clock}
          </>
        )}
      </div>
      </header>
    </div>
  );
};
