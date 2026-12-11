// Horizontal tabs for Lens Browser, in the five styles of tabModes.ts. One component draws them
// all; the style only changes classes and which parts show. Keyboard: Left/Right/Home/End move
// between tabs (roving focus), Enter or Space opens, Delete closes. Folders are a chip that opens
// a list; the active space is a chip too. While a list is open the page hides (onPopover), since
// the native page draws above the frame.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { captureFlip, type FlipCapture } from "../ui/motion";
import { useHold } from "./NewLauncher";
import { dragFromBare, isBareTabSpace } from "./bareDrag";
import { ChevronDown, Columns2, Folder as FolderIcon, Plus, X } from "lucide-react";
import type { BrowserState, Tab } from "./api";
import { avatar, hostOf, tabLabel } from "./model";
import { Avatar, spaceLabel } from "./Sidebar";
import { stripKey, type TabStyle } from "./tabModes";
import { domOrder, pickHow } from "./tabSelect";
import { volumeMark } from "./tabTools";

export interface StripProps {
  /** Drawn last in the strip: the window's traffic lights when the strip is the top row. */
  corner?: React.ReactNode;
  state: BrowserState;
  style: TabStyle;
  /** Merged: drawn in place of the active tab. */
  addressSlot?: React.ReactNode;
  ai?: boolean;
  onActivate(id: string): void;
  onClose(id: string): void;
  onNewTab(): void;
  /** Hold (or right-click) +: the window of things to start (NewLauncher.tsx). */
  onNewHold?(el: HTMLElement, hover?: boolean): void;
  onSpace(id: string): void;
  /** A tab dropped before another (null: at the end of the row). */
  onDrop?(id: string, beforeId: string | null): void;
  /** The new tab page is up: it shows as its own open tab at the end of the row, like Chrome's. */
  fresh?: boolean;
  /** The left pane is open beside this row: it already has the space switcher, so the row leaves it out. */
  withPane?: boolean;
  /** A list (folder, spaces) opened over the page. */
  onPopover?(open: boolean): void;
  /** A tab started (id) or stopped (null) being dragged (split view drop zones). */
  onDragTab?(id: string | null): void;
  /** Pinned tabs live in the pane instead (Layout › Pinned tabs: In the pane), so the row skips them. */
  hidePinned?: boolean;
  /** Tabs picked with Ctrl+click or Shift+click (docs/plans/tab-tools.md). */
  picked?: string[];
  /** Ctrl+click (toggle) or Shift+click (range) on a tab; `order` is the tabs as drawn. */
  onPick?(id: string, how: "toggle" | "range", order: string[]): void;
  /** Lens pages open as tabs (chats, docs: LensTabs.tsx), drawn after the page tabs. */
  lensTabs?: React.ReactNode;
  /** A Lens tab is in front, so no page tab shows as the open one. */
  lensFront?: boolean;
  /** Pinned tabs sit at the end of the row instead of the start (Make it yours › Layout). */
  pinsAtEnd?: boolean;
}

/** Tabs of the active space in strip order: pinned first (or last), loose tabs, then folder chips. */
export function stripModel(s: BrowserState, hidePinned = false, pinsAtEnd = false) {
  const side = pinsAtEnd ? -1 : 1;
  const tabs = s.tabs.filter((t) => t.spaceId === s.activeSpace && !t.archivedMs && !(hidePinned && t.pinned && t.id !== s.activeTab)).sort((a, b) => side * (Number(b.pinned) - Number(a.pinned)) || a.order - b.order);
  const folders = s.folders.filter((f) => f.spaceId === s.activeSpace);
  const inFolder = (t: Tab) => !!t.folderId && folders.some((f) => f.id === t.folderId);
  // The active tab always shows in the strip, even when it lives in a folder.
  const loose = tabs.filter((t) => !inFolder(t) || t.id === s.activeTab);
  const chips = folders.map((f) => ({ folder: f, tabs: tabs.filter((t) => t.folderId === f.id) })).filter((c) => c.tabs.length > 0);
  return { loose, chips };
}

/**
 * Dragging a tab along the row: where it would land and how far each other tab slides to make room
 * (2026-12-07, Campton: "tabs don't move out of the way"). `centers` are the row's tab centres at
 * drag start, `d` the dragged tab's index, `w` its width plus the gap, `lo..hi` the slots it may
 * take (pinned tabs stay with pinned tabs). Returns the slot among the other tabs (0 = first).
 */
export function dragSlot(centers: number[], d: number, w: number, x: number, lo: number, hi: number): number {
  let k = 0;
  centers.forEach((c, j) => {
    if (j === d) return;
    // Where this tab's centre would sit with the dragged one lifted out; the held tab passes it once
    // the pointer is half the held tab's width beyond that (it swaps as the two centres cross).
    if ((j > d ? c - w : c) + w / 2 < x) k++;
  });
  return Math.max(lo, Math.min(hi, k));
}

