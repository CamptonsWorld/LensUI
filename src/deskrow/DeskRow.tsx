// The desktop row (docs/plans/desktop-row.md). Lives in the desktop host window (`deskwidgets`),
// which covers the work area just above the wallpaper and below every app window and lets clicks
// through everywhere except over what this page reports (desktop_row_hits).
//
// A row of kinds at the top left (Folders, Apps, Images, Documents, Other), each a raised key with
// its first few real Windows icons. A key opens a flyout of everything of that kind; a click
// opens an item. Right-click: Open, Pin to desktop, Show in File Explorer. Pinned items stay on
// the desktop as loose tiles under the row. Nothing here moves, renames or deletes a file.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ChevronDown, ExternalLink, FolderOpen, Pin, PinOff } from "lucide-react";
import { useLensState } from "../hooks/useLensState";
import { usePresence } from "../ui/motion";
import { usePressWeight } from "../deskwidgets/press";
import { ItemIcon } from "../surfaces/desktop/ItemIcon";
import { tileName } from "../surfaces/desktop/DrawerHome";
import { listDesktopItems, openDesktopItem, revealDesktopItem } from "../surfaces/desktop/api";
import { LensSection, primeLensSection } from "../magic/LensSection";
import { placeMenu } from "../magic/LensContextMenu";
import type { DItem } from "../surfaces/desktop/organiseModel";
import type { LensConfig } from "../types/lens";
import { countLabel, lensItem, pinnedItems, pinRects, rowGroups, rowOrigin, setPinned, stalePins, type RowGroup, type RowKind } from "./model";
import "./deskrow.css";

export const EVT_POINTER = "lens://deskwidgets-pointer";
const EVT_STATE = "lens://deskwidgets-state";
/** The flyout closes this long after the pointer leaves the row (ms). */
const LEAVE_MS = 700;
const quiet = () => {};

type Rect = [number, number, number, number];

/** Computed geometry only (where the row, a flyout or a tile sits); everything else is in CSS. */
const at = (left: number, top: number, maxHeight?: number): React.CSSProperties => (maxHeight === undefined ? { left, top } : { left, top, maxHeight });

export interface DeskRowApi {
  items: () => Promise<DItem[]>;
  open: (path: string) => Promise<void>;
  reveal: (path: string) => Promise<void>;
  hits: (rects: Rect[], hold: boolean) => Promise<void>;
}

export const deskRowApi: DeskRowApi = {
  items: listDesktopItems,
  open: openDesktopItem,
  reveal: revealDesktopItem,
  hits: (rects, hold) => invoke<void>("desktop_row_hits", { rects, hold }).catch(quiet),
};

interface Menu {
  item: DItem;
  pinned: boolean;
  x: number;
  y: number;
}

export interface DeskRowProps {
  api?: DeskRowApi;
  /** Parity and previews: draw these instead of asking Lens. */
  initial?: { items: DItem[]; open?: RowKind; config?: LensConfig };
}

