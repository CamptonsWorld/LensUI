// The pet's own small menu (docs/plans/pets.md §2, decision D1): a click on the pet opens it beside the pet.
// Chat, Pet it, Settle down, Put away, Pet maker, and Ask Lens Magic when the pet is Magic's body. It opens on the
// shared glide (DESIGN.md §5.0) and closes on Esc, a click outside it, or a pick. Placement and size come from
// src/pets/desk/controller.ts (placeMenu, menuSize) so the hit rect the window reports always covers it.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Armchair, EyeOff, Hand, MessageCircle, Moon, Palette } from "lucide-react";
import { LensOrb } from "../../presence/LensOrb";
import type { MenuAction } from "./controller";
import "./PetMenu.css";

export interface PetMenuProps {
  name: string;
  actions: MenuAction[];
  /** Where the menu sits, logical px of the pet window. */
  rect: { x: number; y: number; w: number; h: number; side: "right" | "left" };
  /** False starts the soft close; onGone fires when it has finished. */
  open: boolean;
  onPick: (a: MenuAction) => void;
  onClose: () => void;
  onGone: () => void;
}

const ICON = { size: 14, strokeWidth: 2.4, "aria-hidden": true } as const;

function row(a: MenuAction, name: string): { label: string; icon: React.ReactNode } {
  switch (a) {
    case "chat": return { label: `Chat with ${name}`, icon: <MessageCircle {...ICON} /> };
    case "pet": return { label: `Pet ${name}`, icon: <Hand {...ICON} /> };
    case "sitHere": return { label: "Sit here", icon: <Armchair {...ICON} /> };
    case "settle": return { label: "Settle down", icon: <Moon {...ICON} /> };
    case "putAway": return { label: "Put away", icon: <EyeOff {...ICON} /> };
    case "studio": return { label: "Pet maker…", icon: <Palette {...ICON} /> };
    case "magic": return { label: "Ask Lens Magic", icon: <LensOrb size={14} /> };
  }
}

export const PetMenu: React.FC<PetMenuProps> = ({ name, actions, rect, open, onPick, onClose, onGone }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<"is-pre-open" | "is-open" | "is-closing">("is-pre-open");

  // Pre-open for one frame, then open: the glide classes run the spring on the compositor.
  useLayoutEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setPhase("is-open")));
    return () => cancelAnimationFrame(raf);
  }, [open]);

  useEffect(() => {
    if (open) return;
    setPhase("is-closing");
    const el = ref.current;
    // Reduced motion collapses the close to 1 ms; a menu that can't transition is gone at once.
    if (!el || getComputedStyle(el).transitionDuration.split(",").every((d) => parseFloat(d) === 0)) onGone();
  }, [open, onGone]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    // Only presses inside the pet window reach here: the rest of the screen passes through.
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown, true);
    };
  }, [open, onClose]);

  // Placed through the element itself (the inline-style ratchet keeps style objects out of JSX).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.left = `${rect.x}px`;
    el.style.top = `${rect.y}px`;
    el.style.width = `${rect.w}px`;
    el.style.height = `${rect.h}px`;
  }, [rect.x, rect.y, rect.w, rect.h]);

  const onEnd = (e: React.TransitionEvent) => {
    if (e.target === ref.current && e.propertyName === "opacity" && phase === "is-closing") onGone();
  };

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={name}
      className={`pet-menu lens-glide-dock ${phase}`}
      data-side={rect.side}
      onTransitionEnd={onEnd}
      inert={!open}
    >
      {actions.map((a) => {
        const r = row(a, name);
        return (
          <button key={a} type="button" role="menuitem" data-weight="light" className="pet-menu-item" onClick={() => onPick(a)}>
            <span className="pet-menu-icon">{r.icon}</span>
            <span className="pet-menu-label">{r.label}</span>
          </button>
        );
      })}
    </div>
  );
};

export default PetMenu;
