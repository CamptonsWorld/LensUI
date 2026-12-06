// The Dashboard window, Lens Home (surface "dashboard"; docs/DASHBOARD.md, docs/plans/lens-home.md).
// A click on the Top Bar's Lens orb opens it full screen in frosted Obsidian: Ask Lens, widgets,
// every app and the Lens Store, in one place (LensHome). While magicWaves.dashboard is on, the
// Magic lanes join the Home page: each open reads Lens's own data once (Messages, Feeds, the
// calendar, the Shelf, now playing); nothing goes over the network.
// Closes on ×, Esc, a second press of the orb, or when another app takes the focus.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useLensState } from "../hooks/useLensState";
import { magicFlags, withFlag } from "../magicwaves/flags";
import { editDesktopWidgets } from "../deskwidgets/api";
import { useTick } from "../deskwidgets/tick";
import { DashboardSurface } from "./DashboardSurface";
import { contextStrip, type Card, type LaneId, type LayoutId } from "./store";
import { loadSnapshot, stripItems, type CalEventLike, type CardAction, type DashCard, type Readers } from "./sources";
import { clearOpens, readLayout, readOpens, writeLayout, writeOpens } from "./memory";
import { openCoreApp } from "../coreapps/registry";
import { blurCloses, OPEN_GRACE_MS } from "./focus";
import { WidgetsLane } from "../widgets/WidgetsLane";
import { XLane } from "../widgets/XLane";
import { EMPTY_STORE, WIDGETS_CHANGED, widgetsApi, type WidgetStore } from "../widgets/api";
import { askText } from "./ask";
import { LensHome } from "./LensHome";
import { homeApps, type HomeApp, type HomeSection } from "./home";
import { CORE_APPS, iconUrl, type CoreAppId } from "../coreapps/registry";
import { PluginSlot } from "../components/PluginSlot";
import { PLUGINS_CHANGED_EVENT, type PluginInfo } from "../plugins/types";
import { installedApps, loadCatalog, openApp } from "../apps/api";
import { installedIcon } from "../apps/media";
import type { StoreSectionId } from "../store/sections";
import { logFail, quiet, retryOnce } from "../failsafe/calls";
import { Hint } from "../ui/Hint";
import { startTour, TOUR_EVENT, type TourState } from "../guide/tour";
import "./dashboard.css";

const LensAppsLazy = React.lazy(() => import("../apps/LensApps").then((m) => ({ default: m.LensApps })));

/** Whether Windows gave the window its frosted glass (src-tauri/src/commands/dashboard.rs). */
export const GLASS_EVENT = "lens://dashboard-glass";

export const OPEN_EVENT = "lens://dashboard-open";
/** "panel" (flies out of the orb under the Top Bar) or "full" (the whole monitor; topBar.homeFullScreen). */
export const SIZE_EVENT = "lens://dashboard-size";
export type HomeSize = "panel" | "full";
/** How long the page's settle-in runs after an open (the window's flyout is ~180 ms). */
const FLY_MS = 420;
const CALENDAR_KEY = "lens_calendar_events_v1";

/** The real readers: local Lens commands and the calendar's own storage. */
export const lensReaders: Readers = {
  inbox: () => invoke("messages_inbox"),
  feeds: () => invoke<{ items: never[] }>("feeds_timeline", { filter: "all", limit: 30 }).then((t) => t?.items ?? []),
  calendar: () => {
    try {
      const raw = localStorage.getItem(CALENDAR_KEY);
      const v = raw ? JSON.parse(raw) : [];
      return Array.isArray(v) ? (v as CalEventLike[]) : [];
    } catch {
      return [];
    }
  },
  shelf: () => invoke("shelf_list", {}),
  nowPlaying: () => invoke("get_media_now_playing_cmd"),
};

const hide = (reason: string) => retryOnce(() => invoke("dashboard_hide", { reason }), "Dashboard", "close");
/** The page lost the focus: Lens closes Home only if another app really is in front (a Lens
 * surface stepping in front, or Windows refusing to bring Home forward, keeps it open). */
const blurred = () => void invoke("dashboard_blurred").catch(logFail("Dashboard", "check where the focus went"));


