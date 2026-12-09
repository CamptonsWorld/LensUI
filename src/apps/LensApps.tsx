// Lens Apps: free and open-source tools with real thumbnails and App Store-style one-click Get.
// Mounted as Settings › Apps (docs/LENS_APPS.md §1) and as the standalone `apps` surface.
//
// Seven sections (src/store/sections.ts): Overview, Apps (the catalogue), Plugins (things you add
// to Lens itself), Games, Wallpapers, Themes and Library (what's on this PC, updates, "Update all").
// In its own window and in Settings the store draws its left rail (StoreNav); embedded in Lens
// Browser (`chrome="embedded"`) the host draws the same sections and passes `section`.
// Apps and plugins stay two things in one store: docs/plans/plugins.md §5.1, §5.4, §5.5.
// Keyboard: "/" focuses search · Enter on a card or row opens details · Ctrl+Enter is its pill ·
// Esc closes a popover, then goes back · arrows move between cards, rows and the rail.
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Skeleton } from "../ui";
import { loadCatalog, loadSettings } from "./api";
import { Detail } from "./Detail";
import { DownloadTray } from "./DownloadTray";
import { Library } from "./Library";
import { PluginDetail } from "./PluginDetail";
import { Plugins } from "./Plugins";
import { Overview } from "./Overview";
import { Games } from "./Games";
import { ARCADE_ON } from "../features";
import { Themes } from "./Themes";
import { Wallpapers } from "./Wallpapers";
import { publishStoreBadges, sectionDirection, sectionFromView, sectionLabel, startSection, type StoreSectionId } from "../store/sections";
import { StoreNav } from "../store/StoreNav";
import { usePluginsController, type PluginsDemo } from "../store/usePluginsController";
import { creditFor, licenceInfo } from "./licence";
import { Pill, Section } from "./pieces";
import { filterApps, homeSections } from "./search";
import type { AppsSettings, Catalog, CatalogApp } from "./types";
import { DEFAULT_SETTINGS } from "./types";
import { useAppsController, type AppsDemo, type Ctl } from "./useAppsController";
import { AppIcon, AppThumb } from "./visuals";
import "./apps.css";
import "./library.css";
import "./plugins-store.css";
import "./sections.css";
import "./keys.css";

/** A section id, or "discover", the Apps tab's name before the sections (deep links keep it). */
export type AppsView = StoreSectionId | "discover";

