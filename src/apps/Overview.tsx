// Overview: the store's front page, laid out like a good app store but in Lens's own look. A
// showcase of a few features (Showcase.tsx, ThumbDesk first), a Browse row into each section, Campton's plugins, a row of looks,
// and on the right a short list of Picks chosen by hand. Lens has no telemetry, so nothing here is
// ranked by use (docs/plans/plugins.md §5.4).
import { ChevronRight } from "lucide-react";
import { useMemo, type KeyboardEvent } from "react";
import { extrasCounts, storeGames, storeLooks } from "../store/extras";
import { featuredPlugins } from "../store/model";
import { PICKS } from "../store/picks";
import { PluginIcon } from "../store/PluginIcon";
import { STORE_SECTIONS, type StoreSectionId } from "../store/sections";
import type { StorePlugin } from "../store/types";
import type { PluginsCtl } from "../store/usePluginsController";
import { Pill, Section } from "./pieces";
import { PluginPill } from "./PluginPill";
import { PluginCards } from "./Plugins";
import { Showcase } from "./Showcase";
import { GameArt } from "./thumbs";
import { playGame } from "./Games";
import { LookChip } from "./Themes";
import type { Catalog, CatalogApp } from "./types";
import type { Ctl } from "./useAppsController";
import { AppIcon } from "./visuals";

interface OverviewProps {
  catalog: Catalog;
  ctl: Ctl;
  plugins: PluginsCtl;
  live: boolean;
  onOpen: (appId: string) => void;
  onOpenPlugin: (pluginId: string) => void;
  onSection: (id: StoreSectionId) => void;
}

/** Enter on a focusable panel opens it; Ctrl+Enter presses its pill. */
const enterOpens = (open: () => void, press?: () => void) => (e: KeyboardEvent<HTMLElement>) => {
  if (e.target !== e.currentTarget || e.key !== "Enter") return;
  e.preventDefault();
  if ((e.ctrlKey || e.metaKey) && press) press();
  else open();
};

function BrowseTiles({ counts, onSection }: { counts: Partial<Record<StoreSectionId, number>>; onSection: (id: StoreSectionId) => void }) {
  const tiles = STORE_SECTIONS.filter((s) => s.id !== "overview" && s.id !== "library" && s.id !== "submit");
  return (
    <div className="la-browse" role="list" aria-label="Browse">
      {tiles.map(({ id, label, Icon }) => (
        <button key={id} type="button" className="la-browse-tile" role="listitem" data-weight="heavy" data-section={id} onClick={() => onSection(id)}>
          <span className="la-browse-icon" aria-hidden="true">
            <Icon size={18} strokeWidth={2.2} />
          </span>
          <span className="la-browse-label">{label}</span>
          <span className="la-num">{counts[id] ?? ""}</span>
        </button>
      ))}
    </div>
  );
}

const SeeAll = ({ to, label, onSection }: { to: StoreSectionId; label: string; onSection: (id: StoreSectionId) => void }) => (
  <button type="button" className="la-see-all" data-weight="light" aria-label={`See all ${label}`} onClick={() => onSection(to)}>
    See all <ChevronRight size={13} strokeWidth={2.4} aria-hidden="true" />
  </button>
);

