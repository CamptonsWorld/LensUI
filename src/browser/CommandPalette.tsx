// The command palette (Ctrl+K or Ctrl+E), the keyboard shortcuts list (Ctrl+/) and the Ctrl+Tab
// cycler. The brains are pure: commands.ts (catalogue, matching, what a pick does) and tabOrder.ts
// (last-used order). docs/plans/command-palette.md has the research and the design.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowLeftRight, ArrowRight, AtSign, Bookmark, BookmarkX, BookOpen, Columns2, Copy, CornerDownLeft, Download, Globe, LayoutTemplate, History, Keyboard, Layers, Link, ListX,
  Eraser, Maximize2, Moon, NotebookPen, PanelLeft, Percent, Pin, PinOff, Plus, Printer, RotateCcw, RotateCw, Search, Settings, Volume2, VolumeX, X, ZoomIn, ZoomOut,
} from "lucide-react";
import { usePresence } from "../ui/motion";
import {
  archived as listArchived, historySearch, pagePrint, spaceAdd, spaceSwitch, split as splitCmd, tabActivate, tabClose, tabDuplicate, tabMute, tabPin, tabSleep, unarchive,
  type ArchivedTab, type BrowserState, type BrowserView, type HistoryEntry, type Tab,
} from "./api";
import { outcomeFor, paletteRows, parseScope, SCOPES, shortcutGroups, type CommandCtx, type Outcome, type PaletteRow, type Scope, type Step } from "./commands";
import { LensLogo } from "./LensLogo";
import { Avatar } from "./Sidebar";
import type { PaneId } from "./settings/panes";
import { quiet } from "./oops";
import "./commandPalette.css";

// ---- Running what was picked ----

/** What the palette needs from the frame to carry out a pick. */
export interface PaletteDeps {
  apply(p: Promise<BrowserView>): Promise<unknown> | void;
  combo(key: string): void;
  flash(text: string): void;
  /** Leaves the new tab page, Settings and the store, so the tab you switch to shows. */
  leave(): void;
  go(text: string, newTab: boolean): void;
  openSettings(pane: PaneId): void;
  openPanel(panel: "bookmarks" | "notes"): void;
  toggleReader(): void;
  toggleSidebar(): void;
  openShortcuts(): void;
  /** Opens Site studio as a Lens tab (docs/plans/site-studio.md). */
  openStudio(): void;
  activeTab: string | null;
}

const TAB_OPS: Record<Exclude<Extract<Step, { do: "tab" }>["op"], "activate">, (id: string) => Promise<BrowserView>> = {
  duplicate: tabDuplicate,
  pin: (id) => tabPin(id, true),
  unpin: (id) => tabPin(id, false),
  mute: (id) => tabMute(id, true),
  unmute: (id) => tabMute(id, false),
  sleep: tabSleep,
  close: tabClose,
};

async function runStep(st: Step, d: PaletteDeps) {
  switch (st.do) {
    case "combo": return d.combo(st.key);
    case "tab":
      for (const id of st.ids) {
        if (st.op === "activate") { d.leave(); await d.apply(tabActivate(id)); }
        else await d.apply(TAB_OPS[st.op](id));
      }
      if (st.op === "mute" && st.ids.length > 1) d.flash(`${st.ids.length} tabs muted`);
      if (st.op === "close" && st.ids.length > 1) d.flash(`${st.ids.length} tabs closed. Ctrl+Shift+T brings them back one at a time.`);
      return;
    case "copy":
      return void navigator.clipboard.writeText(st.text).then(() => d.flash(st.toast)).catch(() => d.flash("Couldn't copy the link"));
    case "space": d.leave(); return void (await d.apply(spaceSwitch(st.id)));
    case "space-add": return void (await d.apply(spaceAdd(st.name)));
    case "settings": return d.openSettings(st.pane ?? "look");
    case "panel": return d.openPanel(st.panel);
    case "split": return void (await d.apply(splitCmd("with", { tab: st.tab, other: st.other })));
    case "reader": return d.toggleReader();
    // The page draws its own print dialog once the palette has gone and the page shows again.
    case "print": return void window.setTimeout(() => void pagePrint().catch(() => d.flash("Couldn't print this page. Try Ctrl+P on the page.")), 120);
    case "sidebar": return d.toggleSidebar();
    case "shortcuts": return d.openShortcuts();
    case "studio": return d.openStudio();
    case "pick": return;
  }
}

