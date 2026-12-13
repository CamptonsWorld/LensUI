// Standalone Lens Apps window (`?surface=apps`, optional `&app=<id>`, `&plugin=<id>`, `&q=<query>`
// or `&view=<section>`: overview, apps, plugins, games, wallpapers, themes, library). Same
// component as Settings › Apps; voice "Lens, install …" and Command "/apps" open this.
// Route + window config: docs/LENS_APPS.md §2.
import { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useLensState } from "../hooks/useLensState";
import { TrafficLights } from "../components/TrafficLights";
import { ToastHost } from "../ui/Toast";
import { oops, quiet } from "../ui/oops";
import { lensAppsWindowLeft } from "./desktopIcon";
import { LensApps } from "./LensApps";
import { storeParams } from "../store/storeUi";
import "./appsSurface.css";

/** Esc, or Alt+F4, puts the window away, the same as its close button. Esc is the page's first:
 *  a detail page goes back, a confirmation closes, a search clears, and only an Esc nothing else
 *  took closes the window (0.7.3 clean-PC check: after setup, Lens Apps had no way out). */
export function closesWindow(e: Pick<KeyboardEvent, "key" | "altKey" | "defaultPrevented">): boolean {
  if (e.key === "F4" && e.altKey) return true;
  return e.key === "Escape" && !e.defaultPrevented;
}

export function AppsSurface() {
  const { config } = useLensState();
  const p = storeParams(window.location.search);
  const win = getCurrentWindow();
  const close = () => void win.hide().catch(oops("close Lens Apps"));
  // After the first setup this window opened by itself; once it's closed or hidden, the next
  // first-run welcome may go (FIRST_RUN_DONE in ./desktopIcon). Only after it has been seen.
  useEffect(() => {
    let seen = document.visibilityState === "visible";
    const onVis = () => {
      if (document.visibilityState === "visible") seen = true;
      else if (seen) lensAppsWindowLeft();
    };
    document.addEventListener("visibilitychange", onVis);
    const un = getCurrentWindow()
      .onCloseRequested(() => lensAppsWindowLeft())
      .catch(quiet);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      un.then((f) => f?.()).catch(quiet);
    };
  }, []);
  // Decided after every other key listener has run (a detail page's Esc listener is added later
  // than this one), so whatever took the key first wins.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F4" && e.altKey) e.preventDefault();
      setTimeout(() => {
        if (closesWindow(e)) close();
      }, 0);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const wc = config?.windowControls;
  return (
    <div className="lens-glass la-surface">
      {/* Drag the strip to move the window (double-click zooms); the buttons close (hide),
          minimise and zoom it, as on every Lens window (DESIGN.md §3.5). */}
      <div className="la-surface-bar" data-tauri-drag-region>
        <div className="la-surface-btns" role="group" aria-label="Window buttons">
          <TrafficLights
            styleVariant={wc?.style || "traffic-classic"}
            order={wc?.order}
            onClose={close}
            onMinimize={() => void win.minimize().catch(oops("minimise the window"))}
            onMaximize={() => void win.toggleMaximize().catch(oops("resize the window"))}
          />
        </div>
      </div>
      <div className="la-surface-body">
        <LensApps initialApp={p.app} initialPlugin={p.plugin} initialQuery={p.query} initialView={p.view} />
      </div>
      {/* Failures of things you asked for show here (Settings has its own host). */}
      <ToastHost />
    </div>
  );
}
