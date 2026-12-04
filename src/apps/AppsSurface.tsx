// Standalone Lens Apps window (`?surface=apps`, optional `&app=<id>`, `&plugin=<id>`, `&q=<query>`
// or `&view=<section>`: overview, apps, plugins, games, wallpapers, themes, library). Same
// component as Settings › Apps; voice "Lens, install …" and Command "/apps" open this.
// Route + window config: docs/LENS_APPS.md §2.
import { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useLensState } from "../hooks/useLensState";
import { ToastHost } from "../ui/Toast";
import { quiet } from "../ui/oops";
import { lensAppsWindowLeft } from "./desktopIcon";
import { LensApps } from "./LensApps";
import { storeParams } from "../store/storeUi";

export function AppsSurface() {
  useLensState();
  const p = storeParams(window.location.search);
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
  return (
    <div className="lens-glass" style={{ width: "100%", height: "100%", overflow: "auto", padding: 16, boxSizing: "border-box", position: "relative" }}>
      <LensApps initialApp={p.app} initialPlugin={p.plugin} initialQuery={p.query} initialView={p.view} />
      {/* Failures of things you asked for show here (Settings has its own host). */}
      <ToastHost />
    </div>
  );
}
