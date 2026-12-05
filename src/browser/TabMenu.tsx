// Right-click menus for tabs and folders, in the left pane and the tab row (2026-12-05 assessment:
// tabs had no menu, so sleep, close others and removing a folder had no way in).
//
// One menu for the frame: BrowserSurface listens for contextmenu on anything marked data-tab-id or
// data-folder-id and opens this at the pointer. It stays on the frame when it can; when it has to
// cross the page (a native view drawn above the frame), the caller hides the page while it's open.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Tab } from "./api";

export type MenuTarget = { kind: "tab"; tab: Tab; active: boolean; others: number } | { kind: "folder"; id: string; name: string };
export type MenuAction = "duplicate" | "pin" | "unpin" | "mute" | "unmute" | "sleep" | "copy" | "close" | "close-others" | "reopen" | "ungroup";
export interface MenuItem { id: MenuAction; label: string; danger?: boolean }

/** The rows for a target, in order (a null is a divider). */
export function menuItems(t: MenuTarget): (MenuItem | null)[] {
  if (t.kind === "folder") return [{ id: "ungroup", label: `Remove folder "${t.name}" (keeps its tabs)` }];
  const tab = t.tab;
  return [
    { id: "duplicate", label: "Duplicate" },
    tab.pinned ? { id: "unpin", label: "Unpin" } : { id: "pin", label: "Pin" },
    tab.muted ? { id: "unmute", label: "Unmute site" } : { id: "mute", label: "Mute site" },
    ...(t.active || tab.life === "sleeping" ? [] : [{ id: "sleep" as const, label: "Put to sleep" }]),
    { id: "copy", label: "Copy link" },
    null,
    { id: "reopen", label: "Reopen closed tab" },
    ...(t.others > 0 ? [{ id: "close-others" as const, label: "Close other tabs", danger: true }] : []),
    { id: "close", label: "Close tab", danger: true },
  ];
}

const W = 232;
const ROW = 34;

/** Where the menu opens: at the pointer, flipped and clamped to stay inside the window. */
export function menuSpot(x: number, y: number, h: number, win: { w: number; h: number }): { x: number; y: number } {
  const left = x + W + 8 > win.w ? Math.max(8, x - W) : x;
  const top = y + h + 8 > win.h ? Math.max(8, win.h - h - 8) : y;
  return { x: Math.round(left), y: Math.round(top) };
}

export function TabMenu({ at, target, onPick, onClose }: { at: { x: number; y: number }; target: MenuTarget; onPick(a: MenuAction): void; onClose(): void }) {
  const items = menuItems(target);
  const ref = useRef<HTMLDivElement>(null);
  const rows = items.filter(Boolean).length;
  const est = rows * ROW + items.filter((i) => !i).length * 9 + 12;
  const spot = menuSpot(at.x, at.y, est, { w: window.innerWidth, h: window.innerHeight });
  const place = { left: spot.x, top: spot.y };
  const [sel, setSel] = useState(0);

  useLayoutEffect(() => {
    ref.current?.querySelector<HTMLElement>("[role='menuitem']")?.focus();
  }, []);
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
    };
  }, [onClose]);

  const real = items.filter((i): i is MenuItem => !!i);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = (sel + (e.key === "ArrowDown" ? 1 : real.length - 1)) % real.length;
      setSel(n);
      ref.current?.querySelectorAll<HTMLElement>("[role='menuitem']")[n]?.focus();
    }
  };

  let i = -1;
  return (
    <div ref={ref} className="lb-ctxmenu" role="menu" aria-label={target.kind === "tab" ? "Tab" : "Folder"} style={place} onKeyDown={onKey} onContextMenu={(e) => e.preventDefault()}>
      {items.map((it, k) => {
        if (!it) return <div key={`d${k}`} className="lb-ctxmenu-rule" role="separator" />;
        i += 1;
        const n = i;
        return (
          <button
            key={it.id}
            type="button"
            role="menuitem"
            data-weight="light"
            tabIndex={n === sel ? 0 : -1}
            className={`lb-ctxmenu-item${it.danger ? " is-danger" : ""}`}
            onMouseMove={() => setSel(n)}
            onClick={() => { onPick(it.id); onClose(); }}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}
