// The History side panel.
import React, { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { historyClear, historyRemove, historySearch, type ArchivedTab, type HistoryEntry } from "./api";
import { hostOf, relTime } from "./model";
import { groupByDay } from "./nav";
import { Avatar } from "./Sidebar";

interface HistoryProps {
  live: boolean;
  now?: number;
  seed?: HistoryEntry[];
  /** Changes when the browser state changes, so the list stays current. */
  stamp?: unknown;
  archived: ArchivedTab[];
  onOpen(url: string, background: boolean): void;
  onUnarchive(id: string): void;
  onError(msg: string): void;
}

export function HistoryPanel(p: HistoryProps) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<HistoryEntry[]>(p.seed ?? []);
  const [confirm, setConfirm] = useState<"hour" | "all" | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!p.live) return;
    const t = window.setTimeout(() => historySearch(query, 200).then(setItems).catch((e) => p.onError(String(e))), query ? 120 : 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, p.live, p.stamp, tick]);

  const shown = p.live ? items : items.filter((h) => !query || `${h.title} ${h.url}`.toLowerCase().includes(query.toLowerCase()));
  const groups = groupByDay(shown, p.now);
  const clear = (what: "hour" | "all") => {
    if (confirm !== what) return setConfirm(what);
    setConfirm(null);
    const now = p.now ?? Date.now();
    void historyClear(what === "hour" ? now - 3600_000 : 0).then(() => setTick((n) => n + 1)).catch((e) => p.onError(String(e)));
  };

  return (
    <>
      <div className="lb-list-tools">
        <label className="lb-filter">
          <Search size={13} className="lb-dim" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search history" aria-label="Search history" />
          {query ? <button data-weight="medium" className="lb-icon-btn sm" aria-label="Clear search" onClick={() => setQuery("")}><X size={12} /></button> : null}
        </label>
        <div className="lb-list-actions">
          <button data-weight="light" className={`lb-chip${confirm === "hour" ? " is-warn" : ""}`} onClick={() => clear("hour")} onBlur={() => setConfirm(null)}>
            {confirm === "hour" ? "Really clear the last hour?" : "Clear last hour"}
          </button>
          <button data-weight="light" className={`lb-chip${confirm === "all" ? " is-warn" : ""}`} onClick={() => clear("all")} onBlur={() => setConfirm(null)}>
            {confirm === "all" ? "Really clear everything?" : "Clear all"}
          </button>
        </div>
      </div>
      <div className="lb-list" role="list" aria-label="History">
        {shown.length === 0 ? (
          <div className="lb-empty"><p className="lb-dim">{query ? `Nothing in your history matches “${query}”.` : "Pages you visit will be listed here."}</p></div>
        ) : null}
        {groups.map((g) => (
          <React.Fragment key={g.label}>
            <div className="lb-head"><span>{g.label}</span><span className="lb-mono lb-head-right">{g.items.length}</span></div>
            {g.items.map((h) => (
              <div key={h.url} className="lb-row lb-row-split" role="listitem">
                <button data-weight="light" className="lb-row-main" onClick={(e) => p.onOpen(h.url, e.ctrlKey || e.metaKey)} onAuxClick={(e) => e.button === 1 && p.onOpen(h.url, true)}>
                  <Avatar url={h.url} title={h.title} size={14} />
                  <span className="lb-tab-title">{h.title || h.url}</span>
                  <span className="lb-mono lb-dim">{g.label === "Today" ? relTime(h.lastVisitMs, p.now) : new Date(h.lastVisitMs).toTimeString().slice(0, 5)}</span>
                </button>
                <button data-weight="light"
                  className="lb-icon-btn sm lb-row-x"
                  aria-label={`Remove ${h.title || hostOf(h.url)} from history`}
                  onClick={() => {
                    setItems((list) => list.filter((x) => x.url !== h.url));
                    if (p.live) void historyRemove(h.url).catch((e) => p.onError(String(e)));
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </React.Fragment>
        ))}
        {p.archived.length ? <div className="lb-head"><span>Archived tabs</span><span className="lb-mono lb-head-right">{p.archived.length}</span></div> : null}
        {p.archived.map((a) => (
          <button data-weight="light" key={a.id} className="lb-row" onClick={() => p.onUnarchive(a.id)}>
            <Avatar url={a.url} title={a.title} size={14} />
            <span className="lb-tab-title">{a.title || a.url}</span>
            <span className="lb-mono lb-dim">{a.space}</span>
          </button>
        ))}
      </div>
    </>
  );
}
