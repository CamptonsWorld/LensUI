// The Plugins tab: things you add to Lens itself (the Top Bar, the Dock, the Widget Drawer).
// "Extreme efficiency" means the answer is on the row: what you get, where it shows, what it can
// reach and the pill, in one 56 px line (docs/plans/plugins.md §5.4). Campton's own lead.
// Keys: arrows move between rows, Enter opens details, Ctrl+Enter is the pill.
import { LayoutPanelTop, ShieldCheck } from "lucide-react";
import { useMemo, useState, type KeyboardEvent, type RefObject } from "react";
import { accessSummary, featuredPlugins, filterPlugins, slotLabel } from "../store/model";
import { PluginIcon } from "../store/PluginIcon";
import type { StorePlugin } from "../store/types";
import type { PluginsCtl } from "../store/usePluginsController";
import { Section } from "./pieces";
import { PluginThumb } from "./thumbs";
import { PluginPill, pressPlugin } from "./PluginPill";

/** Arrow keys inside a list of rows: left and right step, up and down move a whole line of the grid. */
function moveInList(e: KeyboardEvent<HTMLElement>): boolean {
  const keys = ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"];
  if (!keys.includes(e.key)) return false;
  const rows = [...(e.currentTarget.closest("[data-plugin-scope]")?.querySelectorAll<HTMLElement>("[data-plugin-row]") ?? [])];
  const i = rows.indexOf(e.currentTarget);
  if (i < 0) return false;
  // Rows that share the first row's top are one line of the grid: that's how many columns there are.
  const list = e.currentTarget.parentElement;
  const siblings = [...(list?.querySelectorAll<HTMLElement>(":scope > [data-plugin-row]") ?? [])];
  const cols = Math.max(1, siblings.filter((r) => r.offsetTop === siblings[0]?.offsetTop).length);
  const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" ? cols : -cols;
  const to = rows[Math.max(0, Math.min(rows.length - 1, i + step))];
  if (to && to !== e.currentTarget) {
    to.focus();
    to.scrollIntoView({ block: "nearest" });
  }
  return true;
}

/** One plugin as a dense row. Focusable; Enter opens its page; Ctrl+Enter presses its pill. */
export function PluginRow({ p, ctl, onOpen }: { p: StorePlugin; ctl: PluginsCtl; onOpen: (id: string) => void }) {
  const name = p.manifest.name;
  const where = slotLabel(p.manifest);
  const reach = accessSummary(p.manifest);
  const status = ctl.status(p);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) pressPlugin(p, ctl, () => onOpen(p.id));
      else onOpen(p.id);
    } else if (moveInList(e)) e.preventDefault();
  };
  return (
    <div
      className={`la-prow${ctl.popoverFor(p) ? " la-card-pop" : ""}`}
      role="listitem"
      tabIndex={0}
      data-plugin-row
      data-plugin-id={p.id}
      data-status={status}
      data-weight="light"
      aria-label={`${name}. ${p.tagline}. Shows in ${where}. ${reach}.`}
      onClick={() => onOpen(p.id)}
      onKeyDown={onKey}
    >
      <PluginIcon icon={p.icon} size={34} />
      <div className="la-prow-text">
        <span className="la-prow-name">{name}</span>
        <span className="la-prow-tag">{p.tagline}</span>
        <span className="la-prow-facts" aria-hidden="true">
          <span className="la-prow-fact">
            <LayoutPanelTop size={11} strokeWidth={2.4} />
            <span className="la-prow-fact-text">{where}</span>
          </span>
          <span className="la-prow-fact la-prow-fact-reach">
            <ShieldCheck size={11} strokeWidth={2.4} />
            <span className="la-prow-fact-text">{reach}</span>
          </span>
        </span>
      </div>
      <PluginPill p={p} ctl={ctl} onDetails={() => onOpen(p.id)} onFix={() => onOpen(p.id)} />
    </div>
  );
}

/** One plugin as a card: where it lives, drawn in its own colour, then its name and the pill.
 *  The same keys as a row: arrows move, Enter opens its page, Ctrl+Enter presses the pill. */
