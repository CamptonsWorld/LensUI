// The search box's brain and its list, shared by the address bar and the new-tab search.
// `useOmnibox` owns inline completion, the history and engine lookups, the highlighted row and
// the keys; `SuggestList` draws the rows (the answer card first); `SearchBox` is the two put
// together for any page that wants a search box (the new-tab page drops it in).
// The ranking and the answers are pure (nav.ts `suggestions`, ./omni); docs/plans/search-box.md.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Calculator, Clock, Copy, Globe, History as HistoryIcon, MapPin, PanelRight, Ruler, Search, Sparkles, Star, X } from "lucide-react";
import { glideIn } from "../ui/motion";
import { historyRemove, historySearch, searchSuggest, type Bookmark, type HistoryEntry, type Tab } from "./api";
import { Key } from "./ApprovalCard";
import { defaultRow, suggestions, type Suggestion } from "./nav";
import { classifyAddress } from "./model";
import { frecency, inlineComplete, type InlineCandidate } from "./omni/rank";
import { oops, quiet } from "./oops";
import { Avatar } from "./Sidebar";
import { openAddressMenu, pasteAndGoKey } from "./addressMenu";

type IconT = React.ComponentType<{ size?: number; className?: string }>;
const ROW_ICON: Record<Suggestion["kind"], IconT> = {
  tab: PanelRight, bookmark: Star, history: HistoryIcon, url: Globe, search: Search, ask: Sparkles, answer: Calculator, site: Globe, engine: Search,
};
const ANSWER_ICON: Record<string, IconT> = { calc: Calculator, unit: Ruler, time: Clock, place: MapPin };

/** The key hint a highlighted row shows. */
const enterHint = (r: Suggestion) =>
  r.kind === "tab" ? "Switch ⏎" : r.kind === "ask" ? "Ask ⏎" : r.kind === "search" || r.kind === "engine" ? "Search ⏎" : r.kind === "answer" ? (r.answer?.copy ? "Copy ⏎" : "Map ⏎") : "Go ⏎";

export interface OmniOptions {
  /** The open page's address: while the box still shows it, the drop-down lists places. */
  current?: string;
  /** History, bookmarks and open tabs as rows (Settings › Search › Suggestions; on when missing). */
  known?: boolean;
  /** What the person typed (the completed tail is extra, kept here). */
  text: string;
  setText(t: string): void;
  /** The list shows (the box is being edited and has something worth suggesting for). */
  open: boolean;
  tabs: Tab[];
  bookmarks: Bookmark[];
  activeTab?: string | null;
  /** "ask …" goes to Lens. */
  ask: boolean;
  /** Real core calls (false in parity scenes, which pass seeds instead). */
  live: boolean;
  /** The person turned on suggestions from their search engine. */
  engineOn: boolean;
  now?: number;
  /** Parity seeds. */
  seedHistory?: HistoryEntry[];
  seedEngine?: string[];
  seedSel?: number;
  /** Parity: show the inline completion for the seeded text. */
  seedInline?: boolean;
  /** Enter or a click on a row (an answer's Copy is handled here). */
  onPick(r: Suggestion, newTab: boolean): void;
  /** Enter with no rows. */
  onGo(text: string, newTab: boolean): void;
  onEscape(): void;
  /** Something was copied (for a toast). */
  onCopied?(text: string): void;
  /** The input element, when the caller keeps its own ref. */
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export interface Omnibox {
  rows: Suggestion[];
  sel: number;
  setSel(i: number): void;
  active: Suggestion | undefined;
  /** What the box shows: the typed text plus the completed tail. */
  value: string;
  /** Spread on the <input>. */
  inputProps: React.InputHTMLAttributes<HTMLInputElement> & { ref: React.RefObject<HTMLInputElement | null> };
  /** Click or Enter on a row. */
  choose(r: Suggestion, newTab?: boolean): void;
  /** Forget a history row. */
  remove(r: Suggestion): void;
}

/** Inline candidates: history by frecency, bookmarks and open tabs lifted above it. */
function candidates(history: HistoryEntry[], bookmarks: Bookmark[], tabs: Tab[], now: number): InlineCandidate[] {
  const out: InlineCandidate[] = history.map((h) => ({ url: h.url, weight: frecency(h.visits, h.lastVisitMs, now) }));
  for (const b of bookmarks) out.push({ url: b.url, weight: 400 });
  for (const t of tabs) if (t.url && !t.archivedMs) out.push({ url: t.url, weight: 300 });
  return out;
}

/** How many most-visited pages the box keeps on hand for instant rows and completion. */
const POOL_SIZE = 200;

/** The lookup's rows first, then pool pages that match what's typed (by host or title), no repeats. */
export function mergeHistory(found: HistoryEntry[], pool: HistoryEntry[], text: string): HistoryEntry[] {
  const q = text.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "");
  if (!q) return found;
  const seen = new Set(found.map((h) => h.url));
  const out = [...found];
  for (const h of pool) {
    if (out.length >= 12) break;
    if (seen.has(h.url)) continue;
    const u = h.url.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "");
    if (u.startsWith(q) || (h.title ?? "").toLowerCase().includes(q)) {
      seen.add(h.url);
      out.push(h);
    }
  }
  return out;
}

