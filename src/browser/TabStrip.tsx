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
  onNewHold?(el: HTMLElement): void;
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
}

/** Tabs of the active space in strip order: pinned first, loose tabs, then folder chips. */
export function stripModel(s: BrowserState, hidePinned = false) {
  const tabs = s.tabs.filter((t) => t.spaceId === s.activeSpace && !t.archivedMs && !(hidePinned && t.pinned && t.id !== s.activeTab)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.order - b.order);
  const folders = s.folders.filter((f) => f.spaceId === s.activeSpace);
  const inFolder = (t: Tab) => !!t.folderId && folders.some((f) => f.id === t.folderId);
  // The active tab always shows in the strip, even when it lives in a folder.
  const loose = tabs.filter((t) => !inFolder(t) || t.id === s.activeTab);
  const chips = folders.map((f) => ({ folder: f, tabs: tabs.filter((t) => t.folderId === f.id) })).filter((c) => c.tabs.length > 0);
  return { loose, chips };
}

export function TabStrip(p: StripProps) {
  const s = p.state;
  const { loose, chips } = stripModel(s, p.hidePinned);
  const [open, setOpen] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const holdFns = useHold((el) => p.onNewHold?.(el));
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
        onDragOver={(e) => { if (p.onDrop) e.preventDefault(); }}
        onDrop={(e) => { const id = e.dataTransfer.getData("text/lens-tab"); if (id && p.onDrop) { e.preventDefault(); p.onDrop(id, null); } }}
      >
        {loose.map((t, i) => {
          const active = t.id === s.activeTab && !(p.fresh && !p.addressSlot);
          if (active && p.addressSlot) {
            // Merged: the open tab is the address box itself.
            return (
              <div data-weight="light" key={t.id} role="tab" aria-selected tabIndex={-1} className="lb-stab is-active is-address" aria-label={`${tabLabel(t)} (current tab, address)`}>
                {p.addressSlot}
              </div>
            );
          }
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
              aria-selected={active}
              aria-label={`${label}${picked ? ", selected" : ""}${t.pinned ? ", pinned" : ""}${t.life === "sleeping" ? ", sleeping" : ""}${splitIds.has(t.id) ? ", in split view" : ""}${vol ? `, volume ${vol}` : ""}`}
              data-picked={picked || undefined}
              tabIndex={active ? 0 : -1}
              draggable
              data-weight="light"
              style={{ "--lb-tab-hue": avatar(t.url, t.title).hue } as React.CSSProperties}
              className={`lb-stab${active ? " is-active" : ""}${picked ? " is-picked" : ""}${t.life === "sleeping" ? " is-sleeping" : ""}${compactIcon ? " is-icon" : ""}${t.pinned ? " is-pinned" : ""}${splitIds.has(t.id) ? " is-split" : ""}`}
              onClick={(e) => {
                const how = pickHow(e);
                if (how !== "plain" && p.onPick) { e.preventDefault(); p.onPick(t.id, how, domOrder(rowRef.current)); return; }
                p.onActivate(t.id);
              }}
              onAuxClick={(e) => e.button === 1 && p.onClose(t.id)}
              onPointerEnter={t.pinned && !active ? () => peekPin(t.id) : undefined}
              onPointerLeave={t.pinned && !active ? () => peekPin(null) : undefined}
              onKeyDown={(e) => onKey(e, t, i)}
              onDragStart={(e) => { e.dataTransfer.setData("text/lens-tab", t.id); p.onDragTab?.(t.id); }}
              onDragEnd={() => p.onDragTab?.(null)}
              onDragOver={(e) => { if (p.onDrop) e.preventDefault(); }}
              onDrop={(e) => {
                const id = e.dataTransfer.getData("text/lens-tab");
                if (id && id !== t.id && p.onDrop) { e.preventDefault(); e.stopPropagation(); p.onDrop(id, t.id); }
              }}
            >
              <Avatar url={t.url} title={t.title} size={14} />
              {compactIcon ? null : <span className="lb-tab-title">{label || hostOf(t.url)}</span>}
              {splitIds.has(t.id) && !compactIcon ? <Columns2 size={11} className="lb-dim" aria-hidden /> : null}
              {vol && !compactIcon ? <span className="lb-tab-vol lb-mono" aria-hidden>{vol}</span> : null}
              {t.badge === "approve" && p.ai && !compactIcon ? <span className="lb-pill">approve</span> : null}
              {compactIcon || t.pinned ? null : (
                <button className="lb-icon-btn sm lb-tab-x" data-weight="medium" tabIndex={-1} aria-label={`Close ${label}`} onClick={(e) => { e.stopPropagation(); p.onClose(t.id); }}><X size={11} /></button>
              )}
            </div>
          );
        })}
        {p.fresh && !p.addressSlot ? (
          <div role="tab" aria-selected tabIndex={0} data-weight="light" className="lb-stab is-active is-fresh" aria-label="New tab">
            <Plus size={14} aria-hidden />
            <span className="lb-tab-title">New tab</span>
          </div>
        ) : null}
        {/* Right after the newest tab, like Chrome's, not at the far end of the row. */}
        <button className="lb-icon-btn sm lb-strip-new" data-weight="medium" aria-label={p.onNewHold ? "New tab (Ctrl+T). Hold or right-click for more" : "New tab (Ctrl+T)"} onClick={p.onNewTab} {...hold}><Plus size={13} /></button>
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
