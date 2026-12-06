// Lens Home: the full-screen Dashboard (docs/plans/lens-home.md). A click on the Top Bar's Lens orb
// opens it over the whole screen in frosted Obsidian. A left rail like Lens Browser's holds Home,
// Apps, Widgets and the Lens Store; the page on the right shows the one picked. Everything here
// is one component so Lens Browser's new tab can show the same Home ("One shared Home, two
// windows", Campton 2026-12-05). The host passes the data and the actions; nothing here calls Lens.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Globe, House, LayoutGrid, Plus, Search, Settings, Shapes, ShoppingBag, X } from "lucide-react";
import { LensMark } from "../presence/LensMark";
import { staggerIn, swapDirection, swapIn } from "../ui/motion";
import { WIDGETS } from "../deskwidgets/Widgets";
import { STORE_SECTIONS, type StoreSectionId } from "../store/sections";
import { ContextStrip } from "./ContextStrip";
import { HOME_APPS_SHOWN, HOME_SECTIONS, HOME_WIDGETS, filterApps, heroDate, heroTime, type HomeApp, type HomeSection } from "./home";
import "../deskwidgets/deskwidgets.css";
import "./lensHome.css";

export interface LensHomeProps {
  section: HomeSection;
  onSection: (s: HomeSection) => void;
  /** The store's own section while the Lens Store is showing. */
  storeSection: StoreSectionId;
  onStoreSection: (s: StoreSectionId) => void;
  apps: HomeApp[];
  icon: (app: HomeApp) => React.ReactNode;
  onOpenApp: (app: HomeApp) => void;
  onAsk: () => void;
  onSettings: () => void;
  onBrowser: () => void;
  onEditDesktopWidgets?: () => void;
  /** × in the corner; left out where the host has its own (Lens Browser's tab). */
  onClose?: () => void;
  /** Widgets added from the store (a PluginSlot), or null when there are none. */
  pluginWidgets: React.ReactNode | null;
  /** The Lens Store, drawn by the host (lazy, in its own error boundary). */
  store: React.ReactNode;
  /** The Magic lanes (magicWaves.dashboard), or null. */
  lanes?: React.ReactNode | null;
  /** A line of local context ("Good evening", "2 unread"). */
  strip?: string[];
  now: Date;
  /** Sample data in the widgets, with no calls (the parity harness). */
  preview?: boolean;
  /** Bumped on every open, so the page plays its arrival again. */
  seq?: number;
}

const RAIL_ICONS: Record<HomeSection, React.FC<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean }>> = {
  home: House,
  apps: LayoutGrid,
  widgets: Shapes,
  store: ShoppingBag,
};

/** The built-in widgets in a grid of 152 px cells, the same cells as on the desktop. */
const WidgetGrid: React.FC<{ preview?: boolean; extra?: React.ReactNode }> = ({ preview, extra }) => (
  <div className="lnh-widgets" role="list">
    {HOME_WIDGETS.map((w) => {
      const Widget = WIDGETS[w.kind];
      if (!Widget) return null;
      return (
        <div key={w.kind} role="listitem" aria-label={`${w.name} widget`} className={`dwg-item lnh-widget is-${w.size}`} data-kind={w.kind} data-size={w.size}>
          <Widget size={w.size} params={{}} preview={preview} />
        </div>
      );
    })}
    {extra}
  </div>
);

const AppGrid: React.FC<{ apps: HomeApp[]; icon: LensHomeProps["icon"]; onOpen: LensHomeProps["onOpenApp"]; big?: boolean }> = ({ apps, icon, onOpen, big }) => (
  <div className={`lnh-apps${big ? " is-big" : ""}`} role="list">
    {apps.map((a) => (
      <button key={a.key} type="button" role="listitem" className="lnh-app" data-weight="light" onClick={() => onOpen(a)} aria-label={`Open ${a.name}`}>
        <span className="lnh-app-icon">{icon(a)}</span>
        <span className="lnh-app-name">{a.name}</span>
      </button>
    ))}
  </div>
);

const Head: React.FC<{ id: string; title: string; children?: React.ReactNode }> = ({ id, title, children }) => (
  <header className="lnh-head">
    <h2 id={id}>{title}</h2>
    {children}
  </header>
);