/** Carries out a pick from the palette (the "pick" step is handled inside the palette). */
export async function performOutcome(o: Outcome, d: PaletteDeps) {
  switch (o.type) {
    case "tab":
      d.leave();
      if (o.spaceId) await d.apply(spaceSwitch(o.spaceId));
      return void (await d.apply(tabActivate(o.id)));
    case "open": return d.go(o.text, true);
    case "unarchive": d.leave(); return void (await d.apply(unarchive(o.id)));
    case "split": return d.activeTab ? runStep({ do: "split", tab: d.activeTab, other: o.other }, d) : undefined;
    case "steps":
      for (const st of o.steps) await runStep(st, d);
      return;
  }
}

// ---- Icons ----

const ACTION_ICONS: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  "new-tab": Plus, "close-tab": X, "reopen-closed": RotateCcw, "last-tab": ArrowLeftRight, "next-tab": ArrowRight, "prev-tab": ArrowLeft, duplicate: Copy, pin: Pin, unpin: PinOff,
  mute: VolumeX, unmute: Volume2, "mute-others": VolumeX, sleep: Moon, "sleep-others": Moon, "copy-link": Link, "close-below": ListX, "close-others": ListX,
  bookmark: Bookmark, unbookmark: BookmarkX, "search-tabs": Search, "split-with": Columns2, "split-last": Columns2, "split-close": Columns2, "split-swap": ArrowLeftRight,
  "new-space": Layers, reload: RotateCw, back: ArrowLeft, forward: ArrowRight, address: Globe, find: Search, reader: BookOpen, print: Printer, "zoom-in": ZoomIn, "zoom-out": ZoomOut,
  "zoom-reset": Percent, fullscreen: Maximize2, downloads: Download, history: History, bookmarks: Bookmark, notes: NotebookPen, sidebar: PanelLeft, "clear-data": Eraser, shortcuts: Keyboard,
  "site-studio": LayoutTemplate,
};

function RowIcon({ row }: { row: PaletteRow }) {
  if (row.kind === "action") {
    // Lens's own moves wear the Lens orb (DESIGN.md §2.4).
    if (row.id === "ask" || row.id === "tidy") return <span className="lb-cmd-ico"><LensLogo size={16} /></span>;
    const I = row.id.startsWith("settings") ? Settings : row.id.startsWith("space:") ? Layers : ACTION_ICONS[row.id] ?? CornerDownLeft;
    return <span className="lb-cmd-ico"><I size={15} strokeWidth={2} /></span>;
  }
  if (row.kind === "scope") return <span className="lb-cmd-ico"><AtSign size={15} strokeWidth={2} /></span>;
  if (row.kind === "go") return <span className="lb-cmd-ico">{row.url ? <Globe size={15} strokeWidth={2} /> : <Search size={15} strokeWidth={2} />}</span>;
  return <span className="lb-cmd-ico is-site"><Avatar url={row.url ?? ""} title={row.title} size={16} /></span>;
}

const Keys = ({ keys }: { keys: string[] }) => (
  <span className="lb-cmd-keys">
    {keys.map((k) => <kbd key={k} className="lb-cmd-kbd">{k}</kbd>)}
  </span>
);

// ---- The palette ----

export interface CommandPaletteProps {
  open: boolean;
  state: BrowserState;
  ctx: CommandCtx;
  /** Tab ids, last used first. */
  recent: string[];
  unlocked?: string[];
  live: boolean;
  /** Parity: history and archived tabs (the live app asks the core). */
  seedHistory?: HistoryEntry[];
  seedArchived?: ArchivedTab[];
  /** Parity: text already typed. */
  seedQuery?: string;
  now?: number;
  onPick(o: Outcome): void;
  onClose(): void;
}

export function CommandPalette(props: CommandPaletteProps) {
  const { mounted, ref } = usePresence<HTMLDivElement>(props.open, { enter: { y: -8, opacity: 0, scale: 0.98 }, exit: { y: -6, opacity: 0, scale: 0.98 } });
  if (!mounted) return null;
  return <PaletteBody {...props} boxRef={ref} />;
}

