import React, { useMemo, useRef, useState } from "react";
import { Clock, Disc, ListMusic, Music2, Search, UserRound, X } from "lucide-react";
import { forgetSearches, idleSuggestions, loadRecent, rememberSearch, suggest, type SuggestSource, type Suggestion } from "./searchSuggest";
import { pointerMoved } from "../ui/pointerMoved";

/**
 * The left pane's search with suggestions (ORION, 2026-12-09): songs, artists, albums and
 * playlists from this PC as you type, recent searches and recently played before you type.
 * Up and Down move, Enter opens the highlighted one (or keeps the typed search), Escape closes.
 * Offline: it only reads what Lens already keeps on this PC.
 */
export const SearchBox: React.FC<{
  query: string; onQuery: (q: string) => void; source: SuggestSource;
  onArtist: (name: string) => void; onAlbum: (album: string, artist: string) => void; onPlaylist: (id: string) => void;
}> = ({ query, onQuery, source, onArtist, onAlbum, onPlaylist }) => {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const [recent, setRecent] = useState<string[]>(loadRecent);
  const input = useRef<HTMLInputElement>(null);
  const items = useMemo(() => (query.trim() ? suggest(query, source) : idleSuggestions(recent, source.songs)), [query, source, recent]);
  const show = open && items.length > 0;

  const pick = (s: Suggestion) => {
    setOpen(false);
    setHi(-1);
    if (s.kind === "recent") return onQuery(s.label);
    setRecent((r) => rememberSearch(r, query.trim() || s.label));
    if (s.kind === "artist") return (onQuery(""), onArtist(s.label));
    if (s.kind === "album") return (onQuery(""), onAlbum(s.label, s.artist));
    if (s.kind === "playlist") return (onQuery(""), onPlaylist(s.id.slice("playlist:".length)));
    onQuery(s.label); // a song: Recent shows just it, with its menu
  };

  const icon = (s: Suggestion) =>
    s.art ? <img className={`lm-sug-art${s.kind === "artist" ? " is-round" : ""}`} src={s.art} alt="" />
      : <span className={`lm-sug-art is-icon${s.kind === "artist" ? " is-round" : ""}`} aria-hidden>
          {s.kind === "recent" ? <Clock size={14} /> : s.kind === "artist" ? <UserRound size={14} /> : s.kind === "album" ? <Disc size={14} /> : s.kind === "playlist" ? <ListMusic size={14} /> : <Music2 size={14} />}
        </span>;

  return (
    <div className="lm-sug-wrap" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false); }}>
      <label className="lm-search">
        <Search size={14} aria-hidden />
        <input ref={input} className="lens-pill-input is-small" type="search" placeholder="Search" aria-label="Search your songs"
          role="combobox" aria-expanded={show} aria-controls="lm-sug-list" aria-autocomplete="list"
          aria-activedescendant={show && hi >= 0 ? `lm-sug-${hi}` : undefined}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => (onQuery(e.target.value), setOpen(true), setHi(-1))}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") (e.preventDefault(), setOpen(true), setHi((h) => Math.min(items.length - 1, h + 1)));
            else if (e.key === "ArrowUp") (e.preventDefault(), setHi((h) => Math.max(-1, h - 1)));
            else if (e.key === "Enter") {
              if (show && hi >= 0) (e.preventDefault(), pick(items[hi]));
              else (setRecent((r) => rememberSearch(r, query)), setOpen(false));
            } else if (e.key === "Escape") {
              if (show) (e.preventDefault(), e.stopPropagation(), setOpen(false));
            }
          }} />
      </label>
      {show && (
        <div className="lm-sug" id="lm-sug-list" role="listbox" aria-label={query.trim() ? "Suggestions" : "Recent"}>
          {!query.trim() && recent.length > 0 && (
            <div className="lm-sug-head" role="presentation">
              <span>Recent searches</span>
              <button type="button" data-weight="light" className="lm-sug-clear" aria-label="Clear recent searches" data-tip="Clear"
                onMouseDown={(e) => e.preventDefault()} onClick={() => (setRecent(forgetSearches()), input.current?.focus())}><X size={12} /></button>
            </div>
          )}
          {items.map((s, i) => (
            <React.Fragment key={s.id}>
              {!query.trim() && s.kind === "song" && (i === 0 || items[i - 1].kind !== "song") && <div className="lm-sug-head" role="presentation"><span>Played lately</span></div>}
              <div id={`lm-sug-${i}`} role="option" data-weight="light" aria-selected={i === hi} className={`lm-sug-item${i === hi ? " is-hi" : ""}`}
                onMouseDown={(e) => e.preventDefault()} onMouseMove={(e) => pointerMoved(e) && setHi(i)} onClick={() => pick(s)}>
                {icon(s)}
                <span className="lm-sug-text"><span className="lm-sug-label">{s.label}</span><span className="lm-sug-sub">{s.sub}</span></span>
              </div>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
};