export function useOmnibox(o: OmniOptions): Omnibox {
  // Settings › Search › Suggestions off: no history, tabs or bookmarks rows (answers still show).
  const known = o.known !== false;
  const ownRef = useRef<HTMLInputElement>(null);
  const ref = o.inputRef ?? ownRef;
  const [history, setHistory] = useState<HistoryEntry[]>(o.seedHistory ?? []);
  const [engine, setEngine] = useState<{ q: string; list: string[] }>({ q: o.text, list: o.seedEngine ?? [] });
  const [removed, setRemoved] = useState<string[]>([]);
  const now = o.now ?? Date.now();
  // The completed tail, valid only while the typed text is still `for`.
  const [tail, setTail] = useState<{ for: string; tail: string }>(() => {
    if (!o.seedInline) return { for: "", tail: "" };
    const c = inlineComplete(o.text, candidates(o.seedHistory ?? [], o.bookmarks, o.tabs, now));
    return { for: o.text, tail: c ? c.slice(o.text.length) : "" };
  });
  const shownTail = tail.for === o.text ? tail.tail : "";
  const value = o.text + shownTail;

  // A local pool of your most-visited pages, read once when the box opens, so rows and the
  // inline completion answer on the first keystroke without a round trip (2026-12-05, Campton:
  // "quicken the assumed search").
  const [pool, setPool] = useState<HistoryEntry[]>([]);
  useEffect(() => {
    if (!o.live || !o.open) return;
    let on = true;
    // No pool just means the first rows wait for the lookup below.
    historySearch("", POOL_SIZE).then((h) => { if (on) setPool(h); }).catch(quiet);
    return () => { on = false; };
  }, [o.open, o.live]);

  // History matching what's typed. Only the answer for the text still in the box is kept: a slow
  // reply for an earlier keystroke never replaces newer rows.
  const asked = useRef("");
  useEffect(() => {
    if (!o.live || !o.open) return;
    const q = o.text;
    asked.current = q;
    // A missed lookup just means fewer rows; the next keystroke asks again.
    const t = window.setTimeout(() => historySearch(q, 8).then((h) => { if (asked.current === q) setHistory(h); }).catch(quiet), 30);
    return () => window.clearTimeout(t);
  }, [o.text, o.open, o.live]);
  // The rows' history: the lookup for this text, with pool pages that match filling in until it lands.
  const known_ = known;
  const merged = mergeHistory(history, pool, o.text);

  const engineAsked = useRef("");
  // The engine's suggestions: only when turned on, never for an address.
  useEffect(() => {
    const q = o.text.trim();
    if (!o.live || !o.open || !o.engineOn || q.length < 2 || classifyAddress(q)?.kind !== "search") return;
    // No suggestions this keystroke is fine; the box works without them.
    engineAsked.current = q;
    // The first letters ask at once; after that, a short pause. A reply for older text is dropped.
    const t = window.setTimeout(() => searchSuggest(q).then((list) => { if (engineAsked.current === q) setEngine({ q, list }); }).catch(quiet), q.length <= 2 ? 0 : 90);
    return () => window.clearTimeout(t);
  }, [o.text, o.open, o.live, o.engineOn]);

  const typed = o.text.trim().toLowerCase();
  // Keep the last answer while the next one is on its way, if it still fits what's typed.
  const engineRows = o.engineOn && typed.startsWith(engine.q.trim().toLowerCase()) ? engine.list : [];
  // Just opened, nothing typed (or still this page's address): the drop-down lists places at once.
  const zero = !o.text.trim() || (!!o.current && o.text.trim() === o.current);
  const rows: Suggestion[] = o.open
    ? suggestions(value, {
        zero,
        tabs: known ? o.tabs : [],
        bookmarks: known ? o.bookmarks : [],
        history: known_ ? merged.filter((h) => !removed.includes(h.url)) : [],
        activeTab: o.activeTab,
        ask: o.ask,
        engine: engineRows,
        typed: shownTail ? o.text : undefined,
        now,
      })
    : [];
  const [sel, setSelIndex] = useState(o.seedSel ?? 0);
  // The row picked with the arrow keys, by key: rows arriving late can't move the highlight
  // onto something else, so Enter does what the box showed.
  const picked = useRef<string | null>(null);
  const setSel = (i: number) => { picked.current = rows[i]?.key ?? null; setSelIndex(i); };
  const first = useRef(true);
  useEffect(() => {
    // Parity keeps its seeded highlight on the first draw.
    if (first.current && o.seedSel !== undefined) { first.current = false; return; }
    first.current = false;
    picked.current = null;
    // Nothing is highlighted in the drop-down until you move to a row, so Enter keeps its meaning.
    setSelIndex(zero ? -1 : defaultRow(rows));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, zero, rows.length > 0, rows[0]?.kind]);
  const pickedAt = picked.current ? rows.findIndex((r) => r.key === picked.current) : -1;
  const at = pickedAt >= 0 ? pickedAt : Math.min(sel, rows.length - 1);
  const active = rows[at];

  // A completion that only became possible when the lookup landed: offer it now, unless the last
  // edit was a delete (which never completes).
  const deletingRef = useRef(false);
  useEffect(() => {
    if (!o.open || deletingRef.current || zero || !o.text.trim()) return;
    if (tail.for === o.text && tail.tail) return;
    const c = inlineComplete(o.text, candidates(mergeHistory(history, pool, o.text), o.bookmarks, o.tabs, now));
    if (c && c.length > o.text.length) setTail({ for: o.text, tail: c.slice(o.text.length) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, pool]);

  // Keep the completed tail selected, so the next letter replaces it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && shownTail && document.activeElement === el) el.setSelectionRange(o.text.length, value.length);
  }, [o.text, shownTail, value.length, ref]);

  const accept = () => {
    if (!shownTail) return false;
    o.setText(value);
    setTail({ for: "", tail: "" });
    return true;
  };

  const choose = (r: Suggestion, newTab = false) => {
    if (r.kind === "answer" && r.answer) {
      if (r.answer.copy) {
        const text = r.answer.copy;
        void navigator.clipboard.writeText(text).then(() => o.onCopied?.(text)).catch(oops("copy that"));
        return;
      }
      if (r.answer.map) return o.onPick({ ...r, kind: "url", value: r.answer.map }, newTab);
    }
    o.onPick(r, newTab);
  };

  const remove = (r: Suggestion) => {
    if (!r.removable || !r.url) return;
    const url = r.url;
    setRemoved((xs) => [...xs, url]);
    if (o.live) void historyRemove(url).catch(oops("remove that page from history"));
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const n = rows.length;
    // Typing in Japanese, Chinese or Korean: Enter, arrows and Tab belong to the input method.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter") {
      e.preventDefault();
      const newTab = e.altKey || e.ctrlKey || e.metaKey;
      if (active) choose(active, newTab);
      else if (value.trim()) o.onGo(value, newTab);
      return;
    }
    if (e.key === "ArrowDown" && n) { e.preventDefault(); setSel((at + 1) % n); return; }
    if (e.key === "ArrowUp" && n) { e.preventDefault(); setSel((at - 1 + n) % n); return; }
    if (e.key === "Tab" && !e.shiftKey) {
      // Tab takes the completion; then the highlighted row's address.
      if (accept()) { e.preventDefault(); return; }
      if (active?.url && active.kind !== "answer" && sel !== defaultRow(rows)) { e.preventDefault(); o.setText(active.url); }
      return;
    }
    if ((e.key === "ArrowRight" || e.key === "End") && shownTail) { accept(); return; }
    if (e.key === "Delete" && active?.removable) {
      const el = e.currentTarget;
      // Shift+Delete always; Delete when there's nothing after the cursor to delete.
      if (e.shiftKey || (el.selectionStart === el.value.length && el.selectionEnd === el.value.length)) {
        e.preventDefault();
        remove(active);
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      if (shownTail) setTail({ for: "", tail: "" });
      else o.onEscape();
    }
  };

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    const ev = e.nativeEvent as InputEvent;
    // Deleting or composing (IME) never completes; Chrome does the same.
    // Typing over a selection (the first letter after Ctrl+L) still completes; only deletes, undo
    // and composing don't.
    const kind = ev.inputType ?? "";
    const deleting = kind.startsWith("delete") || kind.startsWith("history") || !!ev.isComposing || (!kind && next.length <= o.text.length) || (kind.startsWith("insert") && kind !== "insertText" && kind !== "insertReplacementText");
    deletingRef.current = deleting;
    const c = deleting ? "" : inlineComplete(next, candidates(mergeHistory(history, pool, next), o.bookmarks, o.tabs, now));
    setTail({ for: next, tail: c && c.length > next.length ? c.slice(next.length) : "" });
    o.setText(next);
  };

  return {
    rows,
    sel: at,
    setSel,
    active,
    value,
    choose,
    remove,
    inputProps: {
      ref,
      value,
      onChange,
      onKeyDown,
      role: "combobox",
      "aria-expanded": rows.length > 0,
      "aria-autocomplete": "both",
      autoComplete: "off",
      spellCheck: false,
    },
  };
}

