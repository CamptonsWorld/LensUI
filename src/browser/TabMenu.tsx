// Right-click menus for tabs and folders, in the left pane and the tab row (2026-12-05 assessment:
// tabs had no menu, so sleep, close others and removing a folder had no way in). The fuller menu
// of docs/plans/tab-tools.md adds Rename tab, Reload, New tab below, volume, Reload every…, Move
// to space, Add to folder, Side by side with, Bookmark and Close tabs below, and a menu for several
// picked tabs at once.
//
// One menu for the frame: BrowserSurface listens for contextmenu on anything marked data-tab-id or
// data-folder-id and opens this at the pointer. It stays on the frame when it can; when it has to
// cross the page (a native view drawn above the frame), the caller hides the page while it's open.
// A row with ▸ opens its choices in place (with a row back), and Rename opens a field in place, so
// the menu never grows a second box that could fall off the window.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import type { Tab } from "./api";
import { tabLabel } from "./model";
import { RELOAD_EVERY, VOLUME, volumeLabel, volumeOf } from "./tabTools";
import { SPLIT_MAX_TABS } from "./split";

export interface MenuPlace { id: string; name: string }

export type MenuTarget =
  | {
      kind: "tab";
      tab: Tab;
      active: boolean;
      others: number;
      /** Unpinned tabs after this one (Close tabs below). */
      below?: number;
      /** Other spaces (Move to space ▸). */
      spaces?: MenuPlace[];
      /** Folders in this space (Add to folder ▸). */
      folders?: MenuPlace[];
      /** Tabs to put beside this one (Side by side with ▸). */
      partners?: MenuPlace[];
      /** The open split has room (under 4 tabs) and this tab isn't in it: Add to split view. */
      canJoinSplit?: boolean;
      /** Minutes of Reload every… (0 or missing: off). */
      reloadEvery?: number;
      bookmarked?: boolean;
      /** Read aloud is on offer (the open tab, with speech on this PC). */
      canRead?: boolean;
      /** Open tabs in this space, and a name for "Save all tabs as a folder". */
      spaceTabs?: number;
      saveName?: string;
    }
  | { kind: "tabs"; tabs: Tab[]; active?: string | null; spaces?: MenuPlace[]; folders?: MenuPlace[]; saveName?: string }
  | { kind: "folder"; id: string; name: string; saved?: number };

export type MenuAction =
  | "duplicate" | "pin" | "unpin" | "mute" | "unmute" | "sleep" | "copy" | "close" | "close-others" | "reopen" | "ungroup"
  | "rename" | "reload" | "new-below" | "volume" | "reload-every" | "read-aloud" | "to-space" | "to-folder" | "split-with" | "split-add"
  | "bookmark" | "close-below" | "save-folder" | "save-space" | "reopen-folder" | "heading";

export interface SubItem { value: string; label: string; checked?: boolean }
export interface MenuItem {
  id: MenuAction;
  label: string;
  danger?: boolean;
  /** ▸: choices that open in place. */
  sub?: SubItem[];
  /** A field that opens in place (Rename tab, a folder's name). */
  field?: { value: string; placeholder: string; hint: string };
  /** A slider row (volume). */
  slider?: { value: number; min: number; max: number; step: number };
  /** A line of text, not a choice. */
  heading?: boolean;
}

