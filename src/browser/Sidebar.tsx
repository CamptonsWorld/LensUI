import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark, Check, ChevronDown, History, StickyNote, ChevronLeft, CircleUserRound, ChevronsLeft, ChevronsRight, ChevronUp, Columns2, Copy, Download, Folder as FolderIcon, FolderPlus, House, ListFilter, Loader2, Lock, LockOpen, MoonStar,
  PanelLeft, PanelLeftOpen, Pause, PictureInPicture2, Pin, PinOff, Plus, Search, Settings, SquarePen, Store, Unlink2, Volume2, VolumeX, X,
} from "lucide-react";
import { LensCloud } from "../presence/LensCloud";
import { LensLogo } from "./LensLogo";
import type { You } from "./you";
import { useHold } from "./NewLauncher";
import { dragFromBare, isBareTabSpace } from "./bareDrag";
import { StoreNav } from "../store/StoreNav";
import { useStoreBadges, type StoreSectionId } from "../store/sections";
import { SettingsNav } from "./settings/SettingsNav";
import type { PaneId } from "./settings/panes";
import { captureFlip, type FlipCapture } from "../ui/motion";
import { DEFAULT_SIDEBAR, media as mediaCmd, SLEEP_SAVING_MB, type BrowserView, type SidebarPrefs, type Tab } from "./api";
import { avatar, hostOf, openPinned, openTabFor, sidebarModel, tabLabel } from "./model";
import { chatTime } from "./chats";
import { duplicateTabs, tabSections, type TabActionKind, type TabProposal } from "./tabAi";
import { oops } from "./oops";
import { useIcon, useTint } from "./icons";
import { CreateFlyout } from "./CreateFlyout";
import type { CreateKind, Doc, TalkId } from "./workspace";
import { domOrder, pickHow } from "./tabSelect";
import { volumeMark } from "./tabTools";
import { ICON } from "./chatIcons";
import { canJoin, keepPairsTogether, members, moveAfter, paneRows, rowZone, tilePlace, tileStep, type PaneRow } from "./split";

/** A tab's own hue for its row (from its site icon), as the --lb-tab-hue custom property. */
const tabHue = (t: Tab) => ({ "--lb-tab-hue": avatar(t.url, t.title).hue }) as React.CSSProperties;

export interface ChatRef {
  id: string;
  title: string;
  at: number;
}

interface Props {
  /** Drawn last in the top row: the window's traffic lights when the sidebar owns the corner. */
  corner?: React.ReactNode;
  /** The address, keys and page tools at the top of the pane (Make it yours › Layout). */
  paneTop?: { keys: React.ReactNode; address: React.ReactNode; tools: React.ReactNode; loading?: boolean; lightsStart?: boolean };
  /** The + by Tabs opens a menu: new tab, folder, space, chat. */
  newMenu?: boolean;
  /** The grip on the pane's edge (drag to size it). */
  grip?: React.ReactNode;
  /** Pinned app tiles (default on). */
  showTiles?: boolean;
  /** The foot keys (default on). */
  showFoot?: boolean;
  /** The pane is floating over the page on hover (collapsed): its hide key becomes "Keep the pane open". */
  peeking?: boolean;
  onKeepOpen?(): void;
  /** The tab row under the address bar is showing, so pinned tabs are there, not in the pane. */
  pinsInRow?: boolean;
  /** Pinned tabs hidden (Layout › Pinned tabs: Hidden): only an open one shows, in the list. */
  pinsHidden?: boolean;
  /** Hold (or right-click) a + : the window of things to start (NewLauncher.tsx). */
  onNewHold?(el: HTMLElement, hover?: boolean): void;
  /** The top left of the pane: your picture (opens the You menu) or the Lens mark. */
  badge?: "you" | "lens";
  /** The words beside your picture: the space, your name, or nothing. */
  badgeLabel?: "space" | "name" | "none";
  /** Who you are, for that picture (src/browser/you.ts; Lens ID later). */
  you?: You;
  view: BrowserView;
  chats: ChatRef[];
  activeChat: string | null;
  /** Lens pages open as tabs (chats, docs: LensTabs.tsx), listed after the open tabs. */
  lensTabs?: React.ReactNode;
  onSearch(): void;
  /** "Search anything" opened in place: a real box to type in, drawn instead of the button. */
  searchBox?: React.ReactNode;
  onSpace(id: string): void;
  onNewSpace(): void;
  onNewTab(): void;
  onNewFolder(): void;
  onActivate(id: string): void;
  onClose(id: string): void;
  onMute(id: string, on: boolean): void;
  onPin(id: string, on: boolean): void;
  onDuplicate?(id: string): void;
  /** The active tab is loading a page. */
  loading?: boolean;
  onToggleFolder(id: string): void;
  onDrop(tabId: string, beforeId: string | null, folder: string | null): void;
  /** A tab dropped on the middle of another tab's row: open the two side by side, the dragged
   *  tab on the half it was dropped on (docs/plans/tab-pairs.md). */
  onPair?(dragged: string, target: string, side: "left" | "right"): void;
  /** A tab dropped on the middle of a side by side row: it joins that split (up to four tabs). */
  onJoin?(dragged: string, target: string): void;
  /** Take one tab out of side by side; the others stay together while two or more are left. */
  onUnpair?(tabId: string): void;
  /** The tab being dragged anywhere in Lens Browser (the tab row too), so the pane can mark drops. */
  dragging?: string | null;
  onOpenUrl(url: string, background?: boolean): void;
  onChat(id: string): void;
  onCollapse(): void;
  /** The open space is locked: its tabs aren't listed, and Lens has none to tidy. */
  locked?: boolean;
  onLock?(): void;
  /** The space has a lock and is open now: take the lock off for good. */
  onUnlockForever?(): void;
  onSettings?(): void;
  sleeping?: number;
  media?: { id: string; title: string; url: string; muted: boolean } | null;
  now?: number;
  /** Sidebar look (width, full/stack, side, grouping, which sections show). */
  prefs?: SidebarPrefs;
  onPrefs?(patch: Partial<SidebarPrefs>): void;
  /** Lens acting on tabs: plans shown before anything changes. */
  ai?: boolean;
  proposal?: TabProposal | null;
  onPropose?(kind: TabActionKind): void;
  onApplyProposal?(): void;
  onCancelProposal?(): void;
  /** Bumped by Ctrl+Shift+A to focus "Find a tab". */
  findSignal?: number;
  /** Icon stack: the Lens menu is open over the page. */
  onPopover?(open: boolean): void;
  /** A tab started (id) or stopped (null) being dragged: the page shows split drop zones. */
  onDragTab?(id: string | null): void;
  /** Lens home (prefs.home): start a new chat with Lens (it opens in the middle, where the page is). */
  onNewChat?(): void;
  /** Lens home: the open Lens chat is waiting for your OK (its row shows "approve"). */
  awaiting?: number;
  /** Lens home: open the start page. */
  onHome?(): void;
  /** Opens the Lens Store (apps, plugins, games, wallpapers, themes). */
  onStore?(): void;
  storeOpen?: boolean;
  /** The store section showing in the page area, or null when the pane shows your tabs. */
  store?: StoreSectionId | null;
  onStoreSection?(id: StoreSectionId): void;
  onStoreClose?(): void;
  /** The settings section showing in the page area: the pane lists the sections (null: your tabs). */
  settings?: PaneId | null;
  /** Settings is open on a section other than Profile, wherever its sections are listed: the gear stays pressed. */
  settingsOn?: boolean;
  onSettingsSection?(id: PaneId): void;
  onSettingsClose?(): void;
  /** The foot's profile key: opens the profile page (Settings › Profile). */
  onProfile?(): void;
  /** Downloads running or finished and not looked at yet; 0 hides the foot's Downloads key. */
  downloadsWaiting?: number;
  /** Open (or close) a list in the left pane: downloads, or the library (bookmarks, history, notes). */
  onPanel?(p: "bookmarks" | "history" | "downloads" | "notes" | "transcript"): void;
  /** The start page is showing (its foot button carries the "you are here" mark). */
  atStart?: boolean;
  /** Close the list open in the left pane (back to the tabs). */
  onClosePanel?(): void;
  /** The list open in the left pane, if any. */
  panel?: string | null;
  /** That list: its tabs and its body, shown in place of the tabs until closed. */
  sheet?: { head: React.ReactNode; body: React.ReactNode } | null;
  /** The foot's "+" (docs/plans/browser-workspace.md): make a tab, doc, task list, folder or
   *  space, ask Lens with the AI you use, and reopen recent docs. */
  make?: { docs: Doc[]; onCreate(kind: CreateKind): void; onOpenDoc(id: string): void; onTalk(route: TalkId, ask: string): void; open?: boolean };
  /** Tabs picked with Ctrl+click or Shift+click (docs/plans/tab-tools.md). */
  picked?: string[];
  /** Ctrl+click (toggle) or Shift+click (range) on a tab; `order` is the tabs as drawn. */
  onPick?(id: string, how: "toggle" | "range", order: string[]): void;
  /** Brings a saved folder's tabs back ("Save as a folder and close"). */
  onReopenFolder?(id: string): void;
}

