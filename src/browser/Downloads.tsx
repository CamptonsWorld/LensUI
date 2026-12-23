// Downloads, the way Chrome does them (docs/plans/browser-downloads.md): a button in the toolbar
// with a ring that fills, a pop-out under it with the last day's files, and the Downloads page
// (Ctrl+J) with all of them. The pop-out shows through the page (holes.ts), which stays live.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDownToLine, EllipsisVertical, ExternalLink, File as FileGlyph, Folder, Pause, Play, RotateCw, Search, SquareArrowOutUpRight, X } from "lucide-react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { FileIcon } from "../icons/fileIcons";
import { downloadControl, downloadDrag, downloadOpen, downloadReveal, downloadsClear, downloadsFolder, downloadsMissing, type Download } from "./api";
import { buttonLook, byDay, canRetry, extOf, fraction, GLIMPSE_MS, isRunning, mayAutoOpen, nameOf, nextChange, pageLine, recent, sourceOf, statusLine } from "./downloadModel";
import { useHole } from "./holes";
import { quiet } from "./oops";

/** When Try again was last pressed, and how long its tab may take to come and go. */
let retriedAt = 0;
const RETRY_MS = 4000;

const RADIUS = 12;

/** What the button, the pop-out and the page share. */
export interface DownloadsKit {
  items: Download[];
  live: boolean;
  /** Parity: a fixed clock. */
  now?: number;
  /** File types that open by themselves. */
  autoOpen: string[];
  onAutoOpen(types: string[]): void;
  onChange(list: Download[]): void;
  onRetry(d: Download): void;
  onError(msg: string): void;
}

/** The clock the words are read by: every second while something runs, every half minute otherwise. */
function useNow(kit: DownloadsKit): number {
  const busy = kit.items.some(isRunning);
  const [, beat] = useState(0);
  useEffect(() => {
    if (!kit.live) return;
    const id = window.setInterval(() => beat((n) => n + 1), busy ? 1000 : 30_000);
    return () => window.clearInterval(id);
  }, [busy, kit.live]);
  return kit.live ? Date.now() : kit.now ?? Date.now();
}

/** Finished files that aren't where they were saved any more. */
function useMissing(kit: DownloadsKit): Set<number> {
  const [gone, setGone] = useState<Set<number>>(() => new Set());
  const done = kit.items.filter((d) => d.state === "done").map((d) => d.id).join();
  useEffect(() => {
    if (!kit.live) return;
    let on = true;
    const look = () => void downloadsMissing().then((ids) => { if (on) setGone(new Set(ids)); }).catch(quiet);
    look();
    window.addEventListener("focus", look);
    return () => { on = false; window.removeEventListener("focus", look); };
  }, [done, kit.live]);
  return gone;
}

/** Everything a row can do, once for the pop-out, the page and the menu. */
function actions(kit: DownloadsKit) {
  const run = (p: Promise<unknown>) => void p.catch((e) => kit.onError(String(e)));
  return {
    open: (d: Download) => run(downloadOpen(d.id)),
    reveal: (d: Download) => run(downloadReveal(d.id)),
    control: (d: Download, act: "pause" | "resume" | "cancel") => run(downloadControl(d.id, act)),
    retry: (d: Download) => {
      if (d.resumable) return run(downloadControl(d.id, "resume"));
      retriedAt = Date.now();
      kit.onRetry(d);
    },
    remove: (d: Download) => (kit.live ? run(downloadsClear(d.id).then(kit.onChange)) : kit.onChange(kit.items.filter((x) => x.id !== d.id))),
  };
}

/** Pull a finished file out to a folder, a mail or a page. */
function useDragOut(d: Download, on: boolean) {
  const from = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);
  return {
    dragged,
    props: {
      onPointerDown: (e: React.PointerEvent) => { dragged.current = false; from.current = on && e.button === 0 ? { x: e.clientX, y: e.clientY } : null; },
      onPointerMove: (e: React.PointerEvent) => {
        const at = from.current;
        if (!at || Math.hypot(e.clientX - at.x, e.clientY - at.y) < 6) return;
        from.current = null;
        dragged.current = true;
        void downloadDrag(d.id).catch(quiet);
      },
      onPointerUp: () => { from.current = null; },
      onPointerCancel: () => { from.current = null; },
    },
  };
}