/** How far tab `j` slides (px) while the tab at `d` is held over slot `k`. */
export function dragShift(j: number, d: number, k: number, w: number): number {
  if (j === d) return 0;
  const m = j > d ? j - 1 : j; // its place among the other tabs
  const after = m >= k;
  const wasAfter = j > d;
  return after && !wasAfter ? w : !after && wasAfter ? -w : 0;
}

export function TabStrip(p: StripProps) {
  const s = p.state;
  const { loose, chips } = stripModel(s, p.hidePinned, p.pinsAtEnd);
  const [open, setOpen] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const holdFns = useHold((el, hover) => p.onNewHold?.(el, hover));
  const hold = p.onNewHold ? holdFns : {};
  const bareDrag = useMemo(() => dragFromBare(isBareTabSpace), []);
  // A full row scrolls (wheel or trackpad) and keeps the open tab in view.
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    rowRef.current?.querySelector<HTMLElement>(".lb-stab.is-active")?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [s.activeTab]);
  const splitIds = new Set((s.splits ?? []).flatMap((x) => [x.left, x.right, ...(x.more ?? [])]));
  const space = s.spaces.find((x) => x.id === s.activeSpace);
  const iconOnly = p.style === "compact";

  useEffect(() => p.onPopover?.(open !== null), [open]);
  useEffect(() => {
    if (open === null) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(null);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  const focusTab = (i: number) => ref.current?.querySelectorAll<HTMLElement>("[role='tab']")[i]?.focus();
  const onKey = (e: React.KeyboardEvent<HTMLElement>, t: Tab, i: number) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); p.onActivate(t.id); return; }
    if (e.key === "Delete") { e.preventDefault(); p.onClose(t.id); return; }
    const to = stripKey(e.key, i, loose.length);
    if (to !== null) { e.preventDefault(); focusTab(to); }
  };

  // A tab being dragged along this row: its id and index, its width with the gap, the row's tab
  // centres when it was picked up, and the slot it's over. `settling`: dropped, waiting for the new
  // order, so the tabs hold still where they slid instead of snapping back first.
  const [drag, setDrag] = useState<{ id: string; d: number; w: number; centers: number[]; k: number; lo: number; hi: number; off: number; settling?: boolean } | null>(null);
  const looseKey = loose.map((t) => t.id).join(",");
  const dragKey = useRef(looseKey);
  useLayoutEffect(() => {
    // The new order arrived: the slid tabs are now where they belong, with no jump.
    if (drag?.settling && dragKey.current !== looseKey) setDrag(null);
    dragKey.current = looseKey;
  }, [looseKey, drag?.settling]);
  useEffect(() => {
    if (!drag?.settling) return;
    const t = window.setTimeout(() => setDrag(null), 900);
    return () => window.clearTimeout(t);
  }, [drag?.settling]);
  const startDrag = (t: Tab, i: number, el: HTMLElement, x: number) => {
    const kids = [...(rowRef.current?.children ?? [])].filter((x) => (x as HTMLElement).classList.contains("lb-stab")).slice(0, loose.length) as HTMLElement[];
    if (kids.length !== loose.length) return;
    const centers = kids.map((k) => { const r = k.getBoundingClientRect(); return r.left + r.width / 2; });
    const gap = parseFloat(getComputedStyle(rowRef.current!).columnGap || "0") || 0;
    const pinned = loose.filter((x) => x.pinned).length;
    // Pinned tabs stay together at their end of the row.
    const first = p.pinsAtEnd ? loose.length - pinned : 0;
    const [lo, hi] = t.pinned ? [first, first + pinned - 1] : p.pinsAtEnd ? [0, loose.length - pinned - 1] : [pinned, loose.length - 1];
    // Where on the tab it was grabbed, so the tab's middle (not the pointer) decides the swap.
    setDrag({ id: t.id, d: i, w: el.getBoundingClientRect().width + gap, centers, k: i, lo, hi, off: x - centers[i] });
  };
  const overDrag = (x: number) => {
    if (!drag || drag.settling) return;
    const k = dragSlot(drag.centers, drag.d, drag.w, x - drag.off, drag.lo, drag.hi);
    if (k !== drag.k) setDrag({ ...drag, k });
  };
  const dropDrag = (id: string) => {
    if (!drag || drag.id !== id || !p.onDrop) return false;
    const others = loose.filter((t) => t.id !== id);
    const before = others[drag.k]?.id ?? null;
    if (drag.k === drag.d) { setDrag(null); return true; }
    setDrag({ ...drag, settling: true });
    p.onDrop(id, before);
    return true;
  };
  const [peekId, setPeekId] = useState<string | null>(null);
  const peekFlip = useRef<FlipCapture | null>(null);
  const peekPin = (id: string | null) => {
    if (id === peekId) return;
    peekFlip.current = captureFlip(rowRef.current?.children);
    setPeekId(id);
  };
  useLayoutEffect(() => {
    peekFlip.current?.play({ mode: (el) => (el.classList.contains("is-pinned") ? "clip" : "move") });
    peekFlip.current = null;
  }, [peekId]);

  return (
    <div className={`lb-strip lb-strip-${p.style}`} ref={ref} data-tauri-drag-region={p.style === "curved" || p.style === "joined" ? true : undefined} {...bareDrag}>
      {s.spaces.length > 1 && !p.withPane ? (
        <div className="lb-strip-pop-wrap">
          <button className="lb-strip-chip" data-weight="light" aria-haspopup="menu" aria-expanded={open === "spaces"} aria-label={`Space: ${spaceLabel(space?.name)}. Switch space`} onClick={() => setOpen(open === "spaces" ? null : "spaces")}>
            <span className="lb-strip-dot" aria-hidden />
            {iconOnly ? null : <span>{spaceLabel(space?.name)}</span>}
            <ChevronDown size={11} />
          </button>
          {open === "spaces" ? (
            <ul className="lb-strip-pop" role="menu" aria-label="Spaces">
              {s.spaces.map((x) => (
                <li key={x.id} role="menuitemradio" aria-checked={x.id === s.activeSpace} tabIndex={0} data-weight="light" onClick={() => { setOpen(null); p.onSpace(x.id); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(null); p.onSpace(x.id); } if (e.key === "Escape") setOpen(null); }}>
                  {x.icon ? <span aria-hidden>{x.icon}</span> : null}
                  {spaceLabel(x.name)}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div
        className="lb-strip-tabs"
        role="tablist"
        aria-label="Tabs"
        ref={rowRef}
        onWheel={(e) => { const el = e.currentTarget; if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) el.scrollLeft += e.deltaY; }}
        onDragOver={(e) => { if (p.onDrop) { e.preventDefault(); overDrag(e.clientX); } }}
        onDrop={(e) => { const id = e.dataTransfer.getData("text/lens-tab"); if (id && p.onDrop) { e.preventDefault(); if (!dropDrag(id)) p.onDrop(id, null); } }}
        data-dragging={drag ? (drag.settling ? "settling" : "on") : undefined}
      >
        {loose.map((t, i) => {
          const active = t.id === s.activeTab && !(p.fresh && !p.addressSlot) && !(p.lensFront && !p.addressSlot);
          if (active && p.addressSlot) {
            // Merged: the open tab is the address box itself.
            return (
              <div data-weight="light" key={t.id} role="tab" aria-selected tabIndex={-1} className="lb-stab is-active is-address" aria-label={`${tabLabel(t)} (current tab, address)`}>
                {p.addressSlot}
              </div>
            );
          }
          // A hairline between the pinned tabs and the rest, so the two groups read apart.
          const prev = loose[i - 1];
          const seam = !!prev && prev.pinned !== t.pinned;
          const label = tabLabel(t);
          // A pinned tab is just its icon; hovered, it opens out to its name and nudges the rest
          // along (2026-12-06, Campton). A click opens it.
          const compactIcon = (iconOnly || t.pinned) && !active && !(t.pinned && peekId === t.id);
          const picked = !!p.picked?.includes(t.id);
          const vol = volumeMark(t);
          return (
            <div
              key={t.id}
              role="tab"
              data-tab-id={t.id}
              data-seam={seam || undefined}
              aria-selected={active}
              aria-label={`${label}${picked ? ", selected" : ""}${t.pinned ? ", pinned" : ""}${t.life === "sleeping" ? ", sleeping" : ""}${splitIds.has(t.id) ? ", in split view" : ""}${vol ? `, volume ${vol}` : ""}`}
              data-picked={picked || undefined}
              tabIndex={active ? 0 : -1}
              draggable
              data-weight="light"
              style={{ "--lb-tab-hue": avatar(t.url, t.title).hue, ...(drag ? { transform: `translateX(${dragShift(i, drag.d, drag.k, drag.w)}px)` } : {}) } as React.CSSProperties}
              className={`lb-stab${drag?.id === t.id && !drag.settling ? " is-drag-src" : ""}${active ? " is-active" : ""}${picked ? " is-picked" : ""}${t.life === "sleeping" ? " is-sleeping" : ""}${compactIcon ? " is-icon" : ""}${t.pinned ? " is-pinned" : ""}${splitIds.has(t.id) ? " is-split" : ""}`}
              onClick={(e) => {
                const how = pickHow(e);
                if (how !== "plain" && p.onPick) { e.preventDefault(); p.onPick(t.id, how, domOrder(rowRef.current)); return; }
                p.onActivate(t.id);
              }}
              onAuxClick={(e) => e.button === 1 && p.onClose(t.id)}
              onPointerEnter={t.pinned && !active ? () => peekPin(t.id) : undefined}
              onPointerLeave={t.pinned && !active ? () => peekPin(null) : undefined}
              onKeyDown={(e) => onKey(e, t, i)}
              onDragStart={(e) => { e.dataTransfer.setData("text/lens-tab", t.id); e.dataTransfer.effectAllowed = "move"; startDrag(t, i, e.currentTarget, e.clientX); p.onDragTab?.(t.id); }}
              onDragEnd={() => { p.onDragTab?.(null); setDrag((d) => (d?.settling ? d : null)); }}
              onDragOver={(e) => { if (p.onDrop) e.preventDefault(); }}
              onDrop={(e) => {
                const id = e.dataTransfer.getData("text/lens-tab");
                // A drag along this row lands where the tabs made room; one from the pane, before this tab.
                if (id && p.onDrop && dropDrag(id)) { e.preventDefault(); e.stopPropagation(); return; }
                if (id && id !== t.id && p.onDrop) { e.preventDefault(); e.stopPropagation(); p.onDrop(id, t.id); }
              }}
            >
              <Avatar url={t.url} title={t.title} size={14} />
              {compactIcon ? null : <span className="lb-tab-title">{label || hostOf(t.url)}</span>}
              {splitIds.has(t.id) && !compactIcon ? <Columns2 size={11} className="lb-dim" aria-hidden /> : null}
              {vol && !compactIcon ? <span className="lb-tab-vol lb-mono" aria-hidden>{vol}</span> : null}
              {t.badge === "approve" && p.ai && !compactIcon ? <span className="lb-pill">approve</span> : null}
              {/* An open pinned tab has its × too: it goes back to its pin, asleep on its own page
                  (2026-12-11, ORION: "an opened pinned tab doesn't have the x to close it back to its
                  pinned state"). One that's only a kept icon has nothing to close. */}
              {compactIcon || (t.pinned && !active && t.life === "sleeping") ? null : (
                <button className="lb-icon-btn sm lb-tab-x" data-weight="medium" tabIndex={-1} aria-label={t.pinned ? `Close ${label}, it stays pinned` : `Close ${label}`} onClick={(e) => { e.stopPropagation(); p.onClose(t.id); }}><X size={11} /></button>
              )}
            </div>
          );
        })}
        {p.lensTabs}
        {p.fresh && !p.addressSlot ? (
          <div role="tab" aria-selected tabIndex={0} data-weight="light" className="lb-stab is-active is-fresh" aria-label="New tab">
            <Plus size={14} aria-hidden />
            <span className="lb-tab-title">New tab</span>
          </div>
        ) : null}
        {/* Right after the newest tab, like Chrome's, not at the far end of the row. */}
        <button className="lb-icon-btn sm lb-strip-new" data-weight="medium" aria-label="New tab (Ctrl+T)" aria-description={p.onNewHold ? "Rest the pointer here or right-click for more" : undefined} data-no-tip={p.onNewHold ? true : undefined} onClick={p.onNewTab} {...hold}><Plus size={13} /></button>
      </div>
      {chips.map(({ folder, tabs }) => (
        <div key={folder.id} className="lb-strip-pop-wrap">
          <button className="lb-strip-chip" data-weight="light" aria-haspopup="menu" aria-expanded={open === folder.id} aria-label={`Folder ${folder.name}, ${tabs.length} tabs`} onClick={() => setOpen(open === folder.id ? null : folder.id)}>
            <FolderIcon size={12} />
            {iconOnly ? null : <span>{folder.name}</span>}
            <span className="lb-mono lb-dim">{tabs.length}</span>
            <ChevronDown size={11} />
          </button>
          {open === folder.id ? (
            <ul className="lb-strip-pop" role="menu" aria-label={folder.name}>
              {tabs.map((t) => (
                <li key={t.id} role="menuitem" tabIndex={0} data-weight="light" className={t.id === s.activeTab ? "is-on" : undefined} onClick={() => { setOpen(null); p.onActivate(t.id); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(null); p.onActivate(t.id); } if (e.key === "Escape") setOpen(null); }}>
                  <Avatar url={t.url} title={t.title} size={14} />
                  <span className="lb-tab-title">{tabLabel(t)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ))}
      {p.corner}
    </div>
  );
}
