// Draws the right-click menu in Lens's own windows (appMenu.ts decides what's in it). The same
// shape as Lens Browser's menu: the standard rows, a hairline, then the Lens section under the Lens
// mark. Wears the Dock's finish through .lens-ctx-menu (DESIGN.md §3.9). Opens on the spring over
// --lens-dur-pop, closes softly; ↑ ↓ Home End move, Enter picks, Esc closes, focus goes back.
import React, { useEffect, useLayoutEffect, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BookmarkPlus, ClipboardPaste, Copy, Redo2, Scissors, Search, SquareDashed, Undo2, type LucideIcon } from "lucide-react";
import { LensMark } from "../presence/LensMark";
import { toastBus } from "../ui/toastBus";
import { glideIn, glideOut } from "../ui/motion";
import { runRow, type MenuTarget } from "./appMenu";
import { placeAt, type AppMenu, type MenuRow } from "./appMenuModel";
import "../magic/lens-pan.css";
import "./appMenu.css";

const ICONS: Record<string, LucideIcon> = {
  undo: Undo2,
  redo: Redo2,
  scissors: Scissors,
  copy: Copy,
  clipboard: ClipboardPaste,
  select: SquareDashed,
  search: Search,
  shelf: BookmarkPlus,
};

function MenuView({ menu, at, byKey, onPick, onClose }: { menu: AppMenu; at: { x: number; y: number }; byKey: boolean; onPick: (r: MenuRow) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const b = el.getBoundingClientRect();
    const p = placeAt(at.x, at.y, b.width, b.height, window.innerWidth, window.innerHeight);
    el.style.left = `${p.left}px`;
    el.style.top = `${p.top}px`;
    el.style.transformOrigin = `${p.fromLeft ? "left" : "right"} ${p.fromTop ? "top" : "bottom"}`;
    glideIn(el, { x: p.fromLeft ? -6 : 6, y: p.fromTop ? -6 : 6, scale: 0.96, opacity: 0 }, { duration: "pop" });
    const first = el.querySelector<HTMLElement>(".lens-pan-item:not(:disabled)");
    (byKey ? first : el)?.focus({ preventScroll: true, focusVisible: byKey } as FocusOptions);
  }, [at, byKey]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    const down = (e: PointerEvent) => {
      if (ref.current && !e.composedPath().includes(ref.current)) onClose();
    };
    const away = () => onClose();
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("blur", away);
    window.addEventListener("resize", away);
    window.addEventListener("scroll", away, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("blur", away);
      window.removeEventListener("resize", away);
      window.removeEventListener("scroll", away, true);
    };
  }, [onClose]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>(".lens-pan-item:not(:disabled)"));
    if (!items.length) return;
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    let n = -1;
    if (e.key === "ArrowDown") n = i < 0 ? 0 : (i + 1) % items.length;
    else if (e.key === "ArrowUp") n = i < 0 ? items.length - 1 : (i - 1 + items.length) % items.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = items.length - 1;
    if (n >= 0) {
      e.preventDefault();
      items[n].focus({ preventScroll: true });
    }
  };

  const row = (r: MenuRow) => {
    const Icon = ICONS[r.icon];
    return (
      <button key={r.id} type="button" role="menuitem" data-weight="light" data-id={r.id} className="lens-pan-item" disabled={r.disabled} onClick={() => onPick(r)}>
        {Icon ? <Icon size={15} strokeWidth={2.2} aria-hidden="true" /> : null}
        <span className="lens-pan-label">{r.label}</span>
        {r.kbd ? <span className="lens-pan-hint">{r.kbd}</span> : null}
      </button>
    );
  };

  return (
    <div
      ref={ref}
      role="menu"
      tabIndex={-1}
      aria-label={menu.title}
      className="lens-ctx-menu lens-app-menu"
      onKeyDown={onKeyDown}
      // Keep the field's caret and the page's selection while the pointer is on the menu.
      onMouseDown={(e) => e.preventDefault()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {menu.groups.map((g, i) => (
        <React.Fragment key={i}>
          {i > 0 ? <div className="lens-pan-sep" role="separator" /> : null}
          {g.map(row)}
        </React.Fragment>
      ))}
      {menu.lens.length ? (
        <>
          <div className="lens-pan-sep" role="separator" />
          <div className="lens-app-menu-head" role="presentation">
            <LensMark size={18} />
            <span>Lens</span>
          </div>
          {menu.lens.map(row)}
        </>
      ) : null}
    </div>
  );
}

let host: HTMLDivElement | null = null;
let root: Root | null = null;
let closing: HTMLElement | null = null;

function close(soft: boolean) {
  const el = host?.querySelector<HTMLElement>(".lens-app-menu") ?? null;
  const done = () => {
    root?.render(<></>);
    closing = null;
  };
  if (soft && el) {
    closing = el;
    // Gone for the pointer at once: a click on its fading spot reaches the window.
    el.style.pointerEvents = "none";
    glideOut(el, { scale: 0.98, opacity: 0 }, { duration: "exit", ease: "exit" }).finished.then(done, done);
  } else done();
}

/** What a caller with its own rows passes: `run` handles those rows by id (Lens Browser's address
 *  bar: Paste and go), `onClose` hears when the menu goes, whether a row was picked or not. */
export interface AppMenuOptions {
  run?: Record<string, () => void>;
  onClose?: () => void;
}

/** Opens the menu at (x, y). Returns once it is drawn. */
export function openAppMenu(menu: AppMenu, target: MenuTarget, text: string, x: number, y: number, byKey: boolean, opts: AppMenuOptions = {}): void {
  if (!host) {
    host = document.createElement("div");
    host.className = "lens-app-menu-host";
    document.body.appendChild(host);
    root = createRoot(host);
  }
  if (closing) closing.remove();
  const before = document.activeElement as HTMLElement | null;
  const onClose = () => {
    close(true);
    opts.onClose?.();
    if (before && before.isConnected && (document.activeElement === document.body || !document.activeElement)) before.focus({ preventScroll: true });
  };
  const onPick = (r: MenuRow) => {
    close(true);
    opts.onClose?.();
    const own = opts.run?.[r.id];
    if (own) return own();
    void runRow(r, target, text, { flash: (msg) => toastBus.show(msg) });
  };
  root!.render(<MenuView key={Date.now()} menu={menu} at={{ x, y }} byKey={byKey} onPick={onPick} onClose={onClose} />);
}