export function Avatar({ url, title, size = 16 }: { url: string; title?: string; size?: number }) {
  const a = avatar(url, title);
  // The real icon when the core has fetched one; the letter avatar otherwise.
  const icon = useIcon(url);
  if (icon) return <img className="lb-av is-icon" src={icon} width={size} height={size} alt="" aria-hidden draggable={false} />;
  return (
    <span className="lb-av" style={{ width: size, height: size, fontSize: Math.round(size * 0.62), background: `hsl(${a.hue} 46% 42%)` }} aria-hidden>
      {a.letter}
    </span>
  );
}

/** A tile's short name: "Lens Music" reads as "Music" under its icon. */
const tileLabel = (t: string) => t.replace(/^Lens\s+/, "").replace(/\s*[·|–—-]\s.*$/, "");

/** Your picture, or your initials, or the person icon (the You menu's button and heading). */
export function YouPic({ you, size }: { you?: You; size: 26 | 36 }) {
  if (you?.picture) return <img className={`lb-you-pic s-${size}`} src={you.picture} alt="" aria-hidden draggable={false} />;
  return <span className={`lb-you-pic s-${size}${you?.initials ? "" : " is-icon"}`} aria-hidden>{you?.initials || <CircleUserRound size={size === 36 ? 20 : 16} />}</span>;
}

/** Keys in a pane menu: Escape closes it and returns to its button; Up and Down move, wrapping. */
function menuKeys(e: React.KeyboardEvent<HTMLElement>, close: () => void, back: HTMLElement | null) {
  if (e.key === "Escape") {
    e.preventDefault();
    close();
    back?.focus();
    return;
  }
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>("[role^=menuitem]")];
  const at = items.indexOf(document.activeElement as HTMLElement);
  items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
}

/** The small Lens cloud, still until its row is hovered. */
function LensMark() {
  return (
    <span className="lb-lens-mark" aria-hidden>
      <LensCloud />
    </span>
  );
}

type RowProps = Props & { arm(): void; stack: boolean; drag: React.MutableRefObject<string | null> };

/** Clears every drop mark in the pane (the line or the pair wash under a dragged tab). */
function clearDropMarks(from: Element | null | undefined) {
  from?.closest(".lb-side")?.querySelectorAll<HTMLElement>("[data-drop]").forEach((el) => { delete el.dataset.drop; delete el.dataset.side; });
}

/** The tab drawn after `el` in the pane (what "drop below this row" goes before), or null. */
function nextTabAfter(el: HTMLElement): string | null {
  const rows = Array.from(el.closest(".lb-scroll")?.querySelectorAll<HTMLElement>("[data-tab-id]") ?? []);
  const own = new Set(Array.from(el.matches("[data-tab-id]") ? [el] : el.querySelectorAll<HTMLElement>("[data-tab-id]"), (x) => x.dataset.tabId));
  let last = -1;
  rows.forEach((r, i) => { if (own.has(r.dataset.tabId)) last = i; });
  return rows[last + 1]?.dataset.tabId ?? null;
}

/** Drag handlers for a row in the pane: its top and bottom edges reorder (a line shows where),
 *  its middle pairs the dragged tab with it. On a lone tab the half under the pointer washes and
 *  is the side the dragged tab takes; on a side by side row (`split`) the whole row washes and the
 *  tab joins it, while it has room. `ids` are the tabs the row already shows. The icons-only
 *  pane draws no side by side rows, so there the middle doesn't pair. */
function rowDrop(p: RowProps, ids: string[], folder: string | null, split: boolean) {
  const where = (e: React.DragEvent<HTMLElement>, id: string | null) => {
    const r = e.currentTarget.getBoundingClientRect();
    const side = split ? "all" : e.clientX < r.left + r.width / 2 ? "left" : "right";
    // Only a drag the pane knows about (from the pane or the tab row) pairs, so a pair never
    // happens without its mark showing first.
    const pair = !!id && !p.stack && (split ? !!p.onJoin && canJoin(id, ids) : !!p.onPair && !ids.includes(id));
    return { zone: rowZone(e.clientY, r.top, r.height, pair), side };
  };
  const known = () => p.drag.current ?? p.dragging ?? null;
  return {
    onDragOver: (e: React.DragEvent<HTMLElement>) => {
      e.preventDefault();
      const id = known();
      if (!id || ids.includes(id)) return;
      e.stopPropagation();
      const { zone, side } = where(e, id);
      const el = e.currentTarget;
      if (el.dataset.drop !== zone || el.dataset.side !== side) {
        clearDropMarks(el);
        el.dataset.drop = zone;
        el.dataset.side = side;
      }
    },
    onDragLeave: (e: React.DragEvent<HTMLElement>) => {
      if (e.currentTarget.contains(e.relatedTarget as Node)) return;
      delete e.currentTarget.dataset.drop;
      delete e.currentTarget.dataset.side;
    },
    onDrop: (e: React.DragEvent<HTMLElement>) => {
      const id = e.dataTransfer.getData("text/lens-tab");
      const el = e.currentTarget;
      const { zone, side } = where(e, known() === id ? id : null);
      clearDropMarks(el);
      p.drag.current = null;
      p.onDragTab?.(null);
      if (!id) return;
      e.stopPropagation();
      if (ids.includes(id)) return;
      if (zone === "pair") {
        p.arm();
        return split ? p.onJoin?.(id, ids[0]) : p.onPair?.(id, ids[0], side === "left" ? "left" : "right");
      }
      // Dropped just below the row it already follows: it's in place, nothing moves (unless it
      // is going into another folder, where it goes before the tab that follows it).
      let to = zone === "after" ? moveAfter(id, nextTabAfter(el)) : { before: ids[0] };
      if (!to) {
        if ((p.view.state.tabs.find((t) => t.id === id)?.folderId ?? null) === folder) return;
        const own = el.closest(".lb-scroll")?.querySelector<HTMLElement>(`[data-tab-id="${CSS.escape(id)}"]`);
        to = { before: own ? nextTabAfter(own) : null };
      }
      p.arm();
      // Grouped by time or by site, the list sorts itself and a dragged tab would spring back to
      // its group. A drag says you want your own order, so grouping turns off (Make it yours ›
      // Group tabs turns it back on).
      if (p.prefs && p.prefs.group !== "none") p.onPrefs?.({ group: "none" });
      p.onDrop(id, to.before, folder);
    },
  };
}

/**
 * Where a tab dropped on `target` goes: before it when dropped on its top half, after it on its
 * bottom half (2026-12-09, Campton: "allow drag to reorder for tabs in the left pane"; a drop always
 * landed before the tab under it, so a tab could never move down by one). Returns the tab to place
 * it before, or null for the end. `order`: the space's tab ids in order. Pure, tested in
 * browserSidebar.test.ts.
 */
export function paneDropBefore(order: string[], moving: string, target: string, after: boolean): string | null {
  const rest = order.filter((id) => id !== moving);
  const i = rest.indexOf(target);
  if (i < 0) return target;
  return after ? rest[i + 1] ?? null : target;
}