function PaletteBody({ open, state, ctx, recent, unlocked, live, seedHistory, seedArchived, seedQuery, now, onPick, onClose, boxRef }: CommandPaletteProps & { boxRef: React.RefObject<HTMLDivElement | null> }) {
  const first = parseScope(seedQuery ?? "");
  const [text, setText] = useState(first ? first.rest : seedQuery ?? "");
  const [scope, setScope] = useState<Scope>(first?.scope ?? "all");
  const [mode, setMode] = useState<"split" | undefined>(undefined);
  const [sel, setSel] = useState(0);
  const [history, setHistory] = useState<HistoryEntry[]>(seedHistory ?? []);
  const [arch, setArch] = useState<ArchivedTab[]>(seedArchived ?? []);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);
  // Archived tabs once; history as you type (the core ranks it by frecency).
  useEffect(() => {
    if (live) listArchived().then(setArch).catch(quiet);
  }, [live]);
  useEffect(() => {
    if (!live || mode) return;
    const t = window.setTimeout(() => void historySearch(text.trim(), 40).then(setHistory).catch(quiet), text ? 90 : 0);
    return () => window.clearTimeout(t);
  }, [live, text, mode]);

  const src = useMemo(() => ({ state, history, archived: arch, ctx, recent, unlocked, mode, now }), [state, history, arch, ctx, recent, unlocked, mode, now]);
  const rows = useMemo(() => paletteRows(text, scope, src), [text, scope, src]);
  useEffect(() => setSel(0), [text, scope, mode]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-row="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  const pick = (row: PaletteRow | undefined, switchTab = false) => {
    const o = outcomeFor(row, src, { switchTab });
    if (o.type === "none") return;
    if (o.type === "scope") { setScope(o.scope); setText(""); return; }
    if (o.type === "steps" && o.steps[0]?.do === "pick") { setMode("split"); setText(""); setScope("all"); return; }
    onPick(o);
  };
  const back = () => {
    if (mode) { setMode(undefined); setText(""); return true; }
    return false;
  };

  const onChange = (v: string) => {
    const sc = scope === "all" && !mode ? parseScope(v) : null;
    if (sc) { setScope(sc.scope); setText(sc.rest); return; }
    setText(v);
  };
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!rows.length) return;
      setSel((n) => (n + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(rows[sel], e.ctrlKey || e.metaKey);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (!back()) onClose();
    } else if (e.key === "Backspace" && !text && (scope !== "all" || mode)) {
      e.preventDefault();
      if (!back()) setScope("all");
    } else if (e.key === "Tab") {
      // Tab finishes a scope ("@b" and Tab is "@bookmarks "); focus stays in the box.
      e.preventDefault();
      if (rows[sel]?.kind === "scope") pick(rows[sel]);
    }
  };

  const scopeLabel = mode ? "Side by side" : scope === "all" ? null : SCOPES.find((x) => x.id === scope)?.label;
  const placeholder = mode ? "Pick a tab to put beside this one" : scope === "actions" ? "Search actions" : scope === "all" ? "Search tabs, bookmarks, history and actions" : `Search ${scopeLabel?.toLowerCase()}`;
  const active = rows[sel];

  return (
    <div className="lb-cmd-scrim" role="presentation" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={boxRef} className="lb-cmd" role="dialog" aria-modal="true" aria-label="Command palette" inert={!open || undefined}>
        <div className="lb-cmd-field">
          <Search size={16} strokeWidth={2.4} className="lb-cmd-glass" aria-hidden />
          {scopeLabel ? <span className="lb-cmd-chip">{scopeLabel}</span> : null}
          <input
            ref={inputRef}
            className="lb-cmd-input"
            value={text}
            placeholder={placeholder}
            spellCheck={false}
            autoComplete="off"
            role="combobox"
            aria-expanded={rows.length > 0}
            aria-controls="lb-cmd-list"
            aria-autocomplete="list"
            aria-activedescendant={active ? `lb-cmd-${active.key}` : undefined}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKey}
          />
          <button type="button" data-weight="light" className="lb-cmd-x" aria-label="Close" onClick={onClose}><X size={14} strokeWidth={2.4} /></button>
        </div>
        {rows.length ? (
          <ul id="lb-cmd-list" ref={listRef} className="lb-cmd-list" role="listbox" aria-label="Results">
            {rows.map((r, i) => (
              <React.Fragment key={r.key}>
                {r.section ? <li role="presentation" className="lb-cmd-head">{r.section}</li> : null}
                <li
                  id={`lb-cmd-${r.key}`}
                  role="option"
                  aria-selected={i === sel}
                  data-row={i}
                  data-weight="light"
                  className={`lb-cmd-row${i === sel ? " is-on" : ""}`}
                  onMouseMove={() => i !== sel && setSel(i)}
                  onClick={(e) => pick(r, e.ctrlKey || e.metaKey)}
                >
                  <RowIcon row={r} />
                  <span className="lb-cmd-title">{r.title}</span>
                  {r.detail ? <span className="lb-cmd-detail">{r.detail}</span> : null}
                  {r.keys?.length ? <Keys keys={r.keys.slice(0, 1)} /> : null}
                </li>
              </React.Fragment>
            ))}
          </ul>
        ) : (
          <p className="lb-cmd-empty">{mode ? "No other tabs in this space" : `Nothing matches “${text.trim()}”`}</p>
        )}
        <div className="lb-cmd-foot" aria-hidden>
          <span><kbd className="lb-cmd-kbd">Enter</kbd> Open</span>
          <span><kbd className="lb-cmd-kbd">Ctrl+Enter</kbd> Switch to its tab</span>
          <span><kbd className="lb-cmd-kbd">@</kbd> Tabs, bookmarks, history</span>
          <span><kbd className="lb-cmd-kbd">&gt;</kbd> Actions</span>
        </div>
      </div>
    </div>
  );
}