/** Glides the list in when it opens. */
function useGlide<T extends HTMLElement>(on: boolean) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    if (on) glideIn(ref.current, { y: -4, opacity: 0 }, { duration: "pop" });
  }, [on]);
  return ref;
}

/** The rows under a search box: the answer card first, then places and searches. */
export function SuggestList({ omni, id, className = "" }: { omni: Omnibox; id: string; className?: string }) {
  const listRef = useGlide<HTMLUListElement>(omni.rows.length > 0);
  if (!omni.rows.length) return null;
  return (
    <ul className={`lb-suggest ${className}`.trim()} role="listbox" id={id} aria-label="Suggestions" ref={listRef}>
      {omni.rows.map((r, i) => {
        const on = r === omni.active;
        const common = {
          id: `${id}-${i}`,
          role: "option" as const,
          "aria-selected": on,
          // Only a moving pointer picks a row: a list that opens under a resting pointer never
          // changes what Enter does.
          onMouseMove: () => { if (!on) omni.setSel(i); },
          onMouseDown: (e: React.MouseEvent) => { e.preventDefault(); omni.choose(r, e.ctrlKey || e.metaKey); },
        };
        if (r.kind === "answer" && r.answer) {
          const a = r.answer;
          const Icon = ANSWER_ICON[a.kind] ?? Calculator;
          return (
            <li data-weight="light" key={r.key} {...common} className={`lb-answer${on ? " is-on" : ""}`} aria-label={`${a.question ?? ""} ${a.title}. ${a.detail}`.trim()}>
              <span className="lb-answer-icon"><Icon size={16} /></span>
              <span className="lb-answer-body">
                {a.question ? <span className="lb-answer-q lb-mono">{a.question}</span> : null}
                <span className="lb-answer-title">{a.title}</span>
                {a.detail ? <span className="lb-answer-detail">{a.detail}</span> : null}
              </span>
              <span className="lb-answer-actions">
                {a.copy ? (
                  <button type="button" data-weight="light" tabIndex={-1} className="lb-chip" onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); omni.choose({ ...r, answer: { ...a, map: undefined } }); }}>
                    <Copy size={12} /> Copy
                  </button>
                ) : null}
                {a.map ? (
                  <button type="button" data-weight="light" tabIndex={-1} className="lb-chip" onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); omni.choose({ ...r, answer: { ...a, copy: undefined } }, e.ctrlKey || e.metaKey); }}>
                    <MapPin size={12} /> Open map
                  </button>
                ) : null}
              </span>
            </li>
          );
        }
        const Icon = ROW_ICON[r.kind];
        return (
          <li data-weight="light" key={r.key} {...common} className={on ? "is-on" : undefined}>
            {r.url && r.kind !== "url" ? <Avatar url={r.url} title={r.title} size={14} /> : <Icon size={14} className="lb-dim" />}
            <span className="lb-tab-title">{r.title}</span>
            <span className="lb-mono lb-dim">{r.detail}</span>
            {r.removable && on ? (
              <button type="button" data-weight="light" tabIndex={-1} className="lb-icon-btn sm lb-suggest-x" aria-label={`Remove ${r.title} from history`} onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); omni.remove(r); }}>
                <X size={12} />
              </button>
            ) : null}
            {on ? <Key k={enterHint(r)} /> : null}
          </li>
        );
      })}
    </ul>
  );
}

