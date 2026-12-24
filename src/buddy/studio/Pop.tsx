// Lens Buddy studio: a small panel that opens under its own key and closes on Escape, on a press
// outside it, or when something in it is chosen. Used for Share, the studio's settings and the rest
// of the moves, so none of them needs a step of its own.
import React, { useEffect, useId, useRef } from "react";

export interface PopProps {
  open: boolean;
  onOpen: (open: boolean) => void;
  /** The key that opens it. It is given the ARIA it needs. */
  trigger: (props: { "aria-expanded": boolean; "aria-controls"?: string; "aria-haspopup": "dialog"; onClick: () => void }) => React.ReactNode;
  /** What it is, for a screen reader. */
  label: string;
  /** Which edge of the key it lines up with. */
  align?: "start" | "end";
  /** Opens upward, for a key low in the window. */
  up?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const Pop: React.FC<PopProps> = ({ open, onOpen, trigger, label, align = "end", up = false, className, children }) => {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) onOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onOpen(false);
      (box.current?.querySelector("[aria-haspopup]") as HTMLElement | null)?.focus();
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    // What is chosen in it takes the focus, or else the first thing in it, so the keyboard carries on
    // from where the key was.
    const inside = box.current?.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    const first = inside?.querySelector<HTMLElement>('[aria-checked="true"], [aria-pressed="true"]') ?? inside?.querySelector<HTMLElement>("button:not(:disabled), input, select, [tabindex]");
    first?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, onOpen, id]);
  return (
    <div className={`bst-pop-at${className ? ` ${className}` : ""}`} ref={box}>
      {trigger({ "aria-expanded": open, "aria-controls": open ? id : undefined, "aria-haspopup": "dialog", onClick: () => onOpen(!open) })}
      {open ? (
        <div className={`bst-pop is-${align}${up ? " is-up" : ""}`} id={id} role="dialog" aria-label={label}>
          {children}
        </div>
      ) : null}
    </div>
  );
};