/** "New folder" in Add to folder ▸. */
export const NEW_FOLDER = "__new";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The rows for a target, in order (a null is a divider). */
export function menuItems(t: MenuTarget): (MenuItem | null)[] {
  if (t.kind === "folder") {
    return [
      ...(t.saved ? [{ id: "reopen-folder" as const, label: `Open saved tabs (${t.saved})` }] : []),
      { id: "ungroup", label: `Remove folder "${t.name}" (keeps its tabs)` },
    ];
  }
  if (t.kind === "tabs") return manyItems(t);
  const tab = t.tab;
  const places = placeRows(t.spaces, t.folders, tab.folderId ?? null);
  return [
    { id: "rename", label: "Rename tab", field: { value: tab.customTitle ?? "", placeholder: tab.title.trim() || tabLabel(tab), hint: "Leave it empty to use the page's title." } },
    { id: "reload", label: "Reload" },
    { id: "new-below", label: "New tab below" },
    { id: "duplicate", label: "Duplicate" },
    null,
    tab.pinned ? { id: "unpin", label: "Unpin" } : { id: "pin", label: "Pin tab" },
    tab.muted ? { id: "unmute", label: "Unmute site" } : { id: "mute", label: "Mute site" },
    { id: "volume", label: "Volume", slider: { value: volumeOf(tab), ...VOLUME } },
    ...(t.active || tab.life === "sleeping" ? [] : [{ id: "sleep" as const, label: "Put to sleep" }]),
    { id: "reload-every", label: "Reload every", sub: [...RELOAD_EVERY.map((r) => ({ value: String(r.min), label: r.label, checked: t.reloadEvery === r.min })), { value: "0", label: "Off", checked: !t.reloadEvery }] },
    ...(t.canRead ? [{ id: "read-aloud" as const, label: "Read aloud" }] : []),
    null,
    ...places,
    ...(t.partners?.length ? [{ id: "split-with" as const, label: "Side by side with", sub: t.partners.map((x) => ({ value: x.id, label: x.name })) }] : []),
    ...(t.canJoinSplit ? [{ id: "split-add" as const, label: "Add to split view" }] : []),
    { id: "bookmark", label: t.bookmarked ? "Remove bookmark" : "Bookmark" },
    { id: "copy", label: "Copy link" },
    ...((t.spaceTabs ?? 0) > 1 ? [{ id: "save-space" as const, label: "Save all tabs as a folder", field: { value: t.saveName ?? "Saved tabs", placeholder: "Folder name", hint: `Saves ${t.spaceTabs} tabs in a folder and closes them.` } }] : []),
    null,
    { id: "reopen", label: "Reopen closed tab" },
    ...(t.below ? [{ id: "close-below" as const, label: `Close tabs below (${t.below})`, danger: true }] : []),
    ...(t.others > 0 ? [{ id: "close-others" as const, label: "Close other tabs", danger: true }] : []),
    // A pinned tab closes to its icon and comes back on its own page; only Unpin removes it.
    tab.pinned ? { id: "close", label: "Close (stays pinned)" } : { id: "close", label: "Close tab", danger: true },
  ];
}

function placeRows(spaces: MenuPlace[] | undefined, folders: MenuPlace[] | undefined, current: string | null): MenuItem[] {
  return [
    ...(spaces?.length ? [{ id: "to-space" as const, label: "Move to space", sub: spaces.map((s) => ({ value: s.id, label: s.name })) }] : []),
    { id: "to-folder", label: "Add to folder", sub: [...(folders ?? []).filter((f) => f.id !== current).map((f) => ({ value: f.id, label: f.name })), { value: NEW_FOLDER, label: "New folder" }] },
  ];
}

/** Several picked tabs: everything acts on all of them. */
function manyItems(t: Extract<MenuTarget, { kind: "tabs" }>): (MenuItem | null)[] {
  const n = t.tabs.length;
  const allPinned = t.tabs.every((x) => x.pinned);
  const allMuted = t.tabs.every((x) => x.muted);
  const canSleep = t.tabs.some((x) => x.id !== t.active && x.life !== "sleeping");
  return [
    { id: "heading", label: `${plural(n, "tab")} selected`, heading: true },
    allPinned ? { id: "unpin", label: "Unpin" } : { id: "pin", label: "Pin" },
    allMuted ? { id: "unmute", label: "Unmute sites" } : { id: "mute", label: "Mute sites" },
    ...(canSleep ? [{ id: "sleep" as const, label: "Put to sleep" }] : []),
    { id: "bookmark", label: `Bookmark ${plural(n, "tab")}` },
    null,
    ...placeRows(t.spaces, t.folders, null),
    ...(n >= 2 && n <= SPLIT_MAX_TABS ? [{ id: "split-with" as const, label: "Side by side" }] : []),
    { id: "save-folder", label: "Save as a folder and close", field: { value: t.saveName ?? "Saved tabs", placeholder: "Folder name", hint: `Saves ${plural(n, "tab")} in a folder and closes them.` } },
    null,
    { id: "close", label: `Close ${plural(n, "tab")}`, danger: true },
  ];
}