function TabRow({ t, active, p, nested }: { t: Tab; active: boolean; p: RowProps; nested?: boolean }) {
  const sleeping = t.life === "sleeping" && !active;
  const label = tabLabel(t);
  const mini = p.view.pip === t.id && !active;
  const picked = !!p.picked?.includes(t.id);
  const vol = volumeMark(t);
  return (
    <div
      role="tab"
      data-tab-id={t.id}
      aria-selected={active}
      aria-label={p.stack ? `${label}${picked ? ", selected" : ""}${sleeping ? ", sleeping" : ""}${mini ? ", in the mini player" : t.audible ? ", playing" : ""}` : undefined}
      data-picked={picked || undefined}
      tabIndex={0}
      draggable
      style={tabHue(t)}
      className={`lb-tab${active ? " is-active" : ""}${picked ? " is-picked" : ""}${t.badge === "approve" ? " is-approve" : ""}${sleeping ? " is-sleeping" : ""}${nested ? " is-nested" : ""}${t.audible && !t.muted ? " is-audible" : ""}`}
      onClick={(e) => {
        const how = pickHow(e);
        if (how !== "plain" && p.onPick) { e.preventDefault(); p.onPick(t.id, how, domOrder(e.currentTarget.closest(".lb-scroll"))); return; }
        p.onActivate(t.id);
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); p.onActivate(t.id); }
        if (e.key === "Delete") { p.arm(); p.onClose(t.id); }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          // Move through the tab list without leaving it.
          e.preventDefault();
          const rows = Array.from(e.currentTarget.closest(".lb-scroll")?.querySelectorAll<HTMLElement>(".lb-tab") ?? []);
          rows[rows.indexOf(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
        }
      }}
      onAuxClick={(e) => e.button === 1 && p.onClose(t.id)}
      data-weight="light"
      onDragStart={(e) => { e.dataTransfer.setData("text/lens-tab", t.id); e.dataTransfer.effectAllowed = "move"; p.drag.current = t.id; p.onDragTab?.(t.id); }}
      onDragEnd={(e) => { p.drag.current = null; clearDropMarks(e.currentTarget); p.onDragTab?.(null); }}
      {...rowDrop(p, [t.id], t.folderId ?? null, false)}
    >
      {active && !p.stack ? <span className="lb-tab-mark" aria-hidden /> : null}
      {active && p.loading ? <Loader2 size={16} className="lb-spin lb-dim" aria-label="Loading" /> : <Avatar url={t.url} title={t.title} />}
      {p.stack ? null : (
        <>
          <span className="lb-tab-title">{label}</span>
          {vol ? <span className="lb-tab-vol lb-mono" aria-label={`Volume ${vol}`}>{vol}</span> : null}
          {t.badge === "approve" ? <span className="lb-pill">approve</span> : null}
          {(p.view.state.splits ?? []).some((x) => x.left === t.id || x.right === t.id || !!x.more?.includes(t.id)) ? <Columns2 size={12} className="lb-dim" aria-label="In split view" /> : null}
          {t.busy ? <span className="lb-dot is-amber" aria-label="Unsaved changes" /> : null}
          {mini ? <PictureInPicture2 size={12} className="lb-tab-mini" aria-label="Playing in the mini player" /> : null}
          {/* Quiet details: only while the row is hovered or focused. */}
          {sleeping ? <MoonStar size={12} className="lb-dim lb-tab-quiet" aria-label="Sleeping" /> : null}
          {t.audible || t.muted ? (
            <button data-weight="medium" className="lb-icon-btn sm lb-tab-quiet" aria-label={t.muted ? "Unmute tab" : "Mute tab"} onClick={(e) => { e.stopPropagation(); p.onMute(t.id, !t.muted); }}>
              {t.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
            </button>
          ) : null}
          <button data-weight="medium" className="lb-icon-btn sm lb-tab-act" aria-label={t.pinned ? "Unpin tab" : "Pin tab"} onClick={(e) => { e.stopPropagation(); p.arm(); p.onPin(t.id, !t.pinned); }}>
            {t.pinned ? <PinOff size={12} /> : <Pin size={12} />}
          </button>
          {p.onDuplicate ? (
            <button data-weight="medium" className="lb-icon-btn sm lb-tab-act" aria-label="Duplicate tab" onClick={(e) => { e.stopPropagation(); p.arm(); p.onDuplicate!(t.id); }}>
              <Copy size={12} />
            </button>
          ) : null}
          <button data-weight="medium" className="lb-icon-btn sm lb-tab-x" aria-label="Close tab" onClick={(e) => { e.stopPropagation(); p.arm(); p.onClose(t.id); }}>
            <X size={12} />
          </button>
        </>
      )}
    </div>
  );
}

/** Two to four tabs open side by side, drawn as one row (docs/plans/tab-pairs.md): two as two
 *  halves, three or four in a small grid laid out like the page (splitTiles). Click a part to open
 *  it, drag a part out to take it out of side by side, drop another tab on the row to add it. */
function SplitRow({ tabs, p, nested }: { tabs: Tab[]; p: RowProps; nested?: boolean }) {
  const activeId = p.view.state.activeTab;
  const n = tabs.length;
  const on = tabs.some((t) => t.id === activeId);
  const names = listNames(tabs.map(tabLabel));
  // Separate takes one tab out: the one on screen, or the last. With two that ends the pair.
  const out = tabs.find((t) => t.id === activeId) ?? tabs[n - 1];
  const part = (t: Tab, i: number) => {
    const active = t.id === activeId;
    const label = tabLabel(t);
    return (
      <div
        key={t.id}
        role="tab"
        data-tab-id={t.id}
        data-half={tilePlace(n, i)}
        aria-selected={active}
        aria-label={`${label}, side by side, ${tilePlace(n, i)}`}
        tabIndex={0}
        draggable
        data-weight="light"
        style={tabHue(t)}
        className={`lb-tab lb-pair-half${active ? " is-active" : ""}${t.life === "sleeping" && !active ? " is-sleeping" : ""}`}
        onClick={() => p.onActivate(t.id)}
        onAuxClick={(e) => e.button === 1 && p.onClose(t.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); p.onActivate(t.id); }
          if (e.key === "Delete") { p.arm(); p.onClose(t.id); }
          if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            const all = Array.from(e.currentTarget.closest(".lb-scroll")?.querySelectorAll<HTMLElement>(".lb-tab") ?? []);
            const parts = Array.from(e.currentTarget.parentElement?.querySelectorAll<HTMLElement>(".lb-pair-half") ?? []);
            const k = tileStep(n, i, e.key);
            const next = k !== null ? parts[k]
              : e.key === "ArrowDown" ? all[all.indexOf(parts[parts.length - 1]) + 1]
              : e.key === "ArrowUp" ? all[all.indexOf(parts[0]) - 1]
              : all[all.indexOf(e.currentTarget) + (e.key === "ArrowRight" ? 1 : -1)];
            next?.focus();
          }
        }}
        onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData("text/lens-tab", t.id); p.drag.current = t.id; p.onDragTab?.(t.id); }}
        onDragEnd={(e) => { p.drag.current = null; clearDropMarks(e.currentTarget); p.onDragTab?.(null); }}
      >
        {active && p.loading ? <Loader2 size={16} className="lb-spin lb-dim" aria-label="Loading" /> : <Avatar url={t.url} title={t.title} />}
        <span className="lb-tab-title">{label}</span>
      </div>
    );
  };
  return (
    <div
      role="group"
      aria-label={`Side by side: ${names}`}
      data-n={n}
      className={`lb-pair${on ? " is-active" : ""}${nested ? " is-nested" : ""}`}
      {...rowDrop(p, tabs.map((t) => t.id), tabs[0].folderId ?? null, true)}
    >
      {n === 2 ? <>{part(tabs[0], 0)}<span className="lb-pair-gap" aria-hidden />{part(tabs[1], 1)}</> : tabs.map(part)}
      {p.onUnpair ? (
        <button
          data-weight="medium"
          className="lb-icon-btn sm lb-pair-act"
          aria-label={n === 2 ? `Separate ${names}` : `Take ${tabLabel(out)} out of side by side`}
          data-tip="Separate"
          onClick={(e) => { e.stopPropagation(); p.arm(); p.onUnpair!(out.id); }}
        >
          <Unlink2 size={12} />
        </button>
      ) : null}
    </div>
  );
}

