// Entry for every core app window: index.html?surface=coreapp&app=<id>[&view=…] and the desktop
// stickies (&app=sticky&note=<id>). Each app is loaded on demand.
import React, { Suspense, lazy } from "react";
import { useLensState } from "../hooks/useLensState";
import { AppErrorBoundary } from "./shell/ui";
import { coreApp, type CoreAppId } from "./registry";
import { APPS } from "./appComponents";
import "./shell/window.css";
import "./shell/shell.css";
import "./apps/apps.css";

const Sticky = lazy(() => import("./apps/Notes").then((m) => ({ default: m.Sticky })));

export const CoreAppSurface: React.FC = () => {
  const params = new URLSearchParams(window.location.search);
  const id = params.get("app") ?? "";
  const view = params.get("view") ?? undefined;
  const find = params.get("find") ?? undefined;
  const { config, updateConfig } = useLensState();
  if (id === "sticky") {
    return (
      <Suspense fallback={null}>
        <Sticky noteId={params.get("note") ?? ""} />
      </Suspense>
    );
  }
  const info = coreApp(id);
  if (!info) return <div className="ca-root ca-unknown">There's no Lens app called “{id}”.</div>;
  const App = APPS[info.id];
  return (
    <AppErrorBoundary label={info.title}>
      <Suspense fallback={<div className="ca-root" aria-busy="true" />}>
        <App config={config} updateConfig={updateConfig} initialView={view} initialFind={find} />
      </Suspense>
    </AppErrorBoundary>
  );
};

export default CoreAppSurface;