const W = 248;
const ROW = 34;

/** Where the menu opens: at the pointer, flipped and clamped to stay inside the window. */
export function menuSpot(x: number, y: number, h: number, win: { w: number; h: number }): { x: number; y: number } {
  const left = x + W + 8 > win.w ? Math.max(8, x - W) : x;
  const top = y + h + 8 > win.h ? Math.max(8, win.h - h - 8) : y;
  return { x: Math.round(left), y: Math.round(top) };
}

/** Rough height, so the menu can open upwards near the bottom of the window. */
export function menuHeight(items: (MenuItem | null)[]): number {
  return items.reduce((h, it) => h + (!it ? 9 : it.slider ? 44 : it.heading ? 28 : ROW), 12);
}

type Mode = { kind: "root" } | { kind: "sub"; item: MenuItem } | { kind: "field"; item: MenuItem };

export interface TabMenuProps {
  at: { x: number; y: number };
  target: MenuTarget;
  /** A row was chosen (`value`: a ▸ choice, a field's text or the slider's number). */
  onPick(a: MenuAction, value?: string): void;
  onClose(): void;
  /** Parity: open with this row's choices or field showing. */
  open?: MenuAction;
  /** The presence ref that slides the menu away when it closes (useLingering in the surface). */
  boxRef?: React.MutableRefObject<HTMLDivElement | null>;
  /** It is folding away: no more clicks. */
  leaving?: boolean;
}