function Picks({ catalog, ctl, plugins, live, onOpen, onOpenPlugin }: Omit<OverviewProps, "onSection">) {
  type Row = { pick: (typeof PICKS)[number]; app: CatalogApp | null; plugin: StorePlugin | null };
  const rows = PICKS.flatMap((pick): Row[] => {
    if (pick.kind === "app") {
      const app = catalog.apps.find((a) => a.id === pick.id);
      return app ? [{ pick, app, plugin: null }] : [];
    }
    const plugin = plugins.byId.get(pick.id);
    return plugin ? [{ pick, app: null, plugin }] : [];
  });
  return (
    <section className="la-picks" aria-label="Picks">
      <div className="la-block-head">
        <span className="la-block-title">Picks</span>
        <span className="la-block-sub">From Campton</span>
      </div>
      <div className="la-picks-list" role="list" data-plugin-scope>
        {rows.map(({ pick, app, plugin }) => {
          const name = app ? app.name : plugin!.manifest.name;
          const open = () => (app ? onOpen(app.id) : onOpenPlugin(plugin!.id));
          return (
            <div
              key={`${pick.kind}:${pick.id}`}
              className={`la-pick${(app && ctl.popoverProps(app)) || (plugin && plugins.popoverFor(plugin)) ? " la-card-pop" : ""}`}
              role="listitem"
              tabIndex={0}
              data-weight="light"
              {...(app ? { "data-app-id": app.id } : { "data-plugin-id": plugin!.id })}
              aria-label={`${name}. ${pick.line}. ${app ? "App" : "Plugin"}.`}
              onClick={open}
              onKeyDown={enterOpens(open, app ? () => ctl.get(app) : undefined)}
            >
              {app ? <AppIcon app={app} size={32} installed={!!ctl.installed[app.id]} live={live} /> : <PluginIcon icon={plugin!.icon} size={28} />}
              <span className="la-pick-text">
                <span className="la-pick-name">{name}</span>
                <span className="la-pick-line">{pick.line}</span>
              </span>
              {app ? <Pill app={app} ctl={ctl} compact /> : <PluginPill p={plugin!} ctl={plugins} onFix={open} />}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** The right column's one feature card: Lens Arcade, with Play on each game. */
function ArcadeCard({ onSection }: { onSection: (id: StoreSectionId) => void }) {
  const games = useMemo(() => storeGames(), []);
  return (
    <section className="la-arcade-card" aria-label="Lens Arcade">
      <div className="la-arcade-card-head">
        <span className="la-kicker">Lens Arcade</span>
        <span className="la-arcade-card-title">Small games, big screen</span>
      </div>
      <div className="la-picks-list" role="list">
        {games.map((g) => {
          return (
            <div key={g.id} className="la-pick la-pick-game" role="listitem" data-game-id={g.id}>
              <span className="la-pick-art" aria-hidden="true">
                <GameArt id={g.id} />
              </span>
              <span className="la-pick-text">
                <span className="la-pick-name">{g.name}</span>
              </span>
              <button type="button" className="la-pill la-pill-get" data-weight="heavy" aria-label={`Play ${g.name}`} onClick={() => playGame(g.id)}>
                Play
              </button>
            </div>
          );
        })}
      </div>
      <SeeAll to="games" label="games" onSection={onSection} />
    </section>
  );
}

export function Overview({ catalog, ctl, plugins, live, onOpen, onOpenPlugin, onSection }: OverviewProps) {
  const ours = featuredPlugins(plugins.plugins);
  const looks = useMemo(() => storeLooks().slice(0, 4), []);
  const extras = useMemo(() => extrasCounts(), []);
  const counts = { apps: catalog.apps.length, plugins: plugins.plugins.length, ...extras };
  return (
    <div className="la-ov">
      <div className="la-ov-grid">
        <div className="la-ov-main">
          <Showcase catalog={catalog} ctl={ctl} plugins={plugins} live={live} onOpen={onOpen} onSection={onSection} />
          <Section title="Browse">
            <BrowseTiles counts={counts} onSection={onSection} />
          </Section>
          {ours.length > 0 && (
            <Section title="Plugins made by Campton" subtitle="Ready to add" count={ours.length} action={<SeeAll to="plugins" label="plugins" onSection={onSection} />}>
              <div data-plugin-scope>
                <PluginCards plugins={ours.slice(0, 4)} ctl={plugins} label="Plugins made by Campton" onOpen={onOpenPlugin} />
              </div>
            </Section>
          )}
          <Section title="Looks" subtitle="Lens's own themes" action={<SeeAll to="themes" label="themes" onSection={onSection} />}>
            <div className="la-looks-row" role="list" aria-label="Looks">
              {looks.map((l) => (
                <LookChip key={l.id} look={l} onOpen={() => onSection("themes")} />
              ))}
            </div>
          </Section>
        </div>
        <aside className="la-ov-side">
          <Picks catalog={catalog} ctl={ctl} plugins={plugins} live={live} onOpen={onOpen} onOpenPlugin={onOpenPlugin} />
          <ArcadeCard onSection={onSection} />
        </aside>
      </div>
    </div>
  );
}