export function PluginCard({ p, ctl, onOpen }: { p: StorePlugin; ctl: PluginsCtl; onOpen: (id: string) => void }) {
  const name = p.manifest.name;
  const where = slotLabel(p.manifest);
  const reach = accessSummary(p.manifest);
  const status = ctl.status(p);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) pressPlugin(p, ctl, () => onOpen(p.id));
      else onOpen(p.id);
    } else if (moveInList(e)) e.preventDefault();
  };
  return (
    <div
      className={`la-pcard${ctl.popoverFor(p) ? " la-card-pop" : ""}`}
      role="listitem"
      tabIndex={0}
      data-plugin-row
      data-plugin-id={p.id}
      data-status={status}
      data-weight="light"
      data-cat={p.category}
      aria-label={`${name}. ${p.tagline}. Shows in ${where}. ${reach}.`}
      onClick={() => onOpen(p.id)}
      onKeyDown={onKey}
    >
      <PluginThumb p={p} on={status === "on"} />
      {p.trust === "file" && <span className="la-badge la-badge-file">From a file</span>}
      {status === "on" && <span className="la-badge la-badge-on">On</span>}
      <div className="la-pcard-body">
        <PluginIcon icon={p.icon} size={34} />
        <div className="la-pcard-text">
          <span className="la-prow-name">{name}</span>
          <span className="la-prow-tag">{p.tagline}</span>
          <span className="la-prow-facts" aria-hidden="true">
            <span className="la-prow-fact">
              <LayoutPanelTop size={11} strokeWidth={2.4} />
              <span className="la-prow-fact-text">{where}</span>
            </span>
            <span className="la-prow-fact la-prow-fact-reach">
              <ShieldCheck size={11} strokeWidth={2.4} />
              <span className="la-prow-fact-text">{reach}</span>
            </span>
          </span>
        </div>
      </div>
      <div className="la-pcard-foot" onClick={(e) => e.stopPropagation()}>
        <PluginPill p={p} ctl={ctl} onDetails={() => onOpen(p.id)} onFix={() => onOpen(p.id)} />
      </div>
    </div>
  );
}

export function PluginCards({ plugins, ctl, label, onOpen }: { plugins: StorePlugin[]; ctl: PluginsCtl; label: string; onOpen: (id: string) => void }) {
  return (
    <div className="la-pcards" role="list" aria-label={label}>
      {plugins.map((p) => (
        <PluginCard key={p.id} p={p} ctl={ctl} onOpen={onOpen} />
      ))}
    </div>
  );
}

export function PluginList({ plugins, ctl, label, single, onOpen }: { plugins: StorePlugin[]; ctl: PluginsCtl; label: string; single?: boolean; onOpen: (id: string) => void }) {
  return (
    <div className="la-plist-wrap">
      <div className={`la-plist${single ? " la-plist-one" : ""}`} role="list" aria-label={label}>
        {plugins.map((p) => (
          <PluginRow key={p.id} p={p} ctl={ctl} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

export function Plugins({ ctl, searchRef, onOpen }: { ctl: PluginsCtl; searchRef: RefObject<HTMLInputElement | null>; onOpen: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const { catalog, plugins } = ctl;
  const browsing = !!query.trim() || !!category;
  const results = useMemo(() => filterPlugins(plugins, catalog, { query, category }), [plugins, catalog, query, category]);
  const shelf = useMemo(() => featuredPlugins(plugins), [plugins]);
  const onShelf = new Set(shelf.map((p) => p.id));
  const more = plugins.filter((p) => !onShelf.has(p.id) && p.trust !== "file");
  const yours = plugins.filter((p) => p.trust === "file");
  // Only categories that hold something get a chip.
  const cats = catalog.categories.filter((c) => plugins.some((p) => p.category === c.id));
  return (
    <div className="la-plugins" data-plugin-scope>
      <div className="la-searchbar">
        <input
          ref={searchRef}
          className="la-search"
          placeholder={`Search ${plugins.length} plugins, or where they show…`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && query && (e.stopPropagation(), setQuery(""))}
          aria-label="Search plugins"
        />
        <kbd className="la-search-kbd">/</kbd>
      </div>
      <div className="la-filters" role="toolbar" aria-label="Filter plugins">
        <button className={`la-filter${!category ? " active" : ""}`} data-weight="light" onClick={() => setCategory(null)} aria-pressed={!category}>
          All
        </button>
        {cats.map((c) => (
          <button key={c.id} className={`la-filter${category === c.id ? " active" : ""}`} data-weight="light" onClick={() => setCategory(category === c.id ? null : c.id)} aria-pressed={category === c.id}>
            {c.title}
          </button>
        ))}
      </div>
      {browsing ? (
        results.length ? (
          <Section title={query.trim() ? "Results" : (cats.find((c) => c.id === category)?.title ?? "Plugins")} count={results.length}>
            <PluginCards plugins={results} ctl={ctl} label="Results" onOpen={onOpen} />
          </Section>
        ) : (
          <div className="la-empty" role="status">
            No plugin matches that. Try where you want it, like "Top Bar" or "Dock", or what it shows, like "time".
          </div>
        )
      ) : (
        <>
          {shelf.length > 0 && (
            <Section title="Made by Campton" subtitle="Ready to add" count={shelf.length}>
              <PluginCards plugins={shelf} ctl={ctl} label="Made by Campton" onOpen={onOpen} />
            </Section>
          )}
          {more.length > 0 && (
            <Section title="More plugins" count={more.length}>
              <PluginCards plugins={more} ctl={ctl} label="More plugins" onOpen={onOpen} />
            </Section>
          )}
          {yours.length > 0 && (
            <Section title="Added from a file" subtitle="Lens hasn't read these" count={yours.length}>
              <PluginList plugins={yours} ctl={ctl} label="Added from a file" onOpen={onOpen} />
            </Section>
          )}
          <div className="la-fine la-plugins-foot">
            Each plugin reaches only what its page lists. Lens checks every time. Add turns it on, and the same switch turns it off.
          </div>
        </>
      )}
    </div>
  );
}
