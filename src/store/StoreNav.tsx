// The store's left rail: one row per section (STORE_SECTIONS), the selected one marked with the
// accent the way a selected tab is. The Library row carries the update count. Arrow keys move
// between rows and open them (Home and End jump to the ends), like the tabs this replaced.
// In a narrow window the same rows lie in one scrollable line on top (`layout` is CSS-driven).
import type { KeyboardEvent, ReactNode } from "react";
import { STORE_SECTIONS, stepSection, type StoreBadges, type StoreSectionId } from "./sections";
import "./store-nav.css";

export interface StoreNavProps {
  section: StoreSectionId;
  onSection: (id: StoreSectionId) => void;
  badges?: StoreBadges;
  /** Shown above the rows (the window's title block). */
  head?: ReactNode;
  label?: string;
}

export function StoreNav({ section, onSection, badges, head, label = "Lens Apps" }: StoreNavProps) {
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    const to =
      e.key === "Home" ? STORE_SECTIONS[0].id : e.key === "End" ? STORE_SECTIONS[STORE_SECTIONS.length - 1].id : step ? stepSection(section, step) : null;
    if (!to) return;
    e.preventDefault();
    onSection(to);
    const row = e.currentTarget.querySelector<HTMLElement>(`[data-section="${to}"]`);
    row?.focus();
    row?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  const updates = badges?.library ?? 0;
  return (
    <nav className="la-nav" aria-label={label}>
      {head && <div className="la-nav-head">{head}</div>}
      <div className="la-nav-rows" onKeyDown={onKey}>
        {STORE_SECTIONS.map(({ id, label: name, Icon }) => {
          const on = id === section;
          return (
            <button
              key={id}
              type="button"
              className="la-nav-row"
              data-section={id}
              data-weight="light"
              aria-current={on ? "page" : undefined}
              aria-label={id === "library" && updates > 0 ? `${name}, ${updates} ${updates === 1 ? "update" : "updates"}` : undefined}
              tabIndex={on ? 0 : -1}
              onClick={() => onSection(id)}
            >
              <Icon size={16} strokeWidth={2.2} aria-hidden="true" />
              <span className="la-nav-label">{name}</span>
              {id === "library" && updates > 0 && (
                <span className="la-nav-badge la-num" aria-hidden="true">
                  {updates}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