// ---- Keyboard shortcuts (Ctrl+/) ----

export function ShortcutsList({ open, onClose, seedQuery }: { open: boolean; onClose(): void; seedQuery?: string }) {
  const { mounted, ref } = usePresence<HTMLDivElement>(open, { enter: { y: -8, opacity: 0, scale: 0.98 }, exit: { y: -6, opacity: 0, scale: 0.98 } });
  const [q, setQ] = useState(seedQuery ?? "");
  const inputRef = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open, mounted]);
  if (!mounted) return null;
  const groups = shortcutGroups(q);
  return (
    <div className="lb-cmd-scrim" role="presentation" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className="lb-cmd lb-keys" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" inert={!open || undefined}>
        <div className="lb-cmd-field">
          <Keyboard size={16} strokeWidth={2.2} className="lb-cmd-glass" aria-hidden />
          <input
            ref={inputRef}
            className="lb-cmd-input"
            value={q}
            placeholder="Keyboard shortcuts"
            aria-label="Search keyboard shortcuts"
            spellCheck={false}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); } }}
          />
          <button type="button" data-weight="light" className="lb-cmd-x" aria-label="Close" onClick={onClose}><X size={14} strokeWidth={2.4} /></button>
        </div>
        <div className="lb-keys-body">
          {groups.length ? groups.map((g) => (
            <section key={g.group} className="lb-keys-group" aria-label={g.group}>
              <h3 className="lb-cmd-head">{g.group}</h3>
              {g.items.map((it) => (
                <div key={it.id} className="lb-keys-row">
                  <span className="lb-keys-label">{it.label}</span>
                  <Keys keys={it.keys} />
                </div>
              ))}
            </section>
          )) : <p className="lb-cmd-empty">{`No shortcut matches "${q.trim()}"`}</p>}
        </div>
      </div>
    </div>
  );
}

// ---- The Ctrl+Tab cycler ----

/** The small list that shows while Ctrl is held and Tab pressed again: last used first. */
export function TabCycler({ open, tabs, index, onPick }: { open: boolean; tabs: Tab[]; index: number; onPick(id: string): void }) {
  const { mounted, ref } = usePresence<HTMLDivElement>(open, { enter: { y: -6, opacity: 0, scale: 0.98 }, exit: { opacity: 0 } });
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(".is-on")?.scrollIntoView({ block: "nearest" });
  }, [index, mounted]);
  if (!mounted) return null;
  return (
    <div className="lb-cycler-wrap" role="presentation">
      <div ref={ref} className="lb-cycler" role="listbox" aria-label="Recent tabs">
        <div ref={listRef} className="lb-cycler-list">
          {tabs.map((t, i) => (
            <div key={t.id} role="option" data-weight="light" aria-selected={i === index} className={`lb-cycler-row${i === index ? " is-on" : ""}${t.life === "sleeping" ? " is-asleep" : ""}`} onPointerDown={(e) => { e.preventDefault(); onPick(t.id); }}>
              <span className="lb-cmd-ico is-site"><Avatar url={t.url} title={t.title} size={16} /></span>
              <span className="lb-cmd-title">{t.title || t.url}</span>
            </div>
          ))}
        </div>
        <p className="lb-cycler-foot">Let go of Ctrl to switch</p>
      </div>
    </div>
  );
}