/** What opening a card does. Every action stays inside Lens. */
export function runCardAction(a: CardAction): void {
  switch (a.kind) {
    case "app":
      void openCoreApp(a.app).catch(logFail("Dashboard", `open ${a.app}`));
      return hideSoon("opened an app");
    case "url":
      void invoke("browser_open", { url: a.url }).catch(logFail("Dashboard", "open the link"));
      return hideSoon("opened a link");
    case "shelf":
      void invoke("open_surface", { label: "command" }).catch(logFail("Dashboard", "open Lens Command"));
      return hideSoon("opened the Shelf");
    case "media":
      void invoke("media_control_cmd", { action: "play_pause" }).catch(logFail("Dashboard", "play or pause"));
      return;
    case "none":
      return;
  }
}

const hideSoon = (reason: string) => void setTimeout(() => void hide(reason), 60);

/** An installed program's own icon, once Lens has read it (never a letter tile). */
const StoreIcon: React.FC<{ id: string }> = ({ id }) => {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    void installedIcon(id).then((v) => on && setSrc(v));
    return () => {
      on = false;
    };
  }, [id]);
  return src ? <img src={src} alt="" draggable={false} /> : <span className="mdh-app-blank" />;
};

const appIcon = (a: HomeApp) => {
  if (a.kind === "store") return <StoreIcon id={a.id} />;
  const core = CORE_APPS.find((c) => c.id === a.id);
  return core ? <img src={iconUrl(core)} alt="" draggable={false} /> : null;
};

function openHomeApp(a: HomeApp): void {
  const run = a.kind === "lens" ? openCoreApp(a.id as CoreAppId) : openApp(a.id);
  void run.catch(logFail("Dashboard", `open ${a.name}`));
  hideSoon("opened an app");
}

/** If the Lens Store fails to draw, only its page says so; the rest of the Home keeps working. */
class StoreBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[Lens UI] Dashboard: the Lens Store failed to draw:", error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="lnh-store-fail" role="alert">
        <h2>The Lens Store didn't open</h2>
        <p>Everything else here still works.</p>
        <button type="button" className="lens-raised" data-weight="medium" onClick={() => this.setState({ failed: false })}>
          Try again
        </button>
      </div>
    );
  }
}

/** The apps and the widget count, read again on every open. */
function useHome(seq: number) {
  const [apps, setApps] = useState<HomeApp[]>(() => homeApps(CORE_APPS, [], {}));
  const [widgetCount, setWidgetCount] = useState(0);
  useEffect(() => {
    let on = true;
    void Promise.all([loadCatalog(), installedApps()]).then(([catalog, installed]) => {
      if (on) setApps(homeApps(CORE_APPS, catalog.apps, installed));
    });
    const count = () =>
      invoke<PluginInfo[]>("list_plugins_cmd")
        .then((l) => on && setWidgetCount((l ?? []).filter((p) => p.enabled && p.manifest?.slot === "widgets").length))
        .catch(() => on && setWidgetCount(0));
    void count();
    const un = listen(PLUGINS_CHANGED_EVENT, () => void count());
    return () => {
      on = false;
      void un.then((f) => f()).catch(quiet);
    };
  }, [seq]);
  return { apps, widgetCount };
}

/** The empty lanes' buttons. Lanes without one keep a disabled button. */
const EMPTY_ACTIONS: Partial<Record<LaneId, () => void>> = {
  inbox: () => void invoke("open_dock_popout_tab_cmd", { tab: "messages#messages" }).catch(logFail("Dashboard", "open Messages")),
  feeds: () => void openCoreApp("feeds").catch(logFail("Dashboard", "open Feeds")),
  today: () => void invoke("open_quicksettings_tab_cmd", { tab: "calendar", section: "calendar" }).catch(logFail("Dashboard", "open the calendar")),
};

/** Widget changes from Lens (another Dashboard open, the kill switch from Settings). */
const listenWidgets = (cb: (s: WidgetStore) => void) => {
  const un = listen<WidgetStore>(WIDGETS_CHANGED, (e) => cb(e.payload));
  return () => void un.then((f) => f()).catch(quiet);
};

