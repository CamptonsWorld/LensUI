// Lens Buddy studio: one choice out of several, as a grid of raised keys. A radio group: the arrow
// keys move the choice, Tab moves past the whole group, and what is chosen carries the accent.
import React, { useRef } from "react";

export interface Choice<T extends string> {
  id: T;
  /** What a screen reader says for it. Leave out when the key's own words say it all. */
  name?: string;
  disabled?: boolean;
}

export function Choices<T extends string>({
  value, options, onChange, render, labelledBy, label, className,
}: {
  value: T | "";
  options: readonly Choice<T>[];
  onChange: (id: T) => void;
  render: (o: Choice<T>, on: boolean) => React.ReactNode;
  labelledBy?: string;
  label?: string;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const open = options.filter((o) => !o.disabled);
  const move = (dir: 1 | -1) => {
    if (!open.length) return;
    const i = open.findIndex((o) => o.id === value);
    const next = open[(i + dir + open.length) % open.length].id;
    onChange(next);
    // The focus goes with the choice, as it does in any radio group.
    for (const key of box.current?.querySelectorAll<HTMLButtonElement>("[data-choice]") ?? []) {
      if (key.dataset.choice === next) key.focus();
    }
  };
  // With nothing chosen, the first key is the one Tab lands on.
  const landing = open.some((o) => o.id === value) ? value : open[0]?.id;
  return (
    <div
      ref={box}
      className={`bst-choices ${className ?? ""}`}
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          move(1);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          move(-1);
        }
      }}
    >
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.name}
            tabIndex={o.id === landing ? 0 : -1}
            disabled={o.disabled}
            data-weight="medium"
            data-choice={o.id}
            className={`lens-key bst-choice${on ? " is-on" : ""}`}
            onClick={() => onChange(o.id)}
          >
            {render(o, on)}
          </button>
        );
      })}
    </div>
  );
}
