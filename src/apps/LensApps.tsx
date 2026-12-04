// Lens Apps: free and open-source tools with real thumbnails and App Store-style one-click Get.
// Mounted as Settings › Apps (docs/LENS_APPS.md §1) and as the standalone `apps` surface.
//
// Three views: Apps (the catalogue; "discover" inside the code, so deep links keep working),
// Plugins (things you add to Lens itself) and Library (what's on this PC, updates, "Update all").
// Apps and plugins stay two things in one store: docs/plans/plugins.md §5.1.
// Keyboard: "/" focuses search · Enter on a card or row opens details · Ctrl+Enter is its pill ·
// Esc closes a popover, then goes back · arrows move between cards, rows and the tabs.
import { ChevronRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Skeleton } from "../ui";
import { loadCatalog, loadSettings } from "./api";
import { Detail } from "./Detail";
import { DownloadTray } from "./DownloadTray";
import { Library } from "./Library";
import { PluginDetail } from "./PluginDetail";
import { PluginRow, Plugins } from "./Plugins";
import { featuredPlugins } from "../store/model";
import { PluginIcon } from "../store/PluginIcon";
import { usePluginsController, type PluginsDemo } from "../store/usePluginsController";
import { creditFor, licenceInfo } from "./licence";
import { Pill, RollingCount, Section } from "./pieces";
import { filterApps, homeSections } from "./search";
import type { AppsSettings, Catalog, CatalogApp } from "./types";
import { DEFAULT_SETTINGS } from "./types";
import { useAppsController, type AppsDemo, type Ctl } from "./useAppsController";
import { AppIcon, AppThumb } from "./visuals";
import "./apps.css";
import "./library.css";
import "./plugins-store.css";

export type AppsView = "discover" | "plugins" | "library";
const VIEWS: AppsView[] = ["discover", "plugins", "library"];
const VIEW_LABEL: Record<AppsView, string> = { discover: "Apps", plugins: "Plugins", library: "Library" };

export interface LensAppsProps {
  initialApp?: string;
  initialQuery?: string;
  initialView?: AppsView;
  /** Opens on this plugin's page (the Plugins tab behind it). */
  initialPlugin?: string;
  /** Screenshot/test hooks: preset state instead of talking to the backend. */
  demo?: AppsDemo;
  /** The same for plugins: what's on this PC and an open "Add" pop-out. */
  pluginsDemo?: PluginsDemo;
}

// ---------------------------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------------------------

function Row({ children, label }: { children: ReactNode; label: string }) {
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const cards = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-card]")];
    const i = cards.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const nextCard = cards[Math.max(0, Math.min(cards.length - 1, i + (e.key === "ArrowRight" ? 1 : -1)))];
    nextCard?.focus();
    nextCard?.scrollIntoView({ block: "nearest", inline: "nearest" });
    e.preventDefault();
  };
  return (
    <div className="la-rail" role="list" aria-label={label} onKeyDown={onKey}>
      {children}
    </div>
  );
}

function AppCard({ app, ctl, live, hero, hovered, onOpen }: { app: CatalogApp; ctl: Ctl; live: boolean; hero?: boolean; hovered?: boolean; onOpen: () => void }) {
  const [hover, setHover] = useState(false);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.key !== "Enter") return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) ctl.get(app);
    else onOpen();
  };
  const isInstalled = !!ctl.installed[app.id];
  return (
    <div
      className={`la-card${hero ? " la-card-hero" : ""}${ctl.popoverProps(app) ? " la-card-pop" : ""}`}
      role="listitem"
      tabIndex={0}
      data-card
      data-app-id={app.id}
      data-weight="heavy"
      aria-label={`${app.name}. ${app.pitch}`}
      onClick={onOpen}
      onKeyDown={onKey}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <AppThumb app={app} live={live} hover={hover || hovered} installed={isInstalled} />
      <div className="la-card-body">
        <AppIcon app={app} size={hero ? 40 : 34} installed={isInstalled} live={live} />
        <div className="la-card-text">
          <span className="la-card-name">{app.name}</span>
          <span className="la-card-pitch">{hero && app.replaces.length ? `Instead of ${app.replaces[0]} · ${licenceInfo(app).label}` : app.pitch}</span>
        </div>
        <Pill app={app} ctl={ctl} onDetails={onOpen} />
      </div>
    </div>
  );
}