export function TabMenu({ at, target, onPick, onClose, open, boxRef, leaving }: TabMenuProps) {
  const items = menuItems(target);
  const ref = useRef<HTMLDivElement | null>(null);
  const setBox = (el: HTMLDivElement | null) => { ref.current = el; if (boxRef) boxRef.current = el; };
  const [realH, setRealH] = useState(0);
  const spot = menuSpot(at.x, at.y, realH || menuHeight(items), { w: window.innerWidth, h: window.innerHeight });
  // It folds out from the corner nearest the pointer, whichever way it had to flip to fit.
  const place = { left: spot.x, top: spot.y, transformOrigin: `${spot.x + 4 < at.x ? "right" : "left"} ${spot.y + 4 < at.y ? "bottom" : "top"}` };
  const [mode, setMode] = useState<Mode>(() => {
    const it = open ? items.find((i) => i?.id === open) : null;
    return it?.sub ? { kind: "sub", item: it } : it?.field ? { kind: "field", item: it } : { kind: "root" };
  });
  const [text, setText] = useState(mode.kind === "field" ? mode.item.field!.value : "");
  const [vol, setVol] = useState<number | null>(null);
  const volTimer = useRef(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // The real height, so the menu sits fully inside the window (the estimate only places the first frame).
    setRealH(Math.round(el.getBoundingClientRect().height));
    if (mode.kind === "field") el.querySelector<HTMLInputElement>("input")?.select();
    else el.querySelector<HTMLElement>("[role='menuitem'], [role='menuitemradio']")?.focus();
  }, [mode]);
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const blur = () => onClose();
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("blur", blur);
    window.addEventListener("resize", blur);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("blur", blur);
      window.removeEventListener("resize", blur);
      window.clearTimeout(volTimer.current);
    };
  }, [onClose]);

  const pick = (a: MenuAction, value?: string) => { onPick(a, value); onClose(); };
  const enter = (it: MenuItem) => {
    if (it.sub) return setMode({ kind: "sub", item: it });
    if (it.field) { setText(it.field.value); return setMode({ kind: "field", item: it }); }
    pick(it.id);
  };
  // The slider sends its value as it moves (a short wait, so dragging isn't a flood of calls).
  const slide = (v: number) => {
    setVol(v);
    window.clearTimeout(volTimer.current);
    volTimer.current = window.setTimeout(() => onPick("volume", String(v)), 120);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const rows = Array.from(ref.current?.querySelectorAll<HTMLElement>("[role='menuitem'], [role='menuitemradio']") ?? []);
    const at = rows.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (mode.kind === "root") onClose();
      else setMode({ kind: "root" });
      return;
    }
    if (mode.kind === "field") return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!rows.length) return;
      rows[at < 0 ? 0 : (at + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length]?.focus();
    }
    if (e.key === "ArrowLeft" && mode.kind === "sub") { e.preventDefault(); setMode({ kind: "root" }); }
    if (e.key === "ArrowRight" && mode.kind === "root") {
      const id = (document.activeElement as HTMLElement | null)?.dataset.row;
      const it = items.find((x) => x?.id === id);
      if (it?.sub) { e.preventDefault(); setMode({ kind: "sub", item: it }); }
    }
  };

  const label = target.kind === "folder" ? "Folder" : target.kind === "tabs" ? "Selected tabs" : "Tab";
  return (
    <div ref={setBox} className={`lb-ctxmenu${leaving ? " is-leaving" : ""}`} role="menu" aria-label={label} style={place} onKeyDown={onKey} onContextMenu={(e) => e.preventDefault()}>
      {mode.kind === "root"
        ? items.map((it, k) => {
            if (!it) return <div key={`d${k}`} className="lb-ctxmenu-rule" role="separator" />;
            if (it.heading) return <div key={it.id} className="lb-ctxmenu-head">{it.label}</div>;
            if (it.slider) {
              const v = vol ?? it.slider.value;
              return (
                <label key={it.id} className="lb-ctxmenu-slider">
                  <span>{it.label}</span>
                  <input type="range" min={it.slider.min} max={it.slider.max} step={it.slider.step} value={v} aria-label={`Volume for this tab, ${volumeLabel(v)}`} onChange={(e) => slide(Number(e.target.value))} onDoubleClick={() => slide(100)} />
                  <span className={`lb-mono lb-ctxmenu-val${v !== 100 ? " is-on" : ""}`}>{volumeLabel(v)}</span>
                </label>
              );
            }
            return (
              <button
                key={it.id}
                type="button"
                role="menuitem"
                data-row={it.id}
                data-weight="light"
                aria-haspopup={it.sub ? "menu" : undefined}
                className={`lb-ctxmenu-item${it.danger ? " is-danger" : ""}`}
                onClick={() => enter(it)}
              >
                <span className="lb-ctxmenu-label">{it.label}</span>
                {it.sub ? <ChevronRight size={13} className="lb-dim" aria-hidden /> : null}
              </button>
            );
          })
        : null}
      {mode.kind === "sub" ? (
        <>
          <button type="button" role="menuitem" data-weight="light" className="lb-ctxmenu-item lb-ctxmenu-back" onClick={() => setMode({ kind: "root" })} aria-label={`Back from ${mode.item.label}`}>
            <ChevronLeft size={13} aria-hidden />
            <span className="lb-ctxmenu-label">{mode.item.label}</span>
          </button>
          <div className="lb-ctxmenu-rule" role="separator" />
          {mode.item.sub!.map((s) => (
            <button key={s.value} type="button" role="menuitemradio" aria-checked={!!s.checked} data-weight="light" className="lb-ctxmenu-item" onClick={() => pick(mode.item.id, s.value)}>
              <span className="lb-ctxmenu-label">{s.label}</span>
              {s.checked ? <Check size={13} className="lb-ctxmenu-check" aria-hidden /> : null}
            </button>
          ))}
        </>
      ) : null}
      {mode.kind === "field" ? (
        <form
          className="lb-ctxmenu-field"
          onSubmit={(e) => { e.preventDefault(); pick(mode.item.id, text); }}
        >
          <span className="lb-ctxmenu-head">{mode.item.label}</span>
          <input className="lens-pill-input is-small" value={text} placeholder={mode.item.field!.placeholder} aria-label={mode.item.label} maxLength={120} onChange={(e) => setText(e.target.value)} />
          <span className="lb-ctxmenu-hint">{mode.item.field!.hint}</span>
        </form>
      ) : null}
    </div>
  );
}