export const DashboardWindow: React.FC = () => {
  const { config, updateConfig } = useLensState();
  const flags = magicFlags(config);
  const [cards, setCards] = useState<Card[]>([]);
  const [strip, setStrip] = useState<string[] | undefined>(undefined);
  const [layout, setLayout] = useState<LayoutId>(() => readLayout());
  const [opens, setOpens] = useState<Record<string, number>>(() => (flags.learn ? readOpens() : {}));
  const [seq, setSeq] = useState(0);
  const [widgets, setWidgets] = useState<WidgetStore>(EMPTY_STORE);
  const [section, setSection] = useState<HomeSection>("home");
  const [touring, setTouring] = useState(false);
  // The Dashboard tour points at Home, so a tour starting here brings Home up first; the tour's
  // first-time offer steps aside while a tour runs.
  useEffect(() => {
    const onTour = (s: TourState | null | undefined) => {
      if (s?.surface !== "dashboard") return;
      setTouring(s.index >= 0);
      if (s.index === 0) setSection("home");
    };
    const local = (e: Event) => onTour((e as CustomEvent<TourState>).detail);
    window.addEventListener(TOUR_EVENT, local);
    const un = listen<TourState>(TOUR_EVENT, (e) => onTour(e.payload));
    return () => {
      window.removeEventListener(TOUR_EVENT, local);
      void un.then((f) => f()).catch(quiet);
    };
  }, []);
  const [storeSection, setStoreSection] = useState<StoreSectionId>("overview");
  const [glass, setGlass] = useState(false);
  const [size, setSize] = useState<HomeSize>("panel");
  const [flying, setFlying] = useState(false);
  const now = useTick("minute");

  // Panel or full screen, as Lens placed the window for this open.
  useEffect(() => {
    void invoke<HomeSize>("dashboard_size").then((v) => setSize(v === "full" ? "full" : "panel")).catch(quiet);
    const un = listen<HomeSize>(SIZE_EVENT, (e) => setSize(e.payload === "full" ? "full" : "panel"));
    return () => void un.then((f) => f()).catch(quiet);
  }, []);

  // Frosted glass when Windows applied it; solid Obsidian otherwise. Asked on load too, in case
  // the first open's event came before this page was listening.
  useEffect(() => {
    void invoke<boolean>("dashboard_glass").then((v) => setGlass(!!v)).catch(quiet);
    const un = listen<boolean>(GLASS_EVENT, (e) => setGlass(!!e.payload));
    return () => void un.then((f) => f()).catch(quiet);
  }, []);
  useEffect(() => {
    if (!flags.widgets) return;
    void widgetsApi.state().then(setWidgets);
    return listenWidgets(setWidgets);
  }, [flags.widgets]);

  const refresh = useCallback(async () => {
    const now = new Date();
    const snap = await loadSnapshot(lensReaders, now);
    setCards(snap.cards);
    setStrip(stripItems(contextStrip({ now, unread: snap.unread, nextEvent: snap.next, shelfCount: snap.shelfCount }), snap));
    setSeq((n) => n + 1);
  }, []);

  // When it last opened, whether the page has painted since, and the last focus state Windows
  // reported. A focus loss inside the grace is decided when the grace ends: if the focus didn't
  // come back by then, it really moved away.
  const openedAt = useRef(Date.now());
  const painted = useRef(false);
  const focused = useRef(true);
  const graceTimer = useRef<number | null>(null);
  const flyTimer = useRef<number | null>(null);
  const markOpened = useCallback(() => {
    openedAt.current = Date.now();
    painted.current = false;
    focused.current = true;
    requestAnimationFrame(() => requestAnimationFrame(() => (painted.current = true)));
    if (graceTimer.current) window.clearTimeout(graceTimer.current);
    graceTimer.current = window.setTimeout(() => {
      graceTimer.current = null;
      if (!focused.current) blurred();
    }, OPEN_GRACE_MS);
    document.documentElement.dataset.dashboardOpened = String(openedAt.current);
    setFlying(true);
    if (flyTimer.current) window.clearTimeout(flyTimer.current);
    flyTimer.current = window.setTimeout(() => setFlying(false), FLY_MS);
  }, []);

  // Rebuild on every open (and once on first load).
  useEffect(() => {
    markOpened();
    void refresh();
    const un = listen(OPEN_EVENT, () => {
      // Warm open (budget < 150 ms, docs/DASHBOARD.md): from Lens's "open" to the refreshed lanes
      // on screen. Recorded on the page for the perf scenario and the E2E.
      const t0 = performance.now();
      markOpened();
      setSection("home");
      void refresh().then(() =>
        requestAnimationFrame(() => requestAnimationFrame(() => (document.documentElement.dataset.dashboardWarmMs = String(Math.round(performance.now() - t0))))),
      );
    });
    return () => void un.then((f) => f());
  }, [refresh, markOpened]);

  // Turning learning off forgets what it learned.
  useEffect(() => {
    if (!flags.learn) {
      clearOpens();
      setOpens({});
    }
  }, [flags.learn]);

  // Esc closes; focus moving to another app closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        void hide("Esc");
      }
    };
    window.addEventListener("keydown", onKey);
    let un: (() => void) | null = null;
    getCurrentWindow()
      .onFocusChanged(({ payload }) => {
        focused.current = payload;
        if (!payload && blurCloses(Date.now(), openedAt.current, painted.current)) blurred();
      })
      .then((f) => (un = f))
      .catch(logFail("Dashboard", "watch for focus leaving the window"));
    return () => {
      window.removeEventListener("keydown", onKey);
      un?.();
    };
  }, []);

  const home = useHome(seq);

  const lanes = flags.dashboard ? (
    <DashboardSurface
      embedded
      showLanes
      flags={{ widgets: flags.widgets, learn: flags.learn }}
      layout={layout}
      cards={cards}
      strip={strip}
      opens={opens}
      onOpensChange={(o) => {
        if (!flags.learn) return;
        setOpens(o);
        writeOpens(o);
      }}
      onLayoutChange={(l) => {
        setLayout(l);
        writeLayout(l);
      }}
      onCardOpen={(c) => runCardAction((c as DashCard).action ?? { kind: "none" })}
      onEmptyAction={(lane) => EMPTY_ACTIONS[lane]?.()}
      onCardAsk={(c) => {
        // Only this card's text goes to Ask, and Ask shows it first: nothing is sent until Enter.
        void invoke("show_command_cmd", { payload: { layout: "full", mode: "ask", text: askText(c) } }).catch(logFail("Dashboard", "ask Lens Command"));
        hideSoon("Ask about this");
      }}
      renderLane={(lane) =>
        lane === "widgets" ? (
          <WidgetsLane
            listen={listenWidgets}
            desktop={{
              on: flags.desktopWidgets,
              onToggle: (on) => config && void updateConfig(withFlag(config, "desktopWidgets", on)),
              onEdit: () => {
                void hide("edit desktop widgets");
                void editDesktopWidgets();
              },
            }}
          />
        ) : lane === "x" ? <XLane fetchOff={widgets.fetchOff} /> : null
      }
    />
  ) : null;

  return (
    <div className="mdb-window lnh-window" data-seq={seq} data-glass={glass ? "on" : "off"} data-size={size} data-flying={flying ? "1" : undefined}>
      <LensHome
        seq={seq}
        now={now}
        strip={strip}
        section={section}
        onSection={setSection}
        storeSection={storeSection}
        onStoreSection={setStoreSection}
        apps={home.apps}
        icon={appIcon}
        onOpenApp={openHomeApp}
        onAsk={() => {
          void invoke("toggle_lens_magic", { anchorX: null }).catch(logFail("Dashboard", "open Lens Magic"));
          hideSoon("Ask Lens");
        }}
        onSettings={() => {
          void invoke("open_surface", { label: "settings" }).catch(logFail("Dashboard", "open Settings"));
          hideSoon("opened Settings");
        }}
        onBrowser={() => {
          void invoke("browser_open", { url: null }).catch(logFail("Dashboard", "open Lens Browser"));
          hideSoon("opened Lens Browser");
        }}
        onEditDesktopWidgets={() => {
          void hide("edit desktop widgets");
          void editDesktopWidgets();
        }}
        onClose={() => void hide("×")}
        pluginWidgets={home.widgetCount > 0 ? <PluginSlot slot="widgets" /> : null}
        lanes={lanes}
        store={
          <StoreBoundary>
            <React.Suspense fallback={null}>
              <LensAppsLazy section={storeSection} onSection={setStoreSection} chrome="embedded" />
            </React.Suspense>
          </StoreBoundary>
        }
      />
      {section === "home" && !touring && (
        <div className="lnh-tour-hint">
          <Hint
            id="dashboard-tour"
            title="New to the Dashboard?"
            action={{
              label: "Take the tour",
              onClick: () =>
                void import("../guide/indexData")
                  .then((m) => m.GUIDE_INDEX.lessons.find((l) => l.id === "dashboard-tour"))
                  .then((l) => l && startTour(l))
                  .catch(logFail("Dashboard", "start the tour")),
            }}
          >
            Five stops, about a minute.
          </Hint>
        </div>
      )}
    </div>
  );
};
