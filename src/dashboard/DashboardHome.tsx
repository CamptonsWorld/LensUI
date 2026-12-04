// The Dashboard's home (docs/plans/lens-menu.md §4): Ask Lens, your apps, your widgets. Opened by
// a click on the Top Bar's Lens orb. "Add apps" and "Add widgets" open Lens Browser on the Lens
// Store, where everything on this page comes from. The Magic lanes (Inbox, Feeds, Today…) sit
// under it while magicWaves.dashboard is on.
import React from "react";
import { Plus, Search } from "lucide-react";
import type { HomeApp } from "./home";

export interface DashboardHomeProps {
  apps: HomeApp[];
  /** Draws an app's icon (the real one: Lens's own set, or the installed program's). */
  icon: (app: HomeApp) => React.ReactNode;
  onOpenApp: (app: HomeApp) => void;
  onAsk: () => void;
  onAddApps: () => void;
  onAddWidgets: () => void;
  /** The widgets you added from the store (a PluginSlot), or null when there are none. */
  widgets: React.ReactNode | null;
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({ apps, icon, onOpenApp, onAsk, onAddApps, onAddWidgets, widgets }) => (
  <div className="mdh">
    <button type="button" className="lens-pill-input mdh-ask" onClick={onAsk} aria-label="Ask Lens">
      <Search size={15} strokeWidth={2.4} aria-hidden="true" />
      <span>Ask Lens</span>
    </button>

    <section className="mdh-section" aria-labelledby="mdh-apps">
      <header className="mdh-head">
        <h2 id="mdh-apps">Apps</h2>
        <button type="button" className="lens-raised is-small" data-weight="light" onClick={onAddApps}>
          <Plus size={14} strokeWidth={2.6} aria-hidden="true" />
          Add apps
        </button>
      </header>
      <div className="mdh-grid" role="list">
        {apps.map((a) => (
          <button key={a.key} type="button" role="listitem" className="mdh-app" data-weight="light" onClick={() => onOpenApp(a)} aria-label={`Open ${a.name}`}>
            <span className="mdh-app-icon">{icon(a)}</span>
            <span className="mdh-app-name">{a.name}</span>
          </button>
        ))}
      </div>
    </section>

    <section className="mdh-section" aria-labelledby="mdh-widgets">
      <header className="mdh-head">
        <h2 id="mdh-widgets">Widgets</h2>
        <button type="button" className="lens-raised is-small" data-weight="light" onClick={onAddWidgets}>
          <Plus size={14} strokeWidth={2.6} aria-hidden="true" />
          Add widgets
        </button>
      </header>
      {widgets ?? <p className="mdh-empty">No widgets yet. Add one from the Lens Store.</p>}
    </section>
  </div>
);