/** "A and B", "A, B and C". */
function listNames(names: string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** A list of tabs as rows: the tabs of one side by side split are one row. The icons-only pane
 *  keeps every tab its own tile. */
function Rows({ tabs, p, nested }: { tabs: Tab[]; p: RowProps; nested?: boolean }) {
  const rows: PaneRow<Tab>[] = p.stack ? tabs.map((tab) => ({ kind: "tab", tab })) : paneRows(tabs, p.view.state.splits);
  const activeId = p.view.state.activeTab;
  return (
    <>
      {rows.map((r) => (r.kind === "split"
        ? <SplitRow key={r.tabs.map((t) => t.id).join("|")} tabs={r.tabs} p={p} nested={nested} />
        : <TabRow key={r.tab.id} t={r.tab} active={r.tab.id === activeId} p={p} nested={nested} />))}
    </>
  );
}

/** The Lens row: one quiet line that opens to a few actions on your tabs, and the plan card. */
function LensRow({ p, duplicates }: { p: RowProps; duplicates: number }) {
  const [open, setOpen] = useState(false);
  const proposal = p.proposal ?? null;
  const applyRef = useRef<HTMLButtonElement>(null);
  const onPopover = p.onPopover;
  useEffect(() => {
    onPopover?.(p.stack && open);
  }, [onPopover, p.stack, open]);
  useEffect(() => {
    if (proposal) applyRef.current?.focus();
  }, [proposal]);
  const pick = (k: TabActionKind) => {
    setOpen(false);
    p.onPropose?.(k);
  };
  return (
    <div className={`lb-lens${open || proposal ? " is-open" : ""}`}>
      {p.stack ? (
        <button data-weight="medium" className="lb-stile lb-lens-tile" aria-label="Lens: tidy, group or summarise tabs" aria-expanded={open} aria-controls="lb-lens-actions" onClick={() => setOpen((o) => !o)}>
          <LensMark />
          {duplicates ? <span className="lb-stile-badge" aria-hidden>{duplicates}</span> : null}
        </button>
      ) : (
        <button data-weight="light" className="lb-lens-row" aria-expanded={open} aria-controls="lb-lens-actions" onClick={() => setOpen((o) => !o)}>
          <LensMark />
          <span className="lb-lens-text">Lens</span>
          <span className="lb-lens-hint">{duplicates ? `${duplicates} duplicate${duplicates === 1 ? "" : "s"}` : "Tidy · group · ask"}</span>
        </button>
      )}
      {open && !proposal ? (
        <div className="lb-lens-actions" id="lb-lens-actions" role="menu" aria-label="Lens tab actions">
          <button data-weight="light" role="menuitem" onClick={() => pick("tidy")}>Tidy tabs <kbd className="lb-kbd">Ctrl Shift K</kbd></button>
          <button data-weight="light" role="menuitem" onClick={() => pick("duplicates")} disabled={!duplicates}>Close duplicates{duplicates ? ` (${duplicates})` : ""}</button>
          <button data-weight="light" role="menuitem" onClick={() => pick("group-site")}>Group by site</button>
          {p.ai ? <button data-weight="light" role="menuitem" onClick={() => pick("summarise")}>Summarise open tabs</button> : null}
        </div>
      ) : null}
      {proposal ? (
        <div className="lb-plan" role="group" aria-label={`Lens plan: ${proposal.title}`}
          onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); p.onCancelProposal?.(); } }}>
          <div className="lb-plan-title">{proposal.title}</div>
          <ul className="lb-plan-list">
            {proposal.lines.slice(0, 8).map((l) => (
              <li key={`${l.id}:${l.detail}`}>
                <span className="lb-tab-title">{l.text}</span>
                {l.detail ? <span className="lb-mono lb-dim">{l.detail}</span> : null}
              </li>
            ))}
            {proposal.lines.length > 8 ? <li className="lb-dim">and {proposal.lines.length - 8} more</li> : null}
          </ul>
          <p className="lb-plan-note">Nothing changes until you apply. Closed tabs can be reopened with Ctrl Shift T.</p>
          <div className="lb-plan-actions">
            <button data-weight="medium" className="lb-btn lb-btn-sm lb-btn-ghost" onClick={p.onCancelProposal}>Cancel</button>
            <button data-weight="heavy" ref={applyRef} className="lb-btn lb-btn-sm lb-btn-primary" onClick={p.onApplyProposal}>Apply</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function Sidebar(props: Props) {
  const s = props.view.state;
  const prefs = props.prefs ?? DEFAULT_SIDEBAR;
  const stack = prefs.mode === "stack";
  const m = sidebarModel(s);
  const now = props.now ?? Date.now();
  // Reorders glide (FLIP): remember where every row is just before a change, then move each one
  // from there to its new place once React has laid the list out again.
  const listRef = useRef<HTMLDivElement>(null);
  const flip = useRef<FlipCapture | null>(null);
  const arm = () => {
    flip.current = captureFlip(listRef.current?.querySelectorAll(".lb-tab:not(.lb-pair-half), .lb-pair, .lb-folder-head"));
  };
  const drag = useRef<string | null>(null);
  const p: RowProps = { ...props, arm, stack, drag };
  // A drag that ended anywhere (dropped elsewhere, released outside, cancelled with Esc) leaves no mark behind.
  useEffect(() => {
    if (props.dragging) return;
    drag.current = null;
    document.querySelectorAll<HTMLElement>(".lb-side [data-drop]").forEach((el) => { delete el.dataset.drop; delete el.dataset.side; });
  }, [props.dragging]);

  // Find a tab: the funnel in the foot (or Ctrl Shift A) opens it above the list, with Lens's tab actions.
  const [find, setFind] = useState("");
  const [findOpen, setFindOpen] = useState(false);
  const findRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!props.findSignal) return;
    setFindOpen(true);
    requestAnimationFrame(() => findRef.current?.focus());
  }, [props.findSignal]);
  const q = find.trim().toLowerCase();
  // The page on screen always stays listed, whatever the filter says.
  const match = (t: Tab) => !q || t.id === s.activeTab || tabLabel(t).toLowerCase().includes(q) || hostOf(t.url).includes(q);

  // A side by side pair stays one row even when grouping would put its tabs apart.
  const sections = useMemo(() => keepPairsTogether(tabSections(m.loose.filter(match), prefs.group, now), s.splits), [m.loose, prefs.group, now, q, s.splits]); // eslint-disable-line react-hooks/exhaustive-deps
  const duplicates = duplicateTabs(s).length;
  const [spaceMenu, setSpaceMenu] = useState(false);
  const youRef = useRef<HTMLButtonElement>(null);
  const [plusMenu, setPlusMenu] = useState(false);
  const plusRef = useRef<HTMLButtonElement>(null);
  const top = props.paneTop;
  const youBadge = props.badge !== "lens";
  // Floating on hover, the hide key docks the pane instead (2026-12-06, Campton: a full "extend
  // pane" button, and everything else in the floating pane clicks as usual).
  const hideKey = (cls: string) =>
    props.peeking ? (
      <button data-weight="medium" className={`lb-icon-btn lb-keep-open${cls}`} aria-label="Keep the pane open" onClick={props.onKeepOpen}><PanelLeftOpen size={16} /></button>
    ) : (
      <button data-weight="medium" className={`lb-icon-btn${cls}`} aria-label="Hide sidebar" onClick={p.onCollapse}><PanelLeft size={16} /></button>
    );
  // The menu carries the foot's keys whenever the foot is hidden, whichever mark sits on top.
  const fullMenu = youBadge || props.showFoot === false;
  // The settings gear stays pressed while any section but Profile is open.
  const gearOn = props.settingsOn ?? (!!props.settings && props.settings !== "you");
  // One gear, always at the bottom left of the pane, whatever else the foot shows (2026-12-08,
  // Campton: it must never go missing). It used to sit at the top right, and left with the top
  // row's keys when the address moved into the pane.
  const gear = p.onSettings ? <FootBtn label="Browser settings" gear on={gearOn} onClick={p.onSettings}><Settings size={16} /></FootBtn> : null;
  const holdFns = useHold((el, hover) => props.onNewHold?.(el, hover));
  const hold = props.onNewHold ? holdFns : {};
  const bareDrag = useMemo(() => dragFromBare(isBareTabSpace), []);
  const storeBadges = useStoreBadges();

  const layoutKey = [...m.pinned, ...m.folders.flatMap((f) => [{ id: `${f.folder.id}:${f.folder.collapsed}` }, ...f.tabs]), ...m.loose].map((t) => t.id).join(",") + `|${prefs.group}|${q}|${(s.splits ?? []).map((x) => members(x).join("+")).join(",")}`;
  useLayoutEffect(() => {
    flip.current?.play({ mode: "move", duration: "base" });
    flip.current = null;
  }, [layoutKey]);

  const space = s.spaces.find((x) => x.id === s.activeSpace);
  // A pinned tab already drawn as its own tile in the pane (icons only, or with the tab row off)
  // drops its bookmark tile so it isn't there twice. With the tab row on, pinned tabs sit in that
  // row, so the bookmark tile stays and lights up while its page is open (2026-12-09, Campton:
  // "pinned tabs fail to show when open", YouTube vanished from the tiles once opened).
  const openUrls = new Set(stack || !props.pinsInRow ? m.pinned.map((t) => t.url) : []);
  const pins = s.bookmarks.filter((b) => !openUrls.has(b.url)).slice(0, Math.max(0, stack ? 6 - m.pinned.length : 8));
  const dropLoose = (e: React.DragEvent) => {
    const id = e.dataTransfer.getData("text/lens-tab");
    if (id) { arm(); props.onDrop(id, null, null); }
  };
  const foldersShown = m.folders.filter((f) => !q || f.tabs.some(match) || f.folder.name.toLowerCase().includes(q));
  // Counts the pinned tiles too, so a pinned page on screen never reads "Tabs 0".
  const libOpen = props.panel === "bookmarks" || props.panel === "history" || props.panel === "notes";
  // Pinned tabs opened from their pin while this window is up; closing one (asleep again) drops it.
  const [pinOpened, setPinOpened] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    const id = s.activeTab;
    const on = new Set(m.pinned.filter((t) => t.life !== "sleeping" || t.id === id).map((t) => t.id));
    setPinOpened((cur) => {
      const next = new Set([...cur].filter((x) => on.has(x)));
      if (id && m.pinned.some((t) => t.id === id)) next.add(id);
      return next.size === cur.size && [...next].every((x) => cur.has(x)) ? cur : next;
    });
  }, [s.activeTab, m.pinned.map((t) => `${t.id}:${t.life}`).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const pinnedOpen = openPinned(m.pinned, s.activeTab, pinOpened).filter(match);
  // The icon rail keeps every pinned tab as a tile, unless they're hidden: then only open ones.
  const railPins = props.pinsHidden ? openPinned(m.pinned, s.activeTab, pinOpened) : m.pinned;
  // The count is what the list holds: with pinned tabs up in the tab row, only the open ones list
  // here, so a pinned page that is asleep up there no longer counts (0.7.2 real-PC check: the list
  // showed 1 tab under "Tabs 2").
  const listedPins = props.pinsInRow ? openPinned(m.pinned, s.activeTab, pinOpened).length : m.pinned.length;
  const tabCount = listedPins + m.loose.length + m.folders.reduce((n, f) => n + f.tabs.length, 0);

  // ---- Icons only: a narrow stack of tiles ----
  if (stack) {
    return (
      <nav className="lb-side is-stack" aria-label="Tabs and spaces">
        <div className="lb-side-top">
          {props.onPrefs ? (
            <button data-weight="medium" className="lb-icon-btn" aria-label="Show tab titles" aria-pressed onClick={() => props.onPrefs!({ mode: "full" })}>
              <ChevronsRight size={14} />
            </button>
          ) : null}
        </div>
        <button data-weight="medium" className="lb-stile" aria-label="Find a tab (Ctrl Shift A)" onClick={() => props.onPrefs?.({ mode: "full" })}>
          <Search size={15} />
        </button>
        {railPins.length || pins.length ? (
          <div className="lb-stiles" aria-label="Pinned">
            {railPins.map((t) => (
              <button data-weight="medium" key={t.id} className={`lb-stile${t.id === s.activeTab ? " is-active" : ""}`} aria-label={`Pinned: ${tabLabel(t)}`} aria-current={t.id === s.activeTab ? "page" : undefined} onClick={() => p.onActivate(t.id)} onAuxClick={(e) => e.button === 1 && p.onClose(t.id)}>
                <Avatar url={t.url} title={t.title} size={18} />
              </button>
            ))}
            {pins.map((b) => (
              <button data-weight="medium" key={b.id} className="lb-stile is-bookmark" aria-label={b.title || b.url} onClick={(e) => p.onOpenUrl(b.url, e.ctrlKey || e.metaKey)} onAuxClick={(e) => e.button === 1 && p.onOpenUrl(b.url, true)}>
                <Avatar url={b.url} title={b.title} size={18} />
              </button>
            ))}
          </div>
        ) : null}
        {p.locked ? null : <LensRow p={p} duplicates={duplicates} />}
        <div className="lb-scroll" ref={listRef} role="tablist" aria-orientation="vertical" aria-label="Open tabs" {...bareDrag}>
          <div className="lb-tabs-zone" onDragOver={(e) => e.preventDefault()} onDrop={dropLoose}>
            {sections.map((sec) => (
              <div key={sec.id} className="lb-section" role="presentation">
                {sec.label ? <div className="lb-section-gap" aria-hidden /> : null}
                {sec.tabs.map((t) => <TabRow key={t.id} t={t} active={t.id === s.activeTab} p={p} />)}
              </div>
            ))}
            {props.lensTabs}
            <button data-weight="medium" className="lb-stile lb-new-tab" aria-label="New tab" onClick={p.onNewTab}><Plus size={14} /></button>
          </div>
          <div className="lb-folders" aria-label="Folders">
            {m.folders.map(({ folder, tabs }) => (
              <div key={folder.id} data-folder-id={folder.id} className="lb-folder" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const id = e.dataTransfer.getData("text/lens-tab"); if (id) { e.stopPropagation(); arm(); props.onDrop(id, null, folder.id); } }}>
                <button data-weight="light" className="lb-stile lb-folder-head" aria-expanded={!folder.collapsed} aria-label={`Folder ${folder.name}, ${tabs.length} tabs`} onClick={() => { arm(); p.onToggleFolder(folder.id); }}>
                  <FolderIcon size={15} />
                </button>
                {(folder.collapsed ? tabs.filter((t) => t.id === s.activeTab) : tabs).map((t) => <TabRow key={t.id} t={t} active={t.id === s.activeTab} p={p} nested />)}
              </div>
            ))}
          </div>
        </div>
        {/* The settings gear: always here, at the bottom left, in every shape of the pane (2026-12-08, Campton). */}
        <div className="lb-side-foot">
          {gear}
        </div>
      </nav>
    );
  }

  // ---- The left pane: everything lives here (no pane on the right) ----
  return (
    <nav className="lb-side is-home" aria-label="Tabs and spaces">
      <div className={`lb-side-top${top ? " has-keys" : ""}`} data-tauri-drag-region>
        {top?.lightsStart ? props.corner : null}
        {/* Floating on hover, the keep-open key takes the spot the pointer lands on (where Show sidebar
            was) and your menu steps aside; once docked, the key goes back to its usual seat
            (2026-12-07, Campton). */}
        {top || props.peeking ? hideKey(top ? "" : " is-lead") : null}
        <div className={`lb-hspace-wrap${top && !youBadge && s.spaces.length < 2 && props.showFoot !== false ? " is-gone" : ""}`}>
          {/* Your picture (2026-12-05, Campton): it opens the You menu, which holds your spaces and
              what the pane's foot used to (start page, library, store, settings). The Lens mark
              instead when you'd rather (Make it yours › Layout); never another browser's name. */}
          <button
            data-weight="medium"
            ref={youRef}
            className={`lb-space-btn lb-hspace${youBadge ? " is-you" : ""}${youBadge || s.spaces.length > 1 ? "" : " is-solo"}`}
            aria-label={youBadge ? `${props.you?.name ?? "You"}: your menu${props.downloadsWaiting ? `, ${props.downloadsWaiting} new ${props.downloadsWaiting === 1 ? "download" : "downloads"}` : ""}` : `Space: ${spaceLabel(space?.name)}. Switch space`}
            aria-haspopup="menu"
            aria-expanded={spaceMenu}
            onClick={() => setSpaceMenu((o) => !o)}
          >
            {youBadge ? <YouPic you={props.you} size={26} /> : <LensLogo size={26} />}
            {youBadge && props.badgeLabel !== "none" ? (
              <span className="lb-space-name lb-you-label">{props.badgeLabel === "name" ? (props.you?.name ?? "You") : spaceLabel(space?.name)}</span>
            ) : null}
            {youBadge && props.downloadsWaiting ? <span className="lb-you-dot" aria-hidden /> : null}
            {fullMenu || s.spaces.length > 1 ? <ChevronDown size={14} className={`lb-dim${spaceMenu ? " is-up" : ""}`} /> : null}
          </button>
          {spaceMenu ? (
            <div
              className={`lb-space-menu${fullMenu ? " lb-you-menu" : ""}`}
              role="menu"
              aria-label={youBadge ? "You" : "Spaces"}
              onKeyDown={(e) => menuKeys(e, () => setSpaceMenu(false), youRef.current)}
              onBlur={(e) => { if (!e.currentTarget.parentElement?.contains(e.relatedTarget as Node)) setSpaceMenu(false); }}
            >
              {youBadge ? (
                <button data-weight="light" role="menuitem" className="lb-you-head" autoFocus onClick={() => { setSpaceMenu(false); props.onProfile?.(); }}>
                  <YouPic you={props.you} size={26} />
                  <span className="lb-tab-title lb-you-name">{props.you?.name ?? "You"}</span>
                </button>
              ) : null}
              {!youBadge || s.spaces.length > 1 ? (
                <>
                  {youBadge ? <div className="lb-rule" role="separator" /> : null}
                  {s.spaces.map((sp, i) => (
                    <button data-weight="light" key={sp.id} role="menuitemradio" aria-checked={sp.id === s.activeSpace} autoFocus={!youBadge && i === 0} className={sp.id === s.activeSpace ? "is-on" : ""} onClick={() => { setSpaceMenu(false); p.onSpace(sp.id); }}>
                      <span className="lb-tab-title">{spaceLabel(sp.name)}</span>
                      {sp.locked && !(props.view.unlocked ?? []).includes(sp.id) ? <Lock size={12} className="lb-dim" aria-label="Locked" /> : null}
                      {youBadge && sp.id === s.activeSpace ? <Check size={13} className="lb-you-check" aria-hidden /> : null}
                    </button>
                  ))}
                </>
              ) : null}
              <div className="lb-rule" role="separator" />
              <button data-weight="light" role="menuitem" onClick={() => { setSpaceMenu(false); p.onNewSpace(); }}><Plus size={13} /> New space</button>
              {p.onLock ? (
                <button data-weight="light" role="menuitem" onClick={() => { setSpaceMenu(false); p.onLock!(); }}>{p.locked ? <LockOpen size={13} /> : <Lock size={13} />} {p.locked ? "Unlock this space" : "Lock this space"}</button>
              ) : null}
              {p.onUnlockForever && space?.locked && !p.locked ? (
                <button data-weight="light" role="menuitem" onClick={() => { setSpaceMenu(false); p.onUnlockForever!(); }}><LockOpen size={13} /> Remove the lock</button>
              ) : null}
              {fullMenu ? (
                <>
                  <div className="lb-rule" role="separator" />
                  <button data-weight="light" role="menuitem" onClick={() => { setSpaceMenu(false); (props.onHome ?? p.onNewTab)(); }}><House size={13} /> Start page</button>
                  {props.onPanel ? (
                    <>
                      <button data-weight="light" role="menuitem" onClick={() => { setSpaceMenu(false); props.onPanel!("bookmarks"); }}><Bookmark size={13} /> Bookmarks</button>
                      <button data-weight="light" role="menuitem" onClick={() => { setSpaceMenu(false); props.onPanel!("history"); }}><History size={13} /> History</button>
                      <button data-weight="light" role="menuitem" onClick={() => { setSpaceMenu(false); props.onPanel!("notes"); }}><StickyNote size={13} /> Notes</button>
                      <button data-weight="light" role="menuitem" onClick={() => { setSpaceMenu(false); props.onPanel!("downloads"); }}>
                        <Download size={13} /> Downloads
                        {props.downloadsWaiting ? <span className="lb-hcount lb-push">{props.downloadsWaiting} new</span> : null}
                      </button>
                    </>
                  ) : null}
                  <div className="lb-rule" role="separator" />
                  {props.onStore ? <button data-weight="light" role="menuitem" onClick={() => { setSpaceMenu(false); props.onStore!(); }}><Store size={13} /> Lens Store</button> : null}
                  {p.onSettings ? <button data-weight="light" role="menuitem" onClick={() => { setSpaceMenu(false); p.onSettings!(); }}><Settings size={13} /> Settings</button> : null}
                </>
              ) : null}
              {props.onPrefs ? (
                <button data-weight="light" role="menuitem" onClick={() => { setSpaceMenu(false); props.onPrefs!({ mode: "stack" }); }}><ChevronsLeft size={13} /> Icons only</button>
              ) : null}
            </div>
          ) : null}
        </div>
        {top ? (
          <span className="lb-side-keys lb-push">{top.keys}</span>
        ) : (
          <>
            {props.peeking ? <span className="lb-push" /> : hideKey(" lb-push")}
          </>
        )}
        {top?.lightsStart ? null : props.corner}
      </div>
      {top ? (
        // The address lives here, under the keys; page tools (zoom, reader...) only while they apply.
        <div className="lb-side-addr">
          {top.address}
          {top.loading ? <span className="lb-loadbar" role="status" aria-label="Loading page" /> : null}
          <div className="lb-side-tools">{top.tools}</div>
        </div>
      ) : null}

      {props.settings && !props.sheet ? (
        // Settings: the pane slides from your tabs into its sections, the page area shows the open
        // one. "Tabs" slides back.
        <div className="lb-side-store lb-side-settings" key="settings">
          <SettingsNav pane={props.settings} onPane={(id) => props.onSettingsSection?.(id)} onBack={props.onSettingsClose} />
        </div>
      ) : props.store && !props.sheet ? (
        // The Lens Store: the pane slides from your tabs into the store's sections, and the page
        // area shows the store. "Tabs" slides back.
        <div className="lb-side-store" key="store">
          <button data-weight="medium" className="lb-store-back" onClick={props.onStoreClose}>
            <ChevronLeft size={15} />
            <span>Tabs</span>
          </button>
          <StoreNav section={props.store} onSection={(id) => props.onStoreSection?.(id)} badges={storeBadges} label="Lens Store" />
        </div>
      ) : props.sheet && !libOpen ? (
        // Downloads, notes from a page or captions: they open here, in the left pane.
        <div className="lb-side-sheet">
          {props.sheet.head}
          <div className="lb-side-sheet-body">{props.sheet.body}</div>
        </div>
      ) : (
        <>
          {/* With the address in the pane, it stands in for Search anything. */}
          {top ? null : (
            <>
            {props.searchBox ?? (
              <button data-weight="medium" className="lb-hsearch" onClick={p.onSearch}>
                <Search size={14} aria-hidden />
                <span>Search anything</span>
                <kbd className="lb-kbd lb-push">Ctrl L</kbd>
              </button>
            )}
            </>
          )}
          {props.showTiles !== false && pins.length ? (
            <div className="lb-htiles" aria-label="Pinned sites">
              {pins.map((b) => {
                // Open and loaded: a dot under it; on screen: lit. A pinned tab that's asleep reads as kept, not open.
                const open = openTabFor(s, b.url);
                const loaded = !!open && s.tabs.find((t) => t.id === open)?.life !== "sleeping";
                return <Tile key={b.id} url={b.url} title={b.title} label={tileLabel(b.title || hostOf(b.url))} active={!!open && open === s.activeTab} live={loaded} onClick={(e) => p.onOpenUrl(b.url, e.ctrlKey || e.metaKey)} onAux={() => p.onOpenUrl(b.url, true)} />;
              })}
            </div>
          ) : null}

          {findOpen ? (
            <label className="lb-find">
              <ListFilter size={14} aria-hidden />
              <input
                ref={findRef}
                value={find}
                placeholder="Find a tab"
                aria-label="Find a tab"
                onChange={(e) => setFind(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") { e.preventDefault(); setFind(""); setFindOpen(false); }
                  if (e.key === "Enter") {
                    const first = sections.flatMap((x) => x.tabs)[0] ?? foldersShown.flatMap((f) => f.tabs.filter(match))[0];
                    if (first) { p.onActivate(first.id); setFind(""); setFindOpen(false); }
                  }
                  if (e.key === "ArrowDown") { e.preventDefault(); listRef.current?.querySelector<HTMLElement>(".lb-tab")?.focus(); }
                }}
              />
              <button data-weight="medium" className="lb-icon-btn sm" aria-label="Close find" onClick={() => { setFind(""); setFindOpen(false); }}><X size={12} /></button>
            </label>
          ) : null}
          {!p.locked && (findOpen || props.proposal) ? <LensRow p={p} duplicates={duplicates} /> : null}

          <div className="lb-scroll" ref={listRef} role="tablist" aria-orientation="vertical" aria-label="Open tabs" {...bareDrag}>
            <div className="lb-tabs-zone" onDragOver={(e) => e.preventDefault()} onDrop={dropLoose}>
              <div className="lb-hlabel">
                <span>Tabs</span>
                <span className="lb-hcount lb-push">{tabCount}</span>
                {/* Just the count and +: find, folders and the library are in the hold + list and the You menu (2026-12-05, Campton). */}
                {props.newMenu ? (
                  <span className="lb-plus-wrap">
                    <button data-weight="medium" ref={plusRef} className={`lb-icon-btn sm${plusMenu ? " is-on" : ""}`} aria-label="New" aria-haspopup="menu" aria-expanded={plusMenu} onClick={() => setPlusMenu((o) => !o)}><Plus size={14} /></button>
                    {plusMenu ? (
                      <div className="lb-space-menu lb-plus-menu" role="menu" aria-label="New" onKeyDown={(e) => menuKeys(e, () => setPlusMenu(false), plusRef.current)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setPlusMenu(false); }}>
                        <button data-weight="light" role="menuitem" autoFocus onClick={() => { setPlusMenu(false); p.onNewTab(); }}><Plus size={13} /> New tab <kbd className="lb-kbd lb-push">Ctrl T</kbd></button>
                        <button data-weight="light" role="menuitem" onClick={() => { setPlusMenu(false); props.onNewFolder(); }}><FolderPlus size={13} /> New folder</button>
                        <button data-weight="light" role="menuitem" onClick={() => { setPlusMenu(false); p.onNewSpace(); }}><Columns2 size={13} /> New space</button>
                        {props.ai && props.onNewChat ? <button data-weight="light" role="menuitem" onClick={() => { setPlusMenu(false); props.onNewChat!(); }}><SquarePen size={13} /> New chat with Lens</button> : null}
                      </div>
                    ) : null}
                  </span>
                ) : (
                  <button data-weight="medium" className="lb-icon-btn sm" aria-label="New tab" aria-description={props.onNewHold ? "Rest the pointer here or right-click for more" : undefined} data-no-tip={props.onNewHold ? true : undefined} onClick={p.onNewTab} {...hold}><Plus size={14} /></button>
                )}
              </div>
              {/* Pinned tabs live in the tab row under the address bar as icons (2026-12-06, Campton).
                  Only with that row off do they sit here, at the top of Tabs. */}
              {m.pinned.length && !props.pinsInRow ? (
                <div className="lb-htiles lb-pinrow" aria-label="Pinned tabs">
                  {m.pinned.map((t) => (
                    <Tile key={t.id} tabId={t.id} asleep={t.life === "sleeping" && t.id !== s.activeTab} live={t.life !== "sleeping"} url={t.url} title={t.title} label={tileLabel(tabLabel(t))} active={t.id === s.activeTab} onClick={() => p.onActivate(t.id)} onAux={() => p.onClose(t.id)} onX={t.life !== "sleeping" || t.id === s.activeTab ? () => { p.arm(); p.onClose(t.id); } : undefined} />
                  ))}
                </div>
              ) : null}
              {libOpen && props.sheet ? (
                // The Library slides down right under its button, above your tabs. Its × or Escape
                // closes it (2026-12-08, Campton: opened from your menu, there was no way to close it).
                <div className="lb-lib-drawer" role="region" aria-label="Library" onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); props.onClosePanel?.(); } }}>
                  {props.sheet.head}
                  <div className="lb-lib-drawer-body">{props.sheet.body}</div>
                </div>
              ) : null}
              {/* With pinned tabs up in the tab row, the ones that are open also list here, first. */}
              {props.pinsInRow && pinnedOpen.length ? (
                <div className="lb-section lb-section-pinned" role="presentation" aria-label="Open pinned tabs">
                  <Rows tabs={pinnedOpen} p={p} />
                </div>
              ) : null}
              {sections.map((sec) => (
                <div key={sec.id} className="lb-section" role="presentation">
                  {sec.label && prefs.group === "site" ? <div className="lb-section-label">{sec.label}</div> : null}
                  <Rows tabs={sec.tabs} p={p} />
                </div>
              ))}
              {props.lensTabs}
              {q && !sections.some((x) => x.tabs.length) && !foldersShown.length ? <p className="lb-find-none">No tab matches “{find}”.</p> : null}
            </div>

            {/* Folders are boxed groups. Drop a tab on one to file it. */}
            <div className="lb-folders" aria-label="Folders">
              {foldersShown.map(({ folder, tabs, badges }) => {
                const filtered = q ? tabs.filter(match) : tabs;
                const open = !folder.collapsed || (!!q && filtered.length > 0);
                // A collapsed folder still shows the page on screen, alone.
                const shown = open ? filtered : tabs.filter((t) => t.id === s.activeTab);
                return (
                  <div
                    key={folder.id}
                    data-folder-id={folder.id}
                    className="lb-folder"
                    onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add("is-drop"); }}
                    onDragLeave={(e) => e.currentTarget.classList.remove("is-drop")}
                    onDrop={(e) => {
                      e.currentTarget.classList.remove("is-drop");
                      const id = e.dataTransfer.getData("text/lens-tab");
                      if (id) { e.stopPropagation(); arm(); props.onDrop(id, null, folder.id); }
                    }}
                  >
                    {(() => {
                      // A folder saved with "Save as a folder and close" holds its tabs out of sight;
                      // a click on its name brings them back, asleep.
                      const saved = s.tabs.filter((t) => t.folderId === folder.id && !!t.archivedMs).length;
                      const reopen = saved > 0 && tabs.length === 0 && !!props.onReopenFolder;
                      return (
                        <button
                          data-weight="light"
                          className={`lb-folder-head${reopen ? " is-saved" : ""}`}
                          aria-expanded={reopen ? undefined : open}
                          aria-label={reopen ? `Folder ${folder.name}, ${saved} saved tabs. Open them` : undefined}
                          onClick={() => { arm(); if (reopen) props.onReopenFolder!(folder.id); else p.onToggleFolder(folder.id); }}
                        >
                          <FolderIcon size={14} className="lb-folder-ic" />
                          <span className="lb-folder-name">{folder.name}</span>
                          {reopen ? null : open ? <ChevronUp size={12} className="lb-dim" /> : <ChevronDown size={12} className="lb-dim" />}
                          {badges ? <span className="lb-pill">approve</span> : null}
                          <span className="lb-hcount lb-push">{reopen ? `${saved} saved` : tabs.length}</span>
                        </button>
                      );
                    })()}
                    <Rows tabs={shown} p={p} nested />
                  </div>
                );
              })}
            </div>

            {props.ai && prefs.showChats ? (
              <div className="lb-hchats" aria-label="Chats with Lens">
                <div className="lb-hlabel">
                  <span>Chats</span>
                  <button data-weight="medium" className="lb-icon-btn sm lb-push" aria-label="New chat with Lens" onClick={props.onNewChat}><SquarePen size={ICON.sm} /></button>
                </div>
                {props.chats.length ? (
                  props.chats.slice(0, 8).map((c) => (
                    <button data-weight="light" key={c.id} className={`lb-hchat${c.id === props.activeChat ? " is-active" : ""}`} aria-current={c.id === props.activeChat ? "page" : undefined} onClick={() => props.onChat(c.id)}>
                      <span className="lb-tab-title">{c.title}</span>
                      {c.id === props.activeChat && props.awaiting ? <span className="lb-pill">approve</span> : null}
                      <span className="lb-hcount">{chatTime(c.at, props.now)}</span>
                    </button>
                  ))
                ) : (
                  <button data-weight="light" className="lb-hchat is-empty" onClick={props.onNewChat}>
                    <span className="lb-tab-title">No chats yet. Ask Lens about a page, or give it a task.</span>
                  </button>
                )}
              </div>
            ) : null}
          </div>
        </>
      )}

      {prefs.showMedia && props.media ? (
        <div className="lb-mini-player" aria-label="Playing">
          <Avatar url={props.media.url} title={props.media.title} size={16} />
          <button data-weight="light" className="lb-mini-go lb-tab-title" aria-label={`Go to ${props.media.title}`} onClick={() => p.onActivate(props.media!.id)}>{props.media.title}</button>
          <button data-weight="medium" className="lb-icon-btn sm" aria-label="Play or pause" onClick={() => void mediaCmd(props.media!.id, "toggle").catch(oops("play or pause"))}><Pause size={12} /></button>
          <button data-weight="medium" className="lb-icon-btn sm" aria-label={props.media.muted ? "Unmute" : "Mute"} onClick={() => props.onMute(props.media!.id, !props.media!.muted)}>{props.media.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}</button>
        </div>
      ) : null}

      {/* The foot, like a signed-in browser's corner (2026-12-04, Campton): you (your spaces), home,
          the Lens Store and settings. Downloads appears only while something is downloading or a
          finished file hasn't been looked at yet. */}
      {props.showFoot === false ? null : (
      <div className="lb-side-foot lb-hfoot">
        {gear}
        <FootBtn label={`You and your space: ${spaceLabel(space?.name)}`} on={props.onProfile ? props.settings === "you" : spaceMenu} onClick={props.onProfile ?? (() => setSpaceMenu((o) => !o))}><CircleUserRound size={17} /></FootBtn>
        <FootBtn label="Start page" on={!!props.atStart} onClick={props.onHome ?? p.onNewTab}><House size={16} />{props.atStart ? <span className="lb-tab-mark is-foot" aria-hidden /> : null}</FootBtn>
        {props.onStore ? <FootBtn label="Lens Store: apps, plugins, games, wallpapers and themes" on={!!props.storeOpen} onClick={props.onStore}><Store size={16} /></FootBtn> : null}
        {props.downloadsWaiting ? (
          <FootBtn label={`Downloads: ${props.downloadsWaiting} new`} on={props.panel === "downloads"} onClick={() => props.onPanel?.("downloads")}>
            <Download size={16} />
            <span className="lb-foot-dot" aria-hidden />
          </FootBtn>
        ) : null}
        {props.make ? (
          <span className="lb-push">
            <CreateFlyout docs={props.make.docs} ai={!!props.ai} onCreate={props.make.onCreate} onOpenDoc={props.make.onOpenDoc} onTalk={props.make.onTalk} initialOpen={props.make.open} />
          </span>
        ) : null}
      </div>
      )}
      {/* With the foot's other buttons off (the default layout), the gear and the "+" keep a slim row. */}
      {props.showFoot === false && (gear || props.make) ? (
        <div className="lb-side-foot lb-make-row">
          {gear}
          <span className="lb-push" />
          {props.make ? <CreateFlyout docs={props.make.docs} ai={!!props.ai} onCreate={props.make.onCreate} onOpenDoc={props.make.onOpenDoc} onTalk={props.make.onTalk} initialOpen={props.make.open} /> : null}
        </div>
      ) : null}
      {props.grip}
    </nav>
  );
}

