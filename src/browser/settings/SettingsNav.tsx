// Lens Browser settings: the list of sections. In the left pane when it shows in full (the pane
// slides from your tabs into this list, like the Lens Store), or at the side of the page when there
// is no full left pane (docs/plans/browser-settings.md).
import React from "react";
import {
  Accessibility, AppWindow, ArrowDownToLine, Blocks, ChevronLeft, CircleUserRound, Info, KeyRound, Languages, LayoutGrid, MousePointerClick, Palette, Play, RotateCcw, Search, Shield, SlidersHorizontal, Sparkles,
} from "lucide-react";
import { PANES, type PaneId } from "./panes";

export const PANE_ICONS: Record<PaneId, React.ComponentType<{ size?: number }>> = {
  you: CircleUserRound, look: Palette, import: ArrowDownToLine, search: Search, privacy: Shield, sites: SlidersHorizontal, passwords: KeyRound, downloads: ArrowDownToLine,
  startup: Play, tabs: LayoutGrid, access: Accessibility, languages: Languages, pages: MousePointerClick, extras: Blocks, ai: Sparkles, system: AppWindow, reset: RotateCcw, about: Info,
};

/** Arrow keys move between sections, the way the store's list does. */
function onKey(e: React.KeyboardEvent<HTMLDivElement>) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const rows = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button"));
  const i = rows.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) return;
  e.preventDefault();
  rows[(i + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length]?.focus();
}

export function SettingsNav({ pane, onPane, onBack, searching }: { pane: PaneId; onPane(p: PaneId): void; onBack?(): void; searching?: boolean }) {
  return (
    <nav className="lbs-nav" aria-label="Settings sections">
      {onBack ? (
        <button type="button" data-weight="medium" className="lb-store-back" onClick={onBack}>
          <ChevronLeft size={15} />
          <span>Tabs</span>
        </button>
      ) : null}
      <div className="lbs-nav-head">
        <span className="lbs-nav-title">Settings</span>
      </div>
      <div className="lbs-nav-list" onKeyDown={onKey}>
        {PANES.map((x) => {
          const Icon = PANE_ICONS[x.id];
          const on = !searching && x.id === pane;
          return (
            <button key={x.id} type="button" data-weight="light" data-pane={x.id} className={`lbs-nav-item${on ? " is-on" : ""}`} aria-current={on ? "page" : undefined} onClick={() => onPane(x.id)}>
              <Icon size={15} />
              <span>{x.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
