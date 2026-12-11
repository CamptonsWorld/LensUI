import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Lock, LogOut, Moon, Power, RotateCcw } from "lucide-react";
import { logFail } from "../failsafe/calls";
import { failText } from "./oops";
import { confirmStep, isRepeatClick } from "./powerArm";
import "./powerButtons.css";

export type PowerButtonAction = "sleep" | "restart" | "shutdown" | "lock" | "signout";

/** How long a first click on Restart or Shut down stays armed, in ms. */
export const POWER_ARM_MS = 4000;

export const POWER_BUTTONS: {
  id: PowerButtonAction;
  label: string;
  /** Shown on the armed button. Set only where a second click is required. */
  confirm?: string;
  icon: React.ReactNode;
}[] = [
  { id: "sleep", label: "Sleep", icon: <Moon size={13} strokeWidth={2.4} /> },
  { id: "restart", label: "Restart", confirm: "Restart?", icon: <RotateCcw size={13} strokeWidth={2.4} /> },
  { id: "shutdown", label: "Shut down", confirm: "Shut down?", icon: <Power size={13} strokeWidth={2.4} /> },
];

/** Lock and Sign out, added where the row stands for the whole Windows session (the Settings rail's
 * foot, Campton 2026-12-05). Sign out asks first, like the Lens menu. */
export const SESSION_BUTTONS: typeof POWER_BUTTONS = [
  { id: "lock", label: "Lock", icon: <Lock size={13} strokeWidth={2.4} /> },
  { id: "signout", label: "Sign out", confirm: "Sign out?", icon: <LogOut size={13} strokeWidth={2.4} /> },
];

/** Sleep and Lock run at once; Restart, Shut down and Sign out arm on the first click and run on the second. */
export function needsConfirm(action: PowerButtonAction): boolean {
  return [...POWER_BUTTONS, ...SESSION_BUTTONS].some((p) => p.id === action && p.confirm !== undefined);
}

/**
 * Sleep, Restart and Shut down as a quiet row of small buttons, for the Search panels and Quick
 * Settings. `compact` shows icons only; an armed button shows its question in place of the row. Restart and
 * Shut down need a second click within 4 s, so a stray click never ends the session. The calls
 * go to `power_action_cmd` (Win32 SetSuspendState / ExitWindowsEx, not forced: apps with unsaved
 * work can still ask). `onDone` hides the panel once Windows has accepted the request.
 */
export const PowerButtons: React.FC<{
  where: string;
  onDone?: () => void;
  compact?: boolean;
  /** Also offer Lock and Sign out. */
  session?: boolean;
  className?: string;
}> = ({ where, onDone, compact, session, className }) => {
  const buttons = session ? [...POWER_BUTTONS, ...SESSION_BUTTONS] : POWER_BUTTONS;
  const [armed, setArmed] = useState<PowerButtonAction | null>(null);
  const armedAt = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    []
  );

  const disarmLater = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setArmed(null), POWER_ARM_MS);
  };

  const press = (action: PowerButtonAction, e?: { detail?: number }) => {
    setError(null);
    if (needsConfirm(action) && armed !== action) {
      setArmed(action);
      armedAt.current = performance.now();
      disarmLater();
      return;
    }
    // A double-click (or a second click before "Shut down?" can be read) never confirms.
    if (needsConfirm(action) && (isRepeatClick(e) || confirmStep(action, armed, armedAt.current, performance.now()) === "wait")) return;
    setArmed(null);
    const label = buttons.find((p) => p.id === action)?.label.toLowerCase() ?? action;
    invoke("power_action_cmd", { action })
      .then(() => onDone?.())
      .catch((e) => {
        logFail(where, label)(e);
        setError(failText(label, e));
      });
  };

  return (
    <div
      className={`lens-power${compact ? " is-compact" : ""} ${className ?? ""}`}
      role="group"
      aria-label="Power"
      onKeyDown={(e) => {
        if (e.key === "Escape" && armed) {
          e.stopPropagation();
          setArmed(null);
        }
      }}
    >
      {error && (
        <span className="lens-power-error" role="status">
          {error}
        </span>
      )}
      {buttons.map((p) => {
        const isArmed = armed === p.id;
        // Compact rows make room for the armed label by hiding the other buttons until it clears.
        if (compact && armed && !isArmed) return null;
        const showText = !compact || isArmed;
        return (
          <button
            key={p.id}
            type="button"
            data-weight="light"
            data-power={p.id}
            className={`lens-power-btn${isArmed ? " is-armed" : ""}`}
            aria-label={isArmed ? `${p.label}: click again to confirm` : p.label}
            onClick={(e) => {
              e.stopPropagation();
              press(p.id, e);
            }}
          >
            {p.icon}
            {showText && <span>{isArmed ? p.confirm : p.label}</span>}
          </button>
        );
      })}
    </div>
  );
};