export const DeskRow: React.FC<DeskRowProps> = ({ api = deskRowApi, initial }) => {
  const state = useLensState();
  const config = initial?.config ?? state.config;
  const { updateConfig } = state;
  const [items, setItems] = useState<DItem[]>(initial?.items ?? []);
  const [open, setOpen] = useState<RowKind | null>(initial?.open ?? null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [viewH, setViewH] = useState(window.innerHeight);
  const [shown, setShown] = useState(true);
  const [fetched, setFetched] = useState(0);
  const goneOnce = useRef<Set<string>>(new Set());
  const root = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  const keyRefs = useRef(new Map<RowKind, HTMLButtonElement>());
  const leaveTimer = useRef<number | null>(null);
  usePressWeight(root);

  const pins = useMemo(() => config?.func?.desktopRowPins ?? [], [config?.func?.desktopRowPins]);
  const groups = useMemo(() => rowGroups(items, pins), [items, pins]);
  const pinned = useMemo(() => pinnedItems(items, pins), [items, pins]);
  const origin = rowOrigin(config);

  // A pinned file that's gone from the desktop on two lists in a row is let go, so its empty
  // column doesn't keep widgets pushed right for ever. Two lists, so a sync blip doesn't unpin.
  useEffect(() => {
    if (initial || fetched === 0 || items.length === 0 || !config || pins.length === 0) return;
    const gone = stalePins(items, pins);
    const twice = gone.filter((p) => goneOnce.current.has(p));
    goneOnce.current = new Set(gone);
    if (twice.length === 0) return;
    const drop = new Set(twice);
    void updateConfig({ ...config, func: { ...config.func, desktopRowPins: pins.filter((p) => !drop.has(p)) } });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per finished list
  }, [fetched]);
  const openGroup = groups.find((g) => g.kind.id === open) ?? null;

  useEffect(() => {
    document.documentElement.classList.add("dwg-page");
    const on = () => setViewH(window.innerHeight);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

  const lastListRef = useRef<DItem[] | null>(null);
  const refresh = useCallback(() => {
    if (initial) return;
    api.items().then((list) => {
      // The same array back means nothing changed: no re-render, no pin clean-up pass.
      if (list === lastListRef.current) return;
      lastListRef.current = list;
      setItems(list);
      setFetched((n) => n + 1);
    }).catch(quiet); // the next pass tries again
  }, [api, initial]);

  // The desktop list: now, every 5 s while the row can be seen, and whenever a flyout opens.
  useEffect(() => {
    refresh();
    if (initial || !shown) return;
    const t = window.setInterval(refresh, 5000);
    return () => window.clearInterval(t);
  }, [refresh, initial, shown]);

  // The host tells the page when the pointer leaves: the flyout closes a moment later.
  useEffect(() => {
    if (initial) return;
    let alive = true;
    const offs: (() => void)[] = [];
    const keep = (p: Promise<() => void>) => p.then((u) => (alive ? offs.push(u) : u())).catch(quiet);
    keep(
      listen<boolean>(EVT_POINTER, (e) => {
        if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
        leaveTimer.current = null;
        if (!e.payload) {
          leaveTimer.current = window.setTimeout(() => {
            setOpen(null);
            setMenu(null);
          }, LEAVE_MS);
        }
      }),
    );
    keep(
      listen<{ shown: boolean }>(EVT_STATE, (e) => {
        setShown(e.payload.shown);
        if (!e.payload.shown) {
          setOpen(null);
          setMenu(null);
        }
      }),
    );
    return () => {
      alive = false;
      offs.forEach((u) => u());
      if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
    };
  }, [initial]);

  const flyout = usePresence<HTMLDivElement>(!!openGroup, {
    enter: { y: -8, scale: 0.96, opacity: 0 },
    exit: { y: -6, scale: 0.98, opacity: 0 },
  });
  // Keep drawing the last group while the flyout leaves.
  const lastGroup = useRef<RowGroup | null>(null);
  if (openGroup) lastGroup.current = openGroup;
  const shownGroup = openGroup ?? lastGroup.current;

  // The menu closes softly too; it keeps drawing its last item while it leaves.
  const menuPresence = usePresence<HTMLDivElement>(!!menu, { enter: { y: -4, scale: 0.97, opacity: 0 }, exit: { scale: 0.98, opacity: 0 }, exitOptions: { duration: "exit", ease: "exit" } });
  const lastMenu = useRef<Menu | null>(null);
  if (menu) lastMenu.current = menu;
  const shownMenu = menu ?? lastMenu.current;
  // The menu's Lens section reads its settings once up front, and if the menu still changes size
  // the row reports the new shape at once, so the pointer never falls through part of it.
  useEffect(() => void primeLensSection(), []);
  const [, reshape] = useState(0);
  // Placed from its measured size, like LensContextMenu: down-right of the pointer when it fits,
  // otherwise flipped and kept inside the work area, and placed again whenever it grows.
  const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = menuPresence.ref.current;
    if (!el || !menu) return;
    // offsetWidth/Height ignore the entrance scale, so the glide never skews the measurement.
    const place = () => setMenuPos(placeMenu(menu, el.offsetWidth, el.offsetHeight, window.innerWidth, window.innerHeight));
    place();
    const ro = new ResizeObserver(() => {
      place();
      reshape((n) => n + 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [menu, menuPresence.mounted, menuPresence.ref]);

  // Report what takes the pointer: the row, the flyout, the menu and every pinned tile.
  useLayoutEffect(() => {
    if (initial) return;
    const host = root.current;
    if (!host) return;
    const rects: Rect[] = [];
    host.querySelectorAll<HTMLElement>("[data-row-hit]").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) rects.push([r.left, r.top, r.width, r.height]);
    });
    void api.hits(rects, !!menu);
  });
  // Nothing takes the pointer once the row goes away.
  useEffect(() => () => void api.hits([], false), [api]);

  // Escape closes the menu first, then the flyout (DESIGN.md §3.1).
  const somethingOpen = !!menu || open !== null;
  useEffect(() => {
    if (!somethingOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (menu) setMenu(null);
      else setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [somethingOpen, menu]);

  const toggle = (k: RowKind) => {
    setMenu(null);
    setOpen((cur) => (cur === k ? null : k));
    refresh();
  };

  const openItem = (it: DItem) => {
    setMenu(null);
    setOpen(null);
    void api.open(it.path).catch(quiet); // Windows shows its own message if the item is gone
  };

  const pin = (it: DItem, on: boolean) => {
    setMenu(null);
    if (!config) return;
    void updateConfig({ ...config, func: { ...config.func, desktopRowPins: setPinned(pins, it.path, on) } });
  };

  const showMenu = (e: React.MouseEvent, item: DItem, isPinned: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ item, pinned: isPinned, x: e.clientX, y: e.clientY });
  };

  // The flyout drops from its key, lined up with the key's left edge, kept on screen.
  const keyEl = shownGroup ? keyRefs.current.get(shownGroup.kind.id) : undefined;
  const flyLeft = keyEl ? Math.min(keyEl.offsetLeft + origin.x, window.innerWidth - 520) : origin.x;
  const tiles = pinRects(pinned.length, origin, viewH);

  if (groups.length === 0 && pinned.length === 0) return null;

  return (
    <div className="drw" ref={root} onClick={() => setMenu(null)} data-desk-row>
      {groups.length > 0 && (
        <div className="drw-plate" ref={plate} data-row-hit style={at(origin.x, origin.y)} role="toolbar" aria-label="Desktop row">
          {groups.map((g) => (
            <button
              key={g.kind.id}
              ref={(el) => {
                if (el) keyRefs.current.set(g.kind.id, el);
                else keyRefs.current.delete(g.kind.id);
              }}
              type="button"
              data-weight="medium"
              className={`drw-key ${open === g.kind.id ? "is-open" : ""}`}
              aria-expanded={open === g.kind.id}
              aria-label={`${g.kind.label}, ${countLabel(g.kind, g.items.length)}`}
              data-row-kind={g.kind.id}
              onClick={(e) => {
                e.stopPropagation();
                toggle(g.kind.id);
              }}
            >
              <span className="drw-fan" aria-hidden>
                {g.items.slice(0, 3).map((it) => (
                  <span key={it.path} className="drw-fan-icon">
                    <ItemIcon item={it} size={14} shellSize={20} />
                  </span>
                ))}
              </span>
              <span className="drw-key-label">{g.kind.label}</span>
              <span className="drw-key-count">{g.items.length}</span>
              <ChevronDown className="drw-key-chev" size={12} strokeWidth={2.8} aria-hidden />
            </button>
          ))}
        </div>
      )}

      {flyout.mounted && shownGroup && (
        <div
          ref={flyout.ref}
          className={`drw-fly is-cols-${Math.min(5, Math.max(2, shownGroup.items.length))}`}
          data-row-hit
          role="dialog"
          aria-label={shownGroup.kind.label}
          style={at(Math.max(origin.x, flyLeft), origin.y + 52, Math.max(160, viewH - origin.y - 140))}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="drw-fly-head">
            <span className="drw-fly-title">{shownGroup.kind.label}</span>
            <span className="drw-fly-count">{countLabel(shownGroup.kind, shownGroup.items.length)}</span>
          </div>
          <div className="drw-fly-grid">
            {shownGroup.items.map((it) => (
              <button
                key={it.path}
                type="button"
                data-weight="light"
                className="drw-tile"
                aria-label={tileName(it.name, it.isDir)}
                onClick={() => openItem(it)}
                onContextMenu={(e) => showMenu(e, it, false)}
              >
                <span className="drw-tile-icon">
                  <ItemIcon item={it} size={28} shellSize={40} />
                </span>
                <span className="drw-tile-name">{tileName(it.name, it.isDir)}</span>
              </button>
            ))}
          </div>
          {/* The one hint, until the person has pinned something. */}
          {pins.length === 0 && <div className="drw-fly-foot">Right-click to pin something to the desktop.</div>}
        </div>
      )}

      {pinned.map((it, i) => (
        <button
          key={it.path}
          type="button"
          data-weight="light"
          data-row-hit
          className="drw-pin"
          style={at(tiles[i].x, tiles[i].y)}
          aria-label={`${tileName(it.name, it.isDir)}, pinned to the desktop`}
          onDoubleClick={() => openItem(it)}
          onKeyDown={(e) => e.key === "Enter" && openItem(it)}
          onContextMenu={(e) => showMenu(e, it, true)}
        >
          <span className="drw-pin-icon">
            <ItemIcon item={it} size={30} shellSize={44} />
          </span>
          <span className="drw-pin-name">{tileName(it.name, it.isDir)}</span>
        </button>
      ))}

      {menuPresence.mounted && shownMenu && (
        <div ref={menuPresence.ref} className="drw-menu" data-row-hit role="menu" aria-label={shownMenu.item.name} style={menuPos ? at(menuPos.left, menuPos.top) : at(shownMenu.x, shownMenu.y)} onClick={(e) => e.stopPropagation()}>
          <button type="button" role="menuitem" data-weight="light" className="lens-pan-item" onClick={() => openItem(shownMenu.item)}>
            <ExternalLink size={14} strokeWidth={2.3} aria-hidden />
            <span className="lens-pan-label">Open</span>
          </button>
          <button type="button" role="menuitem" data-weight="light" className="lens-pan-item" onClick={() => pin(shownMenu.item, !shownMenu.pinned)}>
            {shownMenu.pinned ? <PinOff size={14} strokeWidth={2.3} aria-hidden /> : <Pin size={14} strokeWidth={2.3} aria-hidden />}
            <span className="lens-pan-label">{shownMenu.pinned ? "Put back in the row" : "Pin to desktop"}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            data-weight="light"
            className="lens-pan-item"
            onClick={() => {
              setMenu(null);
              void api.reveal(shownMenu.item.path).catch(quiet); // Explorer reports a missing item itself
            }}
          >
            <FolderOpen size={14} strokeWidth={2.3} aria-hidden />
            <span className="lens-pan-label">Show in File Explorer</span>
          </button>
          <LensSection item={lensItem(shownMenu.item)} onClose={() => setMenu(null)} />
        </div>
      )}
    </div>
  );
};
