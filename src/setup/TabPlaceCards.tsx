// Setup's "where tabs go" (Set up your browser): two questions, every combination allowed. The
// sidebar is always there, on the left or the right; the tab row sits above or below the address bar.
// Each option is a small picture of Lens Browser, drawn with the other row's pick, so it always shows
// the whole layout. Each row is a radio group: arrow keys move within it.
import React, { useRef } from "react";
import "./tabPlaceCards.css";

export type SidebarSide = "left" | "right";
export type TabRowPlace = "above" | "below";

/** A tiny browser window: the sidebar on its side, the tab row above or under the address bar. */
function Picture({ side, row }: { side: SidebarSide; row: TabRowPlace }) {
  const tabs = (
    <span className="tpc-tabs" aria-hidden>
      <i className="is-on" />
      <i />
      <i />
    </span>
  );
  return (
    <span className={`tpc-win is-${side}`} aria-hidden>
      <span className="tpc-pane">
        <i className="is-on" />
        <i />
        <i />
        <i />
      </span>
      <span className="tpc-main">
        {row === "above" ? tabs : null}
        <span className="tpc-addr" />
        {row === "below" ? tabs : null}
        <span className="tpc-page" />
      </span>
    </span>
  );
}

function Row<T extends string>({ label, options, value, onChange, picture }: { label: string; options: { id: T; label: string }[]; value: T; onChange(v: T): void; picture(id: T): React.ReactNode }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (i: number, d: number) => {
    const n = (i + d + options.length) % options.length;
    onChange(options[n].id);
    refs.current[n]?.focus();
  };
  return (
    <div className="tpc-row">
      <div className="cc-label">{label}</div>
      <div className="tpc" role="radiogroup" aria-label={label}>
        {options.map((o, i) => (
          <button
            key={o.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            data-weight="medium"
            aria-checked={value === o.id}
            tabIndex={value === o.id ? 0 : -1}
            className={`tpc-card${value === o.id ? " is-on" : ""}`}
            onClick={() => onChange(o.id)}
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
            {picture(o.id)}
            <span className="tpc-label">{o.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function TabPlaceCards({ side, row, onSide, onRow }: { side: SidebarSide; row: TabRowPlace; onSide(v: SidebarSide): void; onRow(v: TabRowPlace): void }) {
  return (
    <div className="tpc-rows">
      <Row
        label="Sidebar"
        value={side}
        onChange={onSide}
        options={[
          { id: "left", label: "On the left" },
          { id: "right", label: "On the right" },
        ]}
        picture={(id) => <Picture side={id} row={row} />}
      />
      <Row
        label="Tabs"
        value={row}
        onChange={onRow}
        options={[
          { id: "above", label: "Above the address bar" },
          { id: "below", label: "Below the address bar" },
        ]}
        picture={(id) => <Picture side={side} row={id} />}
      />
    </div>
  );
}