export const LensHome: React.FC<LensHomeProps> = (p) => {
  const [query, setQuery] = useState("");
  const main = useRef<HTMLElement>(null);
  const shownApps = useMemo(() => filterApps(p.apps, query), [p.apps, query]);

  // A new section starts at the top and slides in from the side it sits on in the rail.
  const lastSection = useRef(p.section);
  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
    const from = HOME_SECTIONS.findIndex((s) => s.id === lastSection.current);
    const to = HOME_SECTIONS.findIndex((s) => s.id === p.section);
    lastSection.current = p.section;
    if (from !== to) swapIn(main.current, swapDirection(from, to));
  }, [p.section]);

  // Each open, the cards rise in one after another (nothing remounts, so widgets keep their state).
  useEffect(() => {
    if (p.seq && main.current) staggerIn(main.current.querySelectorAll("[data-enter]"), { y: 10, opacity: 0 });
  }, [p.seq]);

  const go = (s: HomeSection) => p.onSection(s);
  const toStore = (s: StoreSectionId) => {
    p.onStoreSection(s);
    p.onSection("store");
  };

  // Up and Down move between the rail's sections (a list of tabs).
  const onRailKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const i = HOME_SECTIONS.findIndex((s) => s.id === p.section);
    const next = HOME_SECTIONS[(i + (e.key === "ArrowDown" ? 1 : HOME_SECTIONS.length - 1)) % HOME_SECTIONS.length];
    go(next.id);
    (e.currentTarget as HTMLElement).querySelector<HTMLButtonElement>(`[data-section="${next.id}"]`)?.focus();
  };

  const addWidgets = (
    <button type="button" className="lens-raised is-small" data-weight="light" onClick={() => toStore("plugins")}>
      <Plus size={14} strokeWidth={2.6} aria-hidden="true" />
      Add widgets
    </button>
  );
  const addApps = (
    <button type="button" className="lens-raised is-small" data-weight="light" onClick={() => toStore("apps")}>
      <Plus size={14} strokeWidth={2.6} aria-hidden="true" />
      Add apps
    </button>
  );

  return (
    <div className="lnh" data-section={p.section}>
      <nav className="lnh-rail" aria-label="Dashboard" data-guide-id="dashboard.rail">
        <div className="lnh-brand">
          <LensMark size={36} className="lnh-orb" />
          <span className="lnh-word">Lens</span>
        </div>

        <div className="lnh-nav" role="tablist" aria-orientation="vertical" onKeyDown={onRailKey}>
          {HOME_SECTIONS.map((s) => {
            const Icon = RAIL_ICONS[s.id];
            const on = p.section === s.id;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                data-section={s.id}
                aria-selected={on}
                tabIndex={on ? 0 : -1}
                data-weight="medium"
                className={`lnh-tab${on ? " is-active" : ""}`}
                onClick={() => go(s.id)}
              >
                <Icon size={17} strokeWidth={2.3} aria-hidden={true} />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>

        {p.section === "store" && (
          <div className="lnh-sub" aria-label="Lens Store sections">
            {STORE_SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                data-weight="light"
                aria-current={p.storeSection === s.id ? "page" : undefined}
                className={`lnh-subtab${p.storeSection === s.id ? " is-active" : ""}`}
                onClick={() => p.onStoreSection(s.id)}
              >
                <s.Icon size={15} strokeWidth={2.3} aria-hidden={true} />
                <span>{s.label}</span>
              </button>
            ))}
          </div>
        )}

        <div className="lnh-foot" data-guide-id="dashboard.foot">
          <button type="button" className="lnh-tab" data-weight="medium" onClick={p.onBrowser}>
            <Globe size={17} strokeWidth={2.3} aria-hidden={true} />
            <span>Lens Browser</span>
          </button>
          <button type="button" className="lnh-tab" data-weight="medium" onClick={p.onSettings}>
            <Settings size={17} strokeWidth={2.3} aria-hidden={true} />
            <span>Settings</span>
          </button>
        </div>
      </nav>

      <main ref={main} className="lnh-main" aria-labelledby="lnh-title">
        {p.onClose && (
          <div className="lnh-close-dock">
            <button type="button" className="lens-raised lnh-close mdb-close" data-weight="medium" aria-label="Close the Dashboard" onClick={p.onClose}>
              <X size={16} strokeWidth={2.6} aria-hidden="true" />
            </button>
          </div>
        )}

        {p.section === "home" && (
          <div className="lnh-page lnh-home">
            <header className="lnh-hero lnh-card" data-enter="">
              <span className="lnh-hero-light" aria-hidden="true" />
              <div className="lnh-hero-when">
                <h1 id="lnh-title" className="lnh-time">{heroTime(p.now)}</h1>
                <span className="lnh-hero-rule" aria-hidden="true" />
                <div className="lnh-hero-lines">
                  <p className="lnh-date">{heroDate(p.now)}</p>
                  <ContextStrip items={p.strip ?? []} />
                </div>
              </div>
              <button type="button" className="lens-pill-input lnh-ask mdh-ask" data-guide-id="dashboard.ask" onClick={p.onAsk} aria-label="Ask Lens">
                <Search size={16} strokeWidth={2.4} aria-hidden="true" />
                <span className="lnh-ask-text">Ask Lens anything</span>
                <span className="lnh-ask-go" aria-hidden="true">
                  <ArrowUp size={15} strokeWidth={2.8} />
                </span>
              </button>
            </header>

            <section className="lnh-section" aria-labelledby="lnh-h-widgets" data-enter="" data-guide-id="dashboard.widgets">
              <Head id="lnh-h-widgets" title="Widgets">{addWidgets}</Head>
              <WidgetGrid preview={p.preview} />
              {p.pluginWidgets && <div className="lnh-plugins">{p.pluginWidgets}</div>}
            </section>

            <section className="lnh-section lnh-card lnh-apps-card" aria-labelledby="lnh-h-apps" data-enter="" data-guide-id="dashboard.apps">
              <Head id="lnh-h-apps" title="Apps">
                {p.apps.length > HOME_APPS_SHOWN && (
                  <button type="button" className="lens-raised is-small" data-weight="light" onClick={() => go("apps")}>
                    All apps
                  </button>
                )}
                {addApps}
              </Head>
              <AppGrid apps={p.apps.slice(0, HOME_APPS_SHOWN)} icon={p.icon} onOpen={p.onOpenApp} />
            </section>

            {p.lanes && (
              <section className="lnh-section lnh-lanes" aria-labelledby="lnh-h-today" data-enter="">
                <Head id="lnh-h-today" title="Today on this PC" />
                {p.lanes}
              </section>
            )}
          </div>
        )}

        {p.section === "apps" && (
          <div className="lnh-page">
            <Head id="lnh-title" title="Apps">{addApps}</Head>
            <label className="lens-pill-input lnh-find">
              <Search size={15} strokeWidth={2.4} aria-hidden="true" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find an app" aria-label="Find an app" spellCheck={false} />
            </label>
            {shownApps.length > 0 ? (
              <AppGrid apps={shownApps} icon={p.icon} onOpen={p.onOpenApp} big />
            ) : (
              <p className="lnh-empty">
                No app called “{query.trim()}” on this PC.{" "}
                <button type="button" className="lnh-link" onClick={() => toStore("apps")}>
                  Look in the Lens Store
                </button>
              </p>
            )}
          </div>
        )}

        {p.section === "widgets" && (
          <div className="lnh-page">
            <Head id="lnh-title" title="Widgets">
              {p.onEditDesktopWidgets && (
                <button type="button" className="lens-raised is-small" data-weight="light" onClick={p.onEditDesktopWidgets}>
                  Edit desktop widgets
                </button>
              )}
              {addWidgets}
            </Head>
            <WidgetGrid preview={p.preview} />
            <section className="lnh-section" aria-labelledby="lnh-h-added">
              <Head id="lnh-h-added" title="From the Lens Store" />
              {p.pluginWidgets ? <div className="lnh-plugins">{p.pluginWidgets}</div> : <p className="lnh-empty mdh-empty">No store widgets yet. Add one and it shows here.</p>}
            </section>
          </div>
        )}

        {p.section === "store" && (
          <div className="lnh-store" aria-labelledby="lnh-title">
            <h1 id="lnh-title" className="lnh-sr">Lens Store</h1>
            {p.store}
          </div>
        )}
      </main>
    </div>
  );
};
