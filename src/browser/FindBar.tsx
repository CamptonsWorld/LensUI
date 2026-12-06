// Lens Browser's find bar (docs/plans/find-and-share.md). The page paints every match with the CSS
// Custom Highlight API and the current one stronger (page_find.js + page_agent.js `find`); this is
// the bar: "3 of 12", refine as you type, Enter / F3 / Ctrl+G for the next match and Shift for the
// previous, Match case, and Esc to close, which clears the highlights, leaves the current match
// selected and gives the page back the keyboard. With nothing found and Lens Magic on, it offers
// "Ask about this page".
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CaseSensitive, ChevronDown, ChevronUp, Search, X } from "lucide-react";
import { LensLogo } from "./LensLogo";
import { glideIn } from "../ui/motion";
import { findClear, findInPage, focusPage, type FindResult } from "./api";
import { Key } from "./ApprovalCard";
import { quiet } from "./oops";
// @ts-ignore — classic script; attaches globalThis.LensPageFind
import "../../src-tauri/src/browser/page_find.js";

const PF = (globalThis as any).LensPageFind as { label: (index: number, total: number, capped: boolean) => string };

/** Typing waits this long before the page is searched again (Chrome refines about as fast). */
export const FIND_DEBOUNCE_MS = 90;

/** What the bar says about the matches: "3 of 12", "1000+ matches", "No matches". */
export function findLabel(info: FindResult | null): string {
  if (!info) return "";
  return PF.label((info.index ?? 0) - 1, info.total, !!info.capped);
}

export interface Finder {
  /** The query, or null while the bar is closed. */
  query: string | null;
  info: FindResult | null;
  matchCase: boolean;
  /** Opens the bar (with the last query, selected) or, when it's open, selects its text. */
  open(): void;
  /** Closes the bar, clears the highlights and gives the page the keyboard back. */
  close(): void;
  /** Closes the bar only (another tab came to the front; its page has no highlights of ours). */
  hide(): void;
  /** The next match (`back`: the previous one). Opens the bar with the last query when it's closed. */
  step(back: boolean): void;
  setQuery(q: string): void;
  toggleCase(): void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}

/** The find bar's state and its calls into the page. `seed`: parity scenes (no page to search). */
export function useFinder(o: { live: boolean; seed?: { text?: string; total?: number; index?: number }; onError: (e: unknown) => void }): Finder {
  const { live } = o;
  // The caller passes a fresh handler each render; keep the latest without re-running the search.
  const errRef = useRef(o.onError);
  errRef.current = o.onError;
  const onError = useCallback((e: unknown) => errRef.current(e), []);
  const [query, setQueryState] = useState<string | null>(o.seed?.text ?? null);
  const [info, setInfo] = useState<FindResult | null>(
    o.seed?.text !== undefined ? { found: (o.seed.total ?? 0) > 0, total: o.seed.total ?? 0, index: o.seed.index ?? ((o.seed.total ?? 0) > 0 ? 1 : 0) } : null,
  );
  const [matchCase, setMatchCase] = useState(false);
  const last = useRef(o.seed?.text ?? "");
  const inputRef = useRef<HTMLInputElement>(null);
  // Refines as you type, a beat after the last key; a newer search wins over an older answer.
  const seq = useRef(0);
  const refine = useCallback(
    (q: string, mc: boolean) => {
      if (!live) return;
      const n = ++seq.current;
      void findInPage(q, { matchCase: mc }).then((r) => { if (n === seq.current) setInfo(q.trim() ? r : null); }).catch(onError);
    },
    [live, onError],
  );
  useEffect(() => {
    if (query === null) return;
    const t = window.setTimeout(() => refine(query, matchCase), FIND_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [query, matchCase, refine]);

  const setQuery = useCallback((q: string) => { last.current = q; setQueryState(q); }, []);
  const selectInput = () => window.setTimeout(() => inputRef.current?.select(), 0);
  const open = useCallback(() => {
    setQueryState((q) => q ?? last.current);
    selectInput();
  }, []);
  const close = useCallback(() => {
    seq.current++;
    setQueryState(null);
    setInfo(null);
    if (live) void findClear().then(() => focusPage()).catch(quiet);
  }, [live]);
  const hide = useCallback(() => {
    seq.current++;
    setQueryState(null);
    setInfo(null);
  }, []);
  const step = useCallback(
    (back: boolean) => {
      const q = query ?? last.current;
      if (!q.trim()) return open();
      if (query === null) setQueryState(q);
      if (!live) return;
      const n = ++seq.current;
      void findInPage(q, { back, step: true, matchCase }).then((r) => { if (n === seq.current) setInfo(r); }).catch(onError);
    },
    [query, live, matchCase, onError, open],
  );
  const toggleCase = useCallback(() => setMatchCase((m) => !m), []);
  return useMemo(() => ({ query, info, matchCase, open, close, hide, step, setQuery, toggleCase, inputRef }), [query, info, matchCase, open, close, hide, step, setQuery, toggleCase]);
}

/** The bar under the toolbar. Its keys: Enter, Shift+Enter, Esc (F3 and Ctrl+G come from the frame and the page). */
export function FindBar({ finder, aiOn, onAsk }: { finder: Finder; aiOn: boolean; onAsk: (query: string) => void }) {
  const { query, info, matchCase } = finder;
  const ref = useRef<HTMLDivElement>(null);
  const shown = query !== null;
  useLayoutEffect(() => {
    if (shown) glideIn(ref.current, { y: -4, opacity: 0 }, { duration: "pop" });
  }, [shown]);
  if (query === null) return null;
  const none = !!query.trim() && !!info && info.total === 0;
  const has = !!query.trim() && !!info && info.total > 0;
  return (
    <div className="lb-find" ref={ref} role="search">
      <Search size={14} className="lb-dim" />
      <input
        ref={finder.inputRef}
        autoFocus
        value={query}
        placeholder="Find on page"
        aria-label="Find on page"
        spellCheck={false}
        onChange={(e) => finder.setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") {
            e.preventDefault();
            if (none && aiOn) onAsk(query);
            else finder.step(e.shiftKey);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            finder.close();
          }
        }}
      />
      <span className={`lb-find-count lb-mono${none ? " is-none" : ""}`} aria-live="polite" aria-atomic="true">
        {query.trim() && info ? findLabel(info) : ""}
      </span>
      {none && aiOn ? (
        <button data-weight="light" className="lb-chip" onClick={() => onAsk(query)}>
          <LensLogo size={12} /> Ask about this page <Key k="⏎" />
        </button>
      ) : null}
      <button
        data-weight="medium"
        className={`lb-icon-btn sm lb-find-case${matchCase ? " is-on" : ""}`}
        aria-label="Match case"
        aria-pressed={matchCase}
       
        onClick={finder.toggleCase}
      >
        <CaseSensitive size={14} />
      </button>
      <span className="lb-find-sep" aria-hidden />
      <button data-weight="medium" className="lb-icon-btn sm" aria-label="Previous match" disabled={!has} onClick={() => finder.step(true)}><ChevronUp size={13} /></button>
      <button data-weight="medium" className="lb-icon-btn sm" aria-label="Next match" disabled={!has} onClick={() => finder.step(false)}><ChevronDown size={13} /></button>
      <button data-weight="medium" className="lb-icon-btn sm" aria-label="Close find" onClick={finder.close}><X size={12} /></button>
    </div>
  );
}