function SuiteRow({ launcher, apps, ctl, live, onOpen }: { launcher: CatalogApp | null; apps: CatalogApp[]; ctl: Ctl; live: boolean; onOpen: (id: string) => void }) {
  if (!launcher && !apps.length) return null;
  return (
    <div className="la-suite">
      {launcher && (
        <div
          className="la-suite-lead"
          // Like the cards: focusable and opens on Enter, but not a button, because it holds one.
          role="group"
          tabIndex={0}
          data-app-id={launcher.id}
          data-weight="heavy"
          aria-label={`${launcher.name} by ${creditFor(launcher).by}: one launcher installs and updates all ${apps.length} apps. Enter opens its page.`}
          onClick={() => onOpen(launcher.id)}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget && e.key === "Enter") {
              e.preventDefault();
              onOpen(launcher.id);
            }
          }}
        >
          <AppIcon app={launcher} size={44} installed={!!ctl.installed[launcher.id]} live={live} />
          <div className="la-card-text">
            <span className="la-card-name">{launcher.name}</span>
            <span className="la-card-pitch">By {creditFor(launcher).by} · one launcher installs and updates all {apps.length} apps</span>
          </div>
          <Pill app={launcher} ctl={ctl} onDetails={() => onOpen(launcher.id)} />
        </div>
      )}
      <div className="la-suite-icons" role="list" aria-label="ArtCraft suite apps">
        {apps.map((a) => (
          <button key={a.id} className="la-suite-app" role="listitem" data-app-id={a.id} data-weight="medium" onClick={() => onOpen(a.id)} aria-label={`${a.name}: ${a.pitch}`}>
            <AppIcon app={a} size={40} installed={!!ctl.installed[a.id]} live={live} />
            <span className="la-suite-name">{a.name.replace(/Craft$/, "")}</span>
            <span className="la-suite-sub">{a.replaces[0] ?? ""}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Apps | Plugins | Library, with an indicator that slides between them (transform only). */
function ViewTabs({ view, updates, onView }: { view: AppsView; updates: number; onView: (v: AppsView) => void }) {
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = VIEWS.indexOf(view);
    const to = VIEWS[(i + (e.key === "ArrowRight" ? 1 : -1) + VIEWS.length) % VIEWS.length];
    onView(to);
    e.currentTarget.querySelector<HTMLElement>(`[data-view="${to}"]`)?.focus();
  };
  return (
    <div className="la-tabs" role="tablist" aria-label="Lens Apps" data-view={view} onKeyDown={onKey}>
      <span className="la-tabs-ind" aria-hidden="true" />
      {VIEWS.map((v) => (
        <button key={v} role="tab" className="la-tab" data-view={v} data-weight="medium" aria-selected={view === v} tabIndex={view === v ? 0 : -1} onClick={() => onView(v)}>
          {VIEW_LABEL[v]}
          {v === "library" && updates > 0 && (
            <span className="la-tab-badge">
              <RollingCount value={updates} label={`${updates} ${updates === 1 ? "update" : "updates"}`} />
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------------------------

export function LensApps({ initialApp, initialQuery = "", initialView, initialPlugin, demo, pluginsDemo }: LensAppsProps) {
  const [catalog, setCatalog] = useState<Catalog | null>(demo?.catalog ?? null);
  const [settings, setSettings] = useState<AppsSettings>(DEFAULT_SETTINGS);
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<string | null>(demo?.category ?? null);
  const [openSourceOnly, setOpenSourceOnly] = useState(false);
  const [selected, setSelected] = useState<string | null>(initialApp ?? null);
  const [view, setView] = useState<AppsView>(demo?.view ?? initialView ?? (initialPlugin ? "plugins" : "discover"));
  const [selectedPlugin, setSelectedPlugin] = useState<string | null>(initialApp ? null : (initialPlugin ?? null));
  // Which way the content last moved: forward comes from the right, back from the left.
  const [swap, setSwap] = useState<"fwd" | "back" | null>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const pluginSearchRef = useRef<HTMLInputElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  // The card or row that opened the detail page: focus goes back to it.
  const cameFrom = useRef<string | null>(null);
  const pluginCameFrom = useRef<string | null>(null);
  const ctl = useAppsController(catalog, demo);
  const plugins = usePluginsController(pluginsDemo ?? (demo ? {} : undefined));

  useEffect(() => {
    loadSettings().then(setSettings);
    if (demo?.catalog) return;
    loadCatalog().then(setCatalog);
  }, [demo]);

  const show = useCallback(
    (to: AppsView) => {
      if (to === view) return;
      setSwap(VIEWS.indexOf(to) > VIEWS.indexOf(view) ? "fwd" : "back");
      setView(to);
    },
    [view],
  );

  const onKey = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName) && !selected && !selectedPlugin) {
        // "/" searches the tab you're on; from the Library it searches apps.
        const onPlugins = view === "plugins";
        if (!onPlugins && view !== "discover") show("discover");
        // The field exists on the next frame when the view just changed.
        requestAnimationFrame(() => (onPlugins ? pluginSearchRef : searchRef).current?.focus());
        e.preventDefault();
      }
    },
    [selected, selectedPlugin, view, show],
  );

  const results = useMemo(
    () => (catalog ? filterApps(catalog.apps, { query, category, openSourceOnly, showNonOpenSource: settings.showNonOpenSource }) : []),
    [catalog, query, category, openSourceOnly, settings.showNonOpenSource],
  );
  const home = useMemo(() => (catalog ? homeSections(catalog, settings.showNonOpenSource) : null), [catalog, settings.showNonOpenSource]);

  // Back from a detail page: focus returns to what opened it, so the keyboard never loses its place.
  useEffect(() => {
    if (selected || !cameFrom.current) return;
    const id = cameFrom.current;
    cameFrom.current = null;
    const el = topRef.current?.querySelector<HTMLElement>(`[data-app-id="${CSS.escape(id)}"]`);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  // The same for a plugin's page and the row that opened it.
  useEffect(() => {
    if (selectedPlugin || !pluginCameFrom.current) return;
    const id = pluginCameFrom.current;
    pluginCameFrom.current = null;
    const el = topRef.current?.querySelector<HTMLElement>(`[data-plugin-row][data-plugin-id="${CSS.escape(id)}"]`);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "nearest" });
  }, [selectedPlugin]);

  const back = useCallback(() => {
    setSwap("back");
    setSelected(null);
  }, []);
  const backFromPlugin = useCallback(() => {
    setSwap("back");
    setSelectedPlugin(null);
  }, []);

  if (!catalog || !home) return <div className="la la-loading"><Skeleton label="Loading apps…" shape="grid" rows={3} /></div>;
  const live = settings.liveThumbnails;
  const app = selected ? catalog.apps.find((a) => a.id === selected) : null;
  const plugin = !app && selectedPlugin ? (plugins.byId.get(selectedPlugin) ?? null) : null;
  const shelfPlugins = featuredPlugins(plugins.plugins);
  const thumbdesk = catalog.apps.find((a) => a.id === "thumbdesk") ?? null;
  const browsing = !!query.trim() || !!category || openSourceOnly;
  const open = (id: string) => {
    const root = topRef.current;
    const from = root?.querySelector<HTMLElement>(`[data-app-id="${CSS.escape(id)}"]`);
    if (root && from && !selected) {
      const r = root.getBoundingClientRect();
      const c = from.getBoundingClientRect();
      // Grow from the card, measured against what is on screen now (the page scrolls to the top).
      setOrigin(r.width > 0 ? { x: Math.max(0, Math.min(1, (c.left + c.width / 2 - r.left) / r.width)), y: 0 } : null);
      cameFrom.current = id;
    } else if (!selected) setOrigin(null);
    setSwap("fwd");
    setSelected(id);
    topRef.current?.scrollIntoView({ block: "start" });
  };
  const openPlugin = (id: string) => {
    const root = topRef.current;
    const from = root?.querySelector<HTMLElement>(`[data-plugin-row][data-plugin-id="${CSS.escape(id)}"]`);
    if (root && from && !selectedPlugin) {
      const r = root.getBoundingClientRect();
      const c = from.getBoundingClientRect();
      setOrigin(r.width > 0 ? { x: Math.max(0, Math.min(1, (c.left + c.width / 2 - r.left) / r.width)), y: 0 } : null);
      pluginCameFrom.current = id;
    } else setOrigin(null);
    setSwap("fwd");
    setSelectedPlugin(id);
    topRef.current?.scrollIntoView({ block: "start" });
  };
  const card = (a: CatalogApp, hero = false) => <AppCard key={a.id} app={a} ctl={ctl} live={live} hero={hero} hovered={demo?.hover === a.id} onOpen={() => open(a.id)} />;
  const swapClass = swap ? ` la-swap la-swap-${swap}` : "";

  return (
    <div className="la" onKeyDown={onKey} ref={topRef}>
      {app ? (
        <Detail
          key={app.id}
          app={app}
          catalog={catalog}
          ctl={ctl}
          live={live}
          origin={origin}
          shot={demo?.shot}
          backLabel={view === "library" ? "Library" : "All apps"}
          onBack={back}
          onOpen={open}
        />
      ) : plugin ? (
        <PluginDetail key={plugin.id} p={plugin} ctl={plugins} origin={origin} backLabel={view === "library" ? "Library" : "All plugins"} onBack={backFromPlugin} />
      ) : (
        <>
          <div className="la-head">
            <div className="la-head-text">
              <div className="la-title">Lens Apps</div>
              <div className="la-sub">
                Apps for your PC and plugins for Lens.{" "}
                <span className="la-num">
                  {catalog.apps.length} apps · {plugins.plugins.length} plugins
                </span>
              </div>
            </div>
            <ViewTabs view={view} updates={ctl.library.updateCount} onView={show} />
          </div>
          {view === "library" ? (
            <div key="library" className={`la-view${swapClass}`} role="tabpanel" aria-label="Library">
              <Library ctl={ctl} plugins={plugins} live={live} total={catalog.apps.length} onOpen={open} onOpenPlugin={openPlugin} onDiscover={() => show("discover")} />
            </div>
          ) : view === "plugins" ? (
            <div key="plugins" className={`la-view${swapClass}`} role="tabpanel" aria-label="Plugins">
              <Plugins ctl={plugins} searchRef={pluginSearchRef} onOpen={openPlugin} />
            </div>
          ) : (
            <div key="discover" className={`la-view${swapClass}`} role="tabpanel" aria-label="Apps">
              <div className="la-searchbar">
                <input
                  ref={searchRef}
                  className="la-search"
                  placeholder={`Search ${catalog.apps.length} apps, or what they replace…`}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Escape" && query && (e.stopPropagation(), setQuery(""))}
                  aria-label="Search apps"
                />
                <kbd className="la-search-kbd">/</kbd>
              </div>
              <div className="la-filters" role="toolbar" aria-label="Filter apps">
                <button className={`la-filter${!category ? " active" : ""}`} data-weight="light" onClick={() => setCategory(null)} aria-pressed={!category}>
                  All
                </button>
                {catalog.categories.map((c) => (
                  <button key={c.id} className={`la-filter${category === c.id ? " active" : ""}`} data-weight="light" onClick={() => setCategory(category === c.id ? null : c.id)} aria-pressed={category === c.id}>
                    {c.title}
                  </button>
                ))}
                <label className="la-filter la-filter-toggle" data-weight="light">
                  <input type="checkbox" checked={openSourceOnly} onChange={(e) => setOpenSourceOnly(e.target.checked)} /> Open source only
                </label>
              </div>
              {browsing ? (
                <div className="la-grid" role="list" aria-label="Results">
                  {results.length === 0 && (
                    <div className="la-empty" role="status">
                      Nothing in the catalogue matches that. Try what you want to do, like "edit video" or "slides".
                    </div>
                  )}
                  {results.map((a) => card(a))}
                </div>
              ) : (
                <>
                  {(thumbdesk || shelfPlugins.length > 0) && (
                    <Section title="Made by Campton" subtitle="Ours, from the makers of Lens">
                      <div className="la-ours">
                        {thumbdesk && <div className="la-ours-app" role="list" aria-label="Apps made by Campton">{card(thumbdesk)}</div>}
                        <div className="la-ours-plugins" data-plugin-scope>
                          <div className="la-plist la-plist-one" role="list" aria-label="Plugins made by Campton">
                            {shelfPlugins.slice(0, 3).map((p) => (
                              <PluginRow key={p.id} p={p} ctl={plugins} onOpen={openPlugin} />
                            ))}
                          </div>
                          <button className="la-ours-link" data-weight="light" onClick={() => show("plugins")}>
                            <span className="la-ours-icons" aria-hidden="true">
                              {shelfPlugins.slice(3, 7).map((p) => (
                                <PluginIcon key={p.id} icon={p.icon} size={18} />
                              ))}
                            </span>
                            <span className="la-ours-link-text">Plugins made by Campton</span>
                            <span className="la-num">{shelfPlugins.length}</span>
                            <ChevronRight size={14} strokeWidth={2.4} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </Section>
                  )}
                  <Section title="Open-source rewrites" subtitle="New open alternatives to the big paid apps">
                    <Row label="Open-source rewrites">{home.hero.map((a) => card(a, true))}</Row>
                  </Section>
                  <Section title="The ArtCraft suite" subtitle="Native creative and office apps by storytold, one launcher" count={home.suite.apps.length + (home.suite.launcher ? 1 : 0)}>
                    <SuiteRow launcher={home.suite.launcher} apps={home.suite.apps} ctl={ctl} live={live} onOpen={open} />
                  </Section>
                  <Section title="AI on your PC" subtitle="Local models, generation and transcription" count={home.ai.length}>
                    <Row label="AI on your PC">{home.ai.map((a) => card(a))}</Row>
                  </Section>
                  <Section title="Essentials" subtitle="Free tools almost everyone wants" count={home.essentials.length}>
                    <Row label="Essentials">{home.essentials.map((a) => card(a))}</Row>
                  </Section>
                  <Section title="Browse by category">
                    <div className="la-cats">
                      {home.categories.map((c) => (
                        <button key={c.id} className="la-cat" data-weight="heavy" onClick={() => setCategory(c.id)}>
                          <span className="la-cat-icons">
                            {c.preview.map((a) => (
                              <AppIcon key={a.id} app={a} size={26} live={live} />
                            ))}
                          </span>
                          <span className="la-cat-title">{c.title}</span>
                          <span className="la-num">{c.count}</span>
                        </button>
                      ))}
                    </div>
                  </Section>
                </>
              )}
            </div>
          )}
        </>
      )}
      <DownloadTray
        queue={ctl.queue}
        jobs={ctl.jobs}
        apps={ctl.byId}
        recipes={ctl.recipes}
        onCancel={ctl.cancelId}
        onRun={ctl.runId}
        onDismiss={ctl.dismiss}
        onApplySetup={ctl.applySetup}
        onSkipSetup={ctl.skipSetup}
      />
    </div>
  );
}