export interface LensAppsProps {
  initialApp?: string;
  initialQuery?: string;
  /** Where an uncontrolled store opens. Old view names ("discover", "updates") still work. */
  initialView?: AppsView | "updates";
  /** The section shown, when the host controls it (Lens Browser's left pane). */
  section?: StoreSectionId;
  /** Called when the store moves to another section (its rail, a "See all", the "/" key). */
  onSection?: (id: StoreSectionId) => void;
  /** "window" (default): the store draws its rail and title. "embedded": the host draws the
   *  sections from STORE_SECTIONS and passes `section`; no rail, no title. */
  chrome?: "window" | "embedded";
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

// ---------------------------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------------------------

/** The line under a section's title, where one helps. */
function pageSub(section: StoreSectionId, apps: number, plugins: number): string | null {
  switch (section) {
    case "apps":
      return `${apps} free programs for your PC. Each one says who made it and under which licence.`;
    case "plugins":
      return `${plugins} things you add to Lens itself: the Top Bar, the Dock and the Widget Drawer.`;
    case "library":
      return "What's on this PC from Lens Apps, and what has an update.";
    default:
      return null;
  }
}

export function LensApps({ initialApp, initialQuery = "", initialView, initialPlugin, section: controlled, onSection, chrome = "window", demo, pluginsDemo }: LensAppsProps) {
  const [catalog, setCatalog] = useState<Catalog | null>(demo?.catalog ?? null);
  const [settings, setSettings] = useState<AppsSettings>(DEFAULT_SETTINGS);
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<string | null>(demo?.category ?? null);
  const [openSourceOnly, setOpenSourceOnly] = useState(false);
  const [selected, setSelected] = useState<string | null>(initialApp ?? null);
  const [own, setOwn] = useState<StoreSectionId>(() => sectionFromView(demo?.view) ?? startSection({ view: initialView, app: initialApp, plugin: initialPlugin }));
  // One owner: the host when it passes `section`, this component otherwise.
  // Games goes with the Arcade while it is hidden (src/features.ts): a stale "games" lands on the Overview.
  const asked = controlled ?? own;
  const section: StoreSectionId = asked === "games" && !ARCADE_ON ? "overview" : asked;
  const [selectedPlugin, setSelectedPlugin] = useState<string | null>(initialApp ? null : (initialPlugin ?? null));
  // Which way the content last moved: forward comes from the right, back from the left.
  const [swap, setSwap] = useState<"fwd" | "back" | null>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  // The section on screen last render: a change from anywhere (the rail, the host) slides the
  // page in the direction of travel and leaves any detail page.
  const [shown, setShown] = useState<StoreSectionId>(section);
  if (shown !== section) {
    setShown(section);
    setSwap(sectionDirection(shown, section));
    setSelected(null);
    setSelectedPlugin(null);
  }
  const searchRef = useRef<HTMLInputElement>(null);
  const pluginSearchRef = useRef<HTMLInputElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  // The card or row that opened the detail page: focus goes back to it.
  const cameFrom = useRef<string | null>(null);
  const pluginCameFrom = useRef<string | null>(null);
  const ctl = useAppsController(catalog, demo);
  const plugins = usePluginsController(pluginsDemo ?? (demo ? {} : undefined));
  const updates = ctl.library.updateCount;

  useEffect(() => {
    loadSettings().then(setSettings);
    if (demo?.catalog) return;
    loadCatalog().then(setCatalog);
  }, [demo]);

  // A host that draws its own sections reads the Library's count from here (useStoreBadges).
  useEffect(() => publishStoreBadges({ library: updates }), [updates]);
  useEffect(() => () => publishStoreBadges({ library: 0 }), []);

  const show = useCallback(
    (to: StoreSectionId) => {
      const onDetail = !!selected || !!selectedPlugin;
      if (to === section && !onDetail) return;
      // Choosing a section is a fresh start: focus doesn't jump back to a card on another page.
      cameFrom.current = null;
      pluginCameFrom.current = null;
      if (to === section) {
        setSwap("back");
        setSelected(null);
        setSelectedPlugin(null);
      }
      setOwn(to);
      onSection?.(to);
    },
    [section, selected, selectedPlugin, onSection],
  );

  const onKey = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName) && !selected && !selectedPlugin) {
        // "/" searches the section you're on when it has a search; anywhere else it searches apps.
        const onPlugins = section === "plugins";
        if (!onPlugins && section !== "apps") show("apps");
        // The field exists on the next frame when the section just changed.
        requestAnimationFrame(() => (onPlugins ? pluginSearchRef : searchRef).current?.focus());
        e.preventDefault();
      }
    },
    [selected, selectedPlugin, section, show],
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
    const el = topRef.current?.querySelector<HTMLElement>(`[data-plugin-id="${CSS.escape(id)}"]`);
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
  const browsing = !!query.trim() || !!category || openSourceOnly;
  /** Where a detail page grows from: the card or row that opened it, measured against the page. */
  const growFrom = (selector: string): boolean => {
    const root = topRef.current;
    const from = root?.querySelector<HTMLElement>(selector);
    if (!root || !from) return false;
    // The page area, not the rail beside it.
    const r = (root.querySelector<HTMLElement>(".la-main") ?? root).getBoundingClientRect();
    const c = from.getBoundingClientRect();
    setOrigin(r.width > 0 ? { x: Math.max(0, Math.min(1, (c.left + c.width / 2 - r.left) / r.width)), y: 0 } : null);
    return true;
  };
  const open = (id: string) => {
    if (!selected) {
      if (growFrom(`[data-app-id="${CSS.escape(id)}"]`)) cameFrom.current = id;
      else setOrigin(null);
    }
    setSwap("fwd");
    setSelected(id);
    topRef.current?.scrollIntoView({ block: "start" });
  };
  const openPlugin = (id: string) => {
    if (!selectedPlugin && growFrom(`[data-plugin-id="${CSS.escape(id)}"]`)) pluginCameFrom.current = id;
    else setOrigin(null);
    setSwap("fwd");
    setSelectedPlugin(id);
    topRef.current?.scrollIntoView({ block: "start" });
  };
  const card = (a: CatalogApp, hero = false) => <AppCard key={a.id} app={a} ctl={ctl} live={live} hero={hero} hovered={demo?.hover === a.id} onOpen={() => open(a.id)} />;
  const swapClass = swap ? ` la-swap la-swap-${swap}` : "";
  const backLabel = section === "library" ? "Library" : section === "overview" ? "Overview" : null;
  const sub = pageSub(section, catalog.apps.length, plugins.plugins.length);

  const body = (): ReactNode => {
    switch (section) {
      case "overview":
        return <Overview catalog={catalog} ctl={ctl} plugins={plugins} live={live} onOpen={open} onOpenPlugin={openPlugin} onSection={show} />;
      case "plugins":
        return <Plugins ctl={plugins} searchRef={pluginSearchRef} onOpen={openPlugin} />;
      case "games":
        return <Games />;
      case "wallpapers":
        return <Wallpapers />;
      case "themes":
        return <Themes />;
      case "library":
        return <Library ctl={ctl} plugins={plugins} live={live} total={catalog.apps.length} onOpen={open} onOpenPlugin={openPlugin} onDiscover={() => show("apps")} />;
      case "apps":
        return (
          <>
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
          </>
        );
    }
  };

  const page = app ? (
    <Detail key={app.id} app={app} catalog={catalog} ctl={ctl} live={live} origin={origin} shot={demo?.shot} backLabel={backLabel ?? "All apps"} onBack={back} onOpen={open} />
  ) : plugin ? (
    <PluginDetail key={plugin.id} p={plugin} ctl={plugins} origin={origin} backLabel={backLabel ?? "All plugins"} onBack={backFromPlugin} />
  ) : (
    <div key={section} className={`la-view${swapClass}`} role="region" aria-label={sectionLabel(section)} data-section={section}>
      {section !== "overview" && (
        <div className="la-page-head">
          <h2 className="la-page-title">{sectionLabel(section)}</h2>
          {sub && <p className="la-page-sub">{sub}</p>}
        </div>
      )}
      {body()}
    </div>
  );

  const tray = (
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
  );

  if (chrome === "embedded")
    return (
      <div className="la la-embedded" onKeyDown={onKey} ref={topRef} data-chrome="embedded">
        {page}
        {tray}
      </div>
    );

  return (
    <div className="la la-window" onKeyDown={onKey} ref={topRef} data-chrome="window">
      <div className="la-frame">
        <div className="la-shell">
          <StoreNav
            section={section}
            onSection={show}
            badges={{ library: updates }}
            head={
              <>
                <span className="la-title">Lens Apps</span>
                <span className="la-num">
                  {catalog.apps.length} apps · {plugins.plugins.length} plugins
                </span>
              </>
            }
          />
          <div className="la-main">{page}</div>
        </div>
      </div>
      {tray}
    </div>
  );
}
