// Lens's own pages inside the content area: the new-tab page, the page shown when a site fails
// to load, and the reader view. All are frame UI (the tab's webview is hidden while they show).
import React, { Suspense, useLayoutEffect, useMemo, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { WIDGETS_CHANGED, type WidgetStore } from "../widgets/api";
import { quiet } from "./oops";
import { AudioLines, CloudOff, Download, Eye, History as HistoryIcon, Minus, Plus, RotateCw, Search, ShieldAlert, Sparkles, TriangleAlert, Undo2, X } from "lucide-react";
import { glideIn } from "../ui/motion";
import type { Bookmark, HistoryEntry, ReaderPrefs, Tab } from "./api";
import { READER_SIZE, clampReader, parseReadable, readerWorthIt, readingLabel, stepSize, type Inline } from "./reader";
import { Key } from "./ApprovalCard";
import { hostOf, relTime } from "./model";
import { errorInfo, mostUsed } from "./nav";
import { NewTabSearch } from "./NewTabSearch";
import "./newTab.css";
import { Avatar, SiteIcon } from "./Sidebar";
import { LensLogo } from "./LensLogo";
import { backdropCss } from "./themes";
import { pictureCss, usePicture } from "./newTabPicture";
import { newTabOf, weatherMood, type NewTabPrefs, type SectionId } from "./newTabPrefs";
import { ClockWidget, NoteWidget, useTabWeather, type TabWeather } from "./NewTabWidgets";
import { SpaceField } from "./SpaceField";

interface StartProps {
  history: HistoryEntry[];
  bookmarks: Bookmark[];
  closed: { tab: Tab; closedMs: number }[];
  ask: boolean;
  now?: number;
  onGo(input: string): void;
  onAsk(prompt: string): void;
  onReopen(): void;
  onImport(): void;
  onHistory(): void;
  /** The backdrop id from Appearance (src/browser/themes.ts). */
  backdrop?: string;
  /** Show the Dashboard's widgets on this page (the same list, kept in step both ways). */
  widgets?: boolean;
  /** Sites hidden from "Most used" (Appearance.newtabHidden), and the ways to change that. */
  hidden?: string[];
  onHide?(key: string): void;
  onUnhideAll?(): void;
  /** The search box (SearchBox.tsx, the address bar's brain). Without it, a plain box. */
  searchBox?: React.ReactNode;
  /** Sections, order and looks (Appearance.newtab, newTabPrefs.ts). Missing = the usual page. */
  prefs?: NewTabPrefs;
  /** A fixed note for screenshots and tests. */
  noteSeed?: string;
  /** Parity: the weather the clock shows. */
  weatherSeed?: TabWeather | null;
  /** The Customise key and its sheet (NewTabLook.tsx), pinned to the bottom right. */
  customise?: React.ReactNode;
}

// The Dashboard's Widgets lane, loaded only when a new-tab page shows it.
const WidgetsLaneLazy = React.lazy(() => import("../widgets/WidgetsLane").then((m) => ({ default: m.WidgetsLane })));

/** Changes from the Dashboard, the desktop widgets or another tab land here too. */
const listenWidgets = (cb: (s: WidgetStore) => void) => {
  const un = listen<WidgetStore>(WIDGETS_CHANGED, (e) => cb(e.payload));
  // Unlisten can fail only once the page is already gone; nothing to tell anyone.
  return () => void un.then((f) => f()).catch(quiet);
};

/** The Lens orb with the wordmark: the brand mark on Lens Browser's own pages. The first word is
 *  set heavy in full ink, the rest a step quieter, like the brand kit's "Lens" lockup. */
export function LensBrand({ title = "Lens Browser", size = 104, wordmark = false }: { title?: string; size?: number; wordmark?: boolean }) {
  const [lead, ...rest] = title.split(" ");
  return (
    <div className="lb-mark">
      <LensLogo size={size} className="lb-mark-logo" />
      {/* The orb says Lens on its own (2026-12-05, Campton: remove the "Lens Browser" text); the
          heading stays for screen readers. */}
      {wordmark ? (
        <h1 className="lb-wordmark" aria-label={title}>
          <span className="lb-wordmark-lead">{lead}</span>
          {rest.length ? <span className="lb-wordmark-rest"> {rest.join(" ")}</span> : null}
        </h1>
      ) : (
        <h1 className="lb-sr">{title}</h1>
      )}
    </div>
  );
}

/** The new-tab page, one calm dashboard: the mark, the search, a clock and a note, the sites you use
 *  most (visits and bookmarks in one row), a quiet way back to what you just closed, and the
 *  Dashboard's widgets. Every section can be hidden or moved (Appearance.newtab). */
export function StartPage(p: StartProps) {
  const n = p.prefs ?? newTabOf({ newtabWidgets: p.widgets });
  // One weather read for the page: its sky and the clock share it.
  const weather = useTabWeather(n.weatherLook || (n.clockWeather && n.order.includes("clock")), p.weatherSeed);
  const now = new Date(p.now ?? Date.now());
  const mood = n.weatherLook && weather ? weatherMood(weather.code, now.getHours()) : undefined;
  const sites = mostUsed(p.history, p.bookmarks, p.hidden ?? [], n.tiles);
  const hiddenCount = p.hidden?.length ?? 0;
  const closed = [...p.closed].reverse().slice(0, 3);
  const empty = sites.length === 0;
  const showHidden = hiddenCount > 0 && p.onUnhideAll ? (
    <button data-weight="light" className="lb-chip" onClick={p.onUnhideAll}><Eye size={12} /> Show {hiddenCount} hidden</button>
  ) : null;
  const order = p.widgets === false ? n.order.filter((x) => x !== "widgets") : n.order;
  const part = (id: SectionId): React.ReactNode => {
    switch (id) {
      case "mark":
        return <LensBrand size={160} />;
      case "search":
        return p.searchBox ?? <NewTabSearch onGo={p.onGo} />;
      case "clock":
        return <ClockWidget prefs={n} now={p.now} weather={n.clockWeather ? weather : null} />;
      case "note":
        return <NoteWidget prefs={n} seed={p.noteSeed} />;
      case "used":
        return empty ? (
          <div className="lb-newtab-empty">
            <p>Your most used sites will gather here as you browse.</p>
            <div className="lb-newtab-empty-actions">
              <button data-weight="medium" className="lb-btn lb-btn-sm" onClick={p.onImport}><Download size={13} /> Bring bookmarks over</button>
              {showHidden}
            </div>
          </div>
        ) : (
          <section aria-label="Most used" className={`lb-newtab-used is-${n.tileSize}`}>
            <div className="lb-head">
              <span>Most used</span>
              <span className="lb-head-right lb-newtab-head-tools">
                {showHidden}
                <button data-weight="light" className="lb-chip" onClick={p.onHistory}><HistoryIcon size={12} /> History</button>
              </span>
            </div>
            <ul className="lb-tiles" role="list">
              {sites.map((s) => (
                <li key={s.key} className="lb-tile-wrap">
                  <button data-weight="heavy" className="lb-tile" onClick={() => p.onGo(s.url)} aria-label={s.visits ? `${s.name}, visited ${s.visits} times` : s.name}>
                    <SiteIcon url={s.url} title={s.name} size={n.tileSize === "small" ? 20 : n.tileSize === "large" ? 32 : 26} />
                    <span className="lb-tile-name">{s.name}</span>
                  </button>
                  {p.onHide ? (
                    <button data-weight="light" className="lb-tile-hide" onClick={() => p.onHide?.(s.key)} aria-label={`Hide ${s.name} from this page`}>
                      <X size={12} />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        );
      case "closed":
        return closed.length ? (
          <div className="lb-newtab-reopen" role="group" aria-label="Recently closed">
            <button data-weight="light" className="lb-chip lb-reopen-last" onClick={p.onReopen}>
              <Undo2 size={12} /> Reopen <span className="lb-reopen-title">{closed[0].tab.title || hostOf(closed[0].tab.url)}</span>
            </button>
            {closed.slice(1).map((c, i) => (
              <button data-weight="light" key={`${c.tab.id}-${i}`} className="lb-chip lb-reopen-more" onClick={() => p.onGo(c.tab.url)} aria-label={`${c.tab.title || hostOf(c.tab.url)}${c.closedMs ? `, closed ${relTime(c.closedMs, p.now)}` : ""}`}>
                <Avatar url={c.tab.url} title={c.tab.title} size={12} />
                <span className="lb-reopen-title">{c.tab.title || hostOf(c.tab.url)}</span>
              </button>
            ))}
          </div>
        ) : null;
      case "widgets":
        return (
          <section aria-label="Widgets" className="lb-newtab-widgets">
            <div className="lb-head"><span>Widgets</span><span className="lb-head-right lb-newtab-head-note">Same as your Dashboard</span></div>
            <Suspense fallback={null}>
              <WidgetsLaneLazy listen={listenWidgets} />
            </Suspense>
          </section>
        );
    }
  };
  // The mark and the search, when they sit together, share the hero as they always have.
  const groups: SectionId[][] = [];
  for (const id of order) {
    const last = groups[groups.length - 1];
    const hero = id === "mark" || id === "search";
    if (hero && last && (last[0] === "mark" || last[0] === "search") && last.length < 2) last.push(id);
    else groups.push([id]);
  }
  const picture = usePicture();
  const style = {
    "--lb-backdrop": p.backdrop === "picture" && picture ? pictureCss(picture) : backdropCss(p.backdrop ?? "halo"),
    ...(n.markSize !== 160 ? { "--nt-mark": `${n.markSize}px` } : {}),
  } as React.CSSProperties;
  // The stage holds what stays put while the page scrolls: the halo, the stars and the Customise
  // key. (2026-12-06: the old coloured Lens glow, .lb-glow, is gone from this page for good; its
  // oval and dark falloff were the leftover marks Campton saw.)
  // "Your picture" with no picture kept reads as Plain.
  const bd = p.backdrop === "picture" && !picture ? "none" : p.backdrop ?? "halo";
  return (
    <div className="lb-newtab-stage" style={style} data-backdrop={bd} data-weather={mood}>
      {/* Today's weather, as a soft sky over the backdrop (2026-12-07, Campton: "weather dress up"). */}
      {mood ? <div className="lb-nt-sky" aria-hidden /> : null}
      {n.space ? <SpaceField /> : null}
      <div className={`lb-start lb-newtab nt-w-${n.width} nt-a-${n.align}${n.markSize !== 160 ? " nt-mark-set" : ""}`} role="region" aria-label="New tab" data-backdrop={bd}>
        <div className="lb-newtab-col">
          {groups.map((g) =>
            g[0] === "mark" || g[0] === "search" ? (
              <header key={g.join("-")} className="lb-newtab-hero">{g.map((id) => <React.Fragment key={id}>{part(id)}</React.Fragment>)}</header>
            ) : (
              <React.Fragment key={g[0]}>{part(g[0])}</React.Fragment>
            ),
          )}
        </div>
      </div>
      {p.customise}
    </div>
  );
}

interface ErrorProps {
  code: string;
  url: string;
  online?: boolean;
  canBack: boolean;
  onRetry(): void;
  onBack(): void;
  onSearch(query: string): void;
}

/** Shown instead of the engine's own error page: what went wrong in plain words, and what to do. */
export function ErrorPage(p: ErrorProps) {
  const info = errorInfo(p.code, p.url, p.online ?? true);
  const Icon = info.kind === "offline" ? CloudOff : info.kind === "cert" ? ShieldAlert : TriangleAlert;
  const host = hostOf(p.url);
  return (
    <div className="lb-start lb-error lb-glow lb-glow-quiet" role="alert">
      <Icon size={24} className={info.unsafe ? "lb-never" : "lb-dim"} />
      <h1>{info.title}</h1>
      <p className="lb-error-body">{info.body}</p>
      <div className="lb-error-actions">
        {info.unsafe && p.canBack ? (
          <button data-weight="heavy" className="lb-btn lb-btn-primary" onClick={p.onBack} autoFocus>Go back <Key k="⏎" /></button>
        ) : (
          <button data-weight="heavy" className="lb-btn lb-btn-primary" onClick={p.onRetry} autoFocus><RotateCw size={14} /> Try again <Key k="⏎" /></button>
        )}
        {info.unsafe ? <button data-weight="medium" className="lb-btn" onClick={p.onRetry}>Try again</button> : p.canBack ? <button data-weight="medium" className="lb-btn" onClick={p.onBack}>Go back</button> : null}
        {info.kind === "dns" && host ? <button data-weight="medium" className="lb-btn" onClick={() => p.onSearch(host)}><Search size={14} /> Search for {host}</button> : null}
      </div>
      <p className="lb-mono lb-dim">{host ? `${host} · ` : ""}{p.code}</p>
    </div>
  );
}

/** What the reader is open on: one tab's text at one address. */
export interface ReaderSeed {
  tabId: string;
  /** The tab's address when the reader opened; the reader closes when the tab moves on. */
  tabUrl?: string;
  url: string;
  title: string;
  text: string;
}

interface ReaderProps {
  /** The page agent's readable text for the tab (markdown-ish: "# ", "- ", "[text](url)"). */
  text: string;
  title: string;
  url: string;
  prefs?: Partial<ReaderPrefs> | null;
  /** Summarise and Ask show only when the browser's AI is on. */
  ask: boolean;
  onPrefs(p: ReaderPrefs): void;
  onClose(): void;
  onGo(url: string): void;
  /** Side actions: the AI panel summarises, or opens for a question about, this page. */
  onSummarise(): void;
  onAsk(): void;
  /** Read aloud (docs/plans/tab-tools.md); missing when speech isn't available. */
  onReadAloud?(): void;
  /** Lens is reading this view out loud. */
  reading?: boolean;
}

const inline = (parts: Inline[], onGo: (url: string) => void) =>
  parts.map((p, i) =>
    p.href ? (
      <a key={i} href={p.href} onClick={(e) => { e.preventDefault(); onGo(p.href!); }}>{p.text}</a>
    ) : (
      <React.Fragment key={i}>{p.text}</React.Fragment>
    )
  );

/**
 * Reader view: the page's own text, set by Lens. Local: it shows text the page already gave the
 * frame, loads nothing (no images, no fonts, no scripts), and works with AI turned off.
 * Summarise and Ask are side actions that hand the same text to the AI panel.
 */
export function ReaderPage(p: ReaderProps) {
  const root = useRef<HTMLDivElement>(null);
  const doc = useMemo(() => parseReadable(p.text, { title: p.title, url: p.url }), [p.text, p.title, p.url]);
  const prefs = clampReader(p.prefs);
  const worth = readerWorthIt(doc);
  useLayoutEffect(() => {
    glideIn(root.current, { y: 6, opacity: 0 }, { duration: "pop" });
    root.current?.focus();
  }, []);
  const label = readingLabel(doc);
  const widths: ReaderPrefs["width"][] = ["narrow", "medium", "wide"];
  return (
    <div
      className={`lb-reader lb-reader-${prefs.face} lb-reader-w-${prefs.width} lb-reader-s-${prefs.size}`}
      ref={root}
      role="region"
      aria-label="Reader view"
      tabIndex={-1}
    >
      <div className="lb-reader-bar" role="toolbar" aria-label="Reader">
        <span className="lb-mono lb-dim lb-reader-meta">{[doc.host, label].filter(Boolean).join(" · ")}</span>
        <span className="lb-reader-tools">
          <button data-weight="medium" className="lb-icon-btn sm" aria-label="Smaller text" disabled={prefs.size <= READER_SIZE.min} onClick={() => p.onPrefs(stepSize(prefs, -1))}><Minus size={12} /></button>
          <span className="lb-mono lb-reader-size" aria-live="polite" aria-label={`Text size ${prefs.size}`}>{prefs.size}</span>
          <button data-weight="medium" className="lb-icon-btn sm" aria-label="Larger text" disabled={prefs.size >= READER_SIZE.max} onClick={() => p.onPrefs(stepSize(prefs, 1))}><Plus size={12} /></button>
          <span className="lb-reader-seg" role="radiogroup" aria-label="Column width">
            {widths.map((w) => (
              <button data-weight="light" key={w} role="radio" aria-checked={prefs.width === w} className={`lb-chip${prefs.width === w ? " is-on" : ""}`} onClick={() => p.onPrefs({ ...prefs, width: w })}>{w === "narrow" ? "Narrow" : w === "medium" ? "Medium" : "Wide"}</button>
            ))}
          </span>
          <span className="lb-reader-seg" role="radiogroup" aria-label="Typeface">
            <button data-weight="light" role="radio" aria-checked={prefs.face === "serif"} className={`lb-chip${prefs.face === "serif" ? " is-on" : ""}`} onClick={() => p.onPrefs({ ...prefs, face: "serif" })}>Serif</button>
            <button data-weight="light" role="radio" aria-checked={prefs.face === "sans"} className={`lb-chip${prefs.face === "sans" ? " is-on" : ""}`} onClick={() => p.onPrefs({ ...prefs, face: "sans" })}>Sans</button>
          </span>
          {p.onReadAloud && doc.words ? (
            <button data-weight="light" className={`lb-chip${p.reading ? " is-on" : ""}`} aria-pressed={!!p.reading} onClick={p.onReadAloud}><AudioLines size={12} /> {p.reading ? "Pause" : "Read aloud"}</button>
          ) : null}
          {p.ask && doc.words ? (
            <>
              <button data-weight="light" className="lb-chip" onClick={p.onSummarise}><Sparkles size={12} /> Summarise</button>
              <button data-weight="light" className="lb-chip" onClick={p.onAsk}>Ask <Key k="Ctrl+Shift+L" /></button>
            </>
          ) : null}
          <button data-weight="light" className="lb-chip" onClick={p.onClose}><X size={12} /> Close <Key k="Esc" /></button>
        </span>
      </div>
      <article className="lb-reader-col">
        <h1>{doc.title}</h1>
        {!worth ? (
          <p className="lb-reader-note">{doc.words ? "There isn't much to read on this page. Here is the text Lens found." : "Lens couldn't find any text to read on this page."}</p>
        ) : null}
        {doc.blocks.map((b, i) => {
          if (b.kind === "heading") {
            const H = (`h${Math.min(6, Math.max(2, b.level))}`) as "h2";
            return <H key={i}>{inline(b.inline, p.onGo)}</H>;
          }
          if (b.kind === "list") return <ul key={i}>{b.items.map((it, j) => <li key={j}>{inline(it, p.onGo)}</li>)}</ul>;
          return <p key={i}>{inline(b.inline, p.onGo)}</p>;
        })}
      </article>
    </div>
  );
}