function FootBtn({ label, on, gear, onClick, children }: { label: string; on?: boolean; gear?: boolean; onClick(): void; children: React.ReactNode }) {
  return (
    <button data-weight="medium" className={`lb-icon-btn lb-foot-btn${on ? " is-on" : ""}${gear ? " lb-gear" : ""}`} aria-label={label} aria-pressed={on === undefined ? undefined : on} onClick={onClick}>
      {children}
    </button>
  );
}

/** A site's real icon on a plate tinted with the icon's own colour (the new tab's tiles). */
export function SiteIcon({ url, title, size = 22 }: { url: string; title?: string; size?: number }) {
  const tint = useTint(url);
  return (
    <span className="lb-plate" style={tint ? ({ "--lb-tint": tint } as React.CSSProperties) : undefined} aria-hidden>
      <Avatar url={url} title={title} size={size} />
    </span>
  );
}

/**
 * A pinned tab or bookmark: its real icon on a plate tinted with the icon's own colour. A pinned tab
 * that isn't loaded shows just its icon, so it reads as kept, not open (2026-12-06, Campton). It
 * carries its tab id, so a right-click gives the tab's menu (Unpin and the rest).
 */
function Tile({ url, title, label, active, asleep, live, tabId, onClick, onAux, onX }: { url: string; title: string; label: string; active?: boolean; asleep?: boolean; live?: boolean; tabId?: string; onClick(e: React.MouseEvent): void; onAux(): void; onX?(): void }) {
  const tint = useTint(url);
  // Hovered, an icon-only pin grows to a full tile and nudges its neighbours along (2026-12-06,
  // Campton); a click opens it. The width changes in one frame and FLIP glides everything there.
  const btn = useRef<HTMLButtonElement>(null);
  const flip = useRef<FlipCapture | null>(null);
  const [wide, setWide] = useState(false);
  const grow = (on: boolean) => {
    if (!asleep || on === wide) return;
    flip.current = captureFlip(btn.current?.parentElement?.children);
    setWide(on);
  };
  useLayoutEffect(() => {
    flip.current?.play({ mode: (el) => (el === btn.current ? "clip" : "move") });
    flip.current = null;
  }, [wide]);
  return (
    <button
      data-weight="medium"
      ref={btn}
      onPointerEnter={() => grow(true)}
      onPointerLeave={() => grow(false)}
      onFocus={() => grow(true)}
      onBlur={() => grow(false)}
      className={`lb-htile${active ? " is-active" : ""}${live && !active ? " is-live" : ""}${asleep ? " is-asleep" : ""}${asleep && wide ? " is-open" : ""}`}
      data-tab-id={tabId}
      aria-label={asleep ? `${label} (pinned, not loaded)` : live && !active ? `${label} (open)` : label}
      aria-current={active ? "page" : undefined}
      data-tile={url}
      style={tint ? ({ "--lb-tint": tint } as React.CSSProperties) : undefined}
      onClick={onClick}
      onAuxClick={(e) => e.button === 1 && onAux()}
      onKeyDown={onX ? (e) => { if (e.key === "Delete") { e.preventDefault(); onX(); } } : undefined}
    >
      <Avatar url={url} title={title} size={20} />
      {/* An open pinned tab's ×: back to its pin, asleep on its own page (2026-12-11, ORION). */}
      {onX ? (
        <span className="lb-htile-x" role="button" data-weight="medium" tabIndex={-1} aria-label={`Close ${label}, it stays pinned`} onClick={(e) => { e.stopPropagation(); onX(); }}>
          <X size={10} />
        </span>
      ) : null}
    </button>
  );
}

/** A space's name as Lens shows it: never another browser's name. An import's "From Google Chrome"
 *  reads "Imported", and an Arc space "Arc · Work" reads "Work". */
export function spaceLabel(name: string | undefined): string {
  const n = (name ?? "").trim();
  if (/^from\s+\S/i.test(n)) return "Imported";
  const arc = /^(?:arc|google chrome|chrome|microsoft edge|edge|brave|firefox|opera|vivaldi|safari)\s+·\s+(.+)$/i.exec(n);
  return (arc?.[1] ?? n).trim() || "Space";
}
