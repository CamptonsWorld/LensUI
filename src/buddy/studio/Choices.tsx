// Lens Buddy studio: one choice out of several, as a grid of raised keys. A radio group: the arrow
// keys move the choice, Tab moves past the whole group, and what is chosen carries the accent. Given a
// `panel`, the keys are that panel's tabs instead, and work the same way.
import React, { useRef } from "react";
import type { PressWeight } from "../../ui/motion/tokens";

export interface Choice<T extends string> {
  id: T;
  /** What a screen reader says for it. Leave out when the key's own words say it all. */
  name?: string;
  /** Shows its name to a pointer that rests on it, where the key itself is only a picture. */
  tip?: boolean;
  disabled?: boolean;
}

/** The id of a tab's word, which is what its panel is called: give it to the word, and the panel's `aria-labelledby`. */
export const tabWord = (panel: string, id: string): string => `${panel}-${id}`;

export function Choices<T extends string>({
  value, options, onChange, render, labelledBy, label, className, panel, rest, keyClass = "lens-key bst-choice", weight = "medium",
}: {
  value: T | "";
  options: readonly Choice<T>[];
  onChange: (id: T) => void;
  render: (o: Choice<T>, on: boolean) => React.ReactNode;
  labelledBy?: string;
  label?: string;
  className?: string;
  /** The id of the panel that shows what is chosen, where these are tabs. */
  panel?: string;
  /** With nothing chosen, the key Tab lands on. The first one, if this is left out. */
  rest?: T;
  keyClass?: string;
  weight?: PressWeight;
}) {
  const box = useRef<HTMLDivElement>(null);
  const open = options.filter((o) => !o.disabled);
  const landing = (open.find((o) => o.id === value) ?? open.find((o) => o.id === rest) ?? open[0])?.id;
  const go = (at: number) => {
    const next = open[(at + open.length) % open.length].id;
    onChange(next);
    // The focus goes with the choice, as it does in any radio group.
    for (const key of box.current?.querySelectorAll<HTMLButtonElement>("[data-choice]") ?? []) {
      if (key.dataset.choice === next) key.focus();
    }
  };
  return (
    <div
      ref={box}
      className={`bst-choices ${className ?? ""}`}
      role={panel ? "tablist" : "radiogroup"}
      aria-labelledby={labelledBy}
      aria-label={label}
      onKeyDown={(e) => {
        const at = open.findIndex((o) => o.id === landing);
        const to =
          e.key === "ArrowRight" || e.key === "ArrowDown" ? at + 1
          : e.key === "ArrowLeft" || e.key === "ArrowUp" ? at - 1
          : panel && e.key === "Home" ? 0
          : panel && e.key === "End" ? open.length - 1
          : null;
        if (to === null || !open.length) return;
        e.preventDefault();
        go(to);
      }}
    >
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            {...(panel ? { role: "tab", "aria-selected": on, "aria-controls": on ? panel : undefined } : { role: "radio", "aria-checked": on })}
            aria-label={o.name}
            data-tip={o.tip ? o.name : undefined}
            tabIndex={o.id === landing ? 0 : -1}
            disabled={o.disabled}
            data-weight={weight}
            data-choice={o.id}
            className={`${keyClass}${on ? " is-on" : ""}`}
            onClick={() => onChange(o.id)}
          >
            {render(o, on)}
          </button>
        );
      })}
    </div>
  );
}
