// Setup's "where tabs go" picker (Set up your browser): four small pictures of Lens Browser, each one
// of its real layouts, so the choice reads at a glance. A radio group: arrow keys move between them.
import React, { useRef } from "react";
import "./tabPlaceCards.css";

export type TabsAt = "left" | "right" | "above" | "under";

export const TAB_PLACES: { id: TabsAt; label: string }[] = [
  { id: "left", label: "Sidebar on the left" },
  { id: "right", label: "Sidebar on the right" },
  { id: "above", label: "On top, above the address bar" },
  { id: "under", label: "On top, under the address bar" },
];

/** A tiny browser window: the tab strip, the address bar and the side pane where each place puts them. */
function Picture({ at }: { at: TabsAt }) {
  const side = at === "left" || at === "right";
  const tabs = (
    <span className="tpc-tabs" aria-hidden>
      <i className="is-on" />
      <i />
      <i />
    </span>
  );
  return (
    <span className={`tpc-win is-${at}`} aria-hidden>
      {side ? (
        <span className="tpc-pane">
          <i className="is-on" />
          <i />
          <i />
          <i />
        </span>
      ) : null}
      <span className="tpc-main">
        {at === "above" ? tabs : null}
        <span className="tpc-addr" />
        {at === "under" ? tabs : null}
        <span className="tpc-page" />
      </span>
    </span>
  );
}

export function TabPlaceCards({ value, onChange }: { value: TabsAt | null; onChange(v: TabsAt): void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (i: number, d: number) => {
    const n = (i + d + TAB_PLACES.length) % TAB_PLACES.length;
    onChange(TAB_PLACES[n].id);
    refs.current[n]?.focus();
  };
  const focusAt = Math.max(0, TAB_PLACES.findIndex((p) => p.id === value));
  return (
    <div className="tpc" role="radiogroup" aria-label="Where tabs go">
      {TAB_PLACES.map((p, i) => (
        <button
          key={p.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          data-weight="medium"
          aria-checked={value === p.id}
          tabIndex={i === focusAt ? 0 : -1}
          className={`tpc-card${value === p.id ? " is-on" : ""}`}
          onClick={() => onChange(p.id)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowDown") {
              e.preventDefault();
              move(i, 1);
            } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
              e.preventDefault();
              move(i, -1);
            }
          }}
        >
          <Picture at={p.id} />
          <span className="tpc-label">{p.label}</span>
        </button>
      ))}
    </div>
  );
}
