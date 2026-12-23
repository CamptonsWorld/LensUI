// The Lens menu window (surface "lensmenu", docs/plans/lens-menu.md). Opens from a right-click on
// the Top Bar's Lens orb, at the top-left corner. Closes on a pick, Esc, or focus moving away.
// Restart, Shut down and Sign out need a second click within 4 s, so a stray click never ends
// the session; the power calls aren't forced, so apps with unsaved work still get to ask.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Activity, Info, Lock, LogOut, Moon, Pause, Play, Power, RotateCcw, Settings, ShoppingBag } from "lucide-react";
import { LensCloud } from "../presence/LensCloud";
import { useLensState } from "../hooks/useLensState";
import { setAgentsPaused, useAgentsPaused } from "../presence/paused";
import { openCoreApp } from "../coreapps/registry";
import { logFail, quiet } from "../failsafe/calls";
import { openStoreInBrowser } from "../shell/openStore";
import { failText } from "../ui/oops";
import { ARM_MS, clickStep, LENS_MENU, LENS_MENU_ITEMS, nextIndex, POWER_OF, RESUME_LABEL, type LensMenuId, type LensMenuItem } from "./model";
import { confirmStep, isRepeatClick } from "../ui/powerArm";
import "./lensMenu.css";

export const OPEN_EVENT = "lens://lensmenu/open";

const ICONS: Record<LensMenuId, React.ReactNode> = {
  about: <Info size={15} strokeWidth={2.4} />,
  settings: <Settings size={15} strokeWidth={2.4} />,
  store: <ShoppingBag size={15} strokeWidth={2.4} />,
  // The Lens row wears the real orb (VOICE_AND_STYLE §6), never a sparkle.
  ask: (
    <span className="lnm-orb" aria-hidden="true">
      <LensCloud />
    </span>
  ),
  pause: <Pause size={15} strokeWidth={2.4} />,
  forcequit: <Activity size={15} strokeWidth={2.4} />,
  sleep: <Moon size={15} strokeWidth={2.4} />,
  restart: <RotateCcw size={15} strokeWidth={2.4} />,
  shutdown: <Power size={15} strokeWidth={2.4} />,
  lock: <Lock size={15} strokeWidth={2.4} />,
  signout: <LogOut size={15} strokeWidth={2.4} />,
};

const hide = () => invoke("lens_menu_hide").catch(quiet);

const openSettings = (tab?: string) =>
  invoke("open_surface", { label: "settings" }).then(() => (tab ? emit("lens://settings-tab", tab) : undefined));

/** Runs a row. Resolves once Lens has taken the request; rejects with what went wrong. */
export function runLensMenu(id: LensMenuId, paused = false): Promise<unknown> {
  const power = POWER_OF[id];
  if (power) return invoke("power_action_cmd", { action: power });
  switch (id) {
    case "about":
      return openSettings("about");
    case "settings":
      return openSettings();
    case "store":
      return openStoreInBrowser("overview");
    case "ask":
      return invoke("toggle_lens_magic", { anchorX: null });
    case "pause":
      return setAgentsPaused(!paused);
    case "forcequit":
      return openCoreApp("monitor");
    default:
      return Promise.resolve();
  }
}

export const LensMenu: React.FC<{ demoArmed?: LensMenuId }> = ({ demoArmed }) => {
  // Applies the theme and the Dock's finish to this window (src/shell/flyoutFinish.ts).
  useLensState();
  const ref = useRef<HTMLDivElement>(null);
  const paused = useAgentsPaused();
  const [armed, setArmed] = useState<LensMenuId | null>(demoArmed ?? null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const armedAt = useRef(0);

  const reset = useCallback(() => {
    setArmed(null);
    setError(null);
    if (timer.current !== null) window.clearTimeout(timer.current);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true, focusVisible: false } as FocusOptions));
  }, []);

  useEffect(() => {
    reset();
    const un = listen(OPEN_EVENT, reset);
    let unFocus: (() => void) | null = null;
    getCurrentWindow()
      .onFocusChanged(({ payload }) => {
        if (!payload) void hide();
      })
      .then((f) => (unFocus = f))
      .catch(logFail("Lens menu", "watch for focus leaving"));
    return () => {
      void un.then((f) => f()).catch(quiet);
      unFocus?.();
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, [reset]);

  const pick = (item: LensMenuItem, e?: { detail?: number }) => {
    setError(null);
    if (clickStep(item, armed) === "arm") {
      setArmed(item.id);
      armedAt.current = performance.now();
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setArmed(null), ARM_MS);
      return;
    }
    // A double-click, or a second click before "Click again to shut down" can be read, never confirms.
    if (item.confirm && (isRepeatClick(e) || confirmStep(item.id, armed, armedAt.current, performance.now()) === "wait")) return;
    setArmed(null);
    runLensMenu(item.id, paused)
      .then(() => void hide())
      .catch((e) => {
        logFail("Lens menu", item.label)(e);
        const text = failText(item.fail, e);
        // What happened, then what to do (VOICE_AND_STYLE §5).
        setError(text === `Couldn't ${item.fail}.` ? `${text} Try again.` : text);
      });
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      void hide();
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const rows = Array.from(ref.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
      const i = rows.indexOf(document.activeElement as HTMLElement);
      rows[nextIndex(i < 0 ? -1 : i, e.key, rows.length)]?.focus();
    }
  };

  return (
    <div className="lnm-window">
      <div ref={ref} className="lens-ctx-menu lnm" role="menu" aria-label="Lens menu" onKeyDown={onKey}>
        {LENS_MENU.map((group, g) => (
          <React.Fragment key={g}>
            {g > 0 && <div className="lnm-sep" role="separator" />}
            {group.map((item) => {
              const isArmed = armed === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  data-id={item.id}
                  data-weight="light"
                  className={`lnm-row${isArmed ? " is-armed" : ""}${item.id === "ask" ? " is-lens" : ""}`}
                  onClick={(e) => pick(item, e)}
                >
                  <span className="lnm-icon" aria-hidden="true">
                    {item.id === "pause" && paused ? <Play size={15} strokeWidth={2.4} /> : ICONS[item.id]}
                  </span>
                  <span className="lnm-label">{isArmed ? item.confirm : item.id === "pause" && paused ? RESUME_LABEL : item.label}</span>
                </button>
              );
            })}
          </React.Fragment>
        ))}
        {error && (
          <p className="lnm-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
};

/** Every row id, for the tests and the screenshot rig. */
export const LENS_MENU_IDS = LENS_MENU_ITEMS.map((i) => i.id);