export interface SearchBoxProps {
  tabs: Tab[];
  bookmarks: Bookmark[];
  activeTab?: string | null;
  ask: boolean;
  live: boolean;
  engineOn: boolean;
  /** Settings › "Suggestions as you type": off hides history, tabs and bookmarks. */
  known?: boolean;
  now?: number;
  /** Enter on what was typed, or on an address or search row. */
  onGo(input: string, newTab: boolean): void;
  /** A tab row: switch to it. */
  onSwitch(tabId: string): void;
  onCopied?(text: string): void;
  placeholder?: string;
  /** The form's class (the new-tab page styles its own box). */
  className?: string;
  autoFocus?: boolean;
  /** The suggestion list's id (two boxes on screen at once need their own). */
  listId?: string;
  /** The suggestion list's class. */
  listClass?: string;
  /** Parity seeds. */
  seed?: { text?: string; history?: HistoryEntry[]; engine?: string[]; sel?: number; inline?: boolean };
}

/**
 * A search box with the address bar's brain: instant answers, inline completion, history,
 * bookmarks, open tabs and well-known sites, typo tolerant. Drop it into any Lens page.
 */
export function SearchBox(p: SearchBoxProps) {
  const [text, setText] = useState(p.seed?.text ?? "");
  const [focused, setFocused] = useState(!!p.seed?.text);
  const omni = useOmnibox({
    text,
    setText,
    open: focused,
    tabs: p.tabs,
    bookmarks: p.bookmarks,
    activeTab: p.activeTab,
    known: p.known,
    ask: p.ask,
    live: p.live,
    engineOn: p.engineOn,
    now: p.now,
    seedHistory: p.seed?.history,
    seedEngine: p.seed?.engine,
    seedSel: p.seed?.sel,
    seedInline: p.seed?.inline,
    onPick: (r, newTab) => {
      if (r.kind === "tab") p.onSwitch(r.value);
      else p.onGo(r.value, newTab);
      setText("");
    },
    onGo: (t, newTab) => { p.onGo(t, newTab); setText(""); },
    onEscape: () => setText(""),
    onCopied: p.onCopied,
  });
  const listId = p.listId ?? "lb-start-suggest";
  return (
    <div className="lb-searchbox">
      <form className={p.className} onSubmit={(e) => e.preventDefault()} role="search">
        <Search size={15} className="lb-dim" />
        <input
          {...omni.inputProps}
          name="q"
          placeholder={p.placeholder ?? "Search or enter an address"}
          aria-label={p.placeholder ?? "Search or enter an address"}
          aria-controls={listId}
          aria-activedescendant={omni.active ? `${listId}-${omni.rows.indexOf(omni.active)}` : undefined}
          onKeyDown={(e) => { if (!pasteAndGoKey(e, (t) => { p.onGo(t, false); setText(""); })) omni.inputProps.onKeyDown?.(e); }}
          onContextMenu={(e) => openAddressMenu(e, { go: (t) => { p.onGo(t, false); setText(""); } })}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 120)}
          autoFocus={p.autoFocus}
        />
        <Key k="⏎" />
      </form>
      <SuggestList omni={omni} id={listId} className={p.listClass ?? "lb-suggest-start"} />
    </div>
  );
}