const Icon = ({ d, size, missing }: { d: Download; size: number; missing: boolean }) => (
  <span className={`lb-dn-icon${d.state === "done" && !missing ? "" : " is-dim"}`} aria-hidden>
    <FileIcon path={d.path} size={size} fallback={<FileGlyph size={size - 2} />} />
  </span>
);

function Bar({ d }: { d: Download }) {
  const p = fraction(d);
  return (
    <span
      className={`lb-dn-bar${d.paused ? " is-paused" : ""}`}
      role="progressbar"
      aria-label={`Downloading ${nameOf(d)}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={p === null ? undefined : Math.round(p * 100)}
      data-known={p === null ? undefined : ""}
      style={p === null ? undefined : ({ "--p": p } as React.CSSProperties)}
    />
  );
}

// ---- The button --------------------------------------------------------------------------------

/** The toolbar's downloads button: only while there is something to say (downloadModel buttonLook). */
export function DownloadsButton({ kit, seen, open, onPress, btnRef }: { kit: DownloadsKit; seen: number; open: boolean; onPress(): void; btnRef: React.RefObject<HTMLButtonElement | null> }) {
  const now = kit.live ? Date.now() : kit.now ?? Date.now();
  const look = buttonLook(kit.items, now, seen);
  const [, beat] = useState(0);
  const wait = kit.live ? nextChange(kit.items, now) : null;
  useEffect(() => {
    if (wait === null) return;
    const id = window.setTimeout(() => beat((n) => n + 1), wait);
    return () => window.clearTimeout(id);
  }, [wait]);
  // A new download drops its arrow into the tray, once.
  const newest = Math.max(0, ...kit.items.filter(isRunning).map((d) => d.id));
  const was = useRef(newest);
  const [drop, setDrop] = useState(0);
  useEffect(() => {
    if (newest > was.current) setDrop((n) => n + 1);
    was.current = newest;
  }, [newest]);
  if (!look.show && !open) return null;
  const pct = typeof look.ring === "number" ? Math.round(look.ring * 100) : null;
  const label = look.count ? `Downloads: ${look.count} in progress${pct === null ? "" : `, ${pct} %`}` : "Downloads";
  const C = 2 * Math.PI * 9;
  return (
    <button ref={btnRef} data-weight="medium" className={`lb-icon-btn lb-dn-btn${open ? " is-on" : ""}${look.active ? " is-live" : ""}`} aria-label={label} aria-expanded={open} aria-haspopup="dialog" onClick={onPress}>
      {look.ring !== undefined ? (
        <svg className={`lb-dn-ring${look.ring === null ? " is-turning" : ""}`} viewBox="0 0 24 24" width={24} height={24} aria-hidden>
          <circle cx={12} cy={12} r={9} />
          <circle className="lb-dn-ring-p" cx={12} cy={12} r={9} strokeDasharray={`${(look.ring ?? 0.28) * C} ${C}`} />
        </svg>
      ) : null}
      <span key={drop} className={`lb-dn-glyph${drop ? " is-drop" : ""}`} aria-hidden><ArrowDownToLine size={look.ring !== undefined ? 11 : 16} strokeWidth={look.ring !== undefined ? 2.6 : 2} /></span>
      {look.count > 1 ? <span className="lb-dn-n" aria-hidden>{look.count > 9 ? "9+" : look.count}</span> : null}
    </button>
  );
}

// ---- A row's menu ------------------------------------------------------------------------------

interface MenuAt { d: Download; x: number; y: number }

function RowMenu({ at, kit, missing, onClose, hole }: { at: MenuAt; kit: DownloadsKit; missing: Set<number>; onClose(): void; hole: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: at.x, top: at.y });
  const back = useRef(document.activeElement as HTMLElement | null);
  useHole(ref, hole, RADIUS);
  useLayoutEffect(() => {
    const el = ref.current!;
    setPos({ left: Math.max(8, Math.min(at.x, window.innerWidth - el.offsetWidth - 8)), top: Math.max(8, Math.min(at.y, window.innerHeight - el.offsetHeight - 8)) });
    el.querySelector<HTMLElement>("[role^=menuitem]")?.focus({ preventScroll: true });
    const from = back.current;
    return () => { if (from?.isConnected) from.focus({ preventScroll: true }); };
  }, [at]);
  useEffect(() => {
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    window.addEventListener("pointerdown", down, true);
    return () => window.removeEventListener("pointerdown", down, true);
  }, [onClose]);
  const act = actions(kit);
  const d = kit.items.find((x) => x.id === at.d.id) ?? at.d;
  const ext = extOf(d);
  const always = !!ext && kit.autoOpen.includes(ext);
  const here = d.state === "done" && !missing.has(d.id);
  const item = (label: string, run: () => void, check?: boolean) => (
    <button key={label} role={check === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={check} tabIndex={-1} data-weight="light" className="lb-ctxmenu-item" onClick={() => { onClose(); run(); }}>
      <span className="lb-ctxmenu-label">{label}</span>
      {check ? <span className="lb-ctxmenu-check" aria-hidden>✓</span> : null}
    </button>
  );
  const running = isRunning(d);
  const auto = mayAutoOpen(d) && (running || here);
  return (
    <div
      ref={ref}
      className="lb-ctxmenu lb-dn-menu"
      role="menu"
      aria-label={nameOf(d)}
      style={pos}
      onKeyDown={(e) => {
        const all = [...ref.current!.querySelectorAll<HTMLElement>("[role^=menuitem]")];
        const i = all.indexOf(document.activeElement as HTMLElement);
        const to = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : null;
        if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); onClose(); }
        else if (to !== null) { e.preventDefault(); all[(to + all.length) % all.length]?.focus(); }
      }}
    >
      {running && mayAutoOpen(d) ? item("Open when done", () => act.open(d), !!d.openWhenDone) : here ? item("Open", () => act.open(d)) : null}
      {auto && ext ? item(`Always open .${ext} files`, () => kit.onAutoOpen(always ? kit.autoOpen.filter((x) => x !== ext) : [...kit.autoOpen, ext]), always) : null}
      {here ? item("Show in folder", () => act.reveal(d)) : null}
      {running && d.pausable ? (d.paused ? item("Resume", () => act.control(d, "resume")) : item("Pause", () => act.control(d, "pause"))) : null}
      {canRetry(d) ? item(d.resumable ? "Resume" : "Try again", () => act.retry(d)) : null}
      {sourceOf(d).startsWith("http") ? item("Copy download link", () => void navigator.clipboard.writeText(d.url).catch(() => kit.onError("Couldn't copy the link."))) : null}
      {running ? item("Cancel", () => act.control(d, "cancel")) : item("Remove from list", () => act.remove(d))}
    </div>
  );
}

// ---- The pop-out -------------------------------------------------------------------------------

function Row({ d, kit, now, missing, onMenu, onUsed }: { d: Download; kit: DownloadsKit; now: number; missing: boolean; onMenu(at: MenuAt): void; onUsed(): void }) {
  const act = actions(kit);
  const name = nameOf(d);
  const running = isRunning(d);
  const ready = d.state === "done" && !missing;
  const drag = useDragOut(d, ready);
  const press = () => {
    if (drag.dragged.current) return;
    onUsed();
    if (ready || (running && mayAutoOpen(d))) act.open(d);
    else if (canRetry(d)) act.retry(d);
  };
  const quick = (label: string, Glyph: typeof Pause, run: () => void) => (
    <button data-weight="medium" className="lb-icon-btn sm" aria-label={`${label}: ${name}`} data-tip={label} onClick={() => { onUsed(); run(); }}><Glyph size={15} /></button>
  );
  const line = statusLine(d, now, missing);
  return (
    <div className={`lb-dn-row is-${d.canceled ? "canceled" : missing ? "missing" : d.state}`} role="listitem" onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onUsed(); onMenu({ d, x: e.clientX, y: e.clientY }); }}>
      <button
        data-weight="light"
        className="lb-dn-main"
        data-no-tip
        aria-label={`${name}. ${line}${ready ? ". Open" : running && mayAutoOpen(d) ? ". Open when done" : canRetry(d) ? ". Try again" : ""}`}
        onClick={press}
        {...drag.props}
      >
        <Icon d={d} size={20} missing={missing} />
        <span className="lb-dn-text">
          <span className="lb-dn-name">{name}</span>
          <span className="lb-dn-status">{line}</span>
          {running ? <Bar d={d} /> : null}
        </span>
      </button>
      <span className="lb-dn-quick">
        {running && d.pausable ? (d.paused ? quick("Resume", Play, () => act.control(d, "resume")) : quick("Pause", Pause, () => act.control(d, "pause"))) : null}
        {running ? quick("Cancel", X, () => act.control(d, "cancel")) : null}
        {ready ? quick("Show in folder", Folder, () => act.reveal(d)) : null}
        {ready ? quick("Open", SquareArrowOutUpRight, () => act.open(d)) : null}
        {canRetry(d) ? quick(d.resumable ? "Resume" : "Try again", d.resumable ? Play : RotateCw, () => act.retry(d)) : null}
      </span>
    </div>
  );
}

/** The pop-out. `glimpse`: it came by itself with these files, takes no focus and leaves again. */
export function DownloadsPopout({ kit, anchor, glimpse, onClose, onAll }: { kit: DownloadsKit; anchor: React.RefObject<HTMLElement | null>; glimpse: number[] | null; onClose(): void; onAll(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  const now = useNow(kit);
  const missing = useMissing(kit);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const menuOpen = useRef(false);
  menuOpen.current = !!menu;
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  // Under its button, right edges together, inside the window.
  useLayoutEffect(() => {
    const place = () => {
      const b = anchor.current?.getBoundingClientRect();
      const el = ref.current;
      if (!b || !el) return;
      // No toolbar on screen (a video fills it): wait until there is.
      if (!b.width) return setAt(null);
      const left = Math.round(Math.max(8, Math.min(b.right - el.offsetWidth, window.innerWidth - el.offsetWidth - 8)));
      const top = Math.round(b.bottom + 6);
      setAt((was) => (was && was.left === left && was.top === top ? was : { left, top }));
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  });
  useHole(ref, kit.live && !!at, RADIUS);
  const placed = !!at;
  useEffect(() => {
    if (placed && !glimpse) ref.current?.focus({ preventScroll: true });
  }, [placed, glimpse]);

  // By itself: five seconds, unless you point at it. Touch anything in it and it stays.
  const [kept, setKept] = useState(false);
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (!glimpse || kept || over || !placed || !kit.live) return;
    const id = window.setTimeout(onClose, GLIMPSE_MS);
    return () => window.clearTimeout(id);
  }, [glimpse, kept, over, placed, kit.live, onClose]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !menuOpen.current) { e.preventDefault(); e.stopPropagation(); onClose(); anchor.current?.focus({ preventScroll: true }); } };
    const down = (e: PointerEvent) => {
      const t = e.target as Element;
      if (ref.current?.contains(t) || anchor.current?.contains(t) || t.closest?.(".lb-dn-menu")) return;
      onClose();
    };
    // A click on the page itself never reaches the frame; the frame losing the keyboard does.
    // Try again opens a tab for a moment, which takes the keyboard: that isn't you leaving, so the
    // pop-out stays and takes it back (then a click on the page still closes it).
    let back = 0;
    const away = () => {
      if (Date.now() - retriedAt < RETRY_MS) {
        window.clearTimeout(back);
        back = window.setTimeout(() => void getCurrentWebview().setFocus().catch(quiet), 400);
      } else if (!glimpse || kept) onClose();
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", down, true);
    if (kit.live) window.addEventListener("blur", away);
    return () => {
      window.clearTimeout(back);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("blur", away);
    };
  }, [onClose, anchor, glimpse, kept, kit.live]);

  const list = glimpse ? kit.items.filter((d) => glimpse.includes(d.id)) : recent(kit.items, now);
  const empty = list.length === 0;
  // The last one it showed was removed: nothing left to say.
  useEffect(() => { if (glimpse && empty) onClose(); }, [glimpse, empty, onClose]);
  return (
    <>
      <div
        ref={ref}
        className="lb-dn-pop"
        role="dialog"
        aria-label={glimpse ? "Download finished" : "Recent downloads"}
        tabIndex={-1}
        style={at ?? { top: 0, left: 0, visibility: "hidden" }}
        onPointerEnter={() => setOver(true)}
        onPointerLeave={() => setOver(false)}
      >
        {glimpse ? null : (
          <div className="lb-dn-head">
            <span>Recent downloads</span>
            <button data-weight="medium" className="lb-icon-btn sm" aria-label="Close downloads" onClick={onClose}><X size={14} /></button>
          </div>
        )}
        <div className="lb-dn-rows" role="list" aria-live={glimpse ? "polite" : undefined}>
          {list.map((d) => <Row key={d.id} d={d} kit={kit} now={now} missing={missing.has(d.id)} onMenu={setMenu} onUsed={() => setKept(true)} />)}
          {empty ? <p className="lb-dn-none">No downloads in the last day.</p> : null}
        </div>
        {glimpse ? null : (
          <button data-weight="light" className="lb-dn-foot" onClick={() => { onClose(); onAll(); }}>
            <span>All downloads</span>
            <ExternalLink size={15} aria-hidden />
          </button>
        )}
      </div>
      {menu ? <RowMenu at={menu} kit={kit} missing={missing} onClose={closeMenu} hole={kit.live} /> : null}
    </>
  );
}

// ---- The Downloads page ------------------------------------------------------------------------

function Card({ d, kit, now, missing, onMenu }: { d: Download; kit: DownloadsKit; now: number; missing: boolean; onMenu(at: MenuAt): void }) {
  const act = actions(kit);
  const name = nameOf(d);
  const running = isRunning(d);
  const ready = d.state === "done" && !missing;
  const drag = useDragOut(d, ready);
  const line = pageLine(d, now, missing);
  const from = sourceOf(d);
  return (
    <div className={`lb-dnp-card is-${d.canceled ? "canceled" : missing ? "missing" : d.state}`} role="listitem" onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onMenu({ d, x: e.clientX, y: e.clientY }); }}>
      <Icon d={d} size={32} missing={missing} />
      <div className="lb-dnp-text">
        {ready ? (
          <button data-weight="light" className="lb-dnp-name" onClick={() => { if (!drag.dragged.current) act.open(d); }} {...drag.props}>{name}</button>
        ) : (
          <span className="lb-dnp-name">{name}</span>
        )}
        {from ? <span className="lb-dnp-from" data-tip={from}>{from}</span> : null}
        {line ? <span className="lb-dnp-line">{line}</span> : null}
        {running ? <Bar d={d} /> : null}
        {running || canRetry(d) ? (
          <span className="lb-dnp-keys">
            {running && d.pausable ? <button data-weight="medium" className="lb-btn lb-btn-sm" onClick={() => act.control(d, d.paused ? "resume" : "pause")}>{d.paused ? "Resume" : "Pause"}</button> : null}
            {running ? <button data-weight="medium" className="lb-btn lb-btn-sm" onClick={() => act.control(d, "cancel")}>Cancel</button> : null}
            {canRetry(d) ? <button data-weight="medium" className="lb-btn lb-btn-sm" onClick={() => act.retry(d)}>{d.resumable ? "Resume" : "Try again"}</button> : null}
          </span>
        ) : null}
      </div>
      <span className="lb-dnp-side">
        {ready ? <button data-weight="medium" className="lb-icon-btn" aria-label={`Show ${name} in folder`} data-tip="Show in folder" onClick={() => act.reveal(d)}><Folder size={17} /></button> : null}
        {running ? null : <button data-weight="medium" className="lb-icon-btn" aria-label={`Remove ${name} from the list`} data-tip="Remove from list" onClick={() => act.remove(d)}><X size={17} /></button>}
      </span>
    </div>
  );
}

export function DownloadsPage({ kit, query: seed = "" }: { kit: DownloadsKit; query?: string }) {
  const now = useNow(kit);
  const missing = useMissing(kit);
  const [query, setQuery] = useState(seed);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [more, setMore] = useState(false);
  const moreRef = useRef<HTMLSpanElement>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const days = useMemo(() => byDay(kit.items, now, query), [kit.items, query, Math.floor(now / 60_000)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!more) return;
    const down = (e: PointerEvent) => { if (!moreRef.current?.contains(e.target as Node)) setMore(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setMore(false); } };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("keydown", key, true); };
  }, [more]);
  const clearAll = () => {
    setMore(false);
    if (!kit.live) return kit.onChange(kit.items.filter(isRunning));
    void downloadsClear().then(kit.onChange).catch((e) => kit.onError(String(e)));
  };
  return (
    <section className="lb-dnp" aria-label="Downloads">
      <header className="lb-dnp-top">
        <h1>Downloads</h1>
        <label className="lb-filter lb-dnp-find">
          <Search size={15} className="lb-dim" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search downloads" aria-label="Search downloads" />
          {query ? <button data-weight="medium" className="lb-icon-btn sm" aria-label="Clear search" onClick={() => setQuery("")}><X size={13} /></button> : null}
        </label>
        <span className="lb-dnp-more" ref={moreRef}>
          <button data-weight="medium" className={`lb-icon-btn${more ? " is-on" : ""}`} aria-label="More" aria-haspopup="menu" aria-expanded={more} onClick={() => setMore((o) => !o)}><EllipsisVertical size={17} /></button>
          {more ? (
            <div className="lb-ctxmenu lb-dnp-moremenu" role="menu" aria-label="More">
              <button autoFocus role="menuitem" data-weight="light" className="lb-ctxmenu-item" disabled={!kit.items.some((d) => !isRunning(d))} onClick={clearAll}>Clear all</button>
              <button role="menuitem" data-weight="light" className="lb-ctxmenu-item" onClick={() => { setMore(false); void downloadsFolder().catch((e) => kit.onError(String(e))); }}>Open downloads folder</button>
            </div>
          ) : null}
        </span>
      </header>
      <div className="lb-dnp-list">
        {days.map((g) => (
          <div key={g.label} className="lb-dnp-day">
            <h2>{g.label}</h2>
            <div role="list" aria-label={g.label}>
              {g.items.map((d) => <Card key={d.id} d={d} kit={kit} now={now} missing={missing.has(d.id)} onMenu={setMenu} />)}
            </div>
          </div>
        ))}
        {days.length ? null : <p className="lb-dnp-none">{query ? `No downloads match “${query}”.` : "Files you download show up here."}</p>}
      </div>
      {menu ? <RowMenu at={menu} kit={kit} missing={missing} onClose={closeMenu} hole={false} /> : null}
    </section>
  );
}

// ---- Closing the window with files still coming in ----------------------------------------------

export function LeavingDownloads({ count, live, onStay, onLeave }: { count: number; live: boolean; onStay(): void; onLeave(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  useHole(ref, live, RADIUS);
  useEffect(() => { ref.current?.querySelector<HTMLElement>("[data-stay]")?.focus({ preventScroll: true }); }, []);
  const many = count !== 1;
  return (
    <div ref={ref} className="lb-dn-leave" role="alertdialog" aria-label="Downloads still running" onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onStay(); } }}>
      <h2>{many ? `${count} files are still downloading` : "A file is still downloading"}</h2>
      <p>{many ? "Closing Lens Browser cancels them." : "Closing Lens Browser cancels it."}</p>
      <div className="lb-dn-leave-keys">
        <button data-weight="medium" className="lb-btn lb-btn-sm" onClick={onLeave}>Close anyway</button>
        <button data-stay data-weight="heavy" className="lb-btn lb-btn-sm lb-btn-primary" onClick={onStay}>Keep downloading</button>
      </div>
    </div>
  );
}
